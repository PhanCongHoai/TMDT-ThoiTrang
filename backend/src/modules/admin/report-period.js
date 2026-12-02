// 1900-01-01 was a Monday. The second modulo also handles dates before 1900.
const periodExpressions = {
  day: column => `CAST(${column} AS date)`,
  week: column => `DATEADD(day, -((DATEDIFF(day, CONVERT(date, '19000101', 112), ${column}) % 7 + 7) % 7), CAST(${column} AS date))`,
  month: column => `DATEFROMPARTS(YEAR(${column}), MONTH(${column}), 1)`,
  quarter: column => `DATEFROMPARTS(YEAR(${column}), (DATEPART(quarter, ${column}) - 1) * 3 + 1, 1)`,
  year: column => `DATEFROMPARTS(YEAR(${column}), 1, 1)`
};

module.exports = { periodExpressions };
