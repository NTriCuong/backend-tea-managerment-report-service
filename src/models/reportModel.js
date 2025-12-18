import pool from "../config/config.js";

const getMonthlyRevenue = async ({ from, to, branchId }) => {
  const where = [
    "o.Create_at >= ?",
    "o.Create_at <= ?",
    "p.Status = 'Đã thanh toán'",
  ];
  const params = [from, to];

  if (branchId) {
    where.push("o.Branch_id = ?");
    params.push(branchId);
  }

  const sql = `
    SELECT
      DATE_FORMAT(o.Create_at, '%Y-%m') AS period_key,
      o.Branch_id AS branch_id,
      SUM(p.Total_amount) AS revenue
    FROM PAYMENTS p
    JOIN ORDERS o ON o.Order_code = p.Order_code
    WHERE ${where.join(" AND ")}
    GROUP BY period_key, branch_id
    ORDER BY period_key ASC, branch_id ASC
  `;

  const [rows] = await pool.query(sql, params);
  return rows;
};

const getWeeklyRevenue = async ({ from, to, branchId }) => {
  const where = [
    "o.Create_at >= ?",
    "o.Create_at <= ?",
    "p.Status = 'Đã thanh toán'",
  ];
  const params = [from, to];

  if (branchId) {
    where.push("o.Branch_id = ?");
    params.push(branchId);
  }

  const sql = `
    SELECT
      YEARWEEK(o.Create_at, 3) AS yw,
      o.Branch_id AS branch_id,
      SUM(p.Total_amount) AS revenue
    FROM PAYMENTS p
    JOIN ORDERS o ON o.Order_code = p.Order_code
    WHERE ${where.join(" AND ")}
    GROUP BY yw, branch_id
    ORDER BY yw ASC, branch_id ASC
  `;

  const [rows] = await pool.query(sql, params);
  return rows;
};

export { getMonthlyRevenue, getWeeklyRevenue };
