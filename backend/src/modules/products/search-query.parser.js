const STOP_WORDS = new Set([
  'mau', 'sac', 'san', 'pham', 'tim', 'kiem', 'cho', 'toi', 'can', 'co', 'phuc',
  'mot', 'cai', 'chiec', 'loai', 'giup', 'xin', 'hay', 'va', 'voi', 'theo',
  'size', 'co', 'kich', 'thuoc'
]);

const COLOR_ALIASES = [
  { value: 'xanh navy', aliases: ['xanh navy', 'navy', 'midnight navy'] },
  { value: 'trắng ngà', aliases: ['trang nga', 'ivory', 'ivory white'] },
  { value: 'xanh lục bảo', aliases: ['xanh luc bao', 'emerald', 'emerald green'] },
  { value: 'đỏ rượu', aliases: ['do ruou', 'burgundy', 'wine'] },
  { value: 'đen', aliases: ['đen', 'den', 'black', 'noir', 'jet black'] },
  { value: 'trắng', aliases: ['trắng', 'trang', 'white', 'milky white'] },
  { value: 'đỏ', aliases: ['đỏ', 'do', 'red', 'scarlet'] },
  { value: 'xanh', aliases: ['xanh', 'blue', 'green'] },
  { value: 'nâu', aliases: ['nâu', 'nau', 'brown', 'camel', 'cognac'] },
  { value: 'xám', aliases: ['xám', 'xam', 'grey', 'gray', 'charcoal'] },
  { value: 'vàng', aliases: ['vàng', 'vang', 'gold', 'champagne'] },
  { value: 'hồng', aliases: ['hồng', 'hong', 'pink', 'rose'] }
].sort((a, b) => Math.max(...b.aliases.map(alias => alias.length)) - Math.max(...a.aliases.map(alias => alias.length)));

function normalizeToken(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase();
}

function tokenize(value) {
  return String(value || '').match(/[\p{L}\p{N}]+/gu) || [];
}

function findSequence(tokens, aliases, used) {
  const normalizedAliases = aliases
    .map(alias => tokenize(alias).map(normalizeToken))
    .sort((a, b) => b.length - a.length);
  for (const alias of normalizedAliases) {
    if (!alias.length) continue;
    for (let index = 0; index <= tokens.length - alias.length; index += 1) {
      const available = alias.every((token, offset) => !used.has(index + offset) && tokens[index + offset] === token);
      if (available) return { index, length: alias.length };
    }
  }
  return null;
}

function parseSearchQuery(raw) {
  const text = String(raw || '').trim().slice(0, 120);
  const originalTokens = tokenize(text);
  const normalizedTokens = originalTokens.map(normalizeToken);
  const used = new Set();
  let color = null;

  for (const candidate of COLOR_ALIASES) {
    const match = findSequence(normalizedTokens, candidate.aliases, used);
    if (match) {
      // "trang phục" means outfit, not the white color.
      if (candidate.value === 'trắng'
        && match.length === 1
        && normalizedTokens[match.index] === 'trang'
        && normalizedTokens[match.index + 1] === 'phuc') {
        used.add(match.index);
        const nextMatch = findSequence(normalizedTokens, candidate.aliases, used);
        if (!nextMatch) continue;
        for (let offset = 0; offset < nextMatch.length; offset += 1) used.add(nextMatch.index + offset);
        color = candidate.value;
        break;
      }
      color = candidate.value;
      for (let offset = 0; offset < match.length; offset += 1) used.add(match.index + offset);
      break;
    }
  }

  let size = null;
  const sizePattern = /^(xs|s|m|l|xl|xxl|xxxl|freesize|onesize|\d{2})$/;
  for (let index = 0; index < normalizedTokens.length - 1; index += 1) {
    if (['size', 'co', 'kich', 'thuoc'].includes(normalizedTokens[index])
      && sizePattern.test(normalizedTokens[index + 1])) {
      size = originalTokens[index + 1];
      used.add(index);
      used.add(index + 1);
      break;
    }
  }

  const terms = originalTokens
    .filter((token, index) => !used.has(index) && !STOP_WORDS.has(normalizeToken(token)))
    .slice(0, 8);

  return { raw: text, terms, color, size };
}

module.exports = { parseSearchQuery };
