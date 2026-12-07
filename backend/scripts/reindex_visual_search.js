require('../src/config/env');
const VisualSearchService = require('../src/modules/products/visual-search.service');

(async () => {
  try {
    const summary = await VisualSearchService.indexCatalog({ limit: Number(process.argv[2] || 1000) });
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = summary.failed > 0 ? 2 : 0;
  } catch (error) {
    console.error(`[VisualSearch] Reindex failed: ${error.message}`);
    process.exitCode = 1;
  }
})();
