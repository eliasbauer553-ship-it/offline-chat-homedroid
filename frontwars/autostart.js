/* Starts the real OpenFrontIO LAN service as a child of Offline Chat. */
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, 'OpenFrontIO');
const PORTS = { master: '3100', workerBase: '3101' };

function supportsOpenFrontNode(candidate) {
  if (!candidate) return false;
  const probe = spawnSync(candidate, ['-e', 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a===24&&b>=15?0:1)'], { stdio: 'ignore' });
  return probe.status === 0;
}

function findNode() {
  const candidates = [
    process.env.OPENFRONT_NODE_BIN,
    process.execPath,
    '/opt/homebrew/opt/node@24/bin/node',
    '/usr/local/opt/node@24/bin/node',
  ];
  return candidates.find(supportsOpenFrontNode) || null;
}

function forward(label, stream) {
  stream.setEncoding('utf8');
  stream.on('data', chunk => process.stdout.write(`[FrontWars:${label}] ${chunk}`));
}

function start() {
  if (process.env.OPENFRONT_AUTOSTART === '0') return { started: false, reason: 'deaktiviert' };
  const vite = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const server = path.join(ROOT, 'src', 'server', 'Server.ts');
  if (!fs.existsSync(vite) || !fs.existsSync(server)) {
    return { started: false, reason: 'Abhängigkeiten fehlen (frontwars/OpenFrontIO: npm ci --ignore-scripts)' };
  }
  const node = findNode();
  if (!node) return { started: false, reason: 'Node.js 24.15 bis <25 fehlt (OPENFRONT_NODE_BIN setzen)' };
  const env = {
    ...process.env,
    GAME_ENV: 'dev',
    TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
    API_KEY: 'WARNING_DEV_API_KEY_DO_NOT_USE_IN_PRODUCTION',
    ADMIN_BOT_API_KEY: 'WARNING_DEV_ADMIN_BOT_KEY_DO_NOT_USE_IN_PRODUCTION',
    DOMAIN: 'localhost',
    // Vite injects DEV for its local bundle. The authoritative worker must
    // advertise the identical commit or OpenFront correctly rejects a lobby
    // join as a cross-version deployment.
    GIT_COMMIT: 'DEV',
    VITE_HOST: 'lan',
    SKIP_BROWSER_OPEN: 'true',
    OPENFRONT_MASTER_PORT: PORTS.master,
    OPENFRONT_WORKER_PORT_BASE: PORTS.workerBase,
  };
  const options = { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] };
  const client = spawn(node, [vite], options);
  const game = spawn(node, ['--import', 'tsx', server], options);
  forward('client', client.stdout); forward('client', client.stderr);
  forward('server', game.stdout); forward('server', game.stderr);
  for (const child of [client, game]) child.on('error', err => console.error('[FrontWars] Startfehler:', err.message));
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const child of [client, game]) if (!child.killed) child.kill('SIGTERM');
  };
  process.once('exit', stop);
  return { started: true, url: 'http://<Server-IP>:9000', ports: '3100–3102' };
}

module.exports = { start, supportsOpenFrontNode };
