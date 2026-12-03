import * as L from "./ledger.js";
import {
  e,
  icon,
  btn,
  arg,
  select,
  field,
  input,
  textarea,
  panel,
  table,
  tr,
  none,
  badge,
  fact,
  metric,
} from "./ui.js";
import { classOpts, currency } from "./views.js";
import { monthName, prettyDate } from "./reports.js";
import { unseal } from "./vault.js";
const check = (name, text, on = false) =>
  '<label class="checkline"><input type="checkbox" name="' +
  e(name) +
  '" ' +
  (on ? "checked" : "") +
  ">" +
  e(text) +
  "</label>";
const number = (name, n, attrs = "") =>
  input(name, "number", n, 'min="0" max="99999999.99" step=".01" ' + attrs);
const date = (name, v, attrs = "") =>
  input(name, "date", v, "required " + attrs);
const monthField = (name, v, attrs = "") =>
  input(name, "month", v, 'required min="1900-01" max="2099-12" ' + attrs);
const rupees = (n) => (n / 100).toString();
const forms = () => document.querySelector("#modalform");
const lookup = (d, sid) => {
  const s = d.students.find((s) => s.id === sid);
  L.requireThat(s, "Student unavailable.");
  return s;
};
const footerNote = (t) => '<p class="note">' + e(t) + "</p>";
const linesFor = (t) =>
  t.lines.map((l) => l.month).join(", ") || "Unallocated advance";
