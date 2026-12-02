const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const { parseRequestedPort } = require('../index');
const { CdpHansController, classifyHansTarget, inspectAntigravity } = require('../lib/cdp');
const {
  DEFAULT_CHINESE_FONT,
  DEFAULT_FONT_WEIGHT,
  DEFAULT_WEIGHT_CONTRAST,
  buildFontCss,
  buildFontOverlaySource,
  buildFontStack,
  buildWeightLadder,
  loadFontSettings,
  normalizeFontContrast,
  normalizeFontWeight,
  resolveHeadingWeight,
  sanitizeFontFamilyName,
} = require('../lib/font-config');
const { scanInstalledFonts } = require('../lib/system-fonts');

const PLUGIN_DIR = path.resolve(__dirname, '..');
const OVERLAY_PATH = path.join(PLUGIN_DIR, 'overlays', 'antigravity-hans-overlay.js');
const SWARM_OVERLAY_PATH = path.join(PLUGIN_DIR, 'overlays', 'swarm-overlay.js');
const GENERIC_RUNTIMES = new Set([
  'node',
  'node.exe',
  'python',
  'python.exe',
  'pythonw',
  'powershell',
  'pwsh',
  'cmd',
  'wscript',
]);

function httpGetJson(port, pathname) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const req = http.get({ host: '127.0.0.1', port, path: pathname, timeout: 1200 }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          elapsedMs: Date.now() - started,
          body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
        });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('HTTP timeout')));
  });
}

function runNodeCli(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(PLUGIN_DIR, 'index.js'), ...args], {
      cwd: PLUGIN_DIR,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

test('manifest, package.json, settings.html, and processMatch satisfy AGY integration contract', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, 'package.json'), 'utf8'));
  const agyManifest = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, 'agy-plugin.json'), 'utf8'));

  assert.equal(agyManifest.schemaVersion, 1);
  assert.equal(agyManifest.id, 'antigravity-hans');
  assert.match(agyManifest.id, /^[a-z0-9][a-z0-9-_]{1,63}$/);
  assert.equal(pkg.version, '0.7.16');
  assert.equal(agyManifest.version, pkg.version);
  assert.deepEqual(agyManifest.launchArgs, ['plugins\\antigravity-hans\\index.js', '--daemon', '--cdp-port', '{CDP_PORT}']);
  assert.deepEqual(agyManifest.attachArgs, ['plugins\\antigravity-hans\\index.js', '--daemon', '--cdp-port', '{CDP_PORT}']);
  assert.equal(pkg.author, 'HaoAn');
  assert.equal(agyManifest.author, 'HaoAn');
  assert.ok(agyManifest.homepage && agyManifest.homepage.startsWith('https://'));
  assert.ok(agyManifest.processMatch);
  assert.equal(GENERIC_RUNTIMES.has(agyManifest.processMatch.toLowerCase()), false);
  assert.equal(agyManifest.hasSettings, true);
  assert.equal(agyManifest.settingsEntry, 'settings.html');

  const settingsHtmlPath = path.join(PLUGIN_DIR, 'settings.html');
  assert.equal(fs.existsSync(settingsHtmlPath), true);
  const settingsHtml = fs.readFileSync(settingsHtmlPath, 'utf8');
  assert.ok(settingsHtml.includes('AGYPluginSettings'));
  assert.ok(settingsHtml.includes('https://developer.huawei.com/consumer/cn/design/resource/'));
  assert.ok(settingsHtml.includes('queryLocalFonts'));
  assert.ok(settingsHtml.includes('resolveSmartDefaultFont'));
  assert.ok(settingsHtml.includes('安装后即可选用'));
  assert.ok(settingsHtml.includes('weight-slider'));
  assert.equal(settingsHtml.includes('forceInclude'), false, 'Should never force-include uninstalled fonts in installed grid');
  assert.equal(/<(script|link)[^>]+src=|href=["']https?:/i.test(settingsHtml), false, 'settings.html must not depend on external CDNs');
});

test('overlay scripts parse cleanly and omit floating EN/ZH toggle button UI', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');
  const swarmSrc = fs.readFileSync(SWARM_OVERLAY_PATH, 'utf8');

  assert.doesNotThrow(() => new vm.Script(overlaySrc, { filename: 'antigravity-hans-overlay.js' }));
  assert.doesNotThrow(() => new vm.Script(swarmSrc, { filename: 'swarm-overlay.js' }));

  assert.ok(overlaySrc.includes('__antigravityZhPatchInstalled'));
  assert.ok(overlaySrc.includes('__antigravityZhPatchCleanup'));

  for (const forbidden of [
    'mountToggleUI',
    'updateToggleUI',
    'openOptionsMenu',
    'closeOptionsMenu',
    'positionOptionsMenu',
    '单击切换为英文',
    '单击切换为中文',
  ]) {
    assert.equal(overlaySrc.includes(forbidden), false, `Found leftover toggle symbol: ${forbidden}`);
  }
});

test('overlay removes legacy toggle elements/keys and localizes to Chinese without creating buttons', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const createdTags = [];
  const staleButton = {
    tagName: 'BUTTON',
    removed: false,
    remove() { this.removed = true; },
  };
  const sampleTextNode = {
    nodeType: 3,
    nodeValue: 'Extensions',
    parentElement: null,
  };
  const bodyChildren = [];
  const sampleSpan = {
    nodeType: 1,
    tagName: 'SPAN',
    childNodes: [sampleTextNode],
    firstChild: sampleTextNode,
    parentElement: null,
    getAttribute: () => null,
    hasAttribute: () => false,
    setAttribute: () => {},
    closest(sel) {
      if (typeof sel === 'string' && sel.includes('[class*="antigravity"]')) return this;
      return null;
    },
    matches: () => false,
  };
  sampleTextNode.parentElement = sampleSpan;

  const storageData = new Map([
    ['antigravityHansLang', 'en'],
    ['antigravityHansTogglePos', '{"left":10,"top":20}'],
  ]);

  const docEl = {
    lang: 'en',
    getAttribute: () => null,
    hasAttribute: () => false,
    setAttribute: () => {},
    closest(sel) {
      if (typeof sel === 'string' && sel.includes('[class*="antigravity"]')) return this;
      return null;
    },
    matches: () => false,
  };

  const doc = {
    readyState: 'complete',
    documentElement: docEl,
    body: {
      appendChild(node) {
        bodyChildren.push(node);
        return node;
      },
    },
    createElement(tag) {
      createdTags.push(String(tag).toUpperCase());
      return {
        tagName: String(tag).toUpperCase(),
        style: { setProperty() {} },
        setAttribute() {},
        addEventListener() {},
        append() {},
        remove() {},
      };
    },
    createTreeWalker() {
      const nodes = [sampleSpan, sampleTextNode];
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < nodes.length ? nodes[idx] : null;
        },
      };
    },
    querySelectorAll(selector) {
      if (selector === '[data-agy-hans-ui]') {
        return staleButton.removed ? [] : [staleButton];
      }
      return [];
    },
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  class MockMutationObserver {
    observe() {}
    disconnect() {}
  }

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: MockMutationObserver,
    localStorage: {
      getItem: (k) => (storageData.has(k) ? storageData.get(k) : null),
      setItem: (k, v) => storageData.set(k, String(v)),
      removeItem: (k) => storageData.delete(k),
    },
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/workbench.html', protocol: 'vscode-file:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map,
    WeakMap,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  assert.equal(createdTags.includes('BUTTON'), false, 'Should never create a BUTTON element');
  assert.equal(bodyChildren.length, 0, 'Should not append toggle UI to document.body');
  assert.equal(staleButton.removed, true, 'Should clean up stale [data-agy-hans-ui] element');
  assert.equal(storageData.has('antigravityHansLang'), false, 'Should clear stale antigravityHansLang');
  assert.equal(storageData.has('antigravityHansTogglePos'), false, 'Should clear stale antigravityHansTogglePos');
  assert.equal(sampleTextNode.nodeValue, '扩展', 'Should localize UI text to Chinese by default');
  assert.equal(docEl.lang, 'zh-CN');

  assert.equal(typeof sandbox.__antigravityZhPatchCleanup, 'function');
  sandbox.__antigravityZhPatchCleanup();
});

