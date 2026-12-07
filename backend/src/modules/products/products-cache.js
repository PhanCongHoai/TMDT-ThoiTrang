function listCacheKey(filters) {
  return `products:list:${JSON.stringify(filters)}`;
}

module.exports = { listCacheKey };
