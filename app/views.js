import * as L from "./ledger.js";
import {
  annual,
  report,
  reportTypes,
  fmt,
  monthName,
  prettyDate,
} from "./reports.js";
import {
  e,
  icon,
  btn,
  arg,
  opt,
  select,
  field,
  input,
  textarea,
  panel,
  table,
  tr,
  none,
  badge,
  metric,
  fact,
  barChart,
} from "./ui.js";
export const currency = (d, n) => fmt(n, d.settings.currency);
export const classOpts = (d) => d.classes.map((c) => [c.id, c.name]);
const filt = (name, options, v, lab) =>
  field(lab, select(name, options, v, 'data-filter="' + name + '"'));
const person = (s) => btn(e(s.name), "profile", arg("id", s.id), "link");
export const payButton = (s, m) =>
  btn("Mark as paid", "pay", arg("id", s.id) + arg("month", m), "small-pay");
const actionReceipt = (t) => btn("Receipt", "receipt", arg("id", t.id), "link");
const transactionsTable = (d, tt) =>
  table(
    ["Student", "Date", "Method", "Cash movement", ""],
    tt
      .map((t) =>
        tr([
          e(t.studentLabel),
          prettyDate(t.date),
          e(t.method),
          currency(d, t.cash),
          actionReceipt(t),
        ]),
      )
      .join("") || none(5, "No payments in this period."),
  );