test('daemon lifecycle: start, health (<1.2s), idempotent re-attach, status, and --stop', async () => {
  const testPort = 12497;
  const stateFile = path.join(os.tmpdir(), `antigravity-hans-test-${process.pid}-${Date.now()}.json`);
  const env = {
    ANTIGRAVITY_HANS_PORT: String(testPort),
    ANTIGRAVITY_HANS_STATE_FILE: stateFile,
    ANTIGRAVITY_HANS_CDP_PORT: '65534',
  };

  const daemon = spawn(process.execPath, [path.join(PLUGIN_DIR, 'index.js'), '--daemon'], {
    cwd: PLUGIN_DIR,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let daemonExited = false;
  const daemonExitPromise = new Promise((resolve) => {
    daemon.on('close', (code) => {
      daemonExited = true;
      resolve(code);
    });
  });

  try {
    let health = null;
    for (let i = 0; i < 30; i += 1) {
      try {
        health = await httpGetJson(testPort, '/health');
        if (health.statusCode === 200) break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }

    assert.ok(health, 'Health endpoint should respond');
    assert.equal(health.statusCode, 200);
    assert.ok(health.elapsedMs < 1200, `Health response too slow: ${health.elapsedMs}ms`);
    assert.equal(health.body.ok, true);
    assert.equal(health.body.service, 'antigravity-hans');
    assert.equal(health.body.version, '0.7.16');

    const apiStatus = await httpGetJson(testPort, '/api/status');
    assert.equal(apiStatus.statusCode, 200);
    assert.equal(apiStatus.body.fontSettings.chineseFontFamily, DEFAULT_CHINESE_FONT);
    assert.equal(apiStatus.body.fontSettings.chineseFontWeight, DEFAULT_FONT_WEIGHT);
    assert.equal(apiStatus.body.fontSettings.chineseFontContrast, DEFAULT_WEIGHT_CONTRAST);

    const fontsRes = await new Promise((resolve, reject) => {
      http.get({ host: '127.0.0.1', port: testPort, path: '/api/fonts', timeout: 2500 }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
        }));
      }).on('error', reject);
    });
    assert.equal(fontsRes.statusCode, 200);
    assert.equal(fontsRes.headers['access-control-allow-origin'], '*');
    assert.equal(fontsRes.headers['access-control-allow-private-network'], 'true');
    assert.equal(fontsRes.body.ok, true);
    assert.equal(Array.isArray(fontsRes.body.fonts), true);

    // Duplicate --daemon must exit cleanly with code 0 (idempotent singleton guard)
    const dup = await runNodeCli(['--daemon'], env);
    assert.equal(dup.code, 0);
    assert.match(dup.stdout, /already running/i);

    // --status check
    const statusRes = await runNodeCli(['--status'], env);
    assert.equal(statusRes.code, 0);
    const statusJson = JSON.parse(statusRes.stdout);
    assert.equal(statusJson.version, '0.7.16');

    // --stop graceful shutdown
    const stopRes = await runNodeCli(['--stop'], env);
    assert.equal(stopRes.code, 0);
    assert.match(stopRes.stdout, /stop signal sent/i);

    const exitCode = await Promise.race([
      daemonExitPromise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Daemon did not exit within 5s')), 5000)),
    ]);
    assert.equal(exitCode, 0);
    assert.equal(fs.existsSync(stateFile), false, 'State file should be removed on shutdown');
  } finally {
    if (!daemonExited) {
      daemon.kill('SIGKILL');
    }
    try { fs.unlinkSync(stateFile); } catch {}
  }
});

function createFakeWsFactory({ onSend } = {}) {
  const created = [];
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      this.listeners = new Map();
      created.push(this);
      queueMicrotask(() => {
        if (this.readyState !== 0) return;
        this.readyState = 1;
        this.emit('open', {});
      });
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    emit(type, event) {
      for (const fn of [...(this.listeners.get(type) || [])]) {
        fn(event);
      }
    }
    send(raw) {
      const msg = JSON.parse(raw);
      if (onSend) onSend(this, msg);
    }
    close() {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.emit('close', {});
    }
  }
  return { FakeWebSocket, created };
}

test('steady-state CDP skips external inspect() and rechecks targets at 60s interval', async () => {
  let clock = 1000;
  let inspectCalls = 0;
  let targetWsCount = 0;
  const { FakeWebSocket, created } = createFakeWsFactory({
    onSend(ws, msg) {
      if (ws.url.includes('/devtools/browser/')) {
        ws.emit('message', { data: JSON.stringify({ id: msg.id, result: {} }) });
        return;
      }
      targetWsCount += 1;
      if (msg.method === 'Runtime.evaluate' && msg.params.returnByValue && msg.params.expression.includes('__antigravityZhPatchInstalled')) {
        ws.emit('message', { data: JSON.stringify({ id: msg.id, result: { result: { value: true } } }) });
      } else {
        ws.emit('message', { data: JSON.stringify({ id: msg.id, result: {} }) });
      }
    },
  });

  const controller = new CdpHansController({
    overlaySource: 'window.__antigravityZhPatchInstalled = true;',
    swarmOverlaySource: 'window.__antigravityZhPatchInstalled = true;',
    now: () => clock,
    WebSocketImpl: FakeWebSocket,
    inspect: async () => {
      inspectCalls += 1;
      return { port: 9333, mainCount: 1, listening: true };
    },
    json: async (port, pathname) => {
      if (pathname === '/json/version') {
        return { webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/b1` };
      }
      if (pathname === '/json/list') {
        return [
          {
            id: 't1',
            type: 'page',
            url: 'vscode-file://vscode-app/workbench.html',
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/t1`,
          },
        ];
      }
      return null;
    },
  });

  await controller.poll();
  assert.equal(inspectCalls, 1);
  assert.equal(controller.port, 9333);
  assert.equal(controller.injectedCount, 1);
  const initialTargetWs = targetWsCount;

  // Advance time over 10 polls across 45 seconds: inspectCalls must stay 1, and target WS must not reopen
  for (let i = 0; i < 10; i += 1) {
    clock += 4500;
    await controller.poll();
  }
  assert.equal(inspectCalls, 1, 'Must never call inspect() once CDP port is steady');
  assert.equal(targetWsCount, initialTargetWs, 'Must not reopen target WebSockets within 60s recheck window');

  // Target destroyed event immediately cleans up activeTargets
  const browserWs = created.find((w) => w.url.includes('/devtools/browser/'));
  browserWs.emit('message', {
    data: JSON.stringify({ method: 'Target.targetDestroyed', params: { targetId: 't1' } }),
  });
  assert.equal(controller.injectedCount, 0);

  controller.dispose();
});

