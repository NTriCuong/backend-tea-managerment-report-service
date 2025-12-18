// {
//   "meta": {
//     "type": "monthly",
//     "last": 12,
//     "currency": "VND",
//     "branches": [
//       { "id": 1, "key": "b1", "name": "Chi nhánh 1" },
//       { "id": 2, "key": "b2", "name": "Chi nhánh 2" }
//     ]
//   },
//   "data": [
//     { "label": "2025-01", "b1": 12000000, "b2": 8000000, "total": 20000000 },
//     { "label": "2025-02", "b1": 9000000,  "b2": 11000000, "total": 20000000 }
//   ],
//   "totals": { "b1": 21000000, "b2": 19000000, "total": 40000000 }
// }
import dayjs from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek.js";
dayjs.extend(isoWeek);

import { getMonthlyRevenue, getWeeklyRevenue } from "../models/reportModel.js";

const toInt = (v, def) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
};

const buildMonthKeys = (start, count) => {
  const keys = [];
  for (let i = 0; i < count; i++) {
    keys.push(start.add(i, "month").format("YYYY-MM"));
  }
  return keys;
};

const buildWeekKeys = (start, count) => {
  const keys = [];
  for (let i = 0; i < count; i++) {
    keys.push(start.add(i, "week").format("GGGG-[W]WW")); // 2025-W01
  }
  return keys;
};

// pivot rows -> data chart-friendly theo branch (b1,b2,...)
const pivotByBranch = ({ labels, rows, labelOfRow, branchIdOfRow, valueOfRow, branches }) => {
  // init dataMap
  const dataMap = new Map();
  for (const label of labels) {
    const obj = { label, total: 0 };
    for (const b of branches) obj[b.key] = 0;
    dataMap.set(label, obj);
  }

  // fill
  for (const r of rows) {
    const label = labelOfRow(r);
    const bid = String(branchIdOfRow(r));
    const b = branches.find((x) => String(x.id) === bid);
    if (!b) continue;

    const val = Number(valueOfRow(r) || 0);
    const obj = dataMap.get(label);
    if (!obj) continue;

    obj[b.key] += val;
    obj.total += val;
  }

  const data = labels.map((l) => dataMap.get(l));

  // totals
  const totals = { total: data.reduce((s, x) => s + x.total, 0) };
  for (const b of branches) {
    totals[b.key] = data.reduce((s, x) => s + x[b.key], 0);
  }

  return { data, totals };
};

// GET /reports/revenue/monthly?last=12 (&branch_id=1 optional)
const revenueMonthly = async (req, res) => {
  try {
    const last = toInt(req.query.last, 12);
    const branchId = req.query.branch_id ? Number(req.query.branch_id) : undefined;

    if (last < 1 || last > 24) {
      return res.status(400).json({ message: "`last` must be between 1 and 24" });
    }

    // range: rolling last months (server time)
    const end = dayjs().endOf("month");
    const start = end.startOf("month").subtract(last - 1, "month");

    const from = start.startOf("day").format("YYYY-MM-DD HH:mm:ss");
    const to = end.endOf("day").format("YYYY-MM-DD HH:mm:ss");

    const rows = await getMonthlyRevenue({ from, to, branchId });

    // branches: mặc định theo các branch_id có trong rows (nếu bạn muốn “tất cả branch”, cần bảng branches riêng)
    const branchIds = branchId
      ? [branchId]
      : Array.from(new Set(rows.map((r) => Number(r.branch_id)))).sort((a, b) => a - b);

    const branches = branchIds.map((id) => ({
      id,
      key: `b${id}`,
      name: `Branch ${id}`,
    }));

    const labels = buildMonthKeys(start, last);

    const { data, totals } = pivotByBranch({
      labels,
      rows,
      labelOfRow: (r) => String(r.period_key),
      branchIdOfRow: (r) => r.branch_id,
      valueOfRow: (r) => r.revenue,
      branches,
    });

    return res.json({
      meta: {
        type: "monthly",
        last,
        currency: "VND",
        branches,
      },
      data,
      totals,
    });
  } catch (err) {
    console.error("revenueMonthly error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// GET /reports/revenue/weekly?last=8 (&branch_id=1 optional)
const revenueWeekly = async (req, res) => {
  try {
    const last = toInt(req.query.last, 8);
    const branchId = req.query.branch_id ? Number(req.query.branch_id) : undefined;

    if (last < 1 || last > 52) {
      return res.status(400).json({ message: "`last` must be between 1 and 52" });
    }

    // range: rolling iso weeks
    const end = dayjs().endOf("isoWeek");
    const start = end.startOf("isoWeek").subtract(last - 1, "week");

    const from = start.startOf("day").format("YYYY-MM-DD HH:mm:ss");
    const to = end.endOf("day").format("YYYY-MM-DD HH:mm:ss");

    const rows = await getWeeklyRevenue({ from, to, branchId });

    const branchIds = branchId
      ? [branchId]
      : Array.from(new Set(rows.map((r) => Number(r.branch_id)))).sort((a, b) => a - b);

    const branches = branchIds.map((id) => ({
      id,
      key: `b${id}`,
      name: `Branch ${id}`,
    }));

    const labels = buildWeekKeys(start, last);

    const { data, totals } = pivotByBranch({
      labels,
      rows,
      labelOfRow: (r) => {
        // yw: 202501 => "2025-W01"
        const s = String(r.yw);
        const year = s.slice(0, 4);
        const week = s.slice(4).padStart(2, "0");
        return `${year}-W${week}`;
      },
      branchIdOfRow: (r) => r.branch_id,
      valueOfRow: (r) => r.revenue,
      branches,
    });

    return res.json({
      meta: {
        type: "weekly",
        last,
        currency: "VND",
        branches,
      },
      data,
      totals,
    });
  } catch (err) {
    console.error("revenueWeekly error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export { revenueMonthly, revenueWeekly };
