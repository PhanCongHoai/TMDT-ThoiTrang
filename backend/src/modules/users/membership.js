const tiers = ['STANDARD', 'SILVER', 'GOLD', 'PLATINUM', 'VIP'];
const thresholds = [0, 20_000_000, 50_000_000, 80_000_000, 110_000_000];

const membershipJoin = `
  OUTER APPLY (SELECT COALESCE(SUM(o.total_amount), 0) AS total_spent
    FROM orders o WHERE o.user_id = u.id AND o.status = 'COMPLETED'
      AND (o.payment_status = 'PAID' OR (o.payment_method = 'COD' AND o.payment_status = 'UNPAID'))) spent
  CROSS APPLY (SELECT CASE
    ${thresholds.map((amount, index) => ({ amount, index })).slice(1).reverse().map(({ amount, index }) =>
      `WHEN spent.total_spent >= ${amount} OR u.vip_tier_floor IN (${tiers.slice(index).map(tier => `'${tier}'`).join(',')}) THEN '${tiers[index]}'`).join('\n    ')}
    ELSE 'STANDARD' END AS vip_tier) membership`;

module.exports = { tiers, membershipJoin };
