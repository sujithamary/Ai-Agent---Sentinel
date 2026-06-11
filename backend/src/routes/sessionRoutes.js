import express from 'express';
import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';
import logger from '../utils/logger.js';
import { emitAgentStatus, emitAgentProgress, emitLogEntry } from '../utils/socketManager.js';
import { runPipeline } from '../services/pipeline.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

const SESSION_DIR = path.resolve(process.env.SESSION_DIR || path.join(__dirname, '../../sessions'));

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function loadSession(sessionId) {
  const sessionFile = path.join(SESSION_DIR, sessionId, 'session.json');
  if (!(await fs.pathExists(sessionFile))) return null;
  return fs.readJson(sessionFile);
}

async function saveSession(session) {
  const sessionFile = path.join(SESSION_DIR, session.id, 'session.json');
  session.updatedAt = new Date().toISOString();
  await fs.writeJson(sessionFile, session, { spaces: 2 });
  return session;
}

// ─── GET /api/sessions ────────────────────────────────────────────────────────

router.get('/', async (_req, res) => {
  try {
    if (!(await fs.pathExists(SESSION_DIR))) {
      return res.json([]);
    }

    const entries = await fs.readdir(SESSION_DIR);
    const sessions = [];

    for (const entry of entries) {
      const sessionFile = path.join(SESSION_DIR, entry, 'session.json');
      if (await fs.pathExists(sessionFile)) {
        try {
          const session = await fs.readJson(sessionFile);
          sessions.push(session);
        } catch {
          // Skip corrupt session files
        }
      }
    }

    // Sort by createdAt descending
    sessions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.json(sessions);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to list sessions', details: err.message });
  }
});

// ─── GET /api/sessions/:id ────────────────────────────────────────────────────

router.get('/:id', async (req, res) => {
  try {
    const session = await loadSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    return res.json(session);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to load session', details: err.message });
  }
});

// ─── POST /api/sessions/:id/start ────────────────────────────────────────────

// Track in-progress pipelines to prevent concurrent runs on the same session
const activePipelines = new Set();

router.post('/:id/start', async (req, res) => {
  try {
    const session = await loadSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    // Guard: already running
    if (activePipelines.has(session.id)) {
      return res.status(409).json({ error: 'Pipeline is already running for this session.' });
    }

    // Only block 'completed' sessions from restarting
    // All other statuses (analyzing, failed, running/launching/testing with no active pipeline = orphaned)
    // are allowed to start/restart the pipeline
    if (session.status === 'completed') {
      return res.status(409).json({
        error: `Cannot restart a completed session. Upload the project again to create a new session.`,
      });
    }

    // Acknowledge immediately
    res.json({ message: 'Pipeline started', sessionId: session.id });

    // Fire handshake events so the frontend knows the pipeline was received.
    // Using statically-imported helpers — no dynamic import needed.
    emitLogEntry(session.id, 'info', '▶ Pipeline received — starting Sentinel-X AI engine...');
    emitAgentStatus(session.id, 'Pipeline received by server. Starting...', 'action');

    // Short delay so the handshake events reach the client before heavy work starts
    await new Promise((r) => setTimeout(r, 300));

    // Fire and forget — pipeline streams all progress over WebSocket
    activePipelines.add(session.id);
    runPipeline(session)
      .catch((err) => {
        logger.error(`Pipeline crashed for session ${session.id}: ${err.message}`, session.id);
        emitAgentStatus(session.id, `Pipeline crashed: ${err.message}`, 'error');
        emitLogEntry(session.id, 'error', `✗ Pipeline crashed: ${err.message}`);
      })
      .finally(() => {
        activePipelines.delete(session.id);
      });
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to start pipeline', details: err.message });
  }
});

// ─── GET /api/sessions/:id/bugs ───────────────────────────────────────────────

router.get('/:id/bugs', async (req, res) => {
  try {
    const session = await loadSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    return res.json(session.bugs || []);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to load bugs', details: err.message });
  }
});

// ─── GET /api/sessions/:id/screenshots ───────────────────────────────────────

router.get('/:id/screenshots', async (req, res) => {
  try {
    const session = await loadSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    return res.json(session.screenshots || []);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to load screenshots', details: err.message });
  }
});

// ─── GET /api/sessions/:id/report ────────────────────────────────────────────

router.get('/:id/report', async (req, res) => {
  try {
    const session = await loadSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });

    const reportPath = path.join(SESSION_DIR, req.params.id, 'report.json');
    if (!(await fs.pathExists(reportPath))) {
      return res.status(404).json({ error: 'Report not yet generated. Run the pipeline first.' });
    }

    const report = await fs.readJson(reportPath);
    return res.json(report);
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to load report', details: err.message });
  }
});

// ─── DELETE /api/sessions/:id ────────────────────────────────────────────────

router.delete('/:id', async (req, res) => {
  try {
    const sessionPath = path.join(SESSION_DIR, req.params.id);
    if (!(await fs.pathExists(sessionPath))) {
      return res.status(404).json({ error: 'Session not found' });
    }

    await fs.remove(sessionPath);
    logger.info(`Session deleted: ${req.params.id}`);
    return res.json({ message: 'Session deleted successfully', sessionId: req.params.id });
  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: 'Failed to delete session', details: err.message });
  }
});

export { loadSession, saveSession };
export default router;
