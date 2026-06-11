import { spawn } from 'child_process';
import http from 'http';
import path from 'path';
import fs from 'fs-extra';
import logger from '../utils/logger.js';
import { emitAgentStatus } from '../utils/socketManager.js';

const DEFAULT_STARTUP_TIMEOUT_MS = 120_000; // 2 minutes
const POLL_INTERVAL_MS = 1500;

let _appProcess = null;
let _sessionId = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function emitLog(level, message) {
  // logger already emits log:entry socket event when _sessionId is set
  logger[level](message, _sessionId);
}

function parseCommand(command) {
  const parts = command.trim().split(/\s+/);
  return { cmd: parts[0], args: parts.slice(1) };
}

// ─── Install Dependencies ─────────────────────────────────────────────────────

/**
 * Run package manager install in the project directory.
 * Streams output as log:entry socket events.
 */
export async function installDependencies(projectDir, packageManager = 'npm', sessionId = null) {
  _sessionId = sessionId;

  // Skip install if node_modules already exists (e.g. retry after failure at a later step)
  const nodeModulesPath = path.join(projectDir, 'node_modules');
  if (await fs.pathExists(nodeModulesPath)) {
    emitLog('info', 'node_modules already present — skipping install');
    emitAgentStatus(sessionId, 'Dependencies already installed', 'success');
    return { success: true, skipped: true };
  }

  // Also check if package.json exists — if not, skip install entirely
  const pkgJsonPath = path.join(projectDir, 'package.json');
  if (!(await fs.pathExists(pkgJsonPath))) {
    emitLog('warn', 'No package.json found — skipping dependency install');
    emitAgentStatus(sessionId, 'No package.json found — skipping install', 'action');
    return { success: true, skipped: true };
  }

  const commands = {
    npm: { cmd: 'npm', args: ['install', '--prefer-offline', '--no-audit', '--legacy-peer-deps'] },
    yarn: { cmd: 'yarn', args: ['install', '--ignore-engines'] },
    pnpm: { cmd: 'pnpm', args: ['install', '--no-frozen-lockfile'] },
    bun: { cmd: 'bun', args: ['install'] },
  };

  const { cmd, args } = commands[packageManager] || commands.npm;

  emitLog('info', `Installing dependencies with ${packageManager}... (this may take several minutes)`);
  emitAgentStatus(sessionId, `Running ${packageManager} install...`, 'action');

  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, {
      cwd: projectDir,
      shell: true,
      env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
    });

    let stderr = '';

    proc.stdout.on('data', (data) => {
      const lines = data.toString().split('\n').filter((l) => l.trim());
      for (const line of lines) {
        emitLog('info', line);
      }
    });

    proc.stderr.on('data', (data) => {
      const msg = data.toString();
      stderr += msg;
      // Only log non-warning lines as errors
      const lines = msg.split('\n').filter((l) => l.trim());
      for (const line of lines) {
        if (line.toLowerCase().includes('warn')) {
          emitLog('warn', line);
        } else {
          emitLog('info', line);
        }
      }
    });

    proc.on('close', (code) => {
      if (code === 0) {
        emitLog('info', 'Dependencies installed successfully');
        emitAgentStatus(sessionId, 'Dependencies installed', 'success');
        resolve({ success: true });
      } else {
        const errMsg = `Dependency installation failed with exit code ${code}`;
        emitLog('error', errMsg);
        reject(new Error(`${errMsg}\n${stderr.slice(-2000)}`));
      }
    });

    proc.on('error', (err) => {
      emitLog('error', `Failed to spawn ${cmd}: ${err.message}`);
      reject(err);
    });
  });
}

// ─── Start Application ────────────────────────────────────────────────────────

/**
 * Spawn the application process and monitor its stdout/stderr.
 * Resolves when the process starts (before app is ready — use waitForAppReady).
 */
