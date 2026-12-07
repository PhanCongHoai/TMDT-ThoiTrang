// TTL cho dữ liệu đọc. Các controller vẫn invalidate cache sau khi ghi dữ liệu.
module.exports = Object.freeze({
  catalog: 60 * 1000,
  catalogFilters: 5 * 60 * 1000,
  categories: 5 * 60 * 1000,
  adminStats: 30 * 1000,
  blogs: 60 * 1000,
  analytics: 15 * 1000,
  recommendations: 15 * 1000
});
