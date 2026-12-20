const { EventEmitter } = require('node:events');

const revenueBus = new EventEmitter();
revenueBus.setMaxListeners(100);

function emitRevenueChanged(payload = {}) {
  try {
    revenueBus.emit('revenue_changed', {
      type: 'revenue_changed',
      timestamp: new Date().toISOString(),
      ...payload
    });
  } catch {
    // Realtime notification must never make a committed business transaction fail.
  }
}

module.exports = { revenueBus, emitRevenueChanged };
