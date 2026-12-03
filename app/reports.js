import {
  rows,
  summary,
  range,
  addMonth,
  sum,
  balances,
  studentName,
  className,
  revision,
  cashBetween,
  projected,
  credit,
  today,
} from "./ledger.js";
export const prettyDate = (d) => (d ? d.split("-").reverse().join("/") : "");
export const monthName = (m, short = false) =>
  new Intl.DateTimeFormat("en-IN", {
    month: short ? "short" : "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(m + "-15T12:00:00Z"));
export const fmt = (n, c = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: c,
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n / 100);
export const reportTypes = [
  "Monthly fee register",
  "Annual fee register",
  "Outstanding dues",
  "Student payment history",
  "Class collections",
  "Calendar year income",
  "Academic year income",
  "Expenses",
  "Transaction register",
  "Payment methods",
];
const cashRows = (d, start, end) =>
  d.transactions.filter(
    (t) => t.date.slice(0, 7) >= start && t.date.slice(0, 7) <= end,
  );
const rupees = (n) => n / 100;
function cashForClass(d, t, id) {
  if (!id) return t.cash;
  if (!t.cash) return 0;
  const owner = d.students.find((s) => s.id === t.sid),
    cls =
      t.cashClass ||
      revision(owner, t.date.slice(0, 7))?.cls ||
      owner.history[0].cls;
  const allocated = sum(t.lines, (l) => l.amount);
  return (
    sum(
      t.lines.filter((l) => l.cls === id),
      (l) => l.amount,
    ) + (cls === id ? t.cash - allocated : 0)
  );
}
export function annual(d, year, cls = "") {
  const months = range(year + "-01", year + "-12"),
    grid = months.map((m) => rows(d, m));
  const records = d.students
    .map((s, i) => ({
      s,
      cells: grid.map((rs) => {
        const r = rs[i];
        return !cls || r.b?.cls === cls ? r : null;
      }),
    }))
    .filter((r) => r.cells.some((c) => c?.b));
  const totals = months.map((m, i) =>
    Object.fromEntries(
      ["expected", "paid", "due"].map((k) => [
        k,
        sum(records, (r) => r.cells[i]?.[k] || 0),
      ]),
    ),
  );
  const cash = months.map((m) =>
    sum(cashRows(d, m, m), (t) => cashForClass(d, t, cls)),
  );
  return { months, records, totals, cash };
}
export function report(d, type, m, { cls = "", sid = "" } = {}) {
  const year = m.slice(0, 4),
    unit = d.settings.currency;
  let head = [],
    body = [],
    foot = [],
    subtitle = m;
  if (type === "Annual fee register") {
    const a = annual(d, year, cls);
    subtitle = year;
    head = [
      "Student",
      "Class(es)",
      ...a.months.map((x) => monthName(x, true)),
      "Total received",
      "Total due",
    ];
    body = a.records.map(({ s, cells }) => [
      s.name,
      [...new Set(cells.filter((c) => c?.b).map((c) => c.b.classLabel))].join(
        ", ",
      ),
      ...cells.map((c) => (c?.b ? c.status + " " + fmt(c.paid, unit) : "N/A")),
      rupees(sum(cells, (c) => c?.paid || 0)),
      rupees(sum(cells, (c) => c?.due || 0)),
    ]);
    for (const [key, name] of [
      ["expected", "Expected"],
      ["paid", "Collected"],
      ["due", "Outstanding"],
    ])
      foot.push([
        name,
        "",
        ...a.totals.map((v) => rupees(v[key])),
        key === "due" ? "" : rupees(sum(a.totals, (v) => v[key])),
        key === "due" ? rupees(sum(a.totals, (v) => v.due)) : "",
      ]);
    foot.push([
      "Net cash by receipt date",
      "",
      ...a.cash.map(rupees),
      rupees(sum(a.cash)),
      "",
    ]);
  } else if (type === "Monthly fee register" || type === "Outstanding dues") {
    head = [
      "Student",
      "Class",
      "Fee month",
      "Expected",
      "Allocated",
      "Outstanding",
      "Status",
      "Due date",
    ];
    const rr =
      type === "Outstanding dues"
        ? d.bills
            .filter((b) => b.month <= m)
            .map((b) => ({ b, ...balances(d, b) }))
            .filter((r) => r.due > 0)
        : rows(d, m).filter((r) => r.b);
    body = rr
      .filter((r) => !cls || r.b.cls === cls)
      .map((r) => [
        studentName(d, r.b.sid),
        r.b.classLabel,
        r.b.month,
        rupees(r.expected),
        rupees(r.paid),
        rupees(r.due),
        r.status,
        prettyDate(r.b.due),
      ]);
    foot = [
      [
        "Total",
        "",
        "",
        ...[3, 4, 5].map((i) => sum(body, (r) => Math.round(r[i] * 100)) / 100),
        "",
        "",
      ],
    ];
  } else if (type === "Class collections") {
    head = [
      "Class",
      "Expected",
      "Allocated to month",
      "Outstanding",
      "Net cash in month",
    ];
    const rr = rows(d, m),
      tt = cashRows(d, m, m);
    body = d.classes
      .filter((c) => !cls || c.id === cls)
      .map((c) => {
        const group = rr.filter((r) => r.b?.cls === c.id);
        const cash = sum(tt, (t) => cashForClass(d, t, c.id));
        return [
          c.name,
          ...["expected", "paid", "due"].map((k) =>
            rupees(sum(group, (r) => r[k])),
          ),
          rupees(cash),
        ];
      });
    foot = [
      [
        "Total",
        ...[1, 2, 3, 4].map((i) =>
          rupees(sum(body, (r) => Math.round(r[i] * 100))),
        ),
      ],
    ];
  } else if (
    type === "Calendar year income" ||
    type === "Academic year income"
  ) {
    const first =
        type === "Calendar year income"
          ? year + "-01"
          : String(
              Number(year) - (Number(m.slice(5)) < d.settings.academic ? 1 : 0),
            ) +
            "-" +
            String(d.settings.academic).padStart(2, "0"),
      end = addMonth(first, 11);
    subtitle = monthName(first, true) + " to " + monthName(end, true);
    head = [
      "Month",
      "Cash receipts",
      "Refunds and reversals",
      "Gross income",
      "Expenses",
      "Net income",
    ];
    body = range(first, end).map((key) => {
      const tt = cashRows(d, key, key),
        positive = sum(
          tt.filter((x) => x.cash > 0),
          (x) => x.cash,
        ),
        negative = -sum(
          tt.filter((x) => x.cash < 0),
          (x) => x.cash,
        ),
        exp = sum(
          d.expenses.filter((e) => e.date.startsWith(key)),
          (e) => e.amount,
        );
      return [
        monthName(key),
        ...[
          positive,
          negative,
          positive - negative,
          exp,
          positive - negative - exp,
        ].map(rupees),
      ];
    });
    foot = [
      [
        "Total",
        ...[1, 2, 3, 4, 5].map((i) =>
          rupees(sum(body, (r) => Math.round(r[i] * 100))),
        ),
      ],
    ];
  } else if (type === "Expenses") {
    head = ["Date", "Category", "Description", "Expense"];
    body = d.expenses
      .filter((e) => e.date.startsWith(m))
      .map((e) => [
        prettyDate(e.date),
        e.category,
        e.description,
        rupees(e.amount),
      ]);
    foot = [
      ["Total", "", "", rupees(sum(body, (r) => Math.round(r[3] * 100)))],
    ];
  } else if (type === "Payment methods") {
    head = ["Method", "Net cash"];
    body = ["Cash", "UPI", "Bank transfer", "Other"].map((v) => [
      v,
      rupees(
        sum(
          cashRows(d, m, m).filter((t) => t.method === v),
          (t) => t.cash,
        ),
      ),
    ]);
    foot = [["Total", rupees(cashBetween(d, m, m))]];
  } else {
    const student = type === "Student payment history";
    if (student) subtitle = "All dates";
    head = [
      "Date",
      "Receipt",
      "Student",
      "Class",
      "Type",
      "Method",
      "Fee month allocations",
      "Cash movement",
      "Reference",
      "Note",
    ];
    const tt = (
      student
        ? d.transactions.filter((t) => !sid || t.sid === sid)
        : cashRows(d, m, m)
    )
      .slice()
      .reverse();
    body = tt.map((t) => [
      prettyDate(t.date),
      t.receipt,
      t.studentLabel,
      t.classLabel,
      t.kind,
      t.method,
      t.lines.map((l) => l.month + " " + fmt(l.amount, unit)).join(", "),
      rupees(t.cash),
      t.ref,
      t.note,
    ]);
    foot = [
      ["Total", "", "", "", "", "", "", rupees(sum(tt, (t) => t.cash)), "", ""],
    ];
  }
  return {
    title: type,
    subtitle,
    unit,
    head,
    body,
    foot,
    centre: d.settings.centre,
    generated: prettyDate(today()),
  };
}
