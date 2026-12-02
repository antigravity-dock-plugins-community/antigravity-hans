const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const STATE_FILE = process.env.ANTIGRAVITY_HANS_STATE_FILE || path.join(os.tmpdir(), 'antigravity-hans-service.json');

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeState(port, token, version) {
  const payload = {
    pid: process.pid,
    port,
    token,
    version,
    startedAt: new Date().toISOString(),
  };
  const tmpFile = `${STATE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, STATE_FILE);
}

function removeState(token) {
  try {
    const current = readState();
    if (!current || (token && current.token !== token && current.pid !== process.pid)) return;
    fs.unlinkSync(STATE_FILE);
  } catch {}
}

function stopService(defaultPort) {
  return new Promise((resolve) => {
    const state = readState();
    const port = state?.port || defaultPort;
    const headers = state?.token ? { Authorization: `Bearer ${state.token}` } : {};
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: '/api/shutdown',
        method: 'POST',
        headers,
        timeout: 2000,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

module.exports = {
  STATE_FILE,
  readState,
  writeState,
  removeState,
  stopService,
};
