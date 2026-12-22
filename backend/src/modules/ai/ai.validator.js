const schema = require('./ai.intent.schema.json');
const fields = schema.properties.entities.properties;
const emptyEntities = () => Object.fromEntries(Object.keys(fields).map(key => [key, null]));
const isId = id => Number.isSafeInteger(id) && id > 0 && id <= 2147483647;

function invalid(path) {
  throw Object.assign(new Error('Dữ liệu tư vấn không hợp lệ tại ' + path), { statusCode: 400 });
}

// Validate the closed subset of JSON Schema used by ai.intent.schema.json. Never coerce input.
function check(value, rule, path) {
  if (rule.enum) {
    if (!rule.enum.includes(value)) invalid(path);
    return;
  }
  const types = [rule.type].flat();
  if (value === null && types.includes('null')) return;
  if (types.includes('integer') || types.includes('number')) {
    if (!Number.isFinite(value) || (types.includes('integer') && !Number.isSafeInteger(value))
      || value < rule.minimum || value > rule.maximum) invalid(path);
  } else if (types.includes('string')) {
    if (typeof value !== 'string' || !value.trim() || value.length > rule.maxLength
      || /[\x00-\x1f;%_<>]/.test(value) || (rule.pattern && !new RegExp(rule.pattern).test(value))) invalid(path);
  } else if (rule.type === 'array') {
    if (!Array.isArray(value) || value.length > rule.maxItems || new Set(value).size !== value.length) invalid(path);
    for (const item of value) check(item, rule.items, path);
  } else if (rule.type === 'object') {
    if (!value || Object.getPrototypeOf(value) !== Object.prototype
      || Object.keys(value).length !== rule.required.length) invalid(path);
    for (const key of rule.required) {
      if (!Object.hasOwn(value, key)) invalid(path + '.' + key);
      check(value[key], rule.properties[key], path + '.' + key);
    }
  } else invalid(path);
}

function validateIntent(plan) {
  check(plan, schema, 'intent');
  const e = plan.entities;
  if (e.minPrice && e.maxPrice && e.minPrice > e.maxPrice) invalid('price');
  if ((plan.intent === 'CLARIFICATION_NEEDED') !== (plan.missingSlots.length > 0)) invalid('missingSlots');
  if (responseMode(plan.intent) !== plan.responseMode) invalid('responseMode');
  return plan;
}

function responseMode(intent) {
  if (intent === 'CLARIFICATION_NEEDED') return 'CLARIFY';
  if (['COUPON_QUERY', 'OUT_OF_DOMAIN'].includes(intent)) return 'REFUSE';
  if (intent === 'GENERAL_CONVERSATION') return 'DIRECT';
  return 'GROUNDED';
}

function makePlan(intent, entities, confidence = 0.96, stateAction = 'KEEP', missingSlots = []) {
  return validateIntent({ intent, confidence, entities, missingSlots, stateAction, responseMode: responseMode(intent) });
}

module.exports = { schema, fields, emptyEntities, validateIntent, makePlan, isId };