export function dashboard(d, m) {
  const x = L.summary(d, m),
    money = (n) => currency(d, n),
    rr = L.rows(d, m),
    past = L.addMonth(m, -1),
    prior = L.cashBetween(d, past, past),
    trend = L.range(L.addMonth(m, -11), m);
  const classes = d.classes.map((c) => ({
    c,
    paid: L.sum(
      rr.filter((r) => r.b?.cls === c.id),
      (r) => r.paid,
    ),
  }));
  const ts = d.transactions
    .filter((t) => t.date.startsWith(m))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at))
    .slice(0, 5);
  const aged = d.bills.filter(
    (b) => b.month <= m && b.due < L.today() && L.balances(d, b).due > 0,
  );
  const agedPeople = d.students
    .map((s) => ({ s, b: aged.filter((b) => b.sid === s.id) }))
    .filter((x) => x.b.length)
    .sort((a, b) => b.b.length - a.b.length);
  const ring =
    '<div class="ringwrap"><svg viewBox="0 0 100 100" role="img" aria-label="Collection ' +
    x.percent +
    ' percent"><circle class="ringbase" cx="50" cy="50" r="39"/><circle class="ringfill" cx="50" cy="50" r="39" pathLength="100" stroke-dasharray="' +
    x.percent +
    ' 100" transform="rotate(-90 50 50)"/><text x="50" y="55" text-anchor="middle">' +
    x.percent +
    "%</text></svg><div>" +
    fact("Allocated", money(x.paid)) +
    fact("Pending", money(x.pending)) +
    "</div></div>";
  return (
    '<div class="hero"><div><div class="hero-kicker">' +
    icon("wallet") +
    ' Cash received this month</div><div class="hero-value">' +
    money(x.cash) +
    "</div><span>" +
    e(monthName(m)) +
    ' · after refunds</span></div><div class="hero-side"><span>Previous month</span><strong>' +
    money(prior) +
    "</strong><small>" +
    e((x.cash - prior >= 0 ? "+" : "") + money(x.cash - prior)) +
    " change</small></div></div>" +
    '<div class="metrics">' +
    metric("Expected fees", money(x.expected), "book") +
    metric("Fees collected", money(x.paid), "check", "mint") +
    metric("Pending fees", money(x.pending), "clock", "peach") +
    metric("Active students", x.active, "students") +
    "</div>" +
    '<div class="two">' +
    panel(
      "Collections by class",
      barChart(
        classes.map((x) => x.c.name),
        classes.map((x) => x.paid),
        money,
      ),
      '<span class="sub">Allocated fees</span>',
    ) +
    panel("Collection progress", ring) +
    "</div>" +
    '<div class="two">' +
    panel(
      "Earnings trend",
      barChart(
        trend.map((k) => monthName(k, true).split(" ")[0]),
        trend.map((k) => L.cashBetween(d, k, k)),
        money,
      ),
      '<span class="sub">Past 12 months</span>',
    ) +
    panel(
      "Monthly position",
      '<div class="facts">' +
        fact("Unpaid students", x.unpaid) +
        fact("Partially paid", x.partial) +
        fact("Fully paid", x.full) +
        fact("Previous month outstanding", money(x.lastMonth)) +
        fact("All earlier outstanding", money(x.previous)) +
        fact("Total outstanding", money(x.total)) +
        fact("Calendar year cash to date", money(x.ytd)) +
        "</div>",
    ) +
    "</div>" +
    '<div class="two">' +
    panel(
      "Recent payments",
      transactionsTable(d, ts),
      btn("View all", "route", arg("id", "transactions"), "link"),
    ) +
    panel(
      "Overdue fees",
      agedPeople
        .slice(0, 6)
        .map(
          ({ s, b }) =>
            '<div class="listline"><div>' +
            person(s) +
            "<small>" +
            b.length +
            " overdue month" +
            (b.length === 1 ? "" : "s") +
            "</small></div>" +
            btn(
              money(L.sum(b, (x) => L.balances(d, x).due)),
              "remind",
              arg("id", s.id),
              "link",
            ) +
            "</div>",
        )
        .join("") || '<p class="empty">No overdue fees for this period.</p>',
    ) +
    "</div>"
  );
}
export function tracker(d, m, f, students = false) {
  const all = L.rows(d, m),
    filtered = all.filter(
      (r) =>
        (!f.cls || (r.b?.cls || r.h?.cls) === f.cls) &&
        r.s.name.toLowerCase().includes(f.search.toLowerCase()) &&
        (!f.status ||
          r.status === f.status ||
          (f.status === "Paid" && r.status === "Advance") ||
          (f.status === "Overdue" && r.due > 0 && r.b.due < L.today()) ||
          (f.status === "Advance" && (r.advance || L.credit(d, r.s.id) > 0))),
    );
  const controls =
    '<div class="filters">' +
    field(
      "Find a student",
      input(
        "search",
        "search",
        f.search,
        'data-filter="search" placeholder="Search by name"',
      ),
    ) +
    filt("cls", [["", "All classes"], ...classOpts(d)], f.cls, "Class") +
    filt(
      "status",
      [
        ["", "All statuses"],
        "Paid",
        "Unpaid",
        "Partial",
        "Overdue",
        "Advance",
        "Waived",
        "Inactive",
      ],
      f.status,
      "Payment status",
    ) +
    "</div>";
  const summary = students
    ? '<div class="classes">' +
      d.classes
        .map((c) => {
          const rr = all.filter((r) => r.h?.active && r.h.cls === c.id),
            rbs = all.filter((r) => r.b?.cls === c.id);
          return btn(
            "<strong>" +
              e(c.name) +
              "</strong><small>" +
              rr.length +
              " active · " +
              currency(d, c.fee) +
              " default</small><span>Expected " +
              currency(
                d,
                L.sum(rbs, (r) => r.expected),
              ) +
              "</span><small>Received " +
              currency(
                d,
                L.sum(rbs, (r) => r.paid),
              ) +
              " · Due " +
              currency(
                d,
                L.sum(rbs, (r) => r.due),
              ) +
              "</small>",
            "filterclass",
            arg("id", c.id),
            "class-card" + (f.cls === c.id ? " chosen" : ""),
          );
        })
        .join("") +
      "</div>"
    : "";
  const cards =
    '<div class="student-cards">' +
    (filtered
      .map(
        (r) =>
          '<article><div class="listline"><div>' +
          person(r.s) +
          "<small>" +
          e(r.b?.classLabel || L.className(d, r.h?.cls)) +
          "</small></div>" +
          badge(r.status) +
          '</div><div class="card-amounts">' +
          fact("Fee", currency(d, r.expected)) +
          fact("Received", currency(d, r.paid)) +
          fact("Pending", currency(d, r.due)) +
          '</div><div class="listline"><small>' +
          e(r.date ? prettyDate(r.date) : "No payment recorded") +
          "</small>" +
          (r.due
            ? payButton(r.s, m)
            : btn(
                "Details",
                "bill",
                arg("id", r.s.id) + arg("month", m),
                "link",
              )) +
          "</div></article>",
      )
      .join("") || '<p class="empty">No matching students.</p>') +
    "</div>";
  return (
    summary +
    panel(
      students ? "Student directory" : "Monthly fee tracker",
      controls +
        cards +
        '<div class="desktop-tracker">' +
        table(
          [
            "Student",
            "Class",
            "Fee",
            "Received",
            "Outstanding",
            "Status",
            "Payment date",
            "Action",
          ],
          filtered
            .map((r) =>
              tr([
                person(r.s),
                e(r.b?.classLabel || L.className(d, r.h?.cls)),
                currency(d, r.expected),
                currency(d, r.paid),
                currency(d, r.due),
                badge(r.status),
                prettyDate(r.date) || "N/A",
                r.due
                  ? payButton(r.s, m)
                  : btn(
                      "Details",
                      "bill",
                      arg("id", r.s.id) + arg("month", m),
                      "link",
                    ),
              ]),
            )
            .join("") || none(8, "No matching students."),
        ) +
        "</div>",
      students
        ? btn("Import students", "import") +
            btn("Add student", "studentform", "", "primary")
        : btn("Record payment", "pay", "", "primary"),
    ) +
    (students
      ? panel(
          "Class promotion",
          btn("Promote or archive students", "promote", "", "secondary"),
        )
      : "")
  );
}
export function annualView(d, m, f) {
  const a = annual(d, m.slice(0, 4), f.cls),
    money = (n) => currency(d, n);
  const cell = (s, r, i) =>
    r?.b
      ? btn(
          badge(r.status) + "<small>" + money(r.paid) + "</small>",
          "bill",
          arg("id", s.id) + arg("month", a.months[i]),
          "cell",
        )
      : '<span class="muted">N/A</span>';
  const foot =
    ["expected", "paid", "due"]
      .map((k, j) =>
        tr([
          ["Expected", "Collections", "Outstanding"][j],
          "",
          ...a.totals.map((t) => money(t[k])),
          k !== "due" ? money(L.sum(a.totals, (t) => t[k])) : "",
          k === "due" ? money(L.sum(a.totals, (t) => t.due)) : "",
        ]),
      )
      .join("") +
    tr([
      "Net cash by receipt date",
      "",
      ...a.cash.map(money),
      money(L.sum(a.cash)),
      "",
    ]);
  return (
    panel(
      "Annual fee register",
      '<div class="filters">' +
        filt("cls", [["", "All classes"], ...classOpts(d)], f.cls, "Class") +
        '</div><div class="wide-register">' +
        table(
          [
            "Student",
            "Class",
            ...a.months.map((k) => monthName(k, true).split(" ")[0]),
            "Total received",
            "Total due",
          ],
          a.records
            .map(({ s, cells }) =>
              tr([
                person(s),
                e(
                  [
                    ...new Set(
                      cells.filter((c) => c?.b).map((c) => c.b.classLabel),
                    ),
                  ].join(", "),
                ),
                ...cells.map((r, i) => cell(s, r, i)),
                money(L.sum(cells, (c) => c?.paid || 0)),
                money(L.sum(cells, (c) => c?.due || 0)),
              ]),
            )
            .join("") || none(16, "No eligible students this year."),
          foot,
          "register",
        ) +
        '</div><div class="mobile-register">' +
        a.records
          .map(
            ({ s, cells }) =>
              "<details><summary>" +
              e(s.name) +
              " · " +
              money(L.sum(cells, (c) => c?.paid || 0)) +
              ' received</summary><div class="month-grid">' +
              cells
                .map(
                  (r, i) =>
                    "<div>" +
                    monthName(a.months[i], true) +
                    " " +
                    cell(s, r, i) +
                    "</div>",
                )
                .join("") +
              "</div></details>",
          )
          .join("") +
        a.months
          .map((k, i) =>
            fact(
              monthName(k, true),
              money(a.totals[i].expected) +
                " expected · " +
                money(a.totals[i].paid) +
                " paid · " +
                money(a.totals[i].due) +
                " due",
            ),
          )
          .join("") +
        "</div>",
      btn("Export register", "annualreport"),
    ) +
    '<div class="metrics">' +
    ["expected", "paid", "due"]
      .map((k, i) =>
        metric(
          ["Annual expected", "Allocated to year", "Outstanding"][i],
          money(L.sum(a.totals, (t) => t[k])),
          "annual",
        ),
      )
      .join("") +
    metric("Cash received in year", money(L.sum(a.cash)), "wallet") +
    "</div>"
  );
}
export function transactions(d, m) {
  const ts = d.transactions
    .filter((t) => t.date.startsWith(m))
    .slice()
    .reverse();
  return (
    panel(
      "Transaction register",
      table(
        [
          "Date",
          "Student",
          "Type",
          "Method",
          "Fee months",
          "Net cash",
          "Receipt",
        ],
        ts
          .map((t) =>
            tr([
              prettyDate(t.date),
              e(t.studentLabel),
              e(t.kind),
              e(t.method),
              e(t.lines.map((l) => l.month).join(", ") || "Advance credit"),
              currency(d, t.cash),
              actionReceipt(t),
            ]),
          )
          .join("") || none(7, "No transactions in this month."),
      ),
      btn("Record payment", "pay", "", "primary"),
    ) +
    panel(
      "Audit log",
      "<details><summary>View change history (" +
        d.audit.length +
        ")</summary>" +
        table(
          ["Time (India)", "Action", "Changes"],
          d.audit
            .slice()
            .reverse()
            .map((a) =>
              tr([
                e(
                  new Date(a.at).toLocaleString("en-GB", {
                    timeZone: "Asia/Kolkata",
                  }),
                ),
                e(a.action),
                "<code>" + e(JSON.stringify(a.detail)) + "</code>",
              ]),
            )
            .join(""),
        ) +
        "</details>",
    )
  );
}
export function reportHTML(r) {
  const cell = (v) =>
    e(
      typeof v === "number"
        ? new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: r.unit,
            maximumFractionDigits: 2,
          }).format(v)
        : v,
    );
  return (
    '<p class="sub">' +
    e(r.centre) +
    " · " +
    e(r.subtitle) +
    " · " +
    e(r.unit) +
    " · Generated " +
    e(r.generated) +
    "</p>" +
    table(
      r.head,
      r.body.map((row) => tr(row.map(cell))).join("") ||
        none(r.head.length, "No records in this report."),
      r.foot.map((row) => tr(row.map(cell))).join(""),
    )
  );
}
export function reports(d, m, f) {
  const r = report(d, f.report, m, f),
    x = L.summary(d, m),
    start = [d.settings.start, m.slice(0, 4) + "-01"].sort().at(-1),
    months = L.range(start, m);
  const cr = report(d, "Class collections", m).body.sort((a, b) => b[4] - a[4]),
    last = L.addMonth(m, -1);
  return (
    '<div class="metrics">' +
    metric("Projected annual fees", currency(d, L.projected(d, m)), "reports") +
    metric(
      "Average monthly cash",
      currency(
        d,
        months.length
          ? Math.round(L.cashBetween(d, start, m) / months.length)
          : 0,
      ),
      "wallet",
    ) +
    metric(
      "Top class by net cash",
      cr[0]?.[4] > 0 ? cr[0][0] : "None yet",
      "students",
    ) +
    metric("Collection efficiency", x.percent + "%", "check") +
    "</div>" +
    panel(
      "Financial reports",
      '<div class="filters">' +
        filt("report", reportTypes, f.report, "Report") +
        ([
          "Monthly fee register",
          "Annual fee register",
          "Class collections",
          "Outstanding dues",
        ].includes(f.report)
          ? filt("cls", [["", "All classes"], ...classOpts(d)], f.cls, "Class")
          : "") +
        (f.report === "Student payment history"
          ? filt(
              "sid",
              [["", "All students"], ...d.students.map((s) => [s.id, s.name])],
              f.sid,
              "Student",
            )
          : "") +
        "</div>" +
        reportHTML(r),
      ["CSV", "XLSX", "Print / PDF"]
        .map((v, i) => btn(v, "export", arg("id", ["csv", "xlsx", "print"][i])))
        .join(""),
    ) +
    panel(
      "Monthly comparison",
      fact(monthName(last), currency(d, L.cashBetween(d, last, last))) +
        fact(monthName(m), currency(d, x.cash)),
    )
  );
}
export function expenses(d, m) {
  const r = report(d, "Expenses", m),
    cost = L.sum(
      d.expenses.filter((x) => x.date.startsWith(m)),
      (x) => x.amount,
    ),
    cash = L.cashBetween(d, m, m);
  return (
    '<div class="metrics">' +
    metric("Gross income", currency(d, cash), "wallet") +
    metric("Expenses", currency(d, cost), "expenses") +
    metric("Net income", currency(d, cash - cost), "reports") +
    "</div>" +
    panel(
      "Expense register",
      reportHTML(r),
      btn("Add expense", "expense", "", "primary"),
    )
  );
}
export function settings(d) {
  const s = d.settings;
  return (
    '<div class="two">' +
    panel(
      "Tuition centre",
      fact("Centre name", s.centre) +
        fact("Teacher", s.teacher) +
        fact("Currency", s.currency) +
        fact("Tracking from", monthName(s.start)) +
        fact("Fee due day", s.due) +
        btn("Edit preferences", "preferences"),
    ) +
    panel(
      "Encrypted backup",
      fact(
        "Last external backup",
        s.lastBackup ? prettyDate(s.lastBackup) : "None yet",
      ) +
        '<p>Transfer an encrypted backup between devices. Local snapshots share this browser’s storage and can be lost with it.</p><div class="actions">' +
        btn("Download backup", "backup", "", "primary") +
        btn("Restore file", "restore") +
        btn("Local snapshot", "snapshot") +
        "</div>",
    ) +
    panel(
      "Password and privacy",
      fact("Automatic lock", s.lock + " minutes") +
        '<p>Your password unlocks your records on this device. A forgotten password cannot be reset here. Anyone controlling this browser, its extensions or another site on this GitHub Pages origin may affect an unlocked session.</p><div class="actions">' +
        btn("Change password", "password") +
        btn("Request persistent storage", "persist") +
        btn("Lock now", "lock") +
        "</div>",
    ) +
    panel(
      "Classes and fees",
      d.classes
        .map(
          (c) =>
            '<div class="listline"><span>' +
            e(c.name) +
            "</span>" +
            btn(currency(d, c.fee), "classform", arg("id", c.id), "link") +
            "</div>",
        )
        .join("") + btn("Add class", "classform"),
    ) +
    panel(
      "Reminders and receipts",
      "<p>Personalise fee reminders, payment acknowledgements and printed receipts.</p>" +
        btn("Edit templates", "templates"),
    ) +
    panel(
      "Install on Android",
      "<p>Open this website in Chrome, unlock it once online, then use the browser menu and choose Install app or Add to Home screen. Return to this same browser or installed app for your records.</p>",
    ) +
    "</div>"
  );
}
