const { TIME_ZONE } = require('../config/env');

function vietnamParts(value = new Date()) {
  return Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(value).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
}

function vietnamDateKey(value = new Date()) {
  const parts = vietnamParts(value);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function vietnamIso(value = new Date()) {
  const parts = vietnamParts(value);
  return `${vietnamDateKey(value)}T${parts.hour}:${parts.minute}:${parts.second}+07:00`;
}

module.exports = { vietnamDateKey, vietnamIso, vietnamParts };