export async function startApplication(projectDir, startCommand, port, sessionId = null) {
  _sessionId = sessionId;

  if (_appProcess) {
    emitLog('warn', 'Previous application process still running, stopping it first...');
    await stopApplication();
  }

  const { cmd, args } = parseCommand(startCommand);
  emitLog('info', `Starting application: ${startCommand} in ${projectDir}`);
  emitAgentStatus(sessionId, `Launching application on port ${port}...`, 'action');

  return new Promise((resolve, reject) => {
    _appProcess = spawn(cmd, args, {
      cwd: projectDir,
      shell: true,
      env: {
        ...process.env,
        PORT: String(port),
        BROWSER: 'none',       // Prevent auto-open
        FORCE_COLOR: '0',
        CI: '1',
      },
    });

    let resolved = false;

    const resolveOnce = () => {
      if (!resolved) {
        resolved = true;
        resolve({ pid: _appProcess.pid, port });
      }
    };

    _appProcess.stdout.on('data', (data) => {
      const lines = data.toString().split('\n').filter((l) => l.trim());
      for (const line of lines) {
        emitLog('info', `[APP] ${line}`);
        // Many frameworks output "ready" or "localhost" signals
        if (
          /ready|listening|started|local.*http|server.*running/i.test(line)
        ) {
          resolveOnce();
        }
      }
    });

    _appProcess.stderr.on('data', (data) => {
      const lines = data.toString().split('\n').filter((l) => l.trim());
      for (const line of lines) {
        emitLog('warn', `[APP ERR] ${line}`);
      }
    });

    _appProcess.on('error', (err) => {
      emitLog('error', `App process error: ${err.message}`);
      if (!resolved) reject(err);
    });

    _appProcess.on('close', (code) => {
      emitLog('info', `App process exited with code ${code}`);
      _appProcess = null;
    });

    // Safety: resolve after 5 seconds even without "ready" message
    setTimeout(resolveOnce, 5000);
  });
}

// ─── Wait for App Ready ───────────────────────────────────────────────────────

/**
 * Poll the given port until we get an HTTP response (or timeout).
 */
export async function waitForAppReady(port, timeoutMs = DEFAULT_STARTUP_TIMEOUT_MS, sessionId = null) {
  _sessionId = sessionId || _sessionId;
  const url = `http://localhost:${port}`;
  const deadline = Date.now() + timeoutMs;
  let attempts = 0;

  emitLog('info', `Waiting for application to be ready at ${url}...`);

  let lastProgressLog = Date.now();

  while (Date.now() < deadline) {
    attempts++;
    try {
      await httpGet(url);
      emitLog('info', `Application ready after ${attempts} attempts`);
      emitAgentStatus(sessionId, `Application running on port ${port}`, 'success');
      return true;
    } catch {
      // Log a heartbeat every 15 seconds so the user knows we're still waiting
      if (Date.now() - lastProgressLog >= 15_000) {
        const elapsed = Math.round((Date.now() - (deadline - timeoutMs)) / 1000);
        emitLog('info', `Still waiting for app to start... (${elapsed}s elapsed)`);
        emitAgentStatus(sessionId, `Waiting for app on port ${port}... (${elapsed}s)`, 'thinking');
        lastProgressLog = Date.now();
      }
      await sleep(POLL_INTERVAL_MS);
    }
  }

  const errMsg = `Application did not become ready on port ${port} within ${timeoutMs / 1000}s`;
  emitLog('error', errMsg);
  throw new Error(errMsg);
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: 3000 }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('timeout'));
    });
  });
}

// ─── Stop Application ─────────────────────────────────────────────────────────

/**
 * Kill the running application process.
 */
export async function stopApplication(sessionId = null) {
  _sessionId = sessionId || _sessionId;
  if (!_appProcess) return;

  emitLog('info', 'Stopping application...');

  return new Promise((resolve) => {
    _appProcess.once('close', () => {
      _appProcess = null;
      emitLog('info', 'Application stopped');
      resolve();
    });

    _appProcess.kill('SIGTERM');

    // Force kill after 5 seconds
    setTimeout(() => {
      if (_appProcess) {
        _appProcess.kill('SIGKILL');
        _appProcess = null;
        resolve();
      }
    }, 5000);
  });
}

/**
 * Run an arbitrary shell command in a project directory.
 * Returns { stdout, stderr, exitCode }
 */
export async function runCommand(command, cwd, sessionId = null, timeoutMs = 60_000) {
  _sessionId = sessionId || _sessionId;
  const { cmd, args } = parseCommand(command);

  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';

    const proc = spawn(cmd, args, { cwd, shell: true, env: { ...process.env } });

    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error(`Command "${command}" timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });

    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code });
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
