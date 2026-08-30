#!/usr/bin/env node
/**
 * Starts the inspector's own server and opens it in a browser.
 *
 * The UI cannot talk to an update server on its own (CORS blocks the protocol
 * headers, hides the response headers and opaques redirects), so the package
 * ships the Next standalone build rather than static files.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const serverEntry = path.join(root, 'dist', 'server.js');

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

const HELP = `
  expo-updates-inspector ${version}

  Fetches the manifest and assets served by an expo-updates server, so you can
  troubleshoot your OTA updates.

  Usage
    npx expo-updates-inspector [options]

  Options
    -p, --port <number>     Port to listen on (default 4321, next free port if taken)
        --host <host>       Interface to bind (default 127.0.0.1)
        --allowed-hosts <a,b>  Only let the proxy reach these hostnames
        --no-private-hosts  Refuse loopback and private addresses
        --no-open           Do not open a browser
    -v, --version           Print the version
    -h, --help              Print this help

  The proxy reaches private addresses by default, since inspecting a dev server
  on your own machine is the point of running it locally.
`;

function parseArgs(argv) {
  const options = { port: 4321, host: '127.0.0.1', open: true, privateHosts: true, allowedHosts: '' };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        process.stdout.write(`${HELP}\n`);
        process.exit(0);
        break;
      case '-v':
      case '--version':
        process.stdout.write(`${version}\n`);
        process.exit(0);
        break;
      case '-p':
      case '--port':
        options.port = Number.parseInt(argv[++i], 10);
        break;
      case '--host':
        options.host = argv[++i];
        break;
      case '--allowed-hosts':
        options.allowedHosts = argv[++i] ?? '';
        break;
      case '--no-private-hosts':
        options.privateHosts = false;
        break;
      case '--no-open':
        options.open = false;
        break;
      default:
        process.stderr.write(`Unknown option "${arg}". Try --help.\n`);
        process.exit(1);
    }
  }

  if (!Number.isInteger(options.port) || options.port < 1 || options.port > 65535) {
    process.stderr.write('--port must be a number between 1 and 65535.\n');
    process.exit(1);
  }

  return options;
}

function isPortFree(port, host) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.once('listening', () => probe.close(() => resolve(true)));
    probe.listen(port, host);
  });
}

/** The first free port at or after `start`, so a second instance still runs. */
async function findPort(start, host) {
  for (let port = start; port < start + 20; port++) {
    if (await isPortFree(port, host)) {
      return port;
    }
  }
  throw new Error(`No free port between ${start} and ${start + 19}.`);
}

function openBrowser(url) {
  const command =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  const child = spawn(command, [url], {
    stdio: 'ignore',
    detached: true,
    shell: process.platform === 'win32',
  });
  child.on('error', () => {
    // No browser to open is not a reason to fail; the URL is already printed.
  });
  child.unref();
}

async function waitUntilServing(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(2000) });
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
  return false;
}

const options = parseArgs(process.argv.slice(2));
const port = await findPort(options.port, options.host);
const url = `http://${options.host === '0.0.0.0' ? 'localhost' : options.host}:${port}`;

// The standalone server reads these at import time.
process.env.PORT = String(port);
process.env.HOSTNAME = options.host;
process.env.NODE_ENV = 'production';
if (options.privateHosts) {
  process.env.ALLOW_PRIVATE_HOSTS ??= 'true';
}
if (options.allowedHosts) {
  process.env.ALLOWED_UPDATE_HOSTS = options.allowedHosts;
}

process.stdout.write(`\n  Expo Updates Inspector ${version}\n  ${url}\n\n`);

if (port !== options.port) {
  process.stdout.write(`  Port ${options.port} was taken, using ${port}.\n\n`);
}

if (options.open) {
  void waitUntilServing(url).then((ready) => {
    if (ready) {
      openBrowser(url);
    }
  });
}

const require = createRequire(import.meta.url);
require(serverEntry);
