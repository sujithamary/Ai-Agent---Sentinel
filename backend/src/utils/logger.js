import { getIO } from './socketManager.js';

const LOG_LEVELS = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const COLORS = {
  debug: '\x1b[36m', // cyan
  info: '\x1b[32m',  // green
  warn: '\x1b[33m',  // yellow
  error: '\x1b[31m', // red
  reset: '\x1b[0m',
};

function formatMessage(level, message, meta = {}) {
  const timestamp = new Date().toISOString();
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}`;
}

function log(level, message, sessionId = null, meta = {}) {
  const timestamp = new Date().toISOString();
  const formatted = formatMessage(level, message, meta);
  const color = COLORS[level] || COLORS.reset;
  console.log(`${color}${formatted}${COLORS.reset}`);

  // Emit socket event if sessionId is provided
  if (sessionId) {
    try {
      const io = getIO();
      if (io) {
        io.to(`session:${sessionId}`).emit('log:entry', {
          sessionId,
          level,
          message,
          timestamp,
          meta,
        });
      }
    } catch {
      // Socket not initialized yet — ignore
    }
  }
}

const logger = {
  debug: (message, sessionId = null, meta = {}) => log('debug', message, sessionId, meta),
  info: (message, sessionId = null, meta = {}) => log('info', message, sessionId, meta),
  warn: (message, sessionId = null, meta = {}) => log('warn', message, sessionId, meta),
  error: (message, sessionId = null, meta = {}) => {
    if (message instanceof Error) {
      log('error', message.message, sessionId, { stack: message.stack, ...meta });
    } else {
      log('error', message, sessionId, meta);
    }
  },
};

export default logger;
