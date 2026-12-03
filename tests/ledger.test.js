import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../app/ledger.js";
import { unseal, secret, seal, validate, migrate } from "../app/vault.js";
import { annual, report } from "../app/reports.js";
import { csv, workbook } from "../app/exports.js";
const first = "2024-11",
  second = "2024-12";
function fixture(fee = 80000) {
  const d = L.initial(first);
  const s = L.addStudent(d, {
    name: "Avery Vale",
    cls: "c9",
    fee,
    joined: "2024-11-01",
  });
  L.accrue(d, second);
  return { d, s };
}
function pay(d, s, amount, month = first, date = "2024-12-01", options = {}) {
  return L.record(d, {
    sid: s.id,
    date,
    amount,
    lines: [{ month, amount }],
    ...options,
  });
}
const state = (d, s, m) => L.balances(d, L.billFor(d, s, m));
function roster() {
  const d = L.initial(first);
  let i = 0;
  const text = [
    "name,class,monthly_fee",
    ...d.classes.flatMap((c, k) =>
      Array.from(
        { length: [2, 3, 2, 4, 4][k] },
        () => "Fictional learner " + ++i + "," + c.name + "," + c.fee / 100,
      ),
    ),
  ].join("\n");
  L.importRows(d, L.parseImport(text), "2024-11-01");
  L.accrue(d, first);
  return { d, text };
}
test("15 fictional imports, starting balances, class totals and projected annual income", () => {
  const { d, text } = roster();
  assert.equal(d.students.length, 15);
  assert.equal(L.summary(d, first).expected, 890000);
  assert.equal(L.projected(d, first), 10680000);
  assert.deepEqual(
    d.classes.map((c) =>
      L.sum(
        d.bills.filter((b) => b.cls === c.id),
        (b) => b.fee,
      ),
    ),
    [120000, 120000, 90000, 320000, 240000],
  );
  assert.equal(L.importRows(d, L.parseImport(text), "2024-11-01").skipped, 15);
  assert.equal(d.transactions.length, 0);
});
test("CSV, quoted names, tabs, invalid rows, exact paise and duplicate input", () => {
  assert.equal(L.parseImport('"Vale, Avery",6,600.10')[0].fee, 60010);
  assert.equal(L.parseImport("Fictional learner\t7\t400")[0].cls, "Class 7");
  assert.throws(() => L.parseImport("A,9,800\nA,9,800"));
  assert.throws(() => L.parseImport("A,9,1.999"));
  assert.throws(() => L.paise("-1"));
  assert.throws(() => L.paise("Infinity"));
});
test("late partial followed by another payment updates obligation month and cash month separately", () => {
  const { d, s } = fixture();
  pay(d, s, 50000);
  assert.equal(state(d, s, first).due, 30000);
  assert.equal(state(d, s, first).status, "Partial");
  pay(d, s, 30000, first, "2024-12-02");
  const nov = L.summary(d, first),
    dec = L.summary(d, second);
  assert.deepEqual(
    [nov.full, nov.percent, nov.cash, nov.paid, dec.cash, dec.previous],
    [1, 100, 0, 80000, 80000, 0],
  );
  validate(d);
});
test("idempotent catch-up, carry-forward, start and join date, due day, non-billable month", () => {
  const { d, s } = fixture();
  const again = L.accrue(d, second);
  assert.equal(again, 0);
  assert.equal(L.summary(d, second).previous, 80000);
  assert.equal(d.bills.length, 2);
  d.settings.due = 31;
  d.settings.skip = [1];
  L.accrue(d, "2025-02");
  assert.equal(L.billFor(d, s, "2025-02").due, "2025-02-28");
  assert.equal(L.billFor(d, s, "2025-01"), null);
  assert.equal(L.billFor(d, s, "2024-10"), null);
  const later = L.addStudent(d, {
    name: "Robin Fern",
    cls: "c6",
    fee: 60000,
    joined: "2025-03-28",
  });
  assert.equal(L.billFor(d, later, second), null);
});
test("single cash receipt covers two months and carries advances without double counting", () => {
  const { d, s } = fixture();
  L.record(d, {
    sid: s.id,
    date: "2024-11-10",
    amount: 200000,
    lines: [
      { month: first, amount: 80000 },
      { month: second, amount: 80000 },
    ],
  });
  assert.equal(L.credit(d, s.id), 40000);
  assert.equal(L.summary(d, first).cash, 200000);
  assert.equal(L.summary(d, second).cash, 0);
  L.record(d, {
    sid: s.id,
    date: "2024-12-10",
    amount: 40000,
    kind: "Allocate credit",
    lines: [{ month: "2025-01", amount: 40000 }],
  });
  assert.equal(L.credit(d, s.id), 0);
  assert.equal(L.cashBetween(d, first, "2025-01"), 200000);
  assert.equal(state(d, s, "2025-01").due, 40000);
  validate(d);
});
test("over-allocation, duplicate months, duplicate submit and repeated id rejected", () => {
  const { d, s } = fixture();
  const t = pay(d, s, 20000);
  assert.throws(() => pay(d, s, 20000));
  assert.throws(() => pay(d, s, 10000, first, "2024-12-04", { id: t.id }));
  assert.throws(() => pay(d, s, 90000));
  assert.throws(() =>
    pay(d, s, 20000, first, "2024-12-04", {
      lines: [
        { month: first, amount: 10000 },
        { month: first, amount: 10000 },
      ],
    }),
  );
});
test("promotions, revisions, archive and reactivation preserve historical records", () => {
  const { d, s } = fixture();
  pay(d, s, 80000);
  L.revise(d, s, "2025-01", "c10", 60000, true, "Promotion", "2024-12");
  L.accrue(d, "2025-01");
  assert.equal(L.billFor(d, s, first).cls, "c9");
  assert.equal(L.billFor(d, s, first).fee, 80000);
  assert.equal(L.billFor(d, s, "2025-01").fee, 60000);
  L.revise(d, s, "2025-02", "c10", 60000, false, "Archive", "2024-12");
  assert.equal(L.billFor(d, s, "2025-03"), null);
  L.revise(d, s, "2025-04", "c10", 62000, true, "Reactivate", "2024-12");
  assert.equal(L.billFor(d, s, "2025-04").fee, 62000);
  assert.equal(annual(d, "2024").records.length, 1);
  assert.throws(() => L.revise(d, s, first, "c6", 1, true, "Change", first));
});
test("discount, surcharge, concession and full waiver never create cash", () => {
  const { d, s } = fixture();
  const b = L.billFor(d, s, first);
  L.adjust(d, b, "Discount", 10000, "Discount");
  L.adjust(d, b, "Additional fee", 20000, "Books");
  L.adjust(d, b, "Concession", 5000, "Agreed concession");
  assert.equal(state(d, s, first).due, 85000);
  L.adjust(d, b, "Waiver", 0, "Special waiver");
  assert.equal(state(d, s, first).status, "Waived");
  assert.equal(L.summary(d, first).cash, 0);
  assert.equal(L.summary(d, first).full, 0);
});
test("refund reopens due, changes cash on refund date, preserves original receipt", () => {
  const { d, s } = fixture();
  const t = pay(d, s, 80000, first, "2024-11-22");
  L.unwind(d, t.id, 30000, "2024-12-04", "Refund requested");
  assert.equal(t.cash, 80000);
  assert.equal(state(d, s, first).due, 30000);
  assert.equal(L.summary(d, second).cash, -30000);
  assert.equal(d.transactions[1].source, t.id);
  assert.throws(() => L.unwind(d, t.id, 60000, "2024-12-05", "Too much"));
  validate(d);
});
test("advance refund requires unallocating consumed credit", () => {
  const { d, s } = fixture();
  const cash = L.record(d, {
    sid: s.id,
    date: "2024-12-01",
    amount: 80000,
    lines: [],
  });
  const alloc = L.record(d, {
    sid: s.id,
    date: "2024-12-02",
    amount: 80000,
    lines: [{ month: first, amount: 80000 }],
    kind: "Allocate credit",
  });
  assert.throws(() => L.unwind(d, cash.id, 80000, "2024-12-03", "Refund"));
  L.unwind(d, alloc.id, 80000, "2024-12-03", "Release", "Reversal");
  L.unwind(d, cash.id, 80000, "2024-12-03", "Refund");
  assert.equal(L.credit(d, s.id), 0);
  assert.equal(L.summary(d, second).cash, 0);
  validate(d);
});
test("full correction keeps original posting and compensating entry", () => {
  const { d, s } = fixture();
  const old = pay(d, s, 65000);
  L.unwind(d, old.id, 65000, old.date, "Wrong amount", "Reversal");
  pay(d, s, 55000);
  assert.equal(d.transactions.length, 3);
  assert.equal(state(d, s, first).due, 25000);
  assert.equal(L.summary(d, second).cash, 55000);
});
test("register, class, net income, academic year, expense and method reports reconcile", () => {
  const { d, s } = fixture();
  pay(d, s, 60000, first, "2024-12-02", { method: "UPI" });
  d.expenses.push({
    id: L.uid(),
    amount: 12345,
    category: "Printing",
    description: "Worksheets",
    date: "2024-12-02",
  });
  assert.equal(report(d, "Calendar year income", second).foot[0][5], 476.55);
  assert.equal(report(d, "Academic year income", second).foot[0][5], 476.55);
  assert.equal(report(d, "Annual fee register", second).foot[1][14], 600);
  assert.equal(report(d, "Payment methods", second).body[1][1], 600);
  assert.equal(report(d, "Class collections", second).foot[0][4], 600);
  assert.equal(report(d, "Outstanding dues", second).foot[0][5], 1000);
  assert.equal(report(d, "Monthly fee register", first).foot[0][4], 600);
  assert.equal(
    report(d, "Student payment history", second, { sid: s.id }).foot[0][7],
    600,
  );
});
test("encryption roundtrip, wrong password, tamper detection, random IVs and no cleartext", async () => {
  const { d } = roster(),
    password = crypto.randomUUID(),
    sess = await secret(password),
    a = await seal(d, sess),
    b = await seal(d, sess);
  assert.notEqual(a.iv, b.iv);
  assert.ok(!JSON.stringify(a).includes(d.students[0].name));
  assert.deepEqual((await unseal(a, password)).data, d);
  await assert.rejects(unseal(a, crypto.randomUUID()));
  await assert.rejects(
    unseal(
      { ...a, cipher: (a.cipher[0] === "A" ? "B" : "A") + a.cipher.slice(1) },
      password,
    ),
  );
  await assert.rejects(unseal({ ...a, iterations: 1 }, password));
});
test("schema migration, duplicate IDs and invalid references", () => {
  const { d } = fixture();
  const old = structuredClone(d);
  old.schema = 1;
  delete old.expenses;
  assert.deepEqual(validate(migrate(old)), d);
  d.bills[0].sid = "missing";
  assert.throws(() => validate(d));
  const { d: n } = fixture();
  n.students.push(n.students[0]);
  assert.throws(() => validate(n));
});
test("CSV guards spreadsheet formulas and XLSX is a real ZIP workbook", async () => {
  const { d } = fixture();
  d.students[0].name = "=fictional";
  const r = report(d, "Monthly fee register", first);
  assert.ok(csv(r).includes("'=fictional"));
  const bytes = new Uint8Array(await workbook(r).arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 4)], [80, 75, 3, 4]);
});

