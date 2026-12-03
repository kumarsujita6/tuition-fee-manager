// Monetary values in the ledger are integer paise. Month keys sort chronologically.
export const uid = () => crypto.randomUUID();
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const current = () => today().slice(0, 7);
export const methods = ["Cash", "UPI", "Bank transfer", "Other"];
export const categories = [
  "Stationery",
  "Printing",
  "Books",
  "Electricity",
  "Teaching materials",
  "Other",
];
export const sum = (list, fn = (x) => x) => list.reduce((n, x) => n + fn(x), 0);
export function requireThat(ok, message) {
  if (!ok) throw Error(message);
}
export function monthOK(v) {
  return typeof v === "string" && /^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(v);
}
export function dateOK(v) {
  return (
    typeof v === "string" &&
    monthOK(v.slice(0, 7)) &&
    /^\d{4}-\d\d-\d\d$/.test(v) &&
    !isNaN(Date.parse(v)) &&
    new Date(v + "T12:00:00Z").toISOString().slice(0, 10) === v
  );
}
export function addMonth(m, n) {
  const d = new Date(m + "-15T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}
export function range(start, end) {
  const out = [];
  requireThat(monthOK(start) && monthOK(end), "Invalid month.");
  for (let m = start; m <= end; m = addMonth(m, 1)) out.push(m);
  return out;
}
export function paise(value) {
  const s = String(value).trim();
  requireThat(
    /^\d{1,8}(\.\d{1,2})?$/.test(s),
    "Enter a positive rupee amount with up to two decimal places.",
  );
  const [whole, part = ""] = s.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
export function amountOK(n) {
  return Number.isSafeInteger(n) && n >= 0 && n <= 9999999999;
}
export function label(value, max = 120, optional = false) {
  requireThat(
    typeof value === "string" &&
      value.trim().length <= max &&
      (optional || value.trim().length > 0),
    "Please check the length of the text entered.",
  );
  return value.trim();
}
export function initial(start = current()) {
  requireThat(monthOK(start), "Check the tracking month.");
  return {
    schema: 2,
    settings: {
      start,
      centre: "Sujit Tuition Classes",
      teacher: "Sujit",
      currency: "INR",
      academic: 4,
      due: 10,
      skip: [],
      theme: "Light",
      lock: 10,
      weekly: true,
      lastBackup: "",
      signature: true,
      receiptNote: "",
      reminder:
        "Dear Parent,\n\nThe tuition fee of {amount} for {months} for your child {student} is pending. Kindly arrange the payment at your convenience.\n\nThank you,\n{centre}",
      ack: "Dear Parent,\n\nThank you for the payment of {amount} for {student} on {date}. Your receipt number is {receipt}.\n\n{centre}",
    },
    classes: [600, 400, 450, 800, 600].map((f, i) => ({
      id: "c" + (i + 6),
      name: "Class " + (i + 6),
      fee: f * 100,
    })),
    students: [],
    bills: [],
    transactions: [],
    expenses: [],
    audit: [],
  };
}
export function audit(d, action, detail) {
  d.audit.push({ id: uid(), at: new Date().toISOString(), action, detail });
}
export function revision(s, m) {
  return s.history
    .filter((x) => x.from <= m)
    .sort((a, b) => b.from.localeCompare(a.from))[0];
}
export const className = (d, id) =>
  d.classes.find((c) => c.id === id)?.name || "Archived class";
export const studentName = (d, id) =>
  d.students.find((s) => s.id === id)?.name || "Deleted student";
export function addStudent(d, values) {
  const { name, joined, cls, fee } = values;
  requireThat(
    dateOK(joined) && d.classes.some((c) => c.id === cls) && amountOK(fee),
    "Check joining date, class and fee.",
  );
  const s = {
    id: uid(),
    name: label(name),
    joined,
    guardian: label(values.guardian || "", 120, true),
    phone: label(values.phone || "", 25, true),
    notes: label(values.notes || "", 1500, true),
    history: [{ from: joined.slice(0, 7), cls, fee, active: true }],
  };
  requireThat(
    !s.phone || /^[+()\d\s-]{7,25}$/.test(s.phone),
    "Check the guardian mobile number.",
  );
  d.students.push(s);
  audit(d, "Student added", { student: s.id, name: s.name, joined, cls, fee });
  return s;
}
export function revise(
  d,
  s,
  from,
  cls,
  fee,
  active,
  action = "Fee or class revision",
  asOf = current(),
) {
  requireThat(
    monthOK(from) &&
      from >= asOf &&
      from >= s.joined.slice(0, 7) &&
      d.classes.some((c) => c.id === cls) &&
      amountOK(fee),
    "Use the current or a future effective month and a valid class and fee.",
  );
  const next = s.history.find((h) => h.from > from);
  const affected = d.bills.filter(
    (b) => b.sid === s.id && b.month >= from && (!next || b.month < next.from),
  );
  requireThat(
    !affected.some(
      (b) =>
        b.adjust.length ||
        d.transactions.some((t) => t.lines.some((l) => l.bill === b.id)),
    ),
    "This change affects a posted bill. Choose a later effective month.",
  );
  const prev = revision(s, from);
  s.history = s.history.filter((h) => h.from !== from);
  s.history.push({ from, cls, fee, active });
  s.history.sort((a, b) => a.from.localeCompare(b.from));
  d.bills = d.bills.filter((b) => !affected.includes(b));
  audit(d, action, {
    student: s.id,
    from,
    before: prev,
    after: { cls, fee, active },
  });
}
export function billingCalendar(d, m) {
  return (
    d.settings.calendars?.filter((rule) => rule.from <= m).at(-1) || d.settings
  );
}
export function setBillingCalendar(d, due, skip, asOf = current()) {
  requireThat(
    Number.isInteger(due) &&
      due >= 1 &&
      due <= 31 &&
      skip.every((n) => Number.isInteger(n) && n >= 1 && n <= 12),
    "Check due day and non-billable months.",
  );
  const settings = d.settings,
    from = d.students.length ? addMonth(asOf, 1) : settings.start;
  if (
    due === settings.due &&
    JSON.stringify(skip) === JSON.stringify(settings.skip)
  )
    return;
  const rules = settings.calendars || [
    { from: settings.start, due: settings.due, skip: [...settings.skip] },
  ];
  settings.calendars = [
    ...rules.filter((rule) => rule.from < from),
    { from, due, skip: [...skip] },
  ];
  settings.due = due;
  settings.skip = skip;
}
export function candidate(d, s, m) {
  const rules = billingCalendar(d, m);
  const h = revision(s, m);
  if (
    m < d.settings.start ||
    !h?.active ||
    rules.skip.includes(Number(m.slice(-2)))
  )
    return null;
  const last = new Date(
    Date.UTC(Number(m.slice(0, 4)), Number(m.slice(-2)), 0),
  ).getUTCDate();
  return {
    id: s.id + "@" + m,
    sid: s.id,
    month: m,
    cls: h.cls,
    classLabel: className(d, h.cls),
    fee: h.fee,
    due: m + "-" + String(Math.min(last, rules.due)).padStart(2, "0"),
    adjust: [],
  };
}
export function billFor(d, s, m, store = false) {
  const existing = d.bills.find((b) => b.sid === s.id && b.month === m);
  if (existing) return existing;
  const b = candidate(d, s, m);
  if (b && store) d.bills.push(b);
  return b;
}
export function accrue(d, end = current()) {
  const known = new Set(d.bills.map((b) => b.id));
  let count = 0;
  for (const m of range(d.settings.start, end))
    for (const s of d.students) {
      if (known.has(s.id + "@" + m)) continue;
      const b = candidate(d, s, m);
      if (b) {
        d.bills.push(b);
        known.add(b.id);
        count++;
      }
    }
  return count;
}
export function balances(d, b) {
  if (!b)
    return {
      base: 0,
      expected: 0,
      paid: 0,
      due: 0,
      status: "Inactive",
      date: "",
      advance: false,
    };
  const expected = b.fee + sum(b.adjust, (a) => a.delta);
  const matches = d.transactions.filter((t) =>
    t.lines.some((l) => l.bill === b.id),
  );
  const paid = sum(matches, (t) =>
    sum(
      t.lines.filter((l) => l.bill === b.id),
      (l) => l.amount,
    ),
  );
  const advance =
    paid > 0 &&
    sum(
      matches.filter((t) => t.date.slice(0, 7) < b.month),
      (t) =>
        sum(
          t.lines.filter((l) => l.bill === b.id),
          (l) => l.amount,
        ),
    ) > 0;
  let status = paid === 0 ? "Unpaid" : paid < expected ? "Partial" : "Paid";
  if (!expected)
    status = b.adjust.some((x) => x.delta < 0) ? "Waived" : "Not applicable";
  else if (advance && paid === expected) status = "Advance";
  return {
    base: b.fee,
    expected,
    paid,
    due: expected - paid,
    status,
    advance,
    date:
      matches
        .map((t) => t.date)
        .sort()
        .at(-1) || "",
  };
}
export const credit = (d, sid) =>
  sum(
    d.transactions.filter((t) => t.sid === sid),
    (t) => t.cash - sum(t.lines, (l) => l.amount),
  );
export function adjust(d, b, type, value, reason) {
  const due = balances(d, b).due;
  requireThat(
    ["Additional fee", "Discount", "Concession", "Waiver"].includes(type),
    "Invalid adjustment.",
  );
  const delta =
    type === "Waiver" ? -due : type === "Additional fee" ? value : -value;
  requireThat(
    amountOK(Math.abs(delta)) && delta !== 0 && due + delta >= 0,
    "Adjustment exceeds the remaining fee or is zero.",
  );
  b.adjust.push({
    id: uid(),
    type,
    delta,
    reason: label(reason, 500),
    at: new Date().toISOString(),
  });
  audit(d, "Fee " + type, { bill: b.id, delta, reason });
}
export function record(
  d,
  {
    sid,
    date = today(),
    method = "Cash",
    amount,
    lines = [],
    kind = "Payment",
    note = "",
    ref = "",
    id = uid(),
    allowDuplicate = false,
  },
) {
  const s = d.students.find((x) => x.id === sid);
  requireThat(
    s &&
      dateOK(date) &&
      date <= today() &&
      ["Payment", "Allocate credit"].includes(kind) &&
      methods.includes(method) &&
      amountOK(amount) &&
      amount > 0,
    "Check student, amount, payment date and method.",
  );
  requireThat(
    !d.transactions.some((t) => t.id === id),
    "This payment has already been recorded.",
  );
  const clean = lines.map((l) => {
    requireThat(
      monthOK(l.month) && amountOK(l.amount) && l.amount > 0,
      "Check the allocation.",
    );
    const b = billFor(d, s, l.month, true);
    requireThat(
      b && l.amount <= balances(d, b).due,
      "An allocation exceeds the bill balance or the month is ineligible.",
    );
    return {
      bill: b.id,
      month: b.month,
      cls: b.cls,
      classLabel: b.classLabel,
      amount: l.amount,
    };
  });
  requireThat(
    new Set(clean.map((l) => l.bill)).size === clean.length,
    "Allocate each month only once.",
  );
  const allocated = sum(clean, (l) => l.amount);
  requireThat(allocated <= amount, "Allocated amount exceeds payment.");
  if (kind === "Allocate credit")
    requireThat(
      allocated === amount && amount <= credit(d, sid),
      "Insufficient advance credit or incomplete allocation.",
    );
  if (!allowDuplicate && kind === "Payment")
    requireThat(
      !d.transactions.some(
        (t) =>
          t.kind === kind &&
          t.sid === sid &&
          t.date === date &&
          t.method === method &&
          t.cash === amount &&
          JSON.stringify(t.lines) === JSON.stringify(clean) &&
          !d.transactions.some(
            (u) => u.source === t.id && u.kind === "Reversal",
          ),
      ),
      "Possible duplicate. Confirm the separate payment using the duplicate checkbox.",
    );
  const t = {
    id,
    sid,
    date,
    method,
    kind,
    cash: kind === "Payment" ? amount : 0,
    lines: clean,
    note: label(note, 500, true),
    ref: label(ref, 120, true),
    receipt: "ST-" + id.toUpperCase(),
    at: new Date().toISOString(),
    classLabel:
      clean[0]?.classLabel || className(d, revision(s, date.slice(0, 7))?.cls),
    cashClass: revision(s, date.slice(0, 7))?.cls || s.history[0].cls,
    studentLabel: s.name,
  };
  d.transactions.push(t);
  t.remaining = sum(
    clean,
    (l) =>
      balances(
        d,
        d.bills.find((b) => b.id === l.bill),
      ).due,
  );
  audit(d, kind, { transaction: id, cash: t.cash, lines: clean });
  return t;
}
// Refund available credit first, then unwind fee allocations against the original receipt.
export function unwind(d, id, amount, date, reason, kind = "Refund") {
  const src = d.transactions.find((t) => t.id === id);
  requireThat(
    src &&
      ["Payment", "Allocate credit"].includes(src.kind) &&
      dateOK(date) &&
      date >= src.date &&
      date <= today() &&
      ["Reversal", "Refund"].includes(kind),
    "Check original transaction and adjustment date.",
  );
  requireThat(
    src.kind === "Payment" || kind === "Reversal",
    "Reverse a credit allocation before refunding the original payment.",
  );
  const linked = d.transactions.filter((t) => t.source === id);
  const cashLeft = src.cash + sum(linked, (t) => t.cash);
  const left = src.lines.map((l) => ({
    ...l,
    amount:
      l.amount +
      sum(linked, (t) =>
        sum(
          t.lines.filter((v) => v.bill === l.bill),
          (v) => v.amount,
        ),
      ),
  }));
  const available =
    src.kind === "Payment" ? cashLeft : sum(left, (l) => l.amount);
  requireThat(
    amountOK(amount) &&
      amount > 0 &&
      amount <= available &&
      (kind !== "Reversal" || amount === available),
    "Check the remaining refundable amount. Reversals must cover the whole remainder.",
  );
  const unused =
    src.kind === "Payment" ? cashLeft - sum(left, (l) => l.amount) : 0;
  let take = amount - Math.min(amount, unused);
  const lines = [];
  for (const l of left) {
    const n = Math.min(l.amount, take);
    if (n > 0) {
      lines.push({ ...l, amount: -n });
      take -= n;
    }
  }
  requireThat(
    credit(d, src.sid) >= Math.min(unused, amount),
    "Reverse the later advance allocation first.",
  );
  const key = uid(),
    t = {
      ...src,
      id: key,
      source: id,
      receipt: "ST-" + key.toUpperCase(),
      kind,
      cash: src.kind === "Payment" ? -amount : 0,
      lines,
      date,
      note: label(reason, 500),
      at: new Date().toISOString(),
    };
  d.transactions.push(t);
  t.remaining = sum(
    lines,
    (l) =>
      balances(
        d,
        d.bills.find((b) => b.id === l.bill),
      ).due,
  );
  audit(d, kind, { original: id, transaction: key, amount, reason });
  return t;
}
export function rows(d, m) {
  return d.students.map((s) => {
    const b = billFor(d, s, m);
    const h = revision(s, m),
      position = balances(d, b);
    if (!b && h?.active) position.status = "Not applicable";
    return { s, b, h, ...position };
  });
}
export const cashBetween = (d, first, last) =>
  sum(
    d.transactions.filter(
      (t) => t.date.slice(0, 7) >= first && t.date.slice(0, 7) <= last,
    ),
    (t) => t.cash,
  );
export function summary(d, m) {
  const all = rows(d, m),
    billed = all.filter((r) => r.b),
    prior = d.bills.filter((b) => b.month < m);
  const expected = sum(billed, (r) => r.expected),
    paid = sum(billed, (r) => r.paid),
    previous = sum(prior, (b) => balances(d, b).due);
  return {
    active: all.filter((r) => r.h?.active).length,
    expected,
    paid,
    pending: expected - paid,
    previous,
    total: previous + expected - paid,
    lastMonth: sum(
      prior.filter((b) => b.month === addMonth(m, -1)),
      (b) => balances(d, b).due,
    ),
    cash: cashBetween(d, m, m),
    ytd: cashBetween(d, m.slice(0, 4) + "-01", m),
    full: billed.filter((r) => r.status === "Paid" || r.status === "Advance")
      .length,
    partial: billed.filter((r) => r.status === "Partial").length,
    unpaid: billed.filter((r) => r.status === "Unpaid").length,
    percent: expected ? Math.round((100 * paid) / expected) : 0,
  };
}
export function projected(d, m) {
  return (
    sum(d.students, (s) => (revision(s, m)?.active ? revision(s, m).fee : 0)) *
    (12 - new Set(billingCalendar(d, m).skip).size)
  );
}
export function parseImport(text) {
  const input = text.replace(/^\uFEFF/, "").trim(),
    sep = input.split("\n")[0].includes("\t") ? "\t" : ",";
  let row = [],
    cell = "",
    quoted = false;
  const table = [];
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (!quoted && c === "\n") {
      row.push(cell.trim());
      table.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  requireThat(!quoted, "Unclosed quotation mark in the file.");
  row.push(cell.trim());
  table.push(row);
  if (table[0][0].toLowerCase() === "name") table.shift();
  const seen = new Set();
  return table
    .filter((r) => r.some(Boolean))
    .map((r, i) => {
      requireThat(
        r.length === 3,
        "Row " + (i + 1) + " must contain name, class and monthly fee.",
      );
      const name = label(r[0]),
        cls = label(/^\d+$/.test(r[1]) ? "Class " + r[1] : r[1], 60),
        fee = paise(r[2]);
      const k = (name + "|" + cls).toLowerCase();
      requireThat(
        !seen.has(k),
        "Duplicate name and class in row " + (i + 1) + ".",
      );
      seen.add(k);
      return { name, cls, fee };
    });
}
export function importRows(d, entries, joined) {
  let added = 0,
    skipped = 0;
  requireThat(
    entries.length > 0 && entries.length <= 10000,
    "Choose between 1 and 10,000 rows.",
  );
  for (const r of entries) {
    let c = d.classes.find((x) => x.name.toLowerCase() === r.cls.toLowerCase());
    if (!c) {
      c = { id: uid(), name: r.cls, fee: r.fee };
      d.classes.push(c);
    }
    if (
      d.students.some(
        (s) =>
          s.name.toLowerCase() === r.name.toLowerCase() &&
          s.history.some((h) => h.cls === c.id),
      )
    ) {
      skipped++;
      continue;
    }
    addStudent(d, { ...r, cls: c.id, joined });
    added++;
  }
  return { added, skipped };
}
