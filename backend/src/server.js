import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';

import { init as initSocketManager } from './utils/socketManager.js';
import logger from './utils/logger.js';
import uploadRoutes from './routes/uploadRoutes.js';
import sessionRoutes from './routes/sessionRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = parseInt(process.env.PORT || '3001', 10);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || path.join(__dirname, '../sessions'));
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../uploads'));

// ─── Ensure required directories exist ───────────────────────────────────────

await fs.ensureDir(SESSION_DIR);
await fs.ensureDir(UPLOAD_DIR);

// ─── Express setup ────────────────────────────────────────────────────────────

const app = express();
const httpServer = createServer(app);

// ─── Socket.io setup ──────────────────────────────────────────────────────────

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

initSocketManager(io);

io.on('connection', (socket) => {
  logger.info(`Client connected: ${socket.id}`);

  // Allow clients to join session-specific rooms for targeted events
  socket.on('join:session', (sessionId) => {
    if (typeof sessionId === 'string' && sessionId.length > 0) {
      socket.join(`session:${sessionId}`);
      logger.info(`Socket ${socket.id} joined session room: ${sessionId}`);
      socket.emit('joined:session', { sessionId });
    }
  });

  socket.on('leave:session', (sessionId) => {
    socket.leave(`session:${sessionId}`);
    logger.info(`Socket ${socket.id} left session room: ${sessionId}`);
  });

  socket.on('disconnect', (reason) => {
    logger.info(`Client disconnected: ${socket.id} (${reason})`);
  });

  socket.on('error', (err) => {
    logger.error(`Socket error for ${socket.id}: ${err.message}`);
  });
});

// ─── Middleware ───────────────────────────────────────────────────────────────

// Security headers — allow inline resources for the HTML report served statically
app.use(
  helmet({
    contentSecurityPolicy: false, // Disabled to allow HTML reports with inline styles
    crossOriginEmbedderPolicy: false,
  })
);

// CORS
app.use(
  cors({
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// HTTP request logger — skip noisy polling endpoints in dev
app.use(morgan('dev', {
  skip: (req) => {
    if (process.env.NODE_ENV !== 'production') {
      // Suppress repetitive session poll GETs from the frontend
      if (req.method === 'GET' && req.url === '/api/sessions') return true;
    }
    return false;
  },
}));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Static file serving ──────────────────────────────────────────────────────

// Serve screenshots from sessions directory
app.use('/screenshots', express.static(SESSION_DIR, { index: false }));

// Serve HTML reports
app.use('/reports', express.static(SESSION_DIR, { index: false }));

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'sentinel-x-backend',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  });
});

app.use('/api/upload', uploadRoutes);
app.use('/api/sessions', sessionRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Global error handler ─────────────────────────────────────────────────────

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  logger.error(err);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large', maxSizeMB: process.env.MAX_UPLOAD_SIZE_MB || 500 });
  }

  if (err.message?.includes('Invalid file type')) {
    return res.status(400).json({ error: err.message });
  }

  const status = err.status || err.statusCode || 500;
  const message = status < 500 ? err.message : 'Internal server error';
  return res.status(status).json({ error: message, ...(process.env.NODE_ENV !== 'production' && { details: err.message }) });
});

// ─── Graceful shutdown ────────────────────────────────────────────────────────

function gracefulShutdown(signal) {
  logger.info(`Received ${signal}. Shutting down gracefully...`);

  httpServer.close((err) => {
    if (err) {
      logger.error(`Error during server close: ${err.message}`);
      process.exit(1);
    }

    io.close(() => {
      logger.info('Socket.io server closed');
      process.exit(0);
    });
  });

  // Force shutdown after 10 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught exception: ${err.message}`);
  logger.error(err.stack);
  gracefulShutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${reason}`);
});

// ─── Start server ─────────────────────────────────────────────────────────────

httpServer.listen(PORT, () => {
  logger.info(`Sentinel-X backend running on http://localhost:${PORT}`);
  logger.info(`Health check: http://localhost:${PORT}/health`);
  logger.info(`CORS origin: ${CORS_ORIGIN}`);
  logger.info(`Sessions dir: ${SESSION_DIR}`);
});

export { app, io, httpServer };
