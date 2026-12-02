const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const SWARM_HOST_RE = /^swarm--swarm_board-[a-z0-9]{5}$/i;
const IGNORED_TARGET_TYPES = new Set(['worker', 'service_worker', 'shared_worker', 'background_page']);
const DEFAULT_HOST_GONE_GRACE_MS = 30000;
const DEFAULT_RECHECK_INTERVAL_MS = 60000;
const DEFAULT_HTTP_PROBE_INTERVAL_MS = 15000;
const DEFAULT_INSPECT_BACKOFF_MS = 5000;
const MAX_INSPECT_BACKOFF_MS = 15000;
const TRUSTED_AGENT_TTL_MS = 5 * 60 * 1000;
const UNTRUSTED_AGENT_TTL_MS = 30 * 1000;

function getJson(port, pathname, timeout = 2500) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: pathname, timeout }, (res) => {
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > 4 * 1024 * 1024) {
          req.destroy(new Error('Response too large'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Request timeout')));
  });
}

function runPowerShellJson(script, timeoutMs = 15000) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, maxBuffer: 2 * 1024 * 1024, timeout: timeoutMs },
      (error, stdout) => {
        if (error) {
          resolve(null);
          return;
        }
        try {
          const text = String(stdout || '').replace(/^\uFEFF/, '').trim();
          resolve(text ? JSON.parse(text) : null);
        } catch {
          resolve(null);
        }
      }
    );
  });
}

function readDevToolsActiveEntry() {
  try {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const portFile = path.join(appData, 'Antigravity', 'DevToolsActivePort');
    const lines = fs.readFileSync(portFile, 'utf8').split(/\r?\n/);
    const first = String(lines[0] || '').trim();
    const second = String(lines[1] || '').trim();
    if (/^\d+$/.test(first)) {
      const port = Number(first);
      if (Number.isInteger(port) && port > 0 && port <= 65535) {
        const wsPath = second.startsWith('/devtools/browser/') ? second : null;
        return { port, wsPath };
      }
    }
  } catch {
    // DevToolsActivePort may not exist before IDE launches
  }
  return null;
}

function readDevToolsActivePort() {
  return readDevToolsActiveEntry()?.port ?? null;
}

function inspectAntigravity() {
  if (process.platform !== 'win32') {
    return Promise.resolve({ port: null, mainCount: 0, listening: false });
  }
  const script = `
    $portFile = Join-Path $env:APPDATA 'Antigravity\\DevToolsActivePort'
    $port = $null
    if (Test-Path $portFile) {
      $first = (Get-Content $portFile -TotalCount 1 -ErrorAction SilentlyContinue)
      if ($first -match '^\\d+$') { $port = [int]$first }
    }
    $procs = @(Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe'" -ErrorAction SilentlyContinue | Where-Object {
      $cmd = [string]$_.CommandLine
      $cmd -notmatch '--type=|sidecar|register_loader|--import=|mcp_entry|--inspect-port=|--agy-node-runtime|(?:^|[\\s"''\\\\/])plugins[\\\\/]'
    })
    $pids = @($procs | ForEach-Object { [int]$_.ProcessId })
    $listening = $false
    if ($port -and $pids.Count -gt 0) {
      $conns = Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort $port -State Listen -ErrorAction SilentlyContinue
      foreach ($c in $conns) {
        if ($pids -contains [int]$c.OwningProcess) { $listening = $true; break }
      }
      if (-not $listening) {
        $netstat = netstat -ano -p tcp 2>$null
        foreach ($line in $netstat) {
          if ($line -match ("127\\.0\\.0\\.1:" + $port + "\\s+\\S+\\s+LISTENING\\s+(\\d+)")) {
            if ($pids -contains [int]$Matches[1]) { $listening = $true; break }
          }
        }
      }
    }
    [pscustomobject]@{
      port = $port
      mainCount = $pids.Count
      listening = $listening
    } | ConvertTo-Json -Compress
  `;
  return runPowerShellJson(script);
}

