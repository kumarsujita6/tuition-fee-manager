import * as L from "./ledger.js";
import * as V from "./vault.js";
import * as U from "./ui.js";
import * as Views from "./views.js";
import { monthName, report, prettyDate } from "./reports.js";
import { csv, workbook, download } from "./exports.js";
import { openAction, profileHTML } from "./forms.js";
const root = document.querySelector("#app"),
  dialog = document.querySelector("#dialog"),
  notice = document.querySelector("#notice"),
  printArea = document.querySelector("#print");
const { e, icon, brand, btn, arg, input, field, nav } = U;
let data = null,
  session = null,
  revision = 0,
  demo = false,
  exists = false,
  busy = false,
  epoch = 0,
  lastActive = Date.now(),
  fold = false,
  month = L.current(),
  notifyTimer,
  handler = null;
let filters = {
  search: "",
  cls: "",
  sid: "",
  status: "",
  report: "Monthly fee register",
};
const route = () => {
  const [page, id] = location.hash.slice(1).split("/");
  return {
    page: page === "profile" || Object.hasOwn(nav, page) ? page : "dashboard",
    id,
  };
};
function toast(message) {
  notice.textContent = message;
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => (notice.textContent = ""), 5000);
}
function close() {
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  handler = null;
}
dialog.addEventListener("cancel", () => {
  handler = null;
});
function modal(title, body, onSubmit, ok = "Save", extras = "") {
  close();
  handler = onSubmit;
  dialog.innerHTML =
    '<div class="panel-head"><h2 id="dialogtitle">' +
    e(title) +
    "</h2>" +
    btn(icon("close"), "close", 'aria-label="Close"', "plain") +
    '</div><form id="modalform">' +
    body +
    '<p class="error" role="alert"></p><footer>' +
    extras +
    (onSubmit
      ? btn("Cancel", "close") +
        '<button class="primary" type="submit">' +
        e(ok) +
        "</button>"
      : "") +
    "</footer></form>";
  dialog.setAttribute("aria-labelledby", "dialogtitle");
  dialog.showModal();
}
async function change(fn, { snapshot = false, keep = false } = {}) {
  if (busy) throw Error("A save is already in progress.");
  if (!data) throw Error("Unlock your ledger first.");
  busy = true;
  const generation = epoch,
    clone = structuredClone(data);
  try {
    const result = await fn(clone);
    L.accrue(clone);
    V.validate(clone);
    if (!demo) {
      const encrypted = await V.seal(clone, session);
      if (generation !== epoch) throw Error("Session locked.");
      const ver = await V.commit(encrypted, revision, { snapshot });
      if (generation !== epoch) return;
      revision = ver;
    }
    if (generation !== epoch) return;
    data = clone;
    if (!keep) close();
    render();
    return result;
  } finally {
    busy = false;
  }
}
async function lock() {
  epoch++;
  root.replaceChildren();
  data = null;
  session = null;
  revision = 0;
  demo = false;
  month = L.current();
  filters = {
    search: "",
    cls: "",
    sid: "",
    status: "",
    report: "Monthly fee register",
  };
  close();
  printArea.replaceChildren();
  notice.textContent = "";
  document.body.classList.remove("dark");
  if (location.hash)
    history.replaceState(null, "", location.pathname + location.search);
  exists = Boolean(await V.readSlot());
  gate();
}
function gate() {
  const subtitle = exists ? "Unlock your ledger" : "Create your private ledger";
  root.innerHTML =
    '<main class="welcome"><div class="welcome-frame"><section class="welcome-art">' +
    brand() +
    "<div><h1>Your tuition<br>fee register.</h1><p>Keep each student’s fees, receipts and outstanding dues together.</p></div><footer>" +
    icon("shield") +
    ' Encrypted on this device</footer></section><section class="welcome-form"><h2>' +
    subtitle +
    "</h2><p>" +
    e(
      exists
        ? "Enter your password to continue on this device."
        : "Choose your password and the first month you want to track. You can import your students after setup.",
    ) +
    '</p><form id="gateform">' +
    field(
      "Ledger password",
      input(
        "password",
        "password",
        "",
        'required maxlength="512" autocomplete="' +
          (exists ? "current-password" : "new-password") +
          '"' +
          (exists
            ? ""
            : ' minlength="12" placeholder="At least 12 characters"'),
      ),
    ) +
    (exists
      ? ""
      : field(
          "Confirm password",
          input(
            "confirm",
            "password",
            "",
            'required autocomplete="new-password"',
          ),
        ) +
        field(
          "First billing month",
          input(
            "start",
            "month",
            L.current(),
            'required min="1900-01" max="' + L.current() + '"',
          ),
        ) +
        "<small>Keep this password safe. It is also needed to open encrypted backups.</small>") +
    '<p class="error" role="alert"></p><button class="primary" type="submit">' +
    (exists ? "Unlock ledger" : "Create encrypted ledger") +
    '</button></form><div class="actions">' +
    btn("Explore fictional demo", "demo", "", "link") +
    "</div></section></div></main>";
}
function theme() {
  document.body.classList.toggle(
    "dark",
    data?.settings.theme === "Dark" ||
      (data?.settings.theme === "System" &&
        matchMedia("(prefers-color-scheme:dark)").matches),
  );
}
matchMedia("(prefers-color-scheme:dark)").addEventListener("change", theme);
function navigate(page) {
  close();
  if (location.hash === "#" + page) render();
  else location.hash = page;
}
function render() {
  if (!data) {
    gate();
    return;
  }
  theme();
  const { page, id } = route(),
    active = page === "profile" ? "students" : page;
  const title = page === "profile" ? "Student profile" : nav[page],
    s = data.students.find((v) => v.id === id);
  const sub = {
    dashboard: "An overview of your tuition collections.",
    tracker: "Record payments against the right fee month.",
    students: "Class groups and individual student records.",
    annual: "A full year of fee obligations and collections.",
    transactions: "Receipts, refunds and changes to your ledger.",
    reports: "Review and export your financial records.",
    expenses: "Track your teaching costs and net income.",
    settings: "Your ledger, billing preferences and backups.",
    profile: s?.name || "Student details",
  }[page];
  const links = Object.entries(nav)
    .map(
      ([k, v], i) =>
        (i === 4 ? '<div class="navgroup">Management</div>' : "") +
        '<a class="nav ' +
        (k === active ? "active" : "") +
        '" href="#' +
        k +
        '" aria-label="' +
        v +
        '" ' +
        (k === active ? 'aria-current="page"' : "") +
        ">" +
        icon(k) +
        "<span>" +
        v +
        "</span></a>",
    )
    .join("");
  const monthnav =
    '<div class="monthnav">' +
    btn(icon("left"), "prev", 'aria-label="Previous month"', "plain") +
    input(
      "period",
      "month",
      month,
      'aria-label="Selected month and year" min="1900-01" max="2099-12"',
    ) +
    btn(icon("right"), "next", 'aria-label="Next month"', "plain") +
    "</div>";
  const body =
    page === "dashboard"
      ? Views.dashboard(data, month)
      : page === "tracker" || page === "students"
        ? Views.tracker(data, month, filters, page === "students")
        : page === "annual"
          ? Views.annualView(data, month, filters)
          : page === "transactions"
            ? Views.transactions(data, month)
            : page === "reports"
              ? Views.reports(data, month, filters)
              : page === "expenses"
                ? Views.expenses(data, month)
                : page === "settings"
                  ? Views.settings(data)
                  : s
                    ? profileHTML(data, s, month)
                    : "<p>Student record unavailable.</p>";
  const banner = demo
    ? '<div class="banner">Fictional demo · changes last until you leave.' +
      btn("Exit demo", "lock", "", "link") +
      "</div>"
    : page === "dashboard" && !data.students.length
      ? '<div class="banner">Your ledger is ready for your student list.' +
        btn("Import students", "import", "", "link") +
        "</div>"
      : page === "dashboard" &&
          data.settings.weekly &&
          (!data.settings.lastBackup ||
            Date.parse(L.today()) - Date.parse(data.settings.lastBackup) >=
              7 * 86400000)
        ? '<div class="banner">Your weekly encrypted backup is due.' +
          btn("Back up", "backup", "", "link") +
          "</div>"
        : "";
  root.innerHTML =
    '<a href="#maincontent" class="skip" data-act="skip">Skip to content</a><div class="shell ' +
    (fold ? "fold" : "") +
    '"><aside class="sidebar">' +
    brand() +
    '<div class="navgroup">Workspace</div><nav>' +
    links +
    '</nav><div class="sidebottom">' +
    btn(icon("lock") + "<span> Lock ledger</span>", "lock", "", "nav") +
    '</div></aside><div class="work"><header class="topbar">' +
    btn(
      icon("menu"),
      "fold",
      'aria-label="Collapse or expand sidebar"',
      "plain collapse",
    ) +
    "<span>" +
    e(data.settings.centre) +
    "</span>" +
    btn(
      icon("lock") + " " + (demo ? "Demo" : "Lock ledger"),
      "lock",
      "",
      "plain lock",
    ) +
    '</header><main class="content" id="maincontent" tabindex="-1"><div class="heading"><div><h1>' +
    e(title) +
    "</h1><p>" +
    e(sub) +
    '</p></div><div class="topactions">' +
    (page === "settings" ? "" : monthnav) +
    (page === "dashboard"
      ? btn(icon("plus") + "Record payment", "pay", "", "primary")
      : "") +
    "</div></div>" +
    banner +
    body +
    '</main></div></div><nav class="bottom-nav" aria-label="Mobile navigation">' +
    [
      ["dashboard", "Home"],
      ["tracker", "Fees"],
      ["students", "Students"],
      ["annual", "Register"],
      ["more", "More"],
    ]
      .map(([k, v]) =>
        btn(
          icon(k) + "<span>" + v + "</span>",
          k === "more" ? "more" : "route",
          arg("id", k),
          active === k ? "active" : "plain",
        ),
      )
      .join("") +
    "</nav>";
}
async function unlock(form) {
  const v = Object.fromEntries(new FormData(form)),
    slot = await V.readSlot();
  let next, keys, ver;
  if (slot) {
    L.requireThat(
      exists,
      "A ledger was created in another tab. Reload to unlock it.",
    );
    const result = await V.unseal(slot.envelope, v.password);
    next = result.data;
    keys = result.session;
    ver = slot.revision;
  } else {
    L.requireThat(!exists, "Ledger unavailable. Reload before continuing.");
    L.requireThat(
      v.password.length >= 12 && v.password === v.confirm,
      "Passwords must match and have at least 12 characters.",
    );
    keys = await V.secret(v.password);
    next = L.initial(v.start);
    ver = 0;
  }
  const changed = L.accrue(next);
  if (!slot || changed) {
    ver = await V.commit(await V.seal(next, keys), ver);
  }
  session = keys;
  data = next;
  revision = ver;
  exists = true;
  lastActive = Date.now();
  month = L.current();
  form.reset();
  render();
  if (!slot && navigator.storage?.persist)
    navigator.storage.persist().catch(() => {});
}
async function changePassword(old, newPass, confirmPass) {
  L.requireThat(!demo, "Password changes are available in a personal ledger.");
  L.requireThat(
    newPass.length >= 12 && newPass === confirmPass,
    "New passwords must match and have at least 12 characters.",
  );
  const g = epoch,
    slot = await V.readSlot();
  await V.unseal(slot.envelope, old);
  const key = await V.secret(newPass);
  const next = structuredClone(data);
  L.audit(next, "Password changed", {});
  const snapshotEnvelope = await V.seal(data, key);
  const encrypted = await V.seal(next, key);
  L.requireThat(g === epoch, "Session locked.");
  const ver = await V.commit(encrypted, revision, { snapshotEnvelope });
  if (g !== epoch) return;
  session = key;
  data = next;
  revision = ver;
  close();
  render();
  toast(
    "Password changed. Earlier external backups keep their original password.",
  );
}
function showPrint(title, html) {
  printArea.innerHTML = "<h1>" + e(title) + "</h1>" + html;
  window.print();
}
window.addEventListener("afterprint", () => printArea.replaceChildren());
function demoLedger() {
  const now = L.current(),
    start = L.addMonth(now, -3),
    d = L.initial(start),
    names = [
      "Avery Vale",
      "Robin Fern",
      "Casey Reed",
      "Morgan Lake",
      "Drew Finch",
    ];
  const ss = names.map((name, i) =>
    L.addStudent(d, {
      name,
      cls: d.classes[i].id,
      fee: d.classes[i].fee,
      joined: start + "-01",
    }),
  );
  L.accrue(d);
  for (const m of L.range(start, now))
    for (const [i, s] of ss.entries()) {
      if (m === now && i > 2) continue;
      const fee = s.history[0].fee,
        amount = m === now && i === 2 ? Math.floor(fee / 2) : fee;
      L.record(d, {
        sid: s.id,
        date: m + "-01",
        method: i % 2 ? "UPI" : "Cash",
        amount,
        lines: [{ month: m, amount }],
      });
    }
  demo = true;
  data = d;
  month = now;
  lastActive = Date.now();
  navigate("dashboard");
  render();
}
const api = () => ({
  data,
  month,
  filters,
  demo,
  modal,
  close,
  change,
  navigate,
  toast,
  render,
  changePassword,
  showPrint,
  getSnapshot: () => V.readSlot("snapshot"),
  getData: () => data,
});
async function act(el) {
  const a = el.dataset.act,
    id = el.dataset.id;
  if (a === "demo") {
    demoLedger();
    return;
  }
  if (a === "close") {
    close();
    return;
  }
  if (!data) return;
  if (a === "lock") {
    await lock();
    return;
  }
  if (a === "skip") {
    document.querySelector("#maincontent").focus();
    return;
  }
  if (a === "route") {
    navigate(id);
    return;
  }
  if (a === "profile") {
    navigate("profile/" + id);
    return;
  }
  if (a === "more") {
    modal(
      "Navigation",
      Object.entries(nav)
        .map(([k, v]) => btn(icon(k) + " " + v, "route", arg("id", k), "nav"))
        .join(""),
    );
    return;
  }
  if (a === "fold") {
    fold = !fold;
    render();
    return;
  }
  if (a === "prev" || a === "next") {
    const next = L.addMonth(month, a === "prev" ? -1 : 1);
    if (L.monthOK(next)) month = next;
    render();
    return;
  }
  if (a === "filterclass") {
    filters.cls = filters.cls === id ? "" : id;
    render();
    return;
  }
  if (a === "annualreport") {
    filters.report = "Annual fee register";
    navigate("reports");
    return;
  }
  if (a === "export") {
    const r = report(data, filters.report, month, filters);
    if (id === "print") showPrint(r.title, Views.reportHTML(r));
    else
      download(
        r.title + " " + month + "." + id,
        id === "xlsx"
          ? workbook(r)
          : new Blob([csv(r)], { type: "text/csv;charset=utf-8" }),
      );
    return;
  }
  if (a === "persist") {
    const supported = !!navigator.storage?.persist;
    toast(
      supported && (await navigator.storage.persist())
        ? "Persistent storage granted."
        : "The browser has not granted persistent storage. Keep external backups.",
    );
    return;
  }
  if (a === "backup") {
    L.requireThat(!demo, "Exit the demo to back up your private ledger.");
    const next = structuredClone(data);
    next.settings.lastBackup = L.today();
    const enc = await V.seal(next, session);
    download(
      "Sujit-ledger-" + L.today() + ".stmbackup",
      new Blob([JSON.stringify(enc)], { type: "application/json" }),
    );
    await change((d) => {
      d.settings.lastBackup = L.today();
    });
    toast("Backup download started. Keep the file and password safe.");
    return;
  }
  await openAction(api(), a, el.dataset);
}
function errorUI(err) {
  const box = dialog.open
    ? dialog.querySelector(".error")
    : document.querySelector("#gateform .error");
  if (box) box.textContent = err.message || String(err);
  else toast(err.message || String(err));
}
document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  ev.preventDefault();
  if (el.disabled) return;
  el.disabled = true;
  try {
    await act(el);
  } catch (err) {
    errorUI(err);
  } finally {
    el.disabled = false;
  }
});
let submitting = false;
document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  if (submitting) return;
  submitting = true;
  const f = ev.target,
    b = f.querySelector("button[type=submit]");
  if (b) b.disabled = true;
  try {
    if (f.id === "gateform") await unlock(f);
    else if (f.id === "modalform" && handler)
      await handler(Object.fromEntries(new FormData(f)), f);
  } catch (err) {
    errorUI(err);
  } finally {
    if (b) b.disabled = false;
    submitting = false;
  }
});
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (el.name === "period" && L.monthOK(el.value)) {
    month = el.value;
    render();
  }
  if (el.dataset.filter && el.name !== "search") {
    filters[el.name] = el.value;
    render();
  }
});
document.addEventListener("input", (ev) => {
  if (ev.target.dataset.filter === "search") {
    filters.search = ev.target.value;
    const at = ev.target.selectionStart;
    render();
    const f = root.querySelector("[name=search]");
    f.focus();
    f.setSelectionRange(at, at);
  }
});
window.addEventListener("hashchange", () => {
  close();
  render();
});
function expired() {
  return data && !demo && Date.now() - lastActive >= data.settings.lock * 60000;
}
function activity() {
  if (expired()) {
    lock().catch(errorUI);
    return;
  }
  lastActive = Date.now();
}
for (const event of ["pointerdown", "keydown", "touchstart"])
  document.addEventListener(event, activity, { capture: true, passive: true });
setInterval(() => {
  if (expired()) lock().catch(errorUI);
}, 5000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && expired()) lock().catch(errorUI);
});
window.addEventListener("pagehide", () => {
  if (data) {
    epoch++;
    data = null;
    session = null;
    close();
    printArea.replaceChildren();
    root.replaceChildren();
  }
});
window.addEventListener("pageshow", (ev) => {
  if (ev.persisted) lock().catch(errorUI);
});
try {
  exists = !!(await V.readSlot());
  gate();
} catch {
  root.textContent =
    "Local storage is unavailable. Open this app in a regular browser with IndexedDB enabled.";
}
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js", { scope: "./", updateViaCache: "none" })
    .then((reg) => {
      const inform = () =>
        toast(
          "An app update is ready. Close all app tabs and reopen to apply it.",
        );
      if (reg.waiting) inform();
      reg.addEventListener("updatefound", () => {
        const sw = reg.installing;
        sw?.addEventListener("statechange", () => {
          if (sw.state === "installed" && navigator.serviceWorker.controller)
            inform();
        });
      });
    })
    .catch(() =>
      toast("Offline setup did not finish. Reopen online to retry."),
    );
