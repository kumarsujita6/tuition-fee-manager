// Minimal OOXML workbook. Store-only ZIP avoids dependencies and network access.
const enc = new TextEncoder();
export function safeCSV(v) {
  const s = String(v ?? "");
  const guarded =
    typeof v === "string" && /^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s;
  return '"' + guarded.replaceAll('"', '""') + '"';
}
const xml = (v) =>
  String(v ?? "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const matrix = (r) => [
  [r.centre],
  [r.title, r.subtitle],
  [r.unit, "Generated " + r.generated],
  [],
  r.head,
  ...r.body,
  ...r.foot,
];
export function csv(r) {
  return (
    "\uFEFF" +
    matrix(r)
      .map((row) => row.map(safeCSV).join(","))
      .join("\r\n")
  );
}
function zip(files) {
  const chunks = [],
    central = [];
  let offset = 0,
    size = 0;
  function header(n) {
    const a = new Uint8Array(n),
      v = new DataView(a.buffer);
    return {
      a,
      w: (i, x) => v.setUint16(i, x, true),
      d: (i, x) => v.setUint32(i, x, true),
    };
  }
  for (const [path, source] of Object.entries(files)) {
    const name = enc.encode(path),
      data = enc.encode(source);
    let crc = -1;
    for (const b of data) {
      crc ^= b;
      for (let i = 0; i < 8; i++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    crc = (crc ^ -1) >>> 0;
    const l = header(30);
    l.d(0, 0x04034b50);
    l.w(4, 20);
    l.d(14, crc);
    l.d(18, data.length);
    l.d(22, data.length);
    l.w(26, name.length);
    chunks.push(l.a, name, data);
    const c = header(46);
    c.d(0, 0x02014b50);
    c.w(4, 20);
    c.w(6, 20);
    c.d(16, crc);
    c.d(20, data.length);
    c.d(24, data.length);
    c.w(28, name.length);
    c.d(42, offset);
    central.push(c.a, name);
    size += 46 + name.length;
    offset += 30 + name.length + data.length;
  }
  const end = header(22);
  end.d(0, 0x06054b50);
  end.w(8, central.length / 2);
  end.w(10, central.length / 2);
  end.d(12, size);
  end.d(16, offset);
  return new Blob([...chunks, ...central, end.a], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
export function workbook(r) {
  const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    pkg = "http://schemas.openxmlformats.org/package/2006/relationships",
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    base = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const data = matrix(r)
    .map(
      (row, index) =>
        '<row r="' +
        (index + 1) +
        '">' +
        row
          .map((v, i) => {
            const cell = String.fromCharCode(65 + i) + (index + 1),
              style =
                index === 0 || index === 4 || index >= 5 + r.body.length
                  ? "1"
                  : typeof v === "number"
                    ? "2"
                    : "0";
            return (
              '<c r="' +
              cell +
              '" s="' +
              style +
              '" ' +
              (typeof v === "number"
                ? 't="n"><v>' + v + "</v>"
                : 't="inlineStr"><is><t xml:space="preserve">' +
                  xml(v) +
                  "</t></is>") +
              "</c>"
            );
          })
          .join("") +
        "</row>",
    )
    .join("");
  return zip({
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      [
        ["/xl/workbook.xml", "sheet.main"],
        ["/xl/worksheets/sheet1.xml", "worksheet"],
        ["/xl/styles.xml", "styles"],
      ]
        .map(
          ([p, t]) =>
            '<Override PartName="' +
            p +
            '" ContentType="' +
            base +
            t +
            '+xml"/>',
        )
        .join("") +
      "</Types>",
    "_rels/.rels":
      '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' +
      rel +
      '/styles" Target="styles.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":
      '<worksheet xmlns="' +
      ns +
      '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="5" topLeftCell="A6" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="26" customWidth="1"/><col min="2" max="' +
      Math.max(2, r.head.length) +
      '" width="22" customWidth="1"/></cols><sheetData>' +
      data +
      "</sheetData></worksheet>",
    "xl/styles.xml":
      '<styleSheet xmlns="' +
      ns +
      '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF174A42"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFill="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  });
}
export function download(name, blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