function isLoopbackHost(hostname) {
  const lower = String(hostname || '').toLowerCase();
  return lower === '127.0.0.1' || lower === 'localhost' || lower === '::1' || lower === '[::1]';
}

function validDebuggerUrl(wsUrl, expectedPort, expectedPrefix = '/devtools/page/') {
  try {
    const parsed = new URL(wsUrl);
    return (
      (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      Number(parsed.port || expectedPort) === Number(expectedPort) &&
      parsed.pathname.startsWith(expectedPrefix)
    );
  } catch {
    return false;
  }
}

function computeFingerprint(source) {
  return crypto.createHash('sha256').update(String(source || ''), 'utf8').digest('hex').slice(0, 16);
}

function classifyHansTarget(target) {
  if (!target || IGNORED_TARGET_TYPES.has(target.type) || !target.url) {
    return null;
  }
  const rawUrl = String(target.url);
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  // 1. Built-in Swarm plugin iframe
  if (
    target.type === 'iframe' &&
    parsed.protocol === 'plugin:' &&
    !parsed.username &&
    !parsed.password &&
    !parsed.port &&
    (parsed.pathname === '' || parsed.pathname === '/') &&
    !parsed.hash &&
    SWARM_HOST_RE.test(parsed.hostname)
  ) {
    return { kind: 'swarm', host: parsed.hostname.toLowerCase(), persist: false };
  }

  // 2. Embedded IDE Agent / standalone settings / onboarding iframe
  if (
    target.type === 'iframe' &&
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    parsed.hostname === '127.0.0.1' &&
    !parsed.username &&
    !parsed.password &&
    !parsed.hash &&
    (parsed.pathname === '/' || parsed.pathname === '/settings-standalone' || parsed.pathname === '/onboarding')
  ) {
    const port = Number(parsed.port);
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      return { kind: 'ide-agent', protocol: parsed.protocol, port, route: parsed.pathname, persist: false };
    }
  }

  // 3. Antigravity IDE workbench / Jetski agent pages
  const isLocalFile = parsed.protocol === 'file:' && (!parsed.hostname || parsed.hostname.toLowerCase() === 'localhost');
  const isVscodeFile = parsed.protocol === 'vscode-file:' && parsed.hostname.toLowerCase() === 'vscode-app';
  if ((isLocalFile || isVscodeFile) && !parsed.username && !parsed.password) {
    const baseName = path.posix.basename(parsed.pathname || '').toLowerCase();
    if (baseName === 'workbench.html' || baseName === 'workbench-jetski-agent.html') {
      return { kind: 'workbench', persist: true };
    }
  }

  // 4. Splash or loopback app window fallback (same semantics as yuexps/Antigravity-Hans)
  if (target.type === 'page') {
    if (rawUrl.toLowerCase().startsWith('data:text/html')) {
      return { kind: 'app', persist: true };
    }
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password && isLoopbackHost(parsed.hostname)) {
      return { kind: 'app', persist: true };
    }
  }

  return null;
}

