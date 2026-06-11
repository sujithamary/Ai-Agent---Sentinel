let _io = null;

/**
 * Initialize the Socket.io manager with the server instance.
 * @param {import('socket.io').Server} io
 */
export function init(io) {
  _io = io;
}

/**
 * Retrieve the Socket.io server instance.
 * @returns {import('socket.io').Server}
 */
export function getIO() {
  if (!_io) {
    throw new Error('Socket.io has not been initialized. Call init(io) first.');
  }
  return _io;
}

/**
 * Emit an event to all clients subscribed to a session room.
 * @param {string} sessionId
 * @param {string} event
 * @param {object} data
 */
export function emitToSession(sessionId, event, data) {
  if (!_io) return;
  _io.to(`session:${sessionId}`).emit(event, data);
}

// ─── Typed event helpers ─────────────────────────────────────────────────────

export function emitAgentStatus(sessionId, message, type = 'info') {
  emitToSession(sessionId, 'agent:status', {
    sessionId,
    message,
    type,
    timestamp: new Date().toISOString(),
  });
}

export function emitAgentProgress(sessionId, step, total, stepName) {
  const percentage = total > 0 ? Math.round((step / total) * 100) : 0;
  emitToSession(sessionId, 'agent:progress', {
    sessionId,
    step,
    total,
    percentage,
    stepName,
  });
}

export function emitTestResult(sessionId, testId, testName, status, duration, screenshot = null, category = null) {
  emitToSession(sessionId, 'test:result', {
    sessionId,
    testId,
    testName,
    status,
    duration,
    screenshot,
    category,
  });
}

export function emitBugDetected(sessionId, bug) {
  emitToSession(sessionId, 'bug:detected', { sessionId, bug });
}

export function emitExecutionComplete(sessionId, summary) {
  emitToSession(sessionId, 'execution:complete', { sessionId, summary });
}

export function emitLogEntry(sessionId, level, message) {
  emitToSession(sessionId, 'log:entry', {
    sessionId,
    level,
    message,
    timestamp: new Date().toISOString(),
  });
}

export function emitFrameworkDetected(sessionId, framework, version, packageManager) {
  emitToSession(sessionId, 'framework:detected', {
    sessionId,
    framework,
    version,
    packageManager,
  });
}

export function emitRoutesDiscovered(sessionId, routes) {
  emitToSession(sessionId, 'routes:discovered', { sessionId, routes });
}