test('inspect() timeout/null never triggers onHostGone; confirmed exit waits for 30s grace period', async () => {
  let clock = 1000;
  let hostGoneCount = 0;
  let inspectResult = { port: 9333, mainCount: 1, listening: true };
  let cdpUp = true;

  const { FakeWebSocket } = createFakeWsFactory({
    onSend(ws, msg) {
      ws.emit('message', { data: JSON.stringify({ id: msg.id, result: { result: { value: true } } }) });
    },
  });

  const controller = new CdpHansController({
    overlaySource: 'window.__antigravityZhPatchInstalled = true;',
    swarmOverlaySource: 'window.__antigravityZhPatchInstalled = true;',
    now: () => clock,
    hostGoneGraceMs: 30000,
    inspectBackoffMs: 1000,
    WebSocketImpl: FakeWebSocket,
    onHostGone: () => { hostGoneCount += 1; },
    inspect: async () => {
      if (inspectResult instanceof Error) throw inspectResult;
      return inspectResult;
    },
    json: async (port, pathname) => {
      if (!cdpUp) throw new Error('ECONNREFUSED');
      if (pathname === '/json/version') return { webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/b1` };
      if (pathname === '/json/list') return [];
      return null;
    },
  });

  await controller.poll();
  assert.equal(controller.port, 9333);
  assert.equal(hostGoneCount, 0);

  // Drop CDP and simulate PowerShell timeout (returns null / throws) for > 40s
  cdpUp = false;
  controller.closeBrowserWs();
  inspectResult = null;
  for (let i = 0; i < 5; i += 1) {
    clock += 10000;
    await controller.poll({ forceHttpCheck: true });
  }
  assert.equal(hostGoneCount, 0, 'Null inspect() timeout must never trigger onHostGone');

  inspectResult = new Error('PowerShell timed out');
  clock += 20000;
  await controller.poll({ forceHttpCheck: true });
  assert.equal(hostGoneCount, 0, 'Throwing inspect() must never trigger onHostGone');

  // Now host explicitly confirms alive briefly to reset lastHostSeen, then confirms mainCount === 0
  inspectResult = { port: null, mainCount: 1, listening: false };
  clock += 5000;
  await controller.poll();
  assert.equal(hostGoneCount, 0);

  inspectResult = { port: null, mainCount: 0, listening: false };
  clock += 20000; // < 30s grace period
  await controller.poll();
  assert.equal(hostGoneCount, 0, 'Must wait out 30s grace period before triggering onHostGone');

  clock += 15000; // >= 30s since lastHostSeen
  await controller.poll();
  assert.equal(hostGoneCount, 1, 'Should trigger onHostGone after 30s of confirmed absence');

  controller.dispose();
});

test('--once injects ready CDP target and exits with code 0 without creating server/state', async () => {
  const injectedOps = [];
  const server = http.createServer((req, res) => {
    if (req.url === '/json/version') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/devtools/browser/b1` }));
      return;
    }
    if (req.url === '/json/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          {
            id: 'wb-1',
            type: 'page',
            title: 'Workbench',
            url: 'vscode-file://vscode-app/workbench.html',
            webSocketDebuggerUrl: `ws://127.0.0.1:${server.address().port}/devtools/page/wb-1`,
          },
        ])
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  // Minimal RFC 6455 WebSocket upgrade server for --once end-to-end CLI verification
  const crypto = require('node:crypto');
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    let installed = false;
    let buf = Buffer.alloc(0);
    const sendFrame = (text) => {
      const payload = Buffer.from(text, 'utf8');
      const header = payload.length < 126
        ? Buffer.from([0x81, payload.length])
        : Buffer.from([0x81, 126, (payload.length >> 8) & 0xff, payload.length & 0xff]);
      socket.write(Buffer.concat([header, payload]));
    };
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const lenByte = buf[1] & 0x7f;
        let offset = 2;
        let len = lenByte;
        if (lenByte === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          offset = 4;
        } else if (lenByte === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          offset = 10;
        }
        const masked = (buf[1] & 0x80) !== 0;
        const total = offset + (masked ? 4 : 0) + len;
        if (buf.length < total) return;
        const opcode = buf[0] & 0x0f;
        let payload = buf.subarray(offset + (masked ? 4 : 0), total);
        if (masked) {
          const mask = buf.subarray(offset, offset + 4);
          payload = Buffer.from(payload);
          for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
        }
        buf = buf.subarray(total);
        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode !== 0x1) continue;
        const msg = JSON.parse(payload.toString('utf8'));
        injectedOps.push(msg.method);
        if (msg.method === 'Runtime.evaluate' && msg.params?.returnByValue) {
          sendFrame(JSON.stringify({ id: msg.id, result: { result: { value: installed } } }));
        } else {
          if (msg.method === 'Runtime.evaluate' && !msg.params?.returnByValue) installed = true;
          sendFrame(JSON.stringify({ id: msg.id, result: {} }));
        }
      }
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const cdpPort = server.address().port;
  const stateFile = path.join(os.tmpdir(), `antigravity-hans-once-${process.pid}-${Date.now()}.json`);
  try {
    const res = await runNodeCli(['--once'], {
      ANTIGRAVITY_HANS_CDP_PORT: String(cdpPort),
      ANTIGRAVITY_HANS_STATE_FILE: stateFile,
    });
    assert.equal(res.code, 0, res.stderr);
    assert.match(res.stdout, /Once mode injected 1 target\(s\)/);
    assert.ok(injectedOps.includes('Page.addScriptToEvaluateOnNewDocument'));
    assert.equal(fs.existsSync(stateFile), false, '--once must not write a daemon state file');
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('font-config sanitizes font names, preserves Google Sans Latin priority, and updates fingerprints', () => {
  assert.equal(sanitizeFontFamilyName(''), DEFAULT_CHINESE_FONT);
  assert.equal(sanitizeFontFamilyName('MiSans"; } body { color:red'), 'MiSans body color:red');

  const stack = buildFontStack('MiSans');
  assert.ok(stack.startsWith('"Google Sans Flex", "Google Sans", "Google Sans Text", "MiSans"'));
  assert.ok(stack.includes('"Microsoft YaHei UI"'));
  assert.equal(stack.endsWith('sans-serif'), true);

  const harmonyStack = buildFontStack('HarmonyOS Sans SC');
  assert.ok(harmonyStack.startsWith('"Google Sans Flex", "Google Sans", "Google Sans Text", "HarmonyOS Sans SC", "鸿蒙黑体"'));

  if (process.platform === 'win32') {
    const scanned = scanInstalledFonts();
    assert.equal(Array.isArray(scanned.fonts), true);
    assert.ok(scanned.fonts.some((f) => f.family === 'Microsoft YaHei UI'));
  }

  assert.equal(buildFontCss({ chineseFontEnabled: false, chineseFontFamily: 'MiSans' }), '');
  assert.equal(normalizeFontWeight(undefined), DEFAULT_FONT_WEIGHT);
  assert.equal(normalizeFontWeight('auto'), 'auto');
  assert.equal(normalizeFontWeight(460), 450);
  assert.equal(normalizeFontWeight(999), 800);
  assert.equal(resolveHeadingWeight(500), 600);
  assert.equal(resolveHeadingWeight(500, 'wide'), 700);
  assert.equal(resolveHeadingWeight('auto'), 'auto');
  assert.equal(normalizeFontContrast('unknown'), DEFAULT_WEIGHT_CONTRAST);
  assert.equal(normalizeFontContrast('balanced'), 'balanced');
  assert.equal(buildWeightLadder('auto'), null);

  for (const mode of ['compact', 'balanced', 'wide']) {
    for (const w of [300, 350, 400, 450, 500, 550, 600, 650, 700]) {
      const ladder = buildWeightLadder(w, mode);
      assert.ok(ladder.light <= ladder.normal);
      assert.ok(ladder.normal < ladder.medium);
      assert.ok(ladder.medium < ladder.semibold);
      assert.ok(ladder.semibold < ladder.bold);
      assert.ok(ladder.bold < ladder.black);
      assert.ok(ladder.gsfBold <= ladder.gsfHeadingBold);
    }
  }

  const compact400 = buildWeightLadder(400, 'compact');
  assert.deepEqual(compact400, {
    light: 350,
    normal: 400,
    medium: 450,
    semibold: 500,
    bold: 550,
    black: 600,
    gsfBold: 500,
    gsfHeadingBold: 550,
  });

  const autoWeightCss = buildFontCss({
    chineseFontEnabled: true,
    chineseFontFamily: 'LXGW WenKai Screen',
    chineseFontWeight: 'auto',
  });
  assert.ok(autoWeightCss.includes('--font-sans:'));
  assert.equal(autoWeightCss.includes('--font-weight-normal:'), false);

  const css = buildFontCss({
    chineseFontEnabled: true,
    chineseFontFamily: 'LXGW WenKai Screen',
    chineseFontWeight: 450,
    chineseFontContrast: 'compact',
  });
  assert.ok(css.includes('--font-sans:'));
  assert.ok(css.includes('--vscode-font-family:'));
  assert.ok(css.includes('--font-weight-light: 400 !important;'));
  assert.ok(css.includes('--font-weight-normal: 450 !important;'));
  assert.ok(css.includes('--font-weight-medium: 500 !important;'));
  assert.ok(css.includes('--font-weight-semibold: 550 !important;'));
  assert.ok(css.includes('--font-weight-bold: 600 !important;'));
  assert.ok(css.includes('--font-weight-black: 650 !important;'));
  assert.ok(css.includes('--agy-gsf-bold-wght: 550 !important;'));
  assert.equal(DEFAULT_FONT_WEIGHT, 400);
  assert.ok(css.includes('.font-semibold'));
  for (const badSel of ['[class*="font-light"]', '[class*="font-medium"]', '[class*="font-semibold"]', '[class*="font-bold"]', '[class*="font-extrabold"]', '[class*="font-black"]']) {
    assert.equal(css.includes(badSel), false, `Must use exact class selectors instead of ${badSel}`);
  }
  assert.ok(css.includes('.monaco-editor'));
  assert.ok(css.includes('.codicon'));
  assert.ok(css.includes('.google-symbols'));
  assert.ok(css.includes('.katex'));
  assert.ok(css.includes('.code-block'));

  const tmpSettings = path.join(os.tmpdir(), `antigravity-hans-font-${process.pid}-${Date.now()}.json`);
  try {
    assert.deepEqual(loadFontSettings(tmpSettings), {
      chineseFontEnabled: true,
      chineseFontFamily: DEFAULT_CHINESE_FONT,
      chineseFontWeight: DEFAULT_FONT_WEIGHT,
      chineseFontContrast: DEFAULT_WEIGHT_CONTRAST,
    });
    fs.writeFileSync(tmpSettings, '{bad json', 'utf8');
    assert.deepEqual(loadFontSettings(tmpSettings), {
      chineseFontEnabled: true,
      chineseFontFamily: DEFAULT_CHINESE_FONT,
      chineseFontWeight: DEFAULT_FONT_WEIGHT,
      chineseFontContrast: DEFAULT_WEIGHT_CONTRAST,
    });
    fs.writeFileSync(
      tmpSettings,
      JSON.stringify({ chineseFontEnabled: true, chineseFontFamily: 'Sarasa UI SC', chineseFontWeight: 600, chineseFontContrast: 'balanced' }),
      'utf8'
    );
    assert.deepEqual(loadFontSettings(tmpSettings), {
      chineseFontEnabled: true,
      chineseFontFamily: 'Sarasa UI SC',
      chineseFontWeight: 600,
      chineseFontContrast: 'balanced',
    });
  } finally {
    try { fs.unlinkSync(tmpSettings); } catch {}
  }

  const c1 = new CdpHansController({
    overlaySource: 'window.__antigravityZhPatchInstalled = true;',
    swarmOverlaySource: 'window.__antigravityZhPatchInstalled = true;',
    fontOverlaySource: buildFontOverlaySource({ chineseFontEnabled: true, chineseFontFamily: 'HarmonyOS Sans SC', chineseFontWeight: 400 }),
  });
  const c2 = new CdpHansController({
    overlaySource: 'window.__antigravityZhPatchInstalled = true;',
    swarmOverlaySource: 'window.__antigravityZhPatchInstalled = true;',
    fontOverlaySource: buildFontOverlaySource({ chineseFontEnabled: true, chineseFontFamily: 'HarmonyOS Sans SC', chineseFontWeight: 500 }),
  });
  assert.notEqual(c1.overlayFingerprint, c2.overlayFingerprint);
  assert.notEqual(c1.swarmFingerprint, c2.swarmFingerprint);
});

test('font overlay snippet mounts style in head and cleans up via __antigravityZhPatchCleanup', () => {
  const headNodes = [];
  let prevCleaned = false;
  const makeEl = (tag) => ({
    tagName: tag.toUpperCase(),
    id: '',
    attrs: {},
    textContent: '',
    removed: false,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    remove() { this.removed = true; },
  });
  const doc = {
    head: {
      appendChild(el) {
        headNodes.push(el);
        return el;
      },
    },
    createElement: makeEl,
    getElementById(id) {
      return headNodes.find((n) => !n.removed && n.id === id) || null;
    },
    querySelectorAll(sel) {
      if (sel === '[data-agy-hans-font]') {
        return headNodes.filter((n) => !n.removed && n.attrs['data-agy-hans-font']);
      }
      return [];
    },
  };

  const sandbox = {
    document: doc,
    addEventListener: () => {},
    __antigravityZhPatchCleanup: () => { prevCleaned = true; },
  };
  sandbox.window = sandbox;

  const snippet = buildFontOverlaySource({ chineseFontEnabled: true, chineseFontFamily: 'MiSans' });
  vm.runInNewContext(snippet, sandbox, { filename: 'font-overlay.js' });

  assert.equal(headNodes.length, 1);
  assert.equal(headNodes[0].id, 'antigravity-hans-font-style');
  assert.ok(headNodes[0].textContent.includes('"MiSans"'));

  sandbox.__antigravityZhPatchCleanup();
  assert.equal(prevCleaned, true);
  assert.equal(headNodes[0].removed, true);
});

test('overlay translates new 44.9.1 UI terms accurately while keeping conversation titles untranslated', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');
  assert.equal(overlaySrc.includes('扫描二维码以此设备上打开 Remote Control'), false);
  assert.equal(overlaySrc.includes('Modify permissions for 文件, terminal'), false);

  const makeNode = (text, opts = {}) => {
    const textNode = { nodeType: 3, nodeValue: text, parentElement: null };
    const el = {
      nodeType: 1,
      tagName: opts.tagName || 'SPAN',
      childNodes: [textNode],
      firstChild: textNode,
      parentElement: null,
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest(sel) {
        if (typeof sel !== 'string') return null;
        if (opts.sidebarTitle && sel.includes('[data-testid="conversation-row-sidebar"]')) return this;
        if (opts.cascadeRow && sel.includes('[data-cascade-id]:not([data-testid="conversation-view"])')) return this;
        if (opts.breadcrumb && sel.includes('[data-testid="breadcrumb-segment"]')) return this;
        if (sel.includes('[class*="antigravity"]')) return this;
        return null;
      },
      matches: () => false,
      _textNode: textNode,
    };
    textNode.parentElement = el;
    return el;
  };

  const uiCases = [
    ['Orchestrator Settings', '指挥模型设置 (Orchestrator)'],
    ['Orchestrator Model', '指挥模型 (Orchestrator)'],
    ['Executor Model', '执行模型 (Executor)'],
    ['Customizations', '扩展与定制 (Customizations)'],
    ['Antigravity Tab Settings', 'Antigravity Tab 自动补全设置'],
    ['Before', '修改前'],
    ['After', '修改后'],
    ['Delete cookies for example.com', '删除 example.com 的 Cookie'],
    ['Default and Auto need the terminal sandbox, which isn\'t available on this host.', '“默认”和“自动”模式需要使用终端沙盒，但当前主机暂不支持。'],
    ['Good to see you, Qua. What\'s next?', '很高兴见到你，Qua。接下来想做什么？'],
    ['Welcome back, Qua. Where should we pick up?', '欢迎回来，Qua。我们从哪里继续？'],
    ['Hey Qua, what should we build today?', '你好，Qua，今天想一起做点什么？'],
    ['Good to see you. What\'s next?', '很高兴见到你。接下来想做什么？'],
    ['Ask anything, @ to mention, / for actions', '想问什么都可以，@ 引用，/ 执行动作'],
    ['Message subagent, @ to mention, / for actions', '向子智能体发消息，@ 引用，/ 执行动作'],
    [
      'Controls whether terminal commands require your approval before running.\n\nNote: A change to this setting will only apply to new messages sent to the agent. In-progress responses will use the previous setting value.',
      '设置智能体执行终端命令前是否需要你手动批准。\n\n注意：修改后只对新发出的消息生效，正在进行的回复仍沿用旧设置。',
    ],
    [
      'Customize your experience across the agent, plugins, and product from the settings and marketplace. We won’t show you ads or let advertisers influence what Antigravity says.',
      '你可以在设置和插件市场中自定义智能体、插件及产品的使用体验。我们不会向你展示广告，也不会让广告商影响 Antigravity 的回复内容。',
    ],
    [
      "Customize your experience across the agent, plugins, and product from the settings and marketplace. We won't show you ads or let advertisers influence what Antigravity says.",
      '你可以在设置和插件市场中自定义智能体、插件及产品的使用体验。我们不会向你展示广告，也不会让广告商影响 Antigravity 的回复内容。',
    ],
    [
      'Antigravity’s agents are powerful and will help you get a lot done better and faster than before, but still make sure to verify the actions taken by the agent.',
      'Antigravity 的智能体功能强大，能帮你更快、更好地完成大量工作，但仍请务必核实智能体执行的操作。',
    ],
    [
      "Antigravity's agents are powerful and will help you get a lot done better and faster than before, but still make sure to verify the actions taken by the agent.",
      'Antigravity 的智能体功能强大，能帮你更快、更好地完成大量工作，但仍请务必核实智能体执行的操作。',
    ],
    [
      'Sign up for newsletters, tips and tricks, and other notifications about Antigravity.',
      '订阅有关 Antigravity 的简报、使用技巧及相关通知。',
    ],
    ['Leaving Soon', '即将下线'],
    [
      'The original Gemini 4 model for advanced workflows. Leaving on Nov 30.',
      '适用于高级工作流的初代 Gemini 4 模型。将于 11 月 30 日下线。',
    ],
    [
      'Use Hydrogen for better quality with lower quota usage. Leaving on Nov 30.',
      '建议改用 Hydrogen，效果更好且额度消耗更低。将于 11 月 30 日下线。',
    ],
    ['Leaving on Dec 15.', '将于 12 月 15 日下线。'],
  ];
  const sidebarTitle = makeNode('Fix auth bug', { sidebarTitle: true });
  const cascadeRowTitle = makeNode('Settings', { cascadeRow: true });
  const breadcrumbTitle = makeNode('Settings', { breadcrumb: true });

  const uiElements = uiCases.map(([orig]) => makeNode(orig));
  const walkList = [];
  for (const el of [...uiElements, sidebarTitle, cascadeRowTitle, breadcrumbTitle]) {
    walkList.push(el, el._textNode);
  }

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'https://127.0.0.1:5513/c/demo', pathname: '/c/demo', protocol: 'https:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  uiCases.forEach(([, expected], idx) => {
    assert.equal(uiElements[idx]._textNode.nodeValue, expected);
  });
  assert.equal(sidebarTitle._textNode.nodeValue, 'Fix auth bug', 'Sidebar conversation title must remain untranslated');
  assert.equal(cascadeRowTitle._textNode.nodeValue, 'Settings', 'Sidebar cascade row title must remain untranslated');
  assert.equal(breadcrumbTitle._textNode.nodeValue, 'Settings', 'Breadcrumb conversation title must remain untranslated');

  sandbox.__antigravityZhPatchCleanup();
});