class CdpHansController {
  constructor({
    overlaySource,
    swarmOverlaySource,
    fontOverlaySource = '',
    requestedPort = null,
    onHostGone = () => {},
    inspect = inspectAntigravity,
    readActivePort = readDevToolsActiveEntry,
    json = getJson,
    WebSocketImpl = globalThis.WebSocket,
    now = () => Date.now(),
    hostGoneGraceMs = DEFAULT_HOST_GONE_GRACE_MS,
    recheckIntervalMs = DEFAULT_RECHECK_INTERVAL_MS,
    httpProbeIntervalMs = DEFAULT_HTTP_PROBE_INTERVAL_MS,
    inspectBackoffMs = DEFAULT_INSPECT_BACKOFF_MS,
    verifyAgentOwner = null,
    log = console.log,
    warn = console.warn,
  }) {
    this.overlaySource = String(overlaySource || '');
    this.swarmOverlaySource = String(swarmOverlaySource || '');
    this.fontOverlaySource = String(fontOverlaySource || '');
    this.overlayFingerprint = computeFingerprint(
      this.fontOverlaySource ? `${this.overlaySource}\n${this.fontOverlaySource}` : this.overlaySource
    );
    this.swarmFingerprint = computeFingerprint(
      this.fontOverlaySource ? `${this.swarmOverlaySource}\n${this.fontOverlaySource}` : this.swarmOverlaySource
    );
    this.requestedPort = requestedPort;
    this.onHostGone = onHostGone;
    this.inspect = inspect;
    this.readActivePort = readActivePort;
    this.json = json;
    this.WebSocketImpl = WebSocketImpl;
    this.now = now;
    this.hostGoneGraceMs = hostGoneGraceMs;
    this.recheckIntervalMs = recheckIntervalMs;
    this.httpProbeIntervalMs = httpProbeIntervalMs;
    this.inspectBackoffMs = inspectBackoffMs;
    this.verifyAgentOwner = verifyAgentOwner;
    this.log = log;
    this.warn = warn;

    this.port = null;
    this.browserWsUrl = null;
    this.browserWs = null;
    this.browserWsReady = false;
    this.sawListeningHost = false;
    this.lastHostSeen = this.now();
    this.lastInspectAt = 0;
    this.inspectFailures = 0;
    this.lastHttpProbeAt = 0;
    this.cdpFailCount = 0;
    this.polling = false;
    this.disposed = false;
    this.nextId = 1;
    this.syncTimer = null;
    this.activeTargets = new Map(); // id -> { id, url, kind, lastCheckedAt }
    this.skipTargets = new Set(); // permanent skip keys: `${id}::${url}`
    this.agentVerifyCache = new Map(); // `${debugPort}:${agentPort}` -> { trusted, checkedAt }
  }

  get injectedCount() {
    return this.activeTargets.size;
  }

