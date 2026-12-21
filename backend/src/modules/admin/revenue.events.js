const { EventEmitter } = require('node:events');
const { vietnamIso } = require('../../utils/time');

const revenueBus = new EventEmitter();
revenueBus.setMaxListeners(100);

function emitRevenueChanged(payload = {}) {
  try {
    revenueBus.emit('revenue_changed', {
      type: 'revenue_changed',
      timestamp: vietnamIso(),
      ...payload
    });
  } catch {
    // Realtime notification must never make a committed business transaction fail.
  }
}

module.exports = { revenueBus, emitRevenueChanged };