test("Calendar changes retain earlier skipped months during catch-up", () => {
  const d = L.initial(first);
  L.setBillingCalendar(d, 31, [12], first);
  const s = L.addStudent(d, {
    name: "Testing Vale",
    joined: first + "-01",
    cls: "c6",
    fee: 60000,
  });
  L.accrue(d, second);
  L.setBillingCalendar(d, 15, [], "2025-01");
  L.accrue(d, "2025-02");
  assert.equal(L.billFor(d, s, second), null);
  assert.equal(L.billFor(d, s, first).due, "2024-11-30");
  assert.equal(L.billFor(d, s, "2025-02").due, "2025-02-15");
  validate(d);
});
test("Annual cash footer respects historical class and receipt calendar", () => {
  const { d, s } = fixture();
  const t = pay(d, s, 80000, first, "2025-01-02");
  L.revise(d, s, "2025-02", "c10", 60000, true, "Promotion", "2025-01");
  assert.equal(
    annual(d, "2024", "c9").cash.reduce((a, b) => a + b),
    0,
  );
  assert.equal(annual(d, "2025", "c9").cash[0], 80000);
  assert.equal(annual(d, "2025", "c10").cash[0], 0);
  const refund = L.unwind(d, t.id, 30000, "2025-02-03", "Refund");
  assert.equal(refund.remaining, 30000);
  assert.equal(annual(d, "2025", "c9").cash[1], -30000);
});
