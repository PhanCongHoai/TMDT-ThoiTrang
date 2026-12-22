const { isId, makePlan, validateIntent, emptyEntities, schema, fields } = require('./ai.validator');

// Only references, filters and unfinished slots are retained. Never cache prices or stock.
const cache = new Map();
const key = session => String(session.user_id || 'guest') + ':' + session.id;
const initial = () => ({ ids: [], selectedId: null, filters: {}, measurements: {}, pending: null });

async function loadState(session, repository) {
  const cached = cache.get(key(session));
  if (cached && cached.expires > Date.now()) return cached.state;
  const saved = await repository.getConversationState(session.id, session.user_id);
  if (!saved || !Array.isArray(saved.ids) || !saved.ids.every(isId)
      || (saved.selectedId !== null && !isId(saved.selectedId))) return initial();
  try {
    makePlan('SEARCH_PRODUCT', { ...emptyEntities(), ...saved.filters, ...saved.measurements });
    if (saved.pending) {
      if (!schema.properties.intent.enum.includes(saved.pending.goal)) return initial();
      validateIntent(saved.pending.plan);
    }
    return saved;
  } catch { return initial(); }
}

function remember(session, state) {
  cache.delete(key(session));
  if (cache.size >= 1000) cache.delete(cache.keys().next().value);
  cache.set(key(session), { state, expires: Date.now() + 30 * 60 * 1000 });
}

function resolveTurn(draft, previous = initial(), message = '') {
  validateIntent(draft);
  const old = previous.pending;
  const e = { ...draft.entities };
  let { intent, confidence, stateAction } = draft;
  const ask = (slot, goal = intent) => ({
    plan: makePlan('CLARIFICATION_NEEDED', e, confidence, 'KEEP', [slot]), goal
  });
  const pendingSlot = old?.plan.missingSlots[0];
  if (confidence >= 0.60 && ['heightCm','weightKg'].includes(pendingSlot) && /^\d{2,3}$/.test(message)) {
    const value = Number(message);
    if (value < fields[pendingSlot].minimum || value > fields[pendingSlot].maximum) return ask(pendingSlot, 'SIZE_CONSULTATION');
    e[pendingSlot] = value;
    intent = 'SIZE_CONSULTATION';
    stateAction = 'MERGE';
  }
  if (confidence < 0.60 || intent === 'CLARIFICATION_NEEDED') return ask(draft.missingSlots[0] || 'intent');
  if (intent === 'PHOTO_STYLING') {
    if (e.attribute === 'PHOTO_EXACT') return ask('product', 'GET_PRODUCT_DETAILS');
    if ((!e.category && e.attribute !== 'PHOTO_COLOR') || (e.attribute === 'PHOTO_COLOR' && !e.color)) return ask('image');
  }
  if (['COUPON_QUERY','OUT_OF_DOMAIN','GENERAL_CONVERSATION','POLICY_QUERY','ORDER_TRACKING'].includes(intent)) {
    return confidence < 0.85 ? ask('intent') : { plan: draft };
  }
  const byPosition = n => previous.ids[n - 1] || null;
  const answeredProduct = e.position || e.productId || e.productName || e.category;
  if (['product', 'compareProduct'].includes(pendingSlot) && answeredProduct
      && ['SEARCH_PRODUCT','GET_PRODUCT_DETAILS'].includes(intent) && !/^(?:tìm|gợi ý|tôi muốn tìm)/iu.test(message)) {
    const supplied = { ...e };
    Object.assign(e, old.plan.entities);
    intent = old.goal;
    const second = pendingSlot === 'compareProduct';
    e[second ? 'compareProductId' : 'productId'] = supplied.productId || byPosition(supplied.position);
    e[second ? 'compareProductName' : 'productName'] = supplied.productName;
    e.category = supplied.category || e.category;
    if (supplied.position && !byPosition(supplied.position)) return ask(pendingSlot);
    e.position = e.comparePosition = null;
    stateAction = 'MERGE';
    confidence = 0.95;
  }
  if (intent === 'SIZE_CONSULTATION') {
    e.heightCm ??= previous.measurements.heightCm || null;
    e.weightKg ??= previous.measurements.weightKg || null;
    if (!e.heightCm) return ask('heightCm');
    if (!e.weightKg) return ask('weightKg');
    confidence = 0.97;
  }
  if (intent === 'PRODUCT_COMPARISON') {
    if (!e.productId && !e.productName && !e.compareProductName && !e.compareProductId && !e.position
        && previous.ids.length === 2) [e.productId, e.compareProductId] = previous.ids;
    if (e.comparePosition) {
      e.productId = byPosition(e.position);
      e.compareProductId = byPosition(e.comparePosition);
    } else if (e.position) {
      e.compareProductId = byPosition(e.position);
    }
    if (!e.productName && !e.productId && !e.comparePosition) e.productId = previous.selectedId;
    if (!e.productName && !e.productId) return ask('product');
    if ((!e.compareProductId && !e.compareProductName) || (e.productId && e.productId === e.compareProductId)
      || (e.productName && e.productName === e.compareProductName)) return ask('compareProduct');
    confidence = 0.96;
  }
  if (['GET_PRODUCT_DETAILS','CHECK_AVAILABILITY'].includes(intent)) {
    if (e.position) {
      e.productId = byPosition(e.position);
      if (!e.productId) return ask('product');
    }
    if (!e.productId && !e.productName && (!e.category || e.category === previous.filters.category)) {
      e.productId = previous.selectedId || (previous.ids.length === 1 ? previous.ids[0] : null);
    }
    if (!e.productId && !e.productName && !(intent === 'CHECK_AVAILABILITY' && e.category)) return ask('product');
    if (e.productId) {
      if (intent === 'CHECK_AVAILABILITY') {
        if (!e.color && e.attribute !== 'COLORS') e.color = previous.filters.color || null;
        if (!e.size && e.attribute !== 'SIZES') e.size = previous.filters.size || null;
      }
      if (previous.ids.includes(e.productId)) confidence = 0.96;
    }
  }
  if (intent === 'SEARCH_PRODUCT' && (stateAction === 'MERGE' || pendingSlot === 'category')) {
    if (!e.category && !previous.ids.length && !previous.filters.category) return ask('category');
    const filters = pendingSlot === 'category' ? old.plan.entities : previous.filters;
    for (const [k,v] of Object.entries(filters)) if (e[k] === null) e[k] = v;
    stateAction = 'MERGE';
    if (e.minPrice && e.maxPrice && e.minPrice > e.maxPrice) {
      e.minPrice = e.maxPrice = null;
      return ask('price');
    }
    confidence = 0.92;
  }
  if (intent === 'SEARCH_PRODUCT' && !e.category && !e.audience && !e.color && !e.material
    && !e.minPrice && !e.maxPrice && !e.attribute && !e.productName) return ask('category');
  if (confidence < 0.85) return ask('intent');
  return { plan: makePlan(intent, e, confidence, stateAction) };
}