const printReceipt = (d, t) => {
  const money = (n) => currency(d, n),
    related = d.transactions.filter(
      (x) => x.source === t.id || x.replaces === t.id,
    ),
    remaining = t.remaining ?? null;
  return (
    "<h2>" +
    e(d.settings.centre) +
    "</h2>" +
    fact("Receipt number", t.receipt) +
    fact("Student", t.studentLabel) +
    fact("Class", t.classLabel) +
    fact("Transaction", t.kind) +
    fact("Date", prettyDate(t.date)) +
    fact("Payment method", t.method) +
    fact("Cash movement", money(t.cash)) +
    t.lines.map((l) => fact(monthName(l.month), money(l.amount))).join("") +
    (!t.lines.length ? fact("Allocation", "Unallocated advance") : "") +
    (remaining !== null
      ? fact("Fee balance at posting", money(remaining))
      : "") +
    (t.source
      ? fact(
          "Original receipt",
          d.transactions.find((x) => x.id === t.source)?.receipt || t.source,
        )
      : "") +
    (t.replaces
      ? fact(
          "Corrects receipt",
          d.transactions.find((x) => x.id === t.replaces)?.receipt ||
            t.replaces,
        )
      : "") +
    (t.ref ? fact("Reference", t.ref) : "") +
    (t.note ? fact("Note", t.note) : "") +
    related
      .map((x) =>
        fact(
          x.kind + " · " + prettyDate(x.date),
          money(x.cash) + " · " + x.receipt,
        ),
      )
      .join("") +
    fact("Teacher", d.settings.teacher) +
    (d.settings.receiptNote ? "<p>" + e(d.settings.receiptNote) + "</p>" : "") +
    (d.settings.signature
      ? '<p class="signature">Authorised signature __________________</p>'
      : "")
  );
};
export function profileHTML(d, s, m) {
  const h = L.revision(s, m),
    bills = d.bills
      .filter((b) => b.sid === s.id)
      .sort((a, b) => b.month.localeCompare(a.month)),
    ts = d.transactions
      .filter((t) => t.sid === s.id)
      .slice()
      .reverse(),
    money = (n) => currency(d, n);
  return (
    '<div class="metrics">' +
    metric("Net payments received", money(L.sum(ts, (t) => t.cash)), "wallet") +
    metric(
      "Outstanding through " + monthName(m, true),
      money(
        L.sum(
          bills.filter((b) => b.month <= m),
          (b) => L.balances(d, b).due,
        ),
      ),
      "clock",
    ) +
    metric("Unallocated advance", money(L.credit(d, s.id)), "book") +
    metric(
      "Allocated to future months",
      money(
        L.sum(
          bills.filter((b) => b.month > L.current()),
          (b) => L.balances(d, b).paid,
        ),
      ),
      "calendar",
    ) +
    "</div>" +
    '<div class="two">' +
    panel(
      "Student details",
      fact("Student ID", s.id) +
        fact("Class", h ? L.className(d, h.cls) : "Not enrolled") +
        fact("Monthly fee", money(h?.fee || 0)) +
        fact("Status", h?.active ? "Active" : "Inactive") +
        fact("Joined", prettyDate(s.joined)) +
        fact("Guardian", s.guardian || "Not entered") +
        fact("Mobile", s.phone || "Not entered") +
        fact("Notes", s.notes || "None") +
        '<div class="actions">' +
        btn("Edit student", "studentform", arg("id", s.id)) +
        btn("Change class or fee", "promote", arg("id", s.id)) +
        btn(
          h?.active ? "Archive" : "Reactivate",
          "lifecycle",
          arg("id", s.id),
        ) +
        btn("Delete permanently", "delete", arg("id", s.id), "danger") +
        "</div>",
    ) +
    panel(
      "Class and fee history",
      table(
        ["Effective", "Class", "Fee", "Status"],
        s.history
          .map((v) =>
            tr([
              monthName(v.from, true),
              e(L.className(d, v.cls)),
              money(v.fee),
              v.active ? "Active" : "Inactive",
            ]),
          )
          .join(""),
      ) + btn("Generate reminder", "remind", arg("id", s.id)),
    ) +
    "</div>" +
    panel(
      "Fee months",
      table(
        [
          "Fee month",
          "Class",
          "Expected",
          "Received",
          "Outstanding",
          "Status",
          "",
        ],
        bills
          .map((b) => {
            const x = L.balances(d, b);
            return tr([
              monthName(b.month),
              e(b.classLabel),
              money(x.expected),
              money(x.paid),
              money(x.due),
              badge(x.status),
              btn(
                "Open",
                "bill",
                arg("id", s.id) + arg("month", b.month),
                "link",
              ),
            ]);
          })
          .join("") || none(7, "No bills yet."),
      ),
    ) +
    panel(
      "Complete payment history",
      table(
        ["Date", "Type", "Fee months", "Method", "Net cash", ""],
        ts
          .map((t) =>
            tr([
              prettyDate(t.date),
              e(t.kind),
              e(linesFor(t)),
              e(t.method),
              money(t.cash),
              btn("Receipt", "receipt", arg("id", t.id), "link"),
            ]),
          )
          .join("") || none(6, "No payments recorded."),
      ),
    )
  );
}
function payment(api, sid, m, source = null) {
  const { data: d, modal, change, toast } = api;
  if (!sid) {
    if (!d.students.length) {
      modal(
        "Record payment",
        "<p>Add or import a student before recording a payment.</p>" +
          btn("Import students", "import"),
      );
      return;
    }
    modal(
      "Choose a student",
      field(
        "Student",
        select(
          "sid",
          d.students.map((s) => [s.id, s.name]),
        ),
      ),
      (v) => payment(api, v.sid, m),
      "Continue",
    );
    return;
  }
  const s = lookup(d, sid),
    b = L.billFor(d, s, m),
    due = L.balances(d, b).due,
    id = L.uid(),
    money = (n) => currency(d, n);
  const allocRow = (key, amount) => {
    const ob = L.billFor(d, s, key),
      left = L.balances(d, ob).due;
    return (
      "<label><span>" +
      e(monthName(key)) +
      " · " +
      money(left) +
      " due</span>" +
      number(
        "alloc_" + key,
        rupees(amount),
        'aria-label="Allocation ' + key + '"',
      ) +
      "</label>"
    );
  };
  const choices = d.bills
    .filter((b) => b.sid === sid && b.month !== m && L.balances(d, b).due > 0)
    .map((b) => b.month)
    .sort();
  const html =
    '<div class="muted-box"><b>' +
    e(s.name) +
    "</b>" +
    fact(monthName(m), money(due) + " remaining") +
    "</div>" +
    field(
      "Amount received",
      number(
        "amount",
        source ? rupees(source.cash) : due ? rupees(due) : "",
        'required min=".01"',
      ),
    ) +
    '<div class="formgrid">' +
    field(
      "Payment date",
      date("date", source?.date || L.today(), 'max="' + L.today() + '"'),
    ) +
    field(
      "Payment method",
      select("method", L.methods, source?.method || "Cash"),
    ) +
    "</div>" +
    "<details " +
    (source ? "open" : "") +
    "><summary>Allocations, advance and payment details</summary>" +
    field(
      "Use payment for",
      select(
        "mode",
        [
          ["month", "Selected fee month"],
          ["split", "Split across months and advance"],
          ["credit", "Use existing advance balance"],
          ["hold", "Keep all as advance"],
        ],
        source ? "split" : "month",
      ),
    ) +
    '<p class="sub">For a split, enter each month’s share. The remainder stays as credit. Available advance: ' +
    money(L.credit(d, sid)) +
    '.</p><div class="allocs">' +
    [...new Set([m, ...choices, ...(source?.lines.map((l) => l.month) || [])])]
      .map((key) =>
        allocRow(
          key,
          source ? source.lines.find((l) => l.month === key)?.amount || 0 : 0,
        ),
      )
      .join("") +
    '</div><div class="formgrid">' +
    field("Additional fee month", input("extra", "month", m)) +
    btn("Add fee month", "addmonth") +
    "</div>" +
    field(
      "Reference number",
      input("ref", "text", source?.ref || "", 'maxlength="120"'),
    ) +
    field("Notes", textarea("note", source?.note || "", 'maxlength="500"')) +
    check("duplicate", "I confirm this is a separate identical payment.") +
    "</details>" +
    (source
      ? field(
          "Reason for correction",
          input("reason", "text", "", 'required maxlength="500"'),
        )
      : "");
  modal(
    source ? "Correct payment" : "Record payment",
    html,
    async (v) => {
      const amount = L.paise(v.amount),
        mode = v.mode;
      let lines =
        mode === "month"
          ? [{ month: m, amount }]
          : mode === "hold"
            ? []
            : Object.entries(v)
                .filter(
                  ([k, val]) =>
                    k.startsWith("alloc_") && val && L.paise(val) > 0,
                )
                .map(([k, val]) => ({
                  month: k.slice(6),
                  amount: L.paise(val),
                }));
      await change(
        (n) => {
          if (source) {
            const original = n.transactions.find((x) => x.id === source.id);
            L.unwind(
              n,
              original.id,
              original.cash,
              original.date,
              v.reason,
              "Reversal",
            );
          }
          const t = L.record(n, {
            sid,
            date: v.date,
            method: v.method,
            amount,
            lines,
            kind: mode === "credit" ? "Allocate credit" : "Payment",
            id,
            ref: v.ref,
            note: v.note,
            allowDuplicate: !!v.duplicate || !!source,
          });
          if (source) {
            t.replaces = source.id;
            L.audit(n, "Payment corrected", {
              original: source.id,
              replacement: t.id,
              reason: v.reason,
            });
          }
        },
        { snapshot: !!source },
      );
      toast(
        source
          ? "Correction recorded with the original receipt preserved."
          : "Payment recorded.",
      );
    },
    source ? "Confirm correction" : "Confirm payment",
  );
  forms().querySelector("[data-act=addmonth]").onclick = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    try {
      const f = forms(),
        key = f.elements.extra.value;
      L.requireThat(
        L.monthOK(key) && L.billFor(d, s, key),
        "Choose an eligible fee month.",
      );
      L.requireThat(
        !f.elements["alloc_" + key],
        "That month is already listed.",
      );
      f.querySelector(".allocs").insertAdjacentHTML(
        "beforeend",
        allocRow(key, 0),
      );
      if (f.elements.mode.value === "month") f.elements.mode.value = "split";
    } catch (err) {
      forms().querySelector(".error").textContent = err.message;
    }
  };
}
function reminder(api, s, receipt) {
  const { data: d, month: m, modal, toast } = api,
    pending = d.bills
      .filter((b) => b.sid === s.id && b.month <= m && L.balances(d, b).due > 0)
      .sort((a, b) => a.month.localeCompare(b.month));
  if (!receipt)
    L.requireThat(
      pending.length,
      "There are no outstanding fees through the selected month.",
    );
  const params = {
    student: s.name,
    amount: currency(
      d,
      receipt ? receipt.cash : L.sum(pending, (b) => L.balances(d, b).due),
    ),
    months: pending.map((b) => monthName(b.month)).join(", "),
    date: receipt ? prettyDate(receipt.date) : prettyDate(L.today()),
    receipt: receipt?.receipt || "",
    centre: d.settings.centre,
  };
  const template = receipt ? d.settings.ack : d.settings.reminder;
  const body = template.replace(
    /\{(student|amount|months|date|receipt|centre)\}/g,
    (_, k) => params[k],
  );
  modal(
    receipt ? "Payment acknowledgement" : "Fee reminder",
    field("Message", textarea("message", body, 'rows="8"')) +
      '<div class="actions">' +
      btn("Copy message", "copymessage") +
      btn("Open WhatsApp", "whatsapp", "", "primary") +
      "</div>",
  );
  forms().querySelector("[data-act=copymessage]").onclick = async (ev) => {
    ev.stopPropagation();
    try {
      await navigator.clipboard.writeText(forms().elements.message.value);
      toast("Message copied.");
    } catch {
      forms().elements.message.select();
      toast("Use Copy on the selected message.");
    }
  };
  forms().querySelector("[data-act=whatsapp]").onclick = (ev) => {
    ev.stopPropagation();
    let phone = s.phone.replace(/\D/g, "");
    if (phone.length === 10) phone = "91" + phone;
    window.open(
      "https://wa.me/" +
        phone +
        "?text=" +
        encodeURIComponent(forms().elements.message.value),
      "_blank",
      "noopener,noreferrer",
    );
  };
}
async function restore(api, snapshot) {
  const { modal, change, data: d, demo, toast } = api;
  L.requireThat(!demo, "Exit the demo and open your own ledger first.");
  const slot = snapshot ? await api.getSnapshot() : null;
  if (snapshot) L.requireThat(slot, "No local snapshot is available.");
  modal(
    snapshot ? "Restore local snapshot" : "Restore encrypted backup",
    (snapshot
      ? footerNote(
          "Snapshot created " +
            new Date(slot.at).toLocaleString("en-GB", {
              timeZone: "Asia/Kolkata",
            }),
        )
      : field(
          "Encrypted backup",
          input(
            "file",
            "file",
            "",
            'required accept=".stmbackup,application/json"',
          ),
        )) +
      field(
        "Password used for this backup",
        input("password", "password", "", 'required autocomplete="off"'),
      ),
    async (v, f) => {
      let envelope = slot?.envelope;
      if (!envelope) {
        const file = f.elements.file.files[0];
        L.requireThat(
          file && file.size < 40000000,
          "Choose a backup under 40 MB.",
        );
        envelope = JSON.parse(await file.text());
      }
      const restored = (await unseal(envelope, v.password)).data;
      L.requireThat(api.getData() === d, "Session changed. Reopen restore.");
      const ids = new Set(d.transactions.map((t) => t.id)),
        same = restored.transactions.filter((t) => ids.has(t.id)).length,
        studentIds = new Set(d.students.map((s) => s.id));
      modal(
        "Confirm ledger replacement",
        footerNote(
          "The backup will replace the entire current ledger. A local snapshot of the current ledger will be kept.",
        ) +
          fact("Students in backup", restored.students.length) +
          fact(
            "Matching student IDs",
            restored.students.filter((s) => studentIds.has(s.id)).length,
          ) +
          fact("Transactions in backup", restored.transactions.length) +
          fact("Matching transaction IDs", same) +
          fact(
            "Bills / expenses",
            restored.bills.length + " / " + restored.expenses.length,
          ) +
          field(
            "Type RESTORE to replace",
            input("confirm", "text", "", 'required pattern="RESTORE"'),
          ),
        async (w) => {
          L.requireThat(w.confirm === "RESTORE", "Type RESTORE to confirm.");
          await change(
            (n) => {
              Object.assign(n, restored);
              L.audit(n, "Backup restoration", {
                students: restored.students.length,
                transactions: restored.transactions.length,
                source: snapshot ? "Local snapshot" : "External file",
              });
            },
            { snapshot: true },
          );
          toast("Ledger restored under this device’s current password.");
        },
        "Replace ledger",
      );
    },
    "Validate and preview",
  );
}
export async function openAction(api, a, ds) {
  const { data: d, month: m, modal, change, toast, navigate } = api,
    id = ds.id,
    period = ds.month || m,
    money = (n) => currency(d, n);
  if (a === "pay") {
    payment(api, id, period);
    return;
  }
  if (a === "restore" || a === "snapshot") {
    await restore(api, a === "snapshot");
    return;
  }
  if (a === "import") {
    modal(
      "Import students",
      footerNote(
        "Choose your private CSV or paste rows below. Columns: name, class, monthly_fee. Existing name and class matches are skipped.",
      ) +
        field(
          "Private CSV file",
          input("file", "file", "", 'accept=".csv,.tsv,.txt,text/csv"'),
        ) +
        field(
          "Or paste rows",
          textarea("rows", "", 'placeholder="name,class,monthly_fee" rows="5"'),
        ) +
        field(
          "Bill these students from",
          date("joined", d.settings.start + "-01"),
        ),
      async (v, f) => {
        const file = f.elements.file.files[0];
        L.requireThat(
          !file || file.size <= 2000000,
          "Choose a file under 2 MB.",
        );
        const entries = L.parseImport(file ? await file.text() : v.rows);
        const copy = structuredClone(d),
          preview = L.importRows(copy, entries, v.joined);
        L.requireThat(api.getData() === d, "Session changed. Reopen import.");
        modal(
          "Review student import",
          fact("Students to add", preview.added) +
            fact("Existing matches skipped", preview.skipped) +
            fact("Billing begins", prettyDate(v.joined)) +
            table(
              ["Name", "Class", "Monthly fee"],
              entries
                .map((r) => tr([e(r.name), e(r.cls), money(r.fee)]))
                .join(""),
            ),
          async () => {
            await change((n) => L.importRows(n, entries, v.joined), {
              snapshot: true,
            });
            toast(preview.added + " students imported.");
          },
          "Import " + preview.added + " students",
        );
      },
      "Preview import",
    );
    return;
  }
  if (a === "studentform") {
    const s = id ? lookup(d, id) : null,
      v = s ? L.revision(s, m) || s.history[0] : null,
      cls = v?.cls || d.classes[0].id;
    modal(
      s ? "Edit student" : "Add student",
      field(
        "Full name",
        input("name", "text", s?.name || "", 'required maxlength="120"'),
      ) +
        (s
          ? footerNote(
              "Use Change class or fee on the profile for effective-dated revisions.",
            )
          : '<div class="formgrid">' +
            field("Class", select("cls", classOpts(d), cls)) +
            field(
              "Monthly fee",
              number(
                "fee",
                rupees(d.classes.find((c) => c.id === cls).fee),
                "required",
              ),
            ) +
            "</div>" +
            field("Joining date", date("joined", L.today()))) +
        field(
          "Guardian name",
          input("guardian", "text", s?.guardian || "", 'maxlength="120"'),
        ) +
        field(
          "Guardian mobile",
          input("phone", "tel", s?.phone || "", 'maxlength="25"'),
        ) +
        field("Notes", textarea("notes", s?.notes || "", 'maxlength="1500"')),
      async (v) => {
        await change((n) => {
          if (!id) L.addStudent(n, { ...v, fee: L.paise(v.fee) });
          else {
            const st = lookup(n, id);
            const before = {
              name: st.name,
              guardian: st.guardian,
              phone: st.phone,
              notes: st.notes,
            };
            L.requireThat(
              !v.phone || /^[+()\d\s-]{7,25}$/.test(v.phone),
              "Check the guardian mobile number.",
            );
            Object.assign(st, {
              name: L.label(v.name),
              guardian: L.label(v.guardian, 120, true),
              phone: L.label(v.phone, 25, true),
              notes: L.label(v.notes, 1500, true),
            });
            L.audit(n, "Student details edited", {
              student: id,
              before,
              after: {
                name: st.name,
                guardian: st.guardian,
                phone: st.phone,
                notes: st.notes,
              },
            });
          }
        });
        toast("Student saved.");
      },
    );
    if (!s)
      forms().elements.cls.onchange = (ev) => {
        forms().elements.fee.value = rupees(
          d.classes.find((c) => c.id === ev.target.value).fee,
        );
      };
    return;
  }
  if (a === "bill") {
    const s = lookup(d, id),
      b = L.billFor(d, s, period),
      x = L.balances(d, b);
    const entries = d.transactions.filter((t) =>
      t.lines.some((l) => l.bill === b?.id),
    );
    modal(
      monthName(period) + " fee",
      fact("Student", s.name) +
        fact("Status", x.status) +
        fact("Base fee", money(x.base)) +
        fact("Adjusted fee", money(x.expected)) +
        fact("Received", money(x.paid)) +
        fact("Remaining", money(x.due)) +
        (b?.adjust || [])
          .map((z) => fact(z.type + " · " + z.reason, money(z.delta)))
          .join("") +
        entries
          .map(
            (t) =>
              '<div class="listline">' +
              e(prettyDate(t.date)) +
              " " +
              btn(e(t.kind) + " receipt", "receipt", arg("id", t.id), "link") +
              "</div>",
          )
          .join("") +
        '<div class="actions">' +
        (x.due
          ? btn(
              "Mark as paid",
              "pay",
              arg("id", id) + arg("month", period),
              "primary",
            )
          : "") +
        (b
          ? btn("Adjust fee", "adjust", arg("id", id) + arg("month", period))
          : "") +
        btn("Student profile", "profile", arg("id", id)) +
        "</div>",
    );
    return;
  }
  if (a === "adjust") {
    const s = lookup(d, id),
      b = L.billFor(d, s, period);
    L.requireThat(b, "No eligible bill.");
    modal(
      "Adjust monthly fee",
      fact("Student and month", s.name + " · " + monthName(period)) +
        fact("Outstanding", money(L.balances(d, b).due)) +
        field(
          "Adjustment",
          select("type", [
            "Discount",
            "Concession",
            "Waiver",
            "Additional fee",
          ]),
        ) +
        field(
          "Amount (waiver uses full balance)",
          number("amount", "0", "required"),
        ) +
        field(
          "Reason",
          input("reason", "text", "", 'required maxlength="500"'),
        ),
      async (v) => {
        await change(
          (n) =>
            L.adjust(
              n,
              L.billFor(n, lookup(n, id), period, true),
              v.type,
              L.paise(v.amount),
              v.reason,
            ),
          { snapshot: true },
        );
        toast("Fee adjustment recorded.");
      },
      "Confirm adjustment",
    );
    return;
  }
  if (a === "remind") {
    reminder(api, lookup(d, id));
    return;
  }
  if (a === "receipt") {
    const t = d.transactions.find((x) => x.id === id);
    L.requireThat(t, "Receipt unavailable.");
    const html = printReceipt(d, t);
    modal(
      "Tuition fee receipt",
      html +
        '<div class="actions">' +
        btn("Print / PDF", "printreceipt") +
        btn("Share receipt", "sharereceipt") +
        (t.cash > 0 ? btn("Acknowledgement", "ack", arg("id", id)) : "") +
        (["Payment", "Allocate credit"].includes(t.kind)
          ? btn("Reverse", "reverse", arg("id", id))
          : "") +
        (t.kind === "Payment"
          ? btn("Refund", "refund", arg("id", id)) +
            btn("Correct", "correct", arg("id", id))
          : "") +
        "</div>",
    );
    forms().querySelector("[data-act=printreceipt]").onclick = (ev) => {
      ev.stopPropagation();
      api.showPrint("Tuition fee receipt", html);
    };
    forms().querySelector("[data-act=sharereceipt]").onclick = async (ev) => {
      ev.stopPropagation();
      const wrapper = document.createElement("div");
      wrapper.innerHTML = html
        .replaceAll("</div>", "</div>\n")
        .replaceAll("</span>", "</span> ");
      const text = wrapper.textContent;
      try {
        if (navigator.share)
          await navigator.share({ title: "Tuition fee receipt", text });
        else {
          await navigator.clipboard.writeText(text);
          toast("Receipt copied for sharing.");
        }
      } catch (err) {
        if (err.name !== "AbortError")
          toast("Use Print / PDF to save and share this receipt.");
      }
    };
    return;
  }
  if (["ack", "refund", "reverse", "correct"].includes(a)) {
    const t = d.transactions.find((x) => x.id === id);
    L.requireThat(t, "Original receipt unavailable.");
    if (a === "ack") {
      reminder(api, lookup(d, t.sid), t);
      return;
    }
    if (a === "correct") {
      L.requireThat(
        !d.transactions.some((v) => v.source === id),
        "This receipt has prior adjustments. Use its current balance for a refund or enter a new payment.",
      );
      payment(api, t.sid, t.lines[0]?.month || m, t);
      return;
    }
    const linked = d.transactions.filter((x) => x.source === id),
      left =
        t.kind === "Payment"
          ? t.cash + L.sum(linked, (x) => x.cash)
          : L.sum(t.lines, (l) => l.amount) +
            L.sum(linked, (x) => L.sum(x.lines, (l) => l.amount));
    L.requireThat(left > 0, "This receipt has already been fully adjusted.");
    modal(
      a === "refund" ? "Refund payment" : "Reverse transaction",
      fact("Student", t.studentLabel) +
        fact("Original receipt", t.receipt) +
        field(
          "Amount",
          number(
            "amount",
            rupees(left),
            a === "reverse" ? "readonly" : "required",
          ),
        ) +
        field(
          "Adjustment date",
          date(
            "date",
            L.today(),
            'min="' + e(t.date) + '" max="' + L.today() + '"',
          ),
        ) +
        field(
          "Reason",
          input("reason", "text", "", 'required maxlength="500"'),
        ) +
        footerNote(
          "The original receipt stays in the register. A linked adjustment records this change.",
        ),
      async (v) => {
        await change(
          (n) =>
            L.unwind(
              n,
              id,
              L.paise(v.amount),
              v.date,
              v.reason,
              a === "refund" ? "Refund" : "Reversal",
            ),
          { snapshot: true },
        );
        toast("Adjustment recorded.");
      },
      "Confirm " + (a === "refund" ? "refund" : "reversal"),
    );
    return;
  }
  if (a === "promote" || a === "lifecycle") {
    const now = L.current(),
      s = id ? lookup(d, id) : null,
      h = s ? L.revision(s, now) || s.history[0] : null,
      from = now,
      next = L.addMonth(now, 1),
      cls = h?.cls || d.classes[0].id;
    modal(
      a === "lifecycle"
        ? h.active
          ? "Archive student"
          : "Reactivate student"
        : "Class and fee changes",
      (s
        ? fact("Student", s.name)
        : field(
            "Select students",
            '<select multiple required name="students" size="6">' +
              d.students
                .map(
                  (st) =>
                    '<option value="' +
                    e(st.id) +
                    '">' +
                    e(st.name) +
                    "</option>",
                )
                .join("") +
              "</select>",
          ) +
          btn("Select entire class", "selectclass") +
          field("Class to select", select("source", classOpts(d)))) +
        field("Effective month", monthField("from", next)) +
        (a === "lifecycle"
          ? footerNote(
              (h.active ? "Billing stops" : "Billing resumes") +
                " from the effective month.",
            )
          : field(
              "Destination",
              select(
                "target",
                [...classOpts(d), ["archive", "Completed / archive"]],
                cls,
              ),
            ) +
            field(
              "New monthly fee",
              number("fee", rupees(h?.fee ?? d.classes[0].fee), "required"),
            )) +
        footerNote(
          "Past fee months retain their original class and rate. Months with posted payments or adjustments are protected.",
        ),
      async (v, f) => {
        const ids = s
          ? [s.id]
          : Array.from(f.elements.students.selectedOptions, (o) => o.value);
        L.requireThat(ids.length, "Select at least one student.");
        await change(
          (n) => {
            for (const sid of ids) {
              const st = lookup(n, sid),
                old = L.revision(st, v.from) || st.history[0],
                arch = v.target === "archive",
                active = a === "lifecycle" ? !h.active : !arch;
              L.revise(
                n,
                st,
                v.from,
                a === "lifecycle" || arch ? old.cls : v.target,
                a === "lifecycle" || arch ? old.fee : L.paise(v.fee),
                active,
                !active
                  ? "Student archived"
                  : !old.active
                    ? "Student reactivated"
                    : "Class promotion or fee revision",
              );
            }
          },
          { snapshot: true },
        );
        toast("Effective changes recorded for " + ids.length + " student(s).");
      },
      "Confirm changes",
    );
    if (!s)
      forms().querySelector("[data-act=selectclass]").onclick = (ev) => {
        ev.stopPropagation();
        for (const o of forms().elements.students.options)
          o.selected =
            L.revision(lookup(d, o.value), forms().elements.from.value)?.cls ===
            forms().elements.source.value;
      };
    if (forms().elements.target)
      forms().elements.target.onchange = (ev) => {
        const c = d.classes.find((c) => c.id === ev.target.value);
        if (c) forms().elements.fee.value = rupees(c.fee);
      };
    return;
  }
  if (a === "delete") {
    const s = lookup(d, id);
    modal(
      "Permanently delete student",
      footerNote(
        "This removes the student, all bills, receipts and payments from the live ledger and changes historical totals. Archive to preserve the register. Existing external backups may still contain this student.",
      ) +
        field(
          "Type the full student name to confirm",
          input("name", "text", "", "required"),
        ),
      async (v) => {
        L.requireThat(v.name === s.name, "The name does not match.");
        await change(
          (n) => {
            n.students = n.students.filter((st) => st.id !== id);
            n.bills = n.bills.filter((b) => b.sid !== id);
            n.transactions = n.transactions.filter((t) => t.sid !== id);
            L.audit(n, "Student permanently deleted", { student: id });
          },
          { snapshot: true },
        );
        navigate("students");
      },
      "Delete permanently",
    );
    return;
  }
  if (a === "expense") {
    modal(
      "Add expense",
      field("Date", date("date", L.today(), 'max="' + L.today() + '"')) +
        field("Category", select("category", L.categories)) +
        field("Amount", number("amount", "", 'required min=".01"')) +
        field("Description", textarea("description", "", 'maxlength="500"')),
      async (v) => {
        const amount = L.paise(v.amount);
        L.requireThat(
          amount && L.dateOK(v.date) && v.date <= L.today(),
          "Check the date and amount.",
        );
        await change((n) => {
          const item = {
            id: L.uid(),
            date: v.date,
            category: v.category,
            amount,
            description: L.label(v.description, 500, true),
          };
          n.expenses.push(item);
          L.audit(n, "Expense recorded", item);
        });
        toast("Expense saved.");
      },
    );
    return;
  }
  if (a === "classform") {
    const c = d.classes.find((c) => c.id === id);
    modal(
      c ? "Edit class" : "Add class",
      field(
        "Class name",
        input("name", "text", c?.name || "", 'required maxlength="60"'),
      ) +
        field(
          "Default monthly fee",
          number("fee", c ? rupees(c.fee) : "", "required"),
        ) +
        footerNote(
          "The default applies when adding a student. Use class and fee changes for existing enrolments.",
        ),
      async (v) => {
        await change(
          (n) => {
            const name = L.label(v.name, 60),
              fee = L.paise(v.fee);
            L.requireThat(
              !n.classes.some(
                (k) =>
                  k.id !== id && k.name.toLowerCase() === name.toLowerCase(),
              ),
              "This class already exists.",
            );
            const cl = n.classes.find((k) => k.id === id);
            const before = cl ? { ...cl } : null;
            if (cl) Object.assign(cl, { name, fee });
            else n.classes.push({ id: L.uid(), name, fee });
            L.audit(n, "Class defaults changed", { before, name, fee });
          },
          { snapshot: true },
        );
      },
    );
    return;
  }
  if (a === "preferences") {
    const s = d.settings;
    modal(
      "Ledger preferences",
      field(
        "Tuition centre",
        input("centre", "text", s.centre, 'required maxlength="120"'),
      ) +
        field(
          "Teacher name",
          input("teacher", "text", s.teacher, 'required maxlength="120"'),
        ) +
        '<div class="formgrid">' +
        field(
          "Currency",
          select(
            "currency",
            [
              ["INR", "Indian rupee (INR)"],
              ["USD", "US dollar (USD)"],
              ["GBP", "British pound (GBP)"],
              ["EUR", "Euro (EUR)"],
            ],
            s.currency,
          ),
        ) +
        field("Theme", select("theme", ["Light", "Dark", "System"], s.theme)) +
        field(
          "Academic year starts",
          select(
            "academic",
            Array.from({ length: 12 }, (_, i) => [
              i + 1,
              monthName("2024-" + String(i + 1).padStart(2, "0")).split(" ")[0],
            ]),
            s.academic,
          ),
        ) +
        field(
          "Monthly due day",
          input("due", "number", s.due, 'required min="1" max="31"'),
        ) +
        field(
          "Lock after minutes",
          input("lock", "number", s.lock, 'required min="1" max="120"'),
        ) +
        "</div>" +
        field(
          "Non-billable months (1 to 12, comma separated)",
          input("skip", "text", s.skip.join(", ")),
        ) +
        footerNote(
          "Set the billing calendar before importing to apply it from the start. Later changes take effect next month. Currency changes the displayed unit without converting amounts.",
        ) +
        check("weekly", "Remind me weekly to back up", s.weekly),
      async (v) => {
        const skip = [
          ...new Set(
            v.skip
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean)
              .map(Number),
          ),
        ];
        await change(
          (n) => {
            const before = structuredClone(n.settings);
            L.setBillingCalendar(n, Number(v.due), skip);
            Object.assign(n.settings, {
              centre: L.label(v.centre),
              teacher: L.label(v.teacher),
              currency: v.currency,
              theme: v.theme,
              academic: Number(v.academic),
              due: Number(v.due),
              lock: Number(v.lock),
              skip,
              weekly: !!v.weekly,
            });
            L.audit(n, "Settings changed", {
              before,
              after: { ...n.settings },
            });
          },
          { snapshot: true },
        );
      },
    );
    return;
  }
  if (a === "templates") {
    const s = d.settings;
    modal(
      "Messages and receipts",
      footerNote(
        "Available fields: {student}, {amount}, {months}, {date}, {receipt}, {centre}.",
      ) +
        field(
          "Reminder",
          textarea("reminder", s.reminder, 'required maxlength="2000"'),
        ) +
        field(
          "Acknowledgement",
          textarea("ack", s.ack, 'required maxlength="2000"'),
        ) +
        field(
          "Receipt footer",
          textarea("receiptNote", s.receiptNote, 'maxlength="500"'),
        ) +
        check("signature", "Show signature area", s.signature),
      async (v) => {
        await change((n) =>
          Object.assign(n.settings, {
            reminder: L.label(v.reminder, 2000),
            ack: L.label(v.ack, 2000),
            receiptNote: L.label(v.receiptNote, 500, true),
            signature: !!v.signature,
          }),
        );
      },
    );
    return;
  }
  if (a === "password") {
    modal(
      "Change ledger password",
      field(
        "Current password",
        input(
          "old",
          "password",
          "",
          'required autocomplete="current-password"',
        ),
      ) +
        field(
          "New password",
          input(
            "next",
            "password",
            "",
            'required minlength="12" maxlength="512" autocomplete="new-password"',
          ),
        ) +
        field(
          "Confirm new password",
          input(
            "confirm",
            "password",
            "",
            'required autocomplete="new-password"',
          ),
        ) +
        footerNote(
          "Earlier external backups still need the old password. A fresh local snapshot uses the new password.",
        ),
      (v) => api.changePassword(v.old, v.next, v.confirm),
      "Change password",
    );
    return;
  }
}
