import {
  amountOK,
  monthOK,
  dateOK,
  requireThat,
  balances,
  credit,
  methods,
  categories,
  initial,
} from "./ledger.js";
const encoder = new TextEncoder(),
  decoder = new TextDecoder();
const FORMAT = "sujit-tuition-vault",
  ITERATIONS = 600000,
  context = encoder.encode("Sujit Tuition Manager | encrypted ledger v1");
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
function base64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
function bytes(s) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export async function secret(password, salt = base64(random(16))) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: ITERATIONS,
      salt: bytes(salt),
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt };
}
export async function seal(data, session) {
  const iv = random(12),
    cipher = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: context },
      session.key,
      encoder.encode(JSON.stringify(data)),
    );
  return {
    format: FORMAT,
    version: 1,
    kdf: "PBKDF2-SHA256",
    iterations: ITERATIONS,
    salt: session.salt,
    iv: base64(iv),
    cipher: base64(new Uint8Array(cipher)),
  };
}
function envelope(e) {
  requireThat(
    e?.format === FORMAT &&
      e.version === 1 &&
      e.kdf === "PBKDF2-SHA256" &&
      e.iterations === ITERATIONS &&
      typeof e.salt === "string" &&
      e.salt.length === 24 &&
      bytes(e.salt).length === 16 &&
      typeof e.iv === "string" &&
      bytes(e.iv).length === 12 &&
      typeof e.cipher === "string" &&
      e.cipher.length <= 50000000,
    "Invalid or unsupported encrypted backup.",
  );
}
export function migrate(d) {
  if (d?.schema === 1) {
    d.settings = { ...initial(d.settings.start).settings, ...d.settings };
    d.expenses ??= [];
    d.audit ??= [];
    d.schema = 2;
  }
  return d;
}
export function validate(d) {
  requireThat(
    d?.schema === 2 && monthOK(d.settings?.start),
    "Unsupported ledger version or tracking month.",
  );
  const cfg = d.settings;
  requireThat(
    Number.isInteger(cfg.due) &&
      cfg.due >= 1 &&
      cfg.due <= 31 &&
      Number.isInteger(cfg.academic) &&
      cfg.academic >= 1 &&
      cfg.academic <= 12 &&
      Number.isInteger(cfg.lock) &&
      cfg.lock >= 1 &&
      cfg.lock <= 120 &&
      Array.isArray(cfg.skip) &&
      cfg.skip.every((n) => Number.isInteger(n) && n >= 1 && n <= 12) &&
      ["Light", "Dark", "System"].includes(cfg.theme) &&
      typeof cfg.currency === "string" &&
      /^[A-Z]{3}$/.test(cfg.currency),
    "Invalid ledger settings.",
  );
  const texts = (obj, keys) =>
    keys.every((k) => typeof obj[k] === "string" && obj[k].length <= 5000);
  requireThat(
    texts(cfg, [
      "centre",
      "teacher",
      "reminder",
      "ack",
      "receiptNote",
      "lastBackup",
    ]),
    "Invalid settings text.",
  );
  for (const k of [
    "classes",
    "students",
    "bills",
    "transactions",
    "expenses",
    "audit",
  ]) {
    const a = d[k];
    requireThat(
      Array.isArray(a) &&
        a.every(
          (x) =>
            x &&
            typeof x.id === "string" &&
            /^[a-zA-Z0-9@-]{1,100}$/.test(x.id),
        ) &&
        new Set(a.map((x) => x.id)).size === a.length,
      "Invalid or duplicate IDs in " + k + ".",
    );
  }
  requireThat(
    !cfg.calendars ||
      (Array.isArray(cfg.calendars) &&
        cfg.calendars.every(
          (c) =>
            monthOK(c.from) &&
            Number.isInteger(c.due) &&
            c.due >= 1 &&
            c.due <= 31 &&
            Array.isArray(c.skip) &&
            c.skip.every((n) => Number.isInteger(n) && n >= 1 && n <= 12),
        )),
    "Invalid billing calendar.",
  );
  const cls = new Set(d.classes.map((x) => x.id)),
    students = new Set(d.students.map((x) => x.id)),
    bills = new Map(d.bills.map((b) => [b.id, b]));
  requireThat(
    d.classes.every((c) => texts(c, ["name"]) && amountOK(c.fee)),
    "Invalid class record.",
  );
  for (const s of d.students)
    requireThat(
      texts(s, ["name", "guardian", "phone", "notes"]) &&
        dateOK(s.joined) &&
        Array.isArray(s.history) &&
        s.history.length &&
        s.history.every(
          (h) =>
            monthOK(h.from) &&
            amountOK(h.fee) &&
            cls.has(h.cls) &&
            typeof h.active === "boolean",
        ) &&
        new Set(s.history.map((h) => h.from)).size === s.history.length,
      "Invalid student history.",
    );
  for (const b of d.bills)
    requireThat(
      students.has(b.sid) &&
        cls.has(b.cls) &&
        monthOK(b.month) &&
        b.month >= cfg.start &&
        dateOK(b.due) &&
        b.id === b.sid + "@" + b.month &&
        amountOK(b.fee) &&
        texts(b, ["classLabel"]) &&
        Array.isArray(b.adjust) &&
        b.adjust.every(
          (a) =>
            amountOK(Math.abs(a.delta)) && texts(a, ["type", "reason", "at"]),
        ),
      "Invalid bill.",
    );
  const ids = new Set(d.transactions.map((t) => t.id));
  for (const t of d.transactions)
    requireThat(
      students.has(t.sid) &&
        dateOK(t.date) &&
        methods.includes(t.method) &&
        amountOK(Math.abs(t.cash)) &&
        ["Payment", "Allocate credit", "Refund", "Reversal"].includes(t.kind) &&
        (!t.source || ids.has(t.source)) &&
        texts(t, [
          "note",
          "ref",
          "receipt",
          "at",
          "studentLabel",
          "classLabel",
        ]) &&
        Array.isArray(t.lines) &&
        t.lines.every(
          (l) =>
            bills.get(l.bill)?.sid === t.sid &&
            bills.get(l.bill)?.month === l.month &&
            amountOK(Math.abs(l.amount)),
        ),
      "Invalid payment or allocation.",
    );
  requireThat(
    d.bills.every((b) => {
      const x = balances(d, b);
      return x.due >= 0 && x.paid >= 0;
    }) && d.students.every((s) => credit(d, s.id) >= 0),
    "Ledger balances are inconsistent.",
  );
  requireThat(
    d.expenses.every(
      (x) =>
        dateOK(x.date) &&
        amountOK(x.amount) &&
        categories.includes(x.category) &&
        texts(x, ["description"]),
    ) && d.audit.every((x) => texts(x, ["at", "action"])),
    "Invalid expense or audit records.",
  );
  return d;
}
export async function unseal(e, password) {
  envelope(e);
  const session = await secret(password, e.salt);
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes(e.iv), additionalData: context },
      session.key,
      bytes(e.cipher),
    );
  } catch {
    throw Error("Unable to unlock. Check the password and the backup file.");
  }
  const data = validate(migrate(JSON.parse(decoder.decode(plain))));
  return { session, data };
}
let connection;
export function connect() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const req = indexedDB.open(
        "sujit-tuition-manager:" + new URL(".", import.meta.url).pathname,
        1,
      );
      req.onupgradeneeded = () => req.result.createObjectStore("vault");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return connection;
}
export async function readSlot(key = "current") {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const q = db.transaction("vault").objectStore("vault").get(key);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
}
// One read/write transaction compares revisions, snapshots, and replaces the ciphertext.
export async function commit(
  encrypted,
  revision,
  { snapshot = false, snapshotEnvelope = null } = {},
) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vault", "readwrite"),
      store = tx.objectStore("vault"),
      q = store.get("current");
    let conflict = false;
    q.onsuccess = () => {
      const old = q.result;
      if ((old?.revision || 0) !== revision) {
        conflict = true;
        tx.abort();
        return;
      }
      if (snapshotEnvelope && old) {
        store.put(
          {
            revision: old.revision,
            at: new Date().toISOString(),
            envelope: snapshotEnvelope,
          },
          "snapshot",
        );
      } else if (snapshot && old)
        store.put({ ...old, at: new Date().toISOString() }, "snapshot");
      store.put({ revision: revision + 1, envelope: encrypted }, "current");
    };
    tx.oncomplete = () => resolve(revision + 1);
    tx.onabort = () =>
      reject(
        Error(
          conflict
            ? "Another tab saved changes. Lock and unlock to reload before retrying."
            : "Save failed. Your previous records are intact.",
        ),
      );
    tx.onerror = () => {};
  });
}