test('overlay translates onboarding composed sentences with links and split text nodes', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const makeText = (value, parent = null) => ({ nodeType: 3, nodeValue: value, parentElement: parent });
  const makeEl = (tagName, children = []) => {
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest(sel) {
        if (typeof sel === 'string' && sel.includes('[class*="antigravity"]')) return this;
        return null;
      },
      matches: () => false,
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  // Checkbox 1: inline <a> links inside composed sentence alongside bold heading span
  const tosLink = makeEl('A', [makeText('Google Antigravity Terms of Service')]);
  const privacyLink = makeEl('A', [makeText('Google Privacy Policy')]);
  const improveHeading = makeEl('SPAN', [makeText('Help us improve Antigravity.')]);
  const improveContainer = makeEl('DIV', [
    improveHeading,
    makeText(' '),
    makeText('Allow Google to collect and use your Interactions data, subject to the '),
    tosLink,
    makeText(' and '),
    privacyLink,
    makeText('. You can control this from your settings at any point.'),
  ]);

  // Checkbox 2 (2-text-node split)
  const stayTwoNodes = makeEl('SPAN', [
    makeText('Sign up for newsletters, tips and tricks, and other notifications about '),
    makeText('Antigravity.'),
  ]);

  // Checkbox 2 (3-node split with inline span)
  const stayThreeNodes = makeEl('DIV', [
    makeEl('SPAN', [makeText('Stay up to date.')]),
    makeText(' '),
    makeText('Sign up for newsletters, tips and tricks, and other notifications about '),
    makeEl('SPAN', [makeText('Antigravity')]),
    makeText('.'),
  ]);

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(improveContainer);
  collect(stayTwoNodes);
  collect(stayThreeNodes);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'https://127.0.0.1:5513/onboarding', pathname: '/onboarding', protocol: 'https:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  assert.equal(
    improveContainer.textContent,
    '帮助我们改进 Antigravity。允许 Google 收集和使用你的交互数据，并受《Google Antigravity 服务条款》和《Google 隐私权政策》约束。你可以随时在设置中控制此项。'
  );
  assert.equal(
    stayTwoNodes.textContent,
    '订阅有关 Antigravity 的简报、使用技巧及相关通知。'
  );
  assert.equal(
    stayThreeNodes.textContent,
    '随时了解最新动态。订阅有关 Antigravity 的简报、使用技巧及相关通知。'
  );

  sandbox.__antigravityZhPatchCleanup();
});