  async verifyIdeAgentOwner(agentPort, debugPort) {
    const cacheKey = `${debugPort}:${agentPort}`;
    const cached = this.agentVerifyCache.get(cacheKey);
    const currentNow = this.now();
    if (cached) {
      const ttl = cached.trusted ? TRUSTED_AGENT_TTL_MS : UNTRUSTED_AGENT_TTL_MS;
      if (currentNow - cached.checkedAt < ttl) {
        return cached.trusted;
      }
    }

    if (typeof this.verifyAgentOwner === 'function') {
      const trusted = Boolean(await this.verifyAgentOwner(agentPort, debugPort));
      this.agentVerifyCache.set(cacheKey, { trusted, checkedAt: this.now() });
      return trusted;
    }

    const agyExe = path.join(os.homedir(), '.gemini', 'bin', 'agy.exe');
    const escapedAgy = agyExe.replace(/'/g, "''");
    const script = `
      $debugConns = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort ${Number(debugPort)} -State Listen -ErrorAction SilentlyContinue)
      $agentConns = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort ${Number(agentPort)} -State Listen -ErrorAction SilentlyContinue)
      $allProcs = @{}
      foreach ($p in (Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)) {
        $allProcs[[int]$p.ProcessId] = $p
      }
      $debugOwners = @{}
      foreach ($c in $debugConns) {
        $pidInt = [int]$c.OwningProcess
        if ($allProcs.ContainsKey($pidInt)) {
          $p = $allProcs[$pidInt]
          $name = [string]$p.Name
          if ($name -ieq 'Antigravity.exe') { $debugOwners[$pidInt] = $true }
        }
      }
      $trusted = $false
      $targetExe = [System.IO.Path]::GetFullPath('${escapedAgy}')
      foreach ($c in $agentConns) {
        $pidInt = [int]$c.OwningProcess
        if (-not $allProcs.ContainsKey($pidInt)) { continue }
        $exe = [string]$allProcs[$pidInt].ExecutablePath
        if (-not $exe) { continue }
        try {
          if ([System.IO.Path]::GetFullPath($exe) -ine $targetExe) { continue }
        } catch { continue }
        $seen = @{}
        $cur = $pidInt
        for ($d = 0; $d -lt 32 -and $cur -gt 0 -and -not $seen.ContainsKey($cur); $d++) {
          if ($debugOwners.ContainsKey($cur)) { $trusted = $true; break }
          $seen[$cur] = $true
          if (-not $allProcs.ContainsKey($cur)) { break }
          $cur = [int]$allProcs[$cur].ParentProcessId
        }
        if ($trusted) { break }
      }
      @{ trusted = $trusted } | ConvertTo-Json -Compress
    `;
    const res = await runPowerShellJson(script);
    const trusted = Boolean(res?.trusted);
    this.agentVerifyCache.set(cacheKey, { trusted, checkedAt: this.now() });
    return trusted;
  }

  buildScriptForClassification(classification) {
    const fontSuffix = this.fontOverlaySource ? `\n${this.fontOverlaySource}` : '';
    if (classification.kind === 'swarm') {
      const inner = `window.__antigravityZhPatchRequestedFingerprint = ${JSON.stringify(this.swarmFingerprint)};\n${this.swarmOverlaySource}${fontSuffix}`;
      return (
        `(() => {\n` +
        `  if (location.protocol !== 'plugin:' || location.hostname !== ${JSON.stringify(classification.host)} || ` +
        `(location.pathname !== '/' && location.pathname !== '') || ` +
        `!document.querySelector('[data-testid="swarm-tabs"]') || ` +
        `!document.querySelector('[data-testid="swarm-empty-state"]')) return;\n` +
        `${inner.trim()}\n` +
        `})()`
      );
    }

    const baseSource = `window.__antigravityZhPatchRequestedFingerprint = ${JSON.stringify(this.overlayFingerprint)};\n${this.overlaySource}${fontSuffix}`;
    if (classification.kind === 'ide-agent') {
      const expectedProtocol = classification.protocol || 'http:';
      return (
        `(() => {\n` +
        `  if (location.protocol !== ${JSON.stringify(expectedProtocol)} || location.hostname !== '127.0.0.1' || ` +
        `location.port !== ${JSON.stringify(String(classification.port))} || ` +
        `location.pathname !== ${JSON.stringify(classification.route)} || ` +
        `!document.getElementById('root')) return;\n` +
        `${baseSource.trim()}\n` +
        `})()`
      );
    }
    return baseSource;
  }

  cdpCall(ws, method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        ws.removeEventListener('message', onMessage);
        ws.removeEventListener('close', onClose);
        reject(new Error(`CDP ${method} timed out`));
      }, 5000);

      const cleanup = () => {
        clearTimeout(timer);
        ws.removeEventListener('message', onMessage);
        ws.removeEventListener('close', onClose);
      };

      const onClose = () => {
        cleanup();
        reject(new Error(`WebSocket closed before ${method} completed`));
      };

