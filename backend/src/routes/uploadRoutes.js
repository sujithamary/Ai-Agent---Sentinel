import express from 'express';
import path from 'path';
import fs from 'fs-extra';
import AdmZip from 'adm-zip';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import upload from '../middleware/upload.js';
import { emitAgentStatus } from '../utils/socketManager.js';
import logger from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

const SESSION_DIR = path.resolve(process.env.SESSION_DIR || path.join(__dirname, '../../sessions'));

function createSessionData(overrides = {}) {
  return {
    id: uuidv4(),
    projectName: 'Unknown Project',
    framework: null,
    packageManager: null,
    port: null,
    routes: [],
    status: 'uploading',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    summary: null,
    bugs: [],
    screenshots: [],
    ...overrides,
  };
}

/**
 * POST /api/upload
 * Accepts a .zip file, extracts it into a new session directory, and records session metadata.
 */
// Wrap multer so its errors return clean JSON 400s instead of 500s
function multerMiddleware(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: err.message || 'File upload error' });
  });
}

router.post('/', multerMiddleware, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded. Provide a .zip archive in the "file" field.' });
  }

  const sessionId = uuidv4();
  const projectName = req.body.projectName || path.basename(req.file.originalname, '.zip');
  const sessionPath = path.join(SESSION_DIR, sessionId);
  const projectDir = path.join(sessionPath, 'project');
  const screenshotsDir = path.join(sessionPath, 'screenshots');

  try {
    // Create session directory structure
    await fs.ensureDir(sessionPath);
    await fs.ensureDir(projectDir);
    await fs.ensureDir(screenshotsDir);

    // Extract zip
    logger.info(`Extracting zip to ${projectDir}`, sessionId);
    const zip = new AdmZip(req.file.path);
    zip.extractAllTo(projectDir, true);

    // Remove the temporary upload file
    await fs.remove(req.file.path);

    // Flatten if zip contained a single root folder
    const entries = await fs.readdir(projectDir);
    if (entries.length === 1) {
      const singleEntry = path.join(projectDir, entries[0]);
      const stat = await fs.stat(singleEntry);
      if (stat.isDirectory()) {
        const innerEntries = await fs.readdir(singleEntry);
        for (const entry of innerEntries) {
          await fs.move(path.join(singleEntry, entry), path.join(projectDir, entry), { overwrite: true });
        }
        await fs.remove(singleEntry);
        logger.info('Flattened single root folder from zip', sessionId);
      }
    }

    const uploadedAt = new Date().toISOString();

    const session = createSessionData({
      id: sessionId,
      projectName,
      status: 'analyzing',
      createdAt: uploadedAt,
      updatedAt: uploadedAt,
    });

    // Persist session metadata
    await fs.writeJson(path.join(sessionPath, 'session.json'), session, { spaces: 2 });

    // Notify connected clients
    emitAgentStatus(sessionId, `Project "${projectName}" uploaded and extracted successfully`, 'success');

    logger.info(`Session created: ${sessionId} for project "${projectName}"`);

    return res.status(201).json({ sessionId, projectName, uploadedAt });
  } catch (err) {
    logger.error(err);

    // Clean up partial session directory
    await fs.remove(sessionPath).catch(() => {});

    if (err.message?.includes('Invalid file')) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: 'Failed to process uploaded file', details: err.message });
  }
});

export default router;
