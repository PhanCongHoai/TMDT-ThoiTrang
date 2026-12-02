const { EventEmitter } = require('node:events');

const analyticsBus = new EventEmitter();
analyticsBus.setMaxListeners(100);

function emitBehaviorEvent(payload) {
  try {
    analyticsBus.emit('behavior_event', {
      type: 'event',
      timestamp: new Date().toISOString(),
      ...payload
    });
  } catch {
    // Non-blocking telemetry
  }
}

function emitSessionUpdate(payload) {
  try {
    analyticsBus.emit('behavior_event', {
      type: 'session',
      timestamp: new Date().toISOString(),
      ...payload
    });
  } catch {
    // Non-blocking telemetry
  }
}

module.exports = {
  analyticsBus,
  emitBehaviorEvent,
  emitSessionUpdate
};