      const onMessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (Number(msg.id) !== id) return;
        cleanup();
        if (msg.error) {
          reject(new Error(`CDP ${method} error: ${msg.error.message || JSON.stringify(msg.error)}`));
          return;
        }
        const exception = msg.result?.exceptionDetails;
        if (exception) {
          const desc = exception.exception?.description || exception.text || JSON.stringify(exception);
          reject(new Error(`Runtime.evaluate exception: ${desc}`));
          return;
        }
        resolve(msg.result || {});
      };

      ws.addEventListener('message', onMessage);
      ws.addEventListener('close', onClose);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async ensureTargetInjected(target, classification, expectedPort) {
    if (!target.webSocketDebuggerUrl || !validDebuggerUrl(target.webSocketDebuggerUrl, expectedPort, '/devtools/page/')) {
      return false;
    }
    if (typeof this.WebSocketImpl !== 'function') {
      return false;
    }

    const expectedFp = classification.kind === 'swarm' ? this.swarmFingerprint : this.overlayFingerprint;
    const ws = new this.WebSocketImpl(target.webSocketDebuggerUrl);

    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('WebSocket connect timeout')), 4000);
        const onOpen = () => {
          clearTimeout(timer);
          ws.removeEventListener('error', onError);
          resolve();
        };
        const onError = () => {
          clearTimeout(timer);
          ws.removeEventListener('open', onOpen);
          reject(new Error('WebSocket connect failed'));
        };
        ws.addEventListener('open', onOpen, { once: true });
        ws.addEventListener('error', onError, { once: true });
      });

      const checkExpr =
        `window.__antigravityZhPatchInstalled === true && ` +
        `window.__observedDocument === document && ` +
        `window.__antigravityZhPatchFingerprint === ${JSON.stringify(expectedFp)}`;

      const checkRes = await this.cdpCall(ws, 'Runtime.evaluate', {
        expression: checkExpr,
        returnByValue: true,
      });
      if (checkRes?.result?.value === true) {
        return true;
      }

      const legacyRes = await this.cdpCall(ws, 'Runtime.evaluate', {
        expression:
          "window.__antigravityZhPatchInstalled === true && window.__observedDocument === document && typeof window.__antigravityZhPatchCleanup !== 'function'",
        returnByValue: true,
      });
      if (legacyRes?.result?.value === true) {
        this.skipTargets.add(`${target.id}::${target.url}`);
        this.warn(`[antigravity-hans] Legacy script without cleanup detected on ${target.title || target.id}; reload window to refresh.`);
        return false;
      }

      const injectionSource = this.buildScriptForClassification(classification);
      if (classification.persist) {
        await this.cdpCall(ws, 'Page.enable', {});
        await this.cdpCall(ws, 'Page.addScriptToEvaluateOnNewDocument', {
          source: injectionSource,
        });
      }

      await this.cdpCall(ws, 'Runtime.evaluate', {
        expression: injectionSource,
        awaitPromise: false,
      });

      const verifyRes = await this.cdpCall(ws, 'Runtime.evaluate', {
        expression: checkExpr,
        returnByValue: true,
      });
      return verifyRes?.result?.value === true;
    } finally {
      try {
        if (ws.readyState === 0 || ws.readyState === 1) {
          ws.close();
        }
      } catch {}
    }
  }

  closeBrowserWs() {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    this.browserWsReady = false;
    if (this.browserWs) {
      const ws = this.browserWs;
      this.browserWs = null;
      try {
        if (ws.readyState === 0 || ws.readyState === 1) ws.close();
      } catch {}
    }
  }

  scheduleSync(delayMs = 80) {
    if (this.disposed || this.syncTimer) return;
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      if (!this.disposed && this.port) {
        this.poll({ forceHttpCheck: true });
      }
    }, delayMs);
    if (typeof this.syncTimer.unref === 'function') {
      this.syncTimer.unref();
    }
  }

  ensureBrowserWs() {
    if (
      this.disposed ||
      !this.port ||
      !this.browserWsUrl ||
      this.browserWs ||
      typeof this.WebSocketImpl !== 'function' ||
      !validDebuggerUrl(this.browserWsUrl, this.port, '/devtools/browser/')
    ) {
      return;
    }

    let ws;
    try {
      ws = new this.WebSocketImpl(this.browserWsUrl);
    } catch {
      return;
    }
    this.browserWs = ws;
    this.browserWsReady = false;

    const onOpen = () => {
      if (this.browserWs !== ws || this.disposed) {
        try { ws.close(); } catch {}
        return;
      }
      this.browserWsReady = true;
      this.lastHostSeen = this.now();
      try {
        ws.send(
          JSON.stringify({
            id: this.nextId++,
            method: 'Target.setDiscoverTargets',
            params: { discover: true },
          })
        );
      } catch {}
    };

    const onMessage = (event) => {
      if (this.browserWs !== ws || this.disposed) return;
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!msg.method) return;

      if (msg.method === 'Target.targetDestroyed') {
        const targetId = msg.params?.targetId;
        if (targetId) {
          this.activeTargets.delete(targetId);
          for (const key of this.skipTargets) {
            if (key.startsWith(`${targetId}::`)) {
              this.skipTargets.delete(key);
            }
          }
        }
        return;
      }

      if (msg.method === 'Target.targetCreated' || msg.method === 'Target.targetInfoChanged') {
        const info = msg.params?.targetInfo;
        if (!info?.targetId) return;
        const classification = classifyHansTarget({ type: info.type, url: info.url });
        if (!classification) return;
        const prev = this.activeTargets.get(info.targetId);
        if (!prev || prev.url !== info.url) {
          this.scheduleSync(80);
        }
      }
    };

    const onClose = () => {
      if (this.browserWs === ws) {
        this.browserWs = null;
        this.browserWsReady = false;
      }
    };

    ws.addEventListener('open', onOpen);
    ws.addEventListener('message', onMessage);
    ws.addEventListener('close', onClose);
    ws.addEventListener('error', () => {
      try { if (ws.readyState === 0 || ws.readyState === 1) ws.close(); } catch {}
    });
  }

  disconnectPort() {
    this.port = null;
    this.browserWsUrl = null;
    this.cdpFailCount = 0;
    this.lastInspectAt = 0;
    this.closeBrowserWs();
    this.activeTargets.clear();
    this.skipTargets.clear();
    this.agentVerifyCache.clear();
  }

  async tryAttachPort(candidatePort, { expectedWsPath = null, logAttach = true } = {}) {
    if (!Number.isInteger(candidatePort) || candidatePort < 1 || candidatePort > 65535) {
      return null;
    }
    try {
      const version = await this.json(candidatePort, '/json/version');
      if (this.disposed || !version) return null;
      const wsUrl = version.webSocketDebuggerUrl;
      if (wsUrl && !validDebuggerUrl(wsUrl, candidatePort, '/devtools/browser/')) {
        return null;
      }
      if (expectedWsPath) {
        if (!wsUrl) return null;
        try {
          if (new URL(wsUrl).pathname !== expectedWsPath) {
            return null;
          }
        } catch {
          return null;
        }
      }
      this.port = candidatePort;
      this.browserWsUrl = wsUrl || null;
      this.sawListeningHost = true;
      this.lastHostSeen = this.now();
      this.cdpFailCount = 0;
      this.inspectFailures = 0;
      if (logAttach) {
        this.log(`[antigravity-hans] Attached to Antigravity CDP port ${candidatePort}.`);
      }
      return this.port;
    } catch {
      return null;
    }
  }

  async discoverPort() {
    const currentNow = this.now();

    if (this.requestedPort) {
      const attached = await this.tryAttachPort(this.requestedPort, { logAttach: true });
      if (attached || this.disposed) return attached;
    }

    if (typeof this.readActivePort === 'function') {
      const rawActive = this.readActivePort();
      const activePort = typeof rawActive === 'number' ? rawActive : rawActive?.port;
      const activeWsPath = typeof rawActive === 'object' && rawActive ? rawActive.wsPath || null : null;
      if (activePort && activePort !== this.requestedPort) {
        const attached = await this.tryAttachPort(activePort, { expectedWsPath: activeWsPath, logAttach: true });
        if (attached || this.disposed) return attached;
      }
    }

    const backoff = Math.min(MAX_INSPECT_BACKOFF_MS, this.inspectBackoffMs * Math.max(1, this.inspectFailures));
    if (this.lastInspectAt > 0 && currentNow - this.lastInspectAt < backoff) {
      return null;
    }
    this.lastInspectAt = currentNow;

    let host = null;
    try {
      host = await this.inspect();
    } catch {
      host = null;
    }
    if (this.disposed) return null;

    // PowerShell / process inspection timed out or errored: NEVER treat as host-gone.
    if (!host || typeof host !== 'object') {
      this.inspectFailures += 1;
      return null;
    }

    if (host.mainCount > 0) {
      this.lastHostSeen = this.now();
      this.inspectFailures = 0;
      const candidatePort = this.requestedPort || (host.listening ? host.port : null);
      if (candidatePort) {
        const attached = await this.tryAttachPort(candidatePort, { logAttach: true });
        if (attached || this.disposed) return attached;
      }
      return null;
    }

    // Host explicitly confirmed running === false (mainCount === 0)
    this.inspectFailures = Math.min(this.inspectFailures + 1, 3);
    this.disconnectPort();
    if (this.sawListeningHost && this.now() - this.lastHostSeen >= this.hostGoneGraceMs) {
      this.onHostGone();
    }
    return null;
  }

  async syncTargets(candidatePort, { forceCheckAll = false } = {}) {
    const targets = await this.json(candidatePort, '/json/list');
    if (!Array.isArray(targets)) {
      throw new Error('Invalid /json/list payload');
    }

    const currentNow = this.now();
    this.lastHostSeen = currentNow;
    this.lastHttpProbeAt = currentNow;
    this.cdpFailCount = 0;

    const liveIds = new Set();

    for (const target of targets) {
      const classification = classifyHansTarget(target);
      if (!classification) continue;

      const targetKey = `${target.id}::${target.url}`;
      if (this.skipTargets.has(targetKey)) continue;

      liveIds.add(target.id);
      const prev = this.activeTargets.get(target.id);
      if (!forceCheckAll && prev && prev.url === target.url && currentNow - prev.lastCheckedAt < this.recheckIntervalMs) {
        continue;
      }

      if (classification.kind === 'ide-agent') {
        const trusted = await this.verifyIdeAgentOwner(classification.port, candidatePort);
        if (this.disposed) return;
        if (!trusted) continue;
      }

      try {
        const ok = await this.ensureTargetInjected(target, classification, candidatePort);
        if (ok) {
          this.activeTargets.set(target.id, {
            id: target.id,
            url: target.url,
            kind: classification.kind,
            lastCheckedAt: this.now(),
          });
        }
      } catch (err) {
        const msg = String(err?.message || '');
        if (msg.includes('No such target') || msg.includes('404')) {
          this.skipTargets.add(targetKey);
        }
      }
    }

    for (const id of [...this.activeTargets.keys()]) {
      if (!liveIds.has(id)) {
        this.activeTargets.delete(id);
      }
    }
    for (const skipKey of [...this.skipTargets]) {
      const sep = skipKey.indexOf('::');
      const id = sep >= 0 ? skipKey.slice(0, sep) : skipKey;
      if (!liveIds.has(id)) {
        this.skipTargets.delete(skipKey);
      }
    }
  }

  async poll({ forceHttpCheck = false } = {}) {
    if (this.disposed || this.polling) return;
    this.polling = true;
    try {
      if (!this.port) {
        const discovered = await this.discoverPort();
        if (!discovered || this.disposed) return;
      }

      this.ensureBrowserWs();

      // Steady state: when browser CDP WebSocket is connected and healthy, avoid unnecessary HTTP polling.
      if (
        !forceHttpCheck &&
        this.browserWsReady &&
        this.lastHttpProbeAt > 0 &&
        this.now() - this.lastHttpProbeAt < this.httpProbeIntervalMs
      ) {
        this.lastHostSeen = this.now();
        return;
      }

      try {
        await this.syncTargets(this.port);
      } catch {
        this.cdpFailCount += 1;
        if (this.cdpFailCount >= 2 || !this.browserWsReady) {
          this.disconnectPort();
          // Immediately probe host status via inspect() so confirmed host exits are detected promptly
          await this.discoverPort();
        }
      }
    } finally {
      this.polling = false;
    }
  }

  async injectOnce() {
    if (this.disposed) return { port: null, injectedCount: 0 };
    try {
      const port = this.port || (await this.discoverPort());
      if (!port || this.disposed) {
        return { port: null, injectedCount: 0 };
      }
      await this.syncTargets(port, { forceCheckAll: true });
      return { port, injectedCount: this.injectedCount };
    } finally {
      this.dispose();
    }
  }

  dispose() {
    this.disposed = true;
    this.disconnectPort();
  }
}

module.exports = {
  CdpHansController,
  classifyHansTarget,
  computeFingerprint,
  getJson,
  inspectAntigravity,
  readDevToolsActiveEntry,
  readDevToolsActivePort,
  validDebuggerUrl,
};