function nextState(previous, turn, products) {
  const { plan, goal } = turn;
  const { intent, entities: e } = plan;
  if (plan.stateAction === 'RESET') return initial();
  const next = { ...previous, pending: null };
  if (intent === 'CLARIFICATION_NEEDED') next.pending = { goal: goal || intent, plan };
  if (plan.stateAction === 'KEEP' && intent === 'GENERAL_CONVERSATION') next.pending = previous.pending;
  if (intent === 'SIZE_CONSULTATION' || goal === 'SIZE_CONSULTATION') {
    next.measurements = { heightCm: e.heightCm, weightKg: e.weightKg };
  }
  const ids = [...new Set(products.map(p => p.id).filter(isId))];
  if (plan.stateAction === 'REPLACE' || (intent === 'SEARCH_PRODUCT' && plan.stateAction === 'MERGE')) {
    next.ids = ids;
    next.selectedId = ids.length === 1 ? ids[0] : null;
  } else if (['GET_PRODUCT_DETAILS','CHECK_AVAILABILITY','PRODUCT_COMPARISON'].includes(intent)) {
    if (!e.productId || !previous.ids.includes(e.productId) || intent === 'PRODUCT_COMPARISON') next.ids = ids;
    next.selectedId = ids.length === 1 ? ids[0] : (e.productId && previous.ids.includes(e.productId) ? e.productId : null);
  }
  if (['SEARCH_PRODUCT','CHECK_AVAILABILITY','PHOTO_STYLING','PERSONALIZED_RECOMMENDATION'].includes(intent)) {
    next.filters = Object.fromEntries(['category','audience','color','size','material','minPrice','maxPrice']
      .map(k => [k, e[k]]).filter(([,v]) => v !== null));
  }
  return next;
}

module.exports = { initial, resolveTurn, nextState, loadState, remember };
