const assert = require('node:assert/strict');
const { query, poolPromise } = require('../src/config/db');
const RecommendationService = require('../src/modules/recommendations/recommendations.service');

async function main() {
  const pool = await poolPromise;
  try {
    const coldStart = await RecommendationService.getRecommendations({ limit: 4 });
    assert.equal(coldStart.items.length, 4, 'Cold-start phải trả đủ 4 sản phẩm');
    assert.equal(coldStart.mode, 'POPULARITY_TRENDING');
    assert.ok(coldStart.items.every(item => Number(item.stock_quantity) > 0));

    const context = (await query(`
      SELECT TOP 1 session_id, anonymous_id, user_id, product_id
      FROM user_events e
      JOIN products p ON p.id = e.product_id AND p.is_active = 1
      WHERE e.product_id IS NOT NULL
      ORDER BY event_timestamp DESC
    `)).recordset[0];
    assert.ok(context, 'Database cần có ít nhất một sự kiện sản phẩm để kiểm thử cá nhân hóa');

    const personalized = await RecommendationService.getRecommendations({
      sessionId: context.session_id,
      anonymousId: context.anonymous_id,
      userId: context.user_id,
      limit: 4
    });
    assert.equal(personalized.items.length, 4);
    assert.equal(personalized.mode, 'PERSONALIZED_HYBRID');
    assert.ok(personalized.contextProductCount > 0);
    assert.ok(personalized.signalTypes.length > 0);

    const similar = await RecommendationService.getRecommendations({ productId: context.product_id, limit: 4 });
    assert.equal(similar.items.length, 4, 'Sản phẩm tương tự phải trả đủ 4 sản phẩm');
    assert.ok(similar.items.every(item => item.id !== context.product_id));

    await assert.rejects(
      () => RecommendationService.getRecommendations({ productId: 'not-a-number' }),
      error => error.statusCode === 400
    );
    await assert.rejects(
      () => RecommendationService.getRecommendations({ productId: 2147483647 }),
      error => error.statusCode === 404
    );

    console.log(JSON.stringify({
      status: 'PASS',
      coldStart: { mode: coldStart.mode, count: coldStart.items.length },
      personalized: { mode: personalized.mode, count: personalized.items.length, signals: personalized.signalTypes },
      similar: { count: similar.items.length }
    }));
  } finally {
    await pool.close();
  }
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
