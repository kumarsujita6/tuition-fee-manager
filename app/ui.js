export const e = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const glyphs = {
  dashboard: "M3 3h7v7H3z M14 3h7v5h-7z M3 14h7v7H3z M14 12h7v9h-7z",
  tracker: "M4 5h16v15H4z M4 10h16 M8 2v5 M16 2v5 M8 14l2 2 4-4",
  students:
    "M16 21v-2a5 5 0 0 0-10 0v2 M11 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 7a3 3 0 0 1 0 6 M19 16a4 4 0 0 1 3 4",
  annual: "M3 4h18v16H3z M3 9h18 M8 9v11 M14 9v11 M3 14h18",
  transactions: "M3 7h16l-4-4 M21 17H5l4 4",
  reports: "M4 3v17h17 M8 15v-4 M13 15V6 M18 15V9",
  expenses: "M4 6h15v14H4z M4 6l12-3v3 M15 11h6v5h-6z",
  settings: "M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  plus: "M12 5v14 M5 12h14",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  menu: "M3 5h18v14H3z M9 5v14",
  calendar: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4",
  wallet: "M3 6h16v14H3z M3 6l12-3v3 M15 11h6v5h-6z",
  clock: "M12 2a10 10 0 1 0 .01 0 M12 6v6l4 2",
  check: "M4 12l5 5L20 6",
  arrow: "M4 16l6-6 4 3 6-8",
  book: "M3 4l9 3 9-3v15l-9 3-9-3z M12 7v15",
  more: "M4 12h2 M11 12h2 M18 12h2",
  shield: "M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6",
  search: "M15 15l6 6 M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14",
  save: "M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5",
  sun: "M12 6a6 6 0 1 0 .01 0 M12 1v2 M12 21v2 M1 12h2 M21 12h2",
  receipt: "M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h6",
  close: "M5 5l14 14 M19 5L5 19",
};
export const icon = (k) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  (glyphs[k] || glyphs.book) +
  '"/></svg>';
export const brand = () =>
  '<div class="brand"><img src="./icon.svg" width="42" height="42" alt=""><span>Sujit<small>Tuition Manager</small></span></div>';
export const nav = {
  dashboard: "Dashboard",
  tracker: "Fee Tracker",
  students: "Students",
  annual: "Annual Register",
  transactions: "Transactions",
  reports: "Reports",
  expenses: "Expenses",
  settings: "Settings",
};
export const btn = (text, action, args = "", style = "secondary") =>
  '<button type="button" class="' +
  e(style) +
  '" data-act="' +
  e(action) +
  '" ' +
  args +
  ">" +
  text +
  "</button>";
export const arg = (k, v) => " data-" + k + '="' + e(v) + '" ';
export const opt = (v, text, selected) =>
  '<option value="' +
  e(v) +
  '"' +
  (String(v) === String(selected) ? " selected" : "") +
  ">" +
  e(text) +
  "</option>";
export const select = (name, options, selected, attrs = "") =>
  '<select name="' +
  e(name) +
  '" ' +
  attrs +
  ">" +
  options
    .map((v) =>
      Array.isArray(v) ? opt(v[0], v[1], selected) : opt(v, v, selected),
    )
    .join("") +
  "</select>";
export const field = (label, control) =>
  '<label class="field"><span>' + e(label) + "</span>" + control + "</label>";
export const input = (name, type = "text", value = "", attrs = "") =>
  '<input name="' +
  e(name) +
  '" type="' +
  type +
  '" value="' +
  e(value) +
  '" ' +
  attrs +
  ">";
export const textarea = (name, value = "", attrs = "") =>
  '<textarea name="' + e(name) + '" ' + attrs + ">" + e(value) + "</textarea>";
export const panel = (title, body, action = "") =>
  '<section class="panel"><div class="panel-head"><h2>' +
  e(title) +
  "</h2>" +
  action +
  "</div>" +
  body +
  "</section>";
export const table = (head, body, foot = "", cls = "") =>
  '<div class="scroll"><table class="' +
  cls +
  '"><thead><tr>' +
  head.map((h) => '<th scope="col">' + e(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  body +
  "</tbody>" +
  (foot ? "<tfoot>" + foot + "</tfoot>" : "") +
  "</table></div>";
export const tr = (cells) =>
  "<tr>" + cells.map((x) => "<td>" + x + "</td>").join("") + "</tr>";
export const none = (n, msg) =>
  '<tr><td colspan="' + n + '" class="empty">' + e(msg) + "</td></tr>";
export const badge = (s) =>
  '<span class="badge ' +
  ({
    Paid: "green",
    Partial: "amber",
    Unpaid: "red",
    Advance: "blue",
    Waived: "purple",
  }[s] || "grey") +
  '">' +
  e(s) +
  "</span>";
export const metric = (label, value, symbol, tone = "") =>
  '<div class="metric ' +
  tone +
  '"><div class="metric-label"><span>' +
  e(label) +
  "</span>" +
  icon(symbol) +
  "</div><strong>" +
  e(value) +
  "</strong></div>";
export const fact = (k, v) =>
  '<div class="fact"><span>' + e(k) + "</span><b>" + e(v) + "</b></div>";
export function barChart(labels, values, formatter) {
  const max = Math.max(1, ...values.map(Math.abs)),
    w = Math.max(320, labels.length * 44),
    h = 146,
    zero = values.some((v) => v < 0) ? 74 : 116,
    scale = zero === 74 ? 56 : 94;
  return (
    '<svg class="chart" role="img" aria-label="' +
    e(labels.map((l, i) => l + " " + formatter(values[i])).join(", ")) +
    '" viewBox="0 0 ' +
    w +
    " " +
    h +
    '">' +
    [zero - scale / 2, zero - scale, zero]
      .map((y) => '<line x1="0" x2="' + w + '" y1="' + y + '" y2="' + y + '"/>')
      .join("") +
    labels
      .map((l, i) => {
        const x = ((i + 0.5) * w) / labels.length,
          v = values[i],
          height = (Math.abs(v) * scale) / max;
        return (
          "<g><title>" +
          e(l + " " + formatter(v)) +
          '</title><rect x="' +
          (x - 10) +
          '" y="' +
          (v < 0 ? zero : zero - height) +
          '" width="20" height="' +
          height +
          '" rx="4" class="' +
          (v < 0 ? "negative" : "") +
          '"/><text x="' +
          x +
          '" y="139" text-anchor="middle">' +
          e(l) +
          "</text></g>"
        );
      })
      .join("") +
    "</svg>"
  );
}