test('overlay translates New as 新模型 inside model selector while keeping 新建 elsewhere', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const makeText = (value) => ({ nodeType: 3, nodeValue: value, parentElement: null });
  const makeEl = (tagName, opts = {}) => {
    const children = opts.children || [];
    const attrs = opts.attrs || {};
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      closest(sel) {
        if (typeof sel !== 'string') return null;
        for (let cur = this; cur; cur = cur.parentElement) {
          if (cur.matches(sel)) return cur;
        }
        return null;
      },
      matches(sel) {
        if (typeof sel !== 'string') return false;
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((part) => {
          if (part === '[class*="antigravity"]') return !!opts.inAntigravity;
          if (part === '[role="listbox"]') return attrs.role === 'listbox';
          if (part === '[role="option"]') return attrs.role === 'option';
          if (part === 'button') return this.tagName === 'BUTTON';
          return false;
        });
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  const modelNewText = makeText('New');
  const modelBadge = makeEl('SPAN', { children: [modelNewText] });
  const modelOption = makeEl('DIV', {
    attrs: { role: 'option' },
    children: [makeEl('SPAN', { children: [makeText('Gemini 4 Neon')] }), modelBadge],
  });
  const modelTitle = makeEl('DIV', { children: [makeText('Model')] });
  const modelListbox = makeEl('DIV', {
    attrs: { role: 'listbox' },
    inAntigravity: true,
    children: [modelTitle, modelOption],
  });

  const genericNewText = makeText('New');
  const genericNewBtn = makeEl('BUTTON', {
    inAntigravity: true,
    children: [genericNewText],
  });

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(modelListbox);
  collect(genericNewBtn);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'https://127.0.0.1:5513/c/demo', pathname: '/c/demo', protocol: 'https:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  assert.equal(modelNewText.nodeValue, '新模型');
  assert.equal(genericNewText.nodeValue, '新建');

  sandbox.__antigravityZhPatchCleanup();
});

test('overlay translates top-right update buttons, tooltips, and confirmation dialogs without phrase collisions', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const phraseBlock = overlaySrc.match(/const phrases = new Map\(\[([\s\S]*?)\n  \]\);/);
  assert.ok(phraseBlock, 'Expected phrases Map in overlay');
  const addedUpdateKeys = new Set([
    'download update', 'downloading update', 'install update', 'installing update',
    'restart to update', 'restart and update', 'restart & update', 'restart now',
    'update ready', 'update now', 'update anyway', 'update later', 'update', 'updating',
    'checking for updates', 'check for update', 'checking for update',
    'download and install', 'download & install', 'apply update', 'applying update',
    'update failed', 'retry update', 'release notes', 'view release notes', "what's new",
    'up to date',
  ]);
  const keyCounts = new Map();
  for (const m of phraseBlock[1].matchAll(/\[\s*"((?:[^"\\]|\\.)*)"\s*,/g)) {
    const key = JSON.parse(`"${m[1]}"`).toLowerCase();
    if (addedUpdateKeys.has(key)) {
      keyCounts.set(key, (keyCounts.get(key) || 0) + 1);
    }
  }
  for (const key of addedUpdateKeys) {
    assert.equal(keyCounts.get(key), 1, `Expected exactly 1 phrases entry for ${key}`);
  }

  const makeText = (value) => ({ nodeType: 3, nodeValue: value, parentElement: null });
  const makeEl = (tagName, opts = {}) => {
    const children = opts.children || [];
    const attrs = opts.attrs || {};
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      closest(sel) {
        if (typeof sel !== 'string') return null;
        for (let cur = this; cur; cur = cur.parentElement) {
          if (cur.matches(sel)) return cur;
        }
        return null;
      },
      matches(sel) {
        if (typeof sel !== 'string') return false;
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((part) => {
          if (part === '[data-testid="app-update-button"]') return attrs['data-testid'] === 'app-update-button';
          if (part === '[data-testid="manual-update-button"]') return attrs['data-testid'] === 'manual-update-button';
          if (part === '.update-nudge') return (attrs.class || '').split(/\s+/).includes('update-nudge');
          if (part === '[role="dialog"]') return attrs.role === 'dialog';
          return false;
        });
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  const buttonTextSamples = [
    ['Update Available', '有可用更新'],
    ['Download Update', '下载更新'],
    ['Downloading Update', '正在下载更新'],
    ['Downloading Update...', '正在下载更新...'],
    ['Downloading Update (45%)', '正在下载更新 (45%)'],
    ['Install Update', '安装更新'],
    ['Installing Update', '正在安装更新'],
    ['Restart to Update', '重启以更新'],
    ['Updating…', '正在更新…'],
    ['Checking for Updates...', '正在检查更新...'],
    ['Download Update (v2.32.0)', '下载更新 (v2.32.0)'],
  ];

  const appBtnChildren = buttonTextSamples.map(([src]) => makeEl('SPAN', { children: [makeText(src)] }));
  const appUpdateBtn = makeEl('DIV', {
    attrs: { role: 'button', 'data-testid': 'app-update-button', 'aria-label': 'Restart to Update' },
    children: appBtnChildren,
  });

  const manualBtnText = makeText('Updating…');
  const manualUpdateBtn = makeEl('DIV', {
    attrs: { role: 'button', 'data-testid': 'manual-update-button', class: 'update-nudge', 'aria-label': 'Updating…' },
    children: [makeEl('SPAN', { children: [manualBtnText] })],
  });

  const dialogSamples = [
    ['Update Anyway', '仍然更新'],
    ['Update', '更新'],
    ['Updating will restart the server and apply the latest changes.', '更新将重启服务并应用最新更改。'],
    ["You have a conversation in progress. Updating will cancel it and you'll need to manually restart it.", '你当前有 1 个进行中的对话。更新会取消该对话，更新后需要手动重新启动。'],
    ['You have 3 conversations in progress. Updating will interrupt them, and they will automatically resume once the update completes.', '你当前有 3 个进行中的对话。更新会暂时中断这些对话，并在更新完成后自动恢复。'],
    ['Timed out waiting for the updated instance to load.', '等待更新后的实例加载超时。'],
  ];
  const dialogChildren = dialogSamples.map(([src]) => makeEl('P', { children: [makeText(src)] }));
  const updateDialog = makeEl('DIV', {
    attrs: { role: 'dialog' },
    children: dialogChildren,
  });

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(appUpdateBtn);
  collect(manualUpdateBtn);
  collect(updateDialog);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/workbench.html', protocol: 'vscode-file:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  buttonTextSamples.forEach(([, expected], i) => {
    assert.equal(appBtnChildren[i].firstChild.nodeValue, expected);
  });
  assert.equal(appUpdateBtn.getAttribute('aria-label'), '重启以更新');
  assert.equal(manualBtnText.nodeValue, '正在更新…');
  assert.equal(manualUpdateBtn.getAttribute('aria-label'), '正在更新…');
  dialogSamples.forEach(([, expected], i) => {
    assert.equal(dialogChildren[i].firstChild.nodeValue, expected);
  });

  sandbox.__antigravityZhPatchCleanup();
});

test('parseRequestedPort supports --cdp-port args, ignores {CDP_PORT} placeholder, and falls back to env', () => {
  assert.equal(parseRequestedPort(['node', 'index.js', '--daemon', '--cdp-port', '13140'], {}), 13140);
  assert.equal(parseRequestedPort(['node', 'index.js', '--cdp-port=9222'], {}), 9222);
  assert.equal(parseRequestedPort(['node', 'index.js', '--cdp-port', '{CDP_PORT}'], {}), null);
  assert.equal(
    parseRequestedPort(['node', 'index.js', '--cdp-port', '{CDP_PORT}'], { ANTIGRAVITY_HANS_CDP_PORT: '14567' }),
    14567
  );
  assert.throws(() => parseRequestedPort(['node', 'index.js'], { ANTIGRAVITY_HANS_CDP_PORT: 'bad' }), /Invalid ANTIGRAVITY_HANS_CDP_PORT/);
});

test('discoverPort attaches via DevToolsActivePort without PowerShell inspect() and rejects mismatched wsPath', async () => {
  let inspectCalls = 0;
  let activeEntry = { port: 13140, wsPath: '/devtools/browser/abc-123' };

  const controller = new CdpHansController({
    overlaySource: 'window.__antigravityZhPatchInstalled = true;',
    swarmOverlaySource: 'window.__antigravityZhPatchInstalled = true;',
    readActivePort: () => activeEntry,
    inspect: async () => {
      inspectCalls += 1;
      return { port: 14555, mainCount: 1, listening: true };
    },
    json: async (port, pathname) => {
      if (pathname !== '/json/version') return null;
      if (port === 13140) {
        return { webSocketDebuggerUrl: 'ws://127.0.0.1:13140/devtools/browser/abc-123' };
      }
      if (port === 14555) {
        return { webSocketDebuggerUrl: 'ws://127.0.0.1:14555/devtools/browser/fallback-1' };
      }
      return null;
    },
  });

  const attachedPort = await controller.discoverPort();
  assert.equal(attachedPort, 13140);
  assert.equal(inspectCalls, 0, 'Must skip PowerShell inspect() when DevToolsActivePort matches /json/version');

  // Mismatched wsPath (e.g. stale port reused by another process) must fall back to inspect()
  controller.disconnectPort();
  activeEntry = { port: 13140, wsPath: '/devtools/browser/stale-uuid' };
  const fallbackPort = await controller.discoverPort();
  assert.equal(fallbackPort, 14555);
  assert.equal(inspectCalls, 1);
  controller.dispose();
});

test('classifyHansTarget recognizes first-run /onboarding page and embedded /onboarding iframes', () => {
  assert.deepEqual(
    classifyHansTarget({ type: 'page', url: 'https://127.0.0.1:8153/onboarding' }),
    { kind: 'app', persist: true }
  );
  assert.deepEqual(
    classifyHansTarget({ type: 'iframe', url: 'http://127.0.0.1:5513/onboarding' }),
    { kind: 'ide-agent', protocol: 'http:', port: 5513, route: '/onboarding', persist: false }
  );
  assert.deepEqual(
    classifyHansTarget({ type: 'iframe', url: 'https://127.0.0.1:8153/onboarding' }),
    { kind: 'ide-agent', protocol: 'https:', port: 8153, route: '/onboarding', persist: false }
  );
  assert.equal(
    classifyHansTarget({ type: 'iframe', url: 'https://example.com/onboarding' }),
    null
  );
});

test('overlay translates first-run login, auth-code, error/FAQ, license picker, and onboarding screens', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const makeText = (value, parent = null) => ({ nodeType: 3, nodeValue: value, parentElement: parent });
  const makeEl = (tagName, opts = {}) => {
    const children = opts.children || [];
    const attrs = opts.attrs || {};
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      closest(sel) {
        if (typeof sel !== 'string') return null;
        for (let cur = this; cur; cur = cur.parentElement) {
          if (cur.matches(sel)) return cur;
        }
        return null;
      },
      matches(sel) {
        if (typeof sel !== 'string') return false;
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((part) => {
          if (part === '.onboarding-shell') return (attrs.class || '').split(/\s+/).includes('onboarding-shell');
          if (part === '.entrance-auth-panel') return (attrs.class || '').split(/\s+/).includes('entrance-auth-panel');
          if (part === '[data-testid="onboarding-brand-shell"]') return attrs['data-testid'] === 'onboarding-brand-shell';
          return false;
        });
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  const singleSamples = [
    ['Welcome to Antigravity!', '欢迎使用 Antigravity！'],
    ['Continue with Google', '使用 Google 账号继续'],
    ['Use Business Account', '使用商务账号'],
    ['Continue with SSO', '使用 SSO 继续'],
    ['Sign In with SSO', '使用 SSO 登录'],
    ['Trouble signing in? Enter authorization code', '登录遇到问题？输入授权码'],
    ['Submit code', '提交授权码'],
    ['Authorization code was rejected. Paste a fresh code and try again.', '授权码无效，请粘贴新的授权码后重试。'],
    ['Authorization code sign-in is unavailable in this version.', '当前版本暂不支持授权码登录。'],
    ['Copied sign-in link to clipboard', '已将登录链接复制到剪贴板'],
    ['Switched to authorization code sign-in', '已切换为授权码登录'],
    ['We apologize for the inconvenience. Please try again later.', '很抱歉带来不便，请稍后再试。'],
    ['Submit Appeal', '提交申诉'],
    ['Verify', '立即验证'],
    ['Further action is required to use Antigravity', '需要进一步操作才能使用 Antigravity'],
    ['Checking access...', '正在检查访问权限...'],
    ['Use Antigravity through your Gemini subscription.', '通过你的 Gemini 订阅使用 Antigravity。'],
    ['Pay only for the tokens you use, billed through Gemini platform.', '仅按实际使用的 Token 付费，通过 Gemini 平台计费。'],
    ['No license available for this project and location', '此项目与区域没有可用的许可证'],
    ['Confirm Selection', '确认选择'],
    ['Location: Global', '位置：全局'],
    ['Select Antigravity Theme', '选择 Antigravity 主题'],
    ['Light preview', '浅色预览'],
    ['Dark preview', '深色预览'],
    ['Hey there!', '你好！'],
    ['Hey HaoAn!', '你好，HaoAn！'],
    ["You're signing in on devbox. Your sign-in stays on that machine.", '你正在 devbox 上登录。你的登录状态仅保留在该设备上。'],
    ['Privacy Notice', '隐私声明'],
    ['(excluding product analytics data)', '（不含产品分析数据）'],
  ];

  const singleEls = singleSamples.map(([src]) => makeEl('DIV', { children: [makeText(src)] }));

  // Composed / split React nodes from first-run login & onboarding screens
  const ineligibleTitle = makeEl('DIV', {
    children: [makeText('Sorry, this account is ineligible to use '), makeText('Antigravity')],
  });
  const verifyFaq = makeEl('P', {
    children: [
      makeText('Please verify your account, then sign in again to continue. Learn more by visiting our'),
      makeText(' '),
      makeEl('A', { children: [makeText('FAQ')] }),
      makeText('.'),
    ],
  });
  const ineligibleFaq = makeEl('P', {
    children: [
      makeText('Region not supported'),
      makeText('. '),
      makeText('Learn more by visiting our'),
      makeText(' '),
      makeEl('A', { children: [makeText('FAQ')] }),
      makeText('.'),
    ],
  });
  const availableProject = makeEl('SPAN', {
    children: [makeText('Available for '), makeText('my-gcp-proj'), makeText(' project')],
  });
  const capabilitiesHeading = makeEl('H2', {
    children: [makeText('Get Anything Done with '), makeText('Antigravity')],
  });
  const bwgSubtitle = makeEl('P', {
    children: [
      makeText('Plugins are packaged collections of skills and MCPs to help the Agent'),
      makeText(' '),
      makeText('in Antigravity '),
      makeText('work with Google developer products. You can always change your choices in Settings.'),
    ],
  });
  const gcpAnalyticsP = makeEl('P', {
    children: [
      makeText('Antigravity'),
      makeText(' does not collect any of your prompts, content, or model responses but does collect general usage patterns such as feature adoption and active user counts (“product analytics”). Telemetry data will be handled in accordance with the Google Privacy Policy.'),
    ],
  });
  const telemetryOffP = makeEl('P', {
    children: [
      makeText('Telemetry is turned off for your account. '),
      makeText('Antigravity'),
      makeText(' does not collect any of your prompts, content, or model responses but will still collect general usage patterns (e.g., feature adoption, active user counts).'),
    ],
  });
  const welcomeTip = makeEl('P', {
    children: [
      makeEl('SPAN', { children: [makeText('Tip:')] }),
      makeText(' Press'),
      makeText(' '),
      makeEl('KBD', { children: [makeText('⌘⇧A')] }),
      makeText(' '),
      makeText('to switch to the Gemini app. Your agents keep working in the background.'),
    ],
  });
  const wizardDesc = makeEl('P', {
    children: [
      makeText("Antigravity has been redesigned to put agents first with new capabilities. If you'd still like a code editor, you can download it as a separate app named "),
      makeEl('B', { children: [makeText('Antigravity IDE')] }),
      makeText('.'),
    ],
  });

  const shell = makeEl('DIV', {
    attrs: { class: 'onboarding-shell', 'data-testid': 'onboarding-brand-shell' },
    children: [
      ...singleEls,
      ineligibleTitle,
      verifyFaq,
      ineligibleFaq,
      availableProject,
      capabilitiesHeading,
      bwgSubtitle,
      gcpAnalyticsP,
      telemetryOffP,
      welcomeTip,
      wizardDesc,
    ],
  });

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(shell);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/workbench.html', protocol: 'vscode-file:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  singleSamples.forEach(([, expected], i) => {
    assert.equal(singleEls[i].firstChild.nodeValue, expected);
  });
  assert.equal(ineligibleTitle.textContent, '抱歉，此账号无权使用 Antigravity');
  assert.equal(verifyFaq.textContent, '请先验证你的账号，然后重新登录以继续。了解更多，请访问我们的常见问题。');
  assert.equal(ineligibleFaq.textContent, 'Region not supported。了解更多，请访问我们的常见问题。');
  assert.equal(availableProject.textContent, '适用于 my-gcp-proj 项目');
  assert.equal(capabilitiesHeading.textContent, '搞定一切，尽在 Antigravity');
  assert.equal(
    bwgSubtitle.textContent,
    '插件是技能与 MCP 的打包集合，可帮助 Antigravity 中的智能体对接 Google 开发者产品。你随时可以在设置中修改选择。'
  );
  assert.equal(
    gcpAnalyticsP.textContent,
    'Antigravity 不会收集你的任何提示词、内容或模型回复，但会收集常规使用模式（例如功能使用情况和活跃用户数，即“产品分析数据”）。遥测数据将按照《Google 隐私权政策》进行处理。'
  );
  assert.equal(
    telemetryOffP.textContent,
    '你的账号已关闭遥测。 Antigravity 不会收集你的任何提示词、内容或模型回复，但仍会收集常规使用模式（例如功能使用情况、活跃用户数）。'
  );
  assert.equal(welcomeTip.textContent, '提示：按下 ⌘⇧A 即可切换到 Gemini 应用，你的智能体仍会在后台继续工作。');
  assert.equal(
    wizardDesc.textContent,
    'Antigravity 已围绕智能体优先理念重新设计，带来全新能力。如果你仍需要代码编辑器，可以将其作为独立应用 Antigravity IDE 下载安装。'
  );

  sandbox.__antigravityZhPatchCleanup();
});

test('overlay translates split productName paragraphs in post-onboarding-terms-body and restores on English switch', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const makeText = (value) => ({ nodeType: 3, nodeValue: value, parentElement: null });
  const makeEl = (tagName, opts = {}) => {
    const children = opts.children || [];
    const attrs = opts.attrs || {};
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      closest(sel) {
        if (typeof sel !== 'string') return null;
        for (let cur = this; cur; cur = cur.parentElement) {
          if (cur.matches(sel)) return cur;
        }
        return null;
      },
      matches(sel) {
        if (typeof sel !== 'string') return false;
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((part) => {
          if (part === '[data-testid="post-onboarding-terms-body"]') {
            return attrs['data-testid'] === 'post-onboarding-terms-body';
          }
          return false;
        });
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  const optimizedCurly = makeEl('SPAN', {
    children: [
      makeText('Customize your experience across the agent, plugins, and product from the settings and marketplace. We won\u2019t show you ads or let advertisers influence what '),
      makeText('Antigravity'),
      makeText(' says.'),
    ],
  });
  const optimizedStraight = makeEl('SPAN', {
    children: [
      makeText("Customize your experience across the agent, plugins, and product from the settings and marketplace. We won't show you ads or let advertisers influence what "),
      makeText('Antigravity'),
      makeText(' says.'),
    ],
  });
  const controlCurly = makeEl('SPAN', {
    children: [
      makeText('Antigravity'),
      makeText('\u2019s agents are powerful and will help you get a lot done better and faster than before, but still make sure to verify the actions taken by the agent.'),
    ],
  });
  const controlStraight = makeEl('SPAN', {
    children: [
      makeText('Antigravity'),
      makeText("'s agents are powerful and will help you get a lot done better and faster than before, but still make sure to verify the actions taken by the agent."),
    ],
  });

  const modalBody = makeEl('DIV', {
    attrs: { 'data-testid': 'post-onboarding-terms-body' },
    children: [
      makeEl('H2', { children: [makeText('One last thing before getting started\u2026')] }),
      makeEl('SPAN', { children: [makeText('Optimized for you')] }),
      optimizedCurly,
      optimizedStraight,
      makeEl('SPAN', { children: [makeText('You are in control')] }),
      controlCurly,
      controlStraight,
    ],
  });

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(modalBody);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'https://127.0.0.1:13148/c/demo', pathname: '/c/demo', protocol: 'https:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  const expectedOptimized = '你可以在设置和插件市场中自定义智能体、插件及产品的使用体验。我们不会向你展示广告，也不会让广告商影响 Antigravity 的回复内容。';
  const expectedControl = 'Antigravity 的智能体功能强大，能帮你更快、更好地完成大量工作，但仍请务必核实智能体执行的操作。';
  assert.equal(optimizedCurly.textContent, expectedOptimized);
  assert.equal(optimizedStraight.textContent, expectedOptimized);
  assert.equal(controlCurly.textContent, expectedControl);
  assert.equal(controlStraight.textContent, expectedControl);

  sandbox.__antigravityZhSetLang('en');
  assert.equal(
    optimizedCurly.textContent,
    'Customize your experience across the agent, plugins, and product from the settings and marketplace. We won\u2019t show you ads or let advertisers influence what Antigravity says.'
  );
  assert.equal(
    controlCurly.textContent,
    'Antigravity\u2019s agents are powerful and will help you get a lot done better and faster than before, but still make sure to verify the actions taken by the agent.'
  );

  sandbox.__antigravityZhSetLang('zh');
  assert.equal(optimizedCurly.textContent, expectedOptimized);
  assert.equal(controlCurly.textContent, expectedControl);

  sandbox.__antigravityZhPatchCleanup();
});

test('overlay translates model selector plan upgrade footer and locked plan prompts', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const makeText = (value) => ({ nodeType: 3, nodeValue: value, parentElement: null });
  const makeEl = (tagName, opts = {}) => {
    const children = opts.children || [];
    const attrs = opts.attrs || {};
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      closest(sel) {
        if (typeof sel !== 'string') return null;
        for (let cur = this; cur; cur = cur.parentElement) {
          if (cur.matches(sel)) return cur;
        }
        return null;
      },
      matches(sel) {
        if (typeof sel !== 'string') return false;
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((part) => {
          if (part === '[data-testid="model-selector-panel"]') {
            return attrs['data-testid'] === 'model-selector-panel';
          }
          return false;
        });
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  const samples = [
    ['Upgrade to AI Ultra', '升级到 AI Ultra'],
    ['Upgrade to Google AI Ultra', '升级到 Google AI Ultra'],
    ['Upgrade to AI Pro', '升级到 AI Pro'],
    ['Upgrade to Gemini Ultra', '升级到 Gemini Ultra'],
    ['Upgrade for access', '升级以获取权限'],
    ['Not available on your plan', '当前套餐暂不支持'],
    [' (opens in your browser)', ' （将在浏览器中打开）'],
    [', not available, opens in your browser', '，当前不可用，将在浏览器中打开'],
    ['Google AI Pro', 'Google AI Pro'],
    ['Free Tier', '免费版'],
  ];

  const spans = samples.map(([src]) => makeEl('SPAN', { children: [makeText(src)] }));
  const panel = makeEl('DIV', {
    attrs: { 'data-testid': 'model-selector-panel' },
    children: [
      makeEl('DIV', {
        attrs: { 'data-testid': 'model-selector-plan-footer' },
        children: spans,
      }),
    ],
  });

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(panel);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/workbench.html', protocol: 'vscode-file:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  samples.forEach(([, expected], i) => {
    assert.equal(spans[i].firstChild.nodeValue, expected);
  });

  sandbox.__antigravityZhPatchCleanup();
});

test('overlay preserves Release and other prose/file buttons inside agent-response and user messages while localizing response controls', () => {
  const overlaySrc = fs.readFileSync(OVERLAY_PATH, 'utf8');

  const makeText = (value) => ({ nodeType: 3, nodeValue: value, parentElement: null });
  const makeEl = (tagName, opts = {}) => {
    const children = opts.children || [];
    const attrs = opts.attrs || {};
    const el = {
      nodeType: 1,
      tagName: tagName.toUpperCase(),
      childNodes: children,
      get firstChild() { return this.childNodes[0] || null; },
      parentElement: null,
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
      setAttribute: (k, v) => { attrs[k] = String(v); },
      closest(sel) {
        if (typeof sel !== 'string') return null;
        for (let cur = this; cur; cur = cur.parentElement) {
          if (cur.matches(sel)) return cur;
        }
        return null;
      },
      matches(sel) {
        if (typeof sel !== 'string') return false;
        const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
        return parts.some((part) => {
          if (part === 'button') return this.tagName === 'BUTTON';
          if (part === '.select-text') {
            return String(attrs.class || '').split(/\s+/).includes('select-text');
          }
          const attrMatch = part.match(/^\[([a-zA-Z0-9-]+)="([^"]+)"\]$/);
          if (attrMatch) return attrs[attrMatch[1]] === attrMatch[2];
          return false;
        });
      },
      get textContent() {
        return this.childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join('');
      },
    };
    for (const child of children) child.parentElement = el;
    return el;
  };

  const thinkingText = makeText('Thought for 7s');
  const workedText = makeText('Worked for 8s');
  const plannerSpanText = makeText('Release');
  const plannerButtonText = makeText('Release');
  const streamingSpanText = makeText('Release');
  const streamingDefaultText = makeText('Default');
  const streamingButtonText = makeText('Context');
  const userMessageText = makeText('Release');

  const root = makeEl('DIV', {
    children: [
      makeEl('DIV', {
        attrs: { 'data-testid': 'user-input-step' },
        children: [
          makeEl('DIV', {
            attrs: { 'data-testid': 'user-message-content' },
            children: [makeEl('SPAN', { children: [userMessageText] })],
          }),
        ],
      }),
      makeEl('DIV', {
        attrs: { 'data-testid': 'agent-response' },
        children: [
          makeEl('BUTTON', {
            attrs: { 'data-testid': 'thinking-collapsible-trigger' },
            children: [makeEl('SPAN', { children: [thinkingText] })],
          }),
          makeEl('DIV', {
            attrs: { 'data-testid': 'planner-response-text' },
            children: [
              makeEl('P', {
                children: [
                  makeEl('SPAN', { children: [plannerSpanText] }),
                  makeEl('BUTTON', { children: [plannerButtonText] }),
                ],
              }),
            ],
          }),
        ],
      }),
      makeEl('DIV', {
        attrs: { 'data-testid': 'agent-response' },
        children: [
          makeEl('BUTTON', {
            attrs: { 'data-testid': 'worked-for-collapsible' },
            children: [makeEl('SPAN', { children: [workedText] })],
          }),
          makeEl('DIV', {
            attrs: { class: 'px-2 py-1' },
            children: [
              makeEl('DIV', {
                attrs: { class: 'text-base leading-relaxed select-text flex flex-col' },
                children: [
                  makeEl('P', {
                    children: [
                      makeEl('SPAN', { children: [streamingSpanText] }),
                      makeEl('STRONG', { children: [streamingDefaultText] }),
                      makeEl('BUTTON', { children: [streamingButtonText] }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const walkList = [];
  const collect = (node) => {
    walkList.push(node);
    if (node.childNodes) {
      for (const child of node.childNodes) collect(child);
    }
  };
  collect(root);

  const doc = {
    readyState: 'complete',
    documentElement: {
      lang: 'en',
      getAttribute: () => null,
      hasAttribute: () => false,
      setAttribute: () => {},
      closest: () => null,
      matches: () => false,
    },
    body: { appendChild: (n) => n },
    createElement: () => ({ style: { setProperty() {} }, setAttribute() {}, addEventListener() {}, append() {}, remove() {} }),
    createTreeWalker() {
      let idx = -1;
      return {
        nextNode() {
          idx += 1;
          return idx < walkList.length ? walkList[idx] : null;
        },
      };
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const sandbox = {
    document: doc,
    Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
    NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { href: 'https://127.0.0.1:7032/c/demo', pathname: '/c/demo', protocol: 'https:' },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    Map, WeakMap, Set, Array, Object, String, Number, Boolean, RegExp, JSON, Math,
  };
  sandbox.window = sandbox;
  sandbox.top = sandbox;

  vm.runInNewContext(overlaySrc, sandbox, { filename: 'antigravity-hans-overlay.js' });

  assert.equal(thinkingText.nodeValue, '已思考 7 秒');
  assert.equal(workedText.nodeValue, '已工作 8 秒');
  assert.equal(plannerSpanText.nodeValue, 'Release');
  assert.equal(plannerButtonText.nodeValue, 'Release');
  assert.equal(streamingSpanText.nodeValue, 'Release');
  assert.equal(streamingDefaultText.nodeValue, 'Default');
  assert.equal(streamingButtonText.nodeValue, 'Context');
  assert.equal(userMessageText.nodeValue, 'Release');

  sandbox.__antigravityZhPatchCleanup();
});
