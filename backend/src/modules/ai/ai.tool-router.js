const { validateIntent, isId } = require('./ai.validator');
const { fold } = require('./ai.entity-extractor');

function matchesAudience(row, audience) {
  if (!audience) return true;
  const name = fold(row.name);
  const category = row.catSlug || row.category_slug;
  const men = /\b(nam|menswear|dan ong|quy ong)\b/.test(name);
  const women = /\b(nu|quy co|dam|vay|cao got)\b/.test(name);
  if (audience === 'MEN') return !women && (men || ['vest-blazer','quan-tay-au'].includes(category));
  return !men && (women || category === 'vay-dam');
}

function exact(rows, id, name) {
  return rows.filter(row => id ? Number(row.id ?? row.product_id) === id : fold(row.name) === fold(name));
}

// The tool and its arguments are chosen only here, never by the HTTP client or a model.
async function routeTools(plan, userId, service = require('./ai.query-service').AiQueryService) {
  validateIntent(plan);
  const { intent, entities: e } = plan;
  const result = { rows: [], traces: [], issue: null };
  const stop = issue => ({ ...result, issue });
  if (plan.responseMode !== 'GROUNDED') return result;
  if (plan.confidence < 0.85 || plan.missingSlots.length) return stop('CLARIFY');
  if (['PERSONALIZED_RECOMMENDATION','ORDER_TRACKING'].includes(intent) && !isId(userId)) return stop('AUTH_REQUIRED');
  async function run(tool, args = {}) {
    const { data, ...trace } = await service.execute(tool, { ...args, userId });
    result.traces.push({ tool, ...trace });
    if (trace.status === 'QUERY_ERROR' || trace.status === 'ACCESS_DENIED') result.issue = trace.status;
    return trace.status === 'SUCCESS_WITH_DATA' && Array.isArray(data) ? data : [];
  }
  const filters = { minPrice: e.minPrice, maxPrice: e.maxPrice, size: e.size, color: e.color };
  const named = e.productId || e.productName;
  const loadOne = async (productId, searchTerm) => {
    const rows = await run('getProductDetails', { productId, searchTerm, limit: 5 });
    const matches = exact(rows, productId, searchTerm);
    return matches.length === 1 ? matches[0] : null;
  };
  switch (intent) {
    case 'SEARCH_PRODUCT':
    case 'PHOTO_STYLING':
    case 'PERSONALIZED_RECOMMENDATION': {
      if (intent === 'PHOTO_STYLING' && (!e.category || e.attribute === 'PHOTO_EXACT' || e.attribute === 'PHOTO_COLOR')) break;
      const tool = intent === 'PERSONALIZED_RECOMMENDATION' ? 'getPersonalizedRecommendations' : 'searchProducts';
      const rows = await run(tool, {
        ...filters, categorySlugs: e.category ? [e.category] : [], keywords: e.material ? [e.material] : [],
        mode: e.attribute === 'BESTSELLER' ? 'BESTSELLER' : 'CATALOG',
        searchTerm: e.productName, limit: 20
      });
      result.rows = rows.filter(row => matchesAudience(row, e.audience)
        && (!e.category || (row.catSlug || row.category_slug) === e.category)
        && (!e.minPrice || Number(row.price) >= e.minPrice) && (!e.maxPrice || Number(row.price) <= e.maxPrice)
        && (!e.color || fold(row.matched_color).includes(fold(e.color))) && (!e.size || row.matched_size === e.size)
        && (e.attribute !== 'BESTSELLER' || Number(row.sold_units) > 0)).slice(0, 3);
      break;
    }
    case 'GET_PRODUCT_DETAILS':
    case 'PRODUCT_COMPARISON': {
      if (!named || (intent === 'PRODUCT_COMPARISON' && !(e.compareProductId || e.compareProductName))) return stop('CLARIFY');
      const first = await loadOne(e.productId, e.productName);
      if (!first) break;
      if (intent === 'GET_PRODUCT_DETAILS') result.rows = [first];
      else {
        const second = await loadOne(e.compareProductId, e.compareProductName);
        if (second && second.id !== first.id) result.rows = [first, second];
      }
      break;
    }
    case 'CHECK_AVAILABILITY': {
      if (!named && !e.category) return stop('CLARIFY');
      const rows = await run('checkProductAvailability', {
        ...filters, productId: e.productId, searchTerm: e.productName,
        category: named ? null : e.category, limit: 10
      });
      result.rows = (named ? exact(rows, e.productId, e.productName) : rows)
        .filter(row => matchesAudience(row, e.audience));
      break;
    }
    case 'SIZE_CONSULTATION':
      if (!e.heightCm || !e.weightKg) return stop('CLARIFY');
      result.rows = await run('calculateRecommendedSize', { heightCm: e.heightCm, weightKg: e.weightKg });
      break;
    case 'ORDER_TRACKING':
      result.rows = e.orderCode ? await run('getMyOrderDetails', { orderCode: e.orderCode }) : await run('getMyOrders');
      if (!result.issue && ['return','refund'].includes(e.policyTopic)) {
        result.policy = (await run('getStorePolicies', { topic: e.policyTopic }))[0];
      }
      break;
    case 'POLICY_QUERY':
      if (e.policyTopic && e.policyTopic !== 'unavailable') result.rows = await run('getStorePolicies', { topic: e.policyTopic });
      break;
    default: return stop('ACCESS_DENIED');
  }
  if (result.issue) result.rows = [];
  return result;
}

module.exports = { routeTools };
