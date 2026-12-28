import { strToU8, zipSync } from "fflate";
import type { Point } from "./brief";
import type { Theme } from "./design";
import { escapeMarkup } from "./publish";

export const columns = ["No.", "Section", "Highlight", "Source location"];
export const sheetRows = (points: Point[]) => points.map(({ label, text, locator }, i) =>
  [String(i + 1).padStart(2, "0"), label, text, locator]);

const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const relationships = (...parts: [string, string][]) =>
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${parts.map(([type, target], i) =>
    `<Relationship Id="rId${i + 1}" Type="${office}/${type}" Target="${target}"/>`).join("")}</Relationships>`;

// Use inline strings, including for values starting with =, +, - or @.
// Never let imported text become a formula, relationship or workbook name.
function inline(value: string) {
  return escapeMarkup(value.replace(/_x[\da-f]{4}_/gi, (token) => "_x005F_" + token.slice(1))
    .replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, ""));
}

export function workbook(title: string, points: Point[], theme: Theme): Blob {
  const files: Record<string, Uint8Array> = {};
  const put = (path: string, xml: string) => { files[path] = strToU8('<?xml version="1.0" encoding="UTF-8"?>' + xml); };
  const types = [["workbook.xml","sheet.main"], ["worksheets/sheet1.xml","worksheet"], ["styles.xml","styles"]];
  put("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    ${types.map(([part, type]) => `<Override PartName="/xl/${part}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`).join("")}</Types>`);
  put("_rels/.rels", relationships(["officeDocument", "xl/workbook.xml"]));
  put("xl/workbook.xml", `<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Highlights" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  put("xl/_rels/workbook.xml.rels", relationships(["worksheet","worksheets/sheet1.xml"], ["styles","styles.xml"]));
  const color = (hex: string) => "FF" + hex.slice(1).toUpperCase();
  put("xl/styles.xml", `<styleSheet xmlns="${main}">
    <fonts count="3"><font><sz val="11"/><color rgb="${color(theme.ink)}"/><name val="Calibri"/></font>
    <font><b/><sz val="20"/><color rgb="FFFFFFFF"/><name val="Georgia"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
    <fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    ${[theme.dark,theme.paper,theme.shade === "dark" ? theme.dark : "#ffffff"].map((v) => `<fill><patternFill patternType="solid"><fgColor rgb="${color(v)}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="5">${[[0,0],[1,2],[2,2],[0,3],[0,4]].map(([font,fill]) =>
      `<xf fontId="${font}" fillId="${fill}" borderId="0" numFmtId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1" indent="1" horizontal="left"/></xf>`).join("")}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  const widths = [10, 24, 68, 36];
  const rows = [[title], columns, ...sheetRows(points)];
  put("xl/worksheets/sheet1.xml", `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${widths.map((w,i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols>
  <sheetData>${rows.map((row,i) => {
    const height = i === 0 ? (title.length > 75 ? 100 : 56) : i === 1 ? 32 : Math.min(405, Math.max(54, 20 * Math.ceil((row[2]?.length ?? 0)/50) + 16));
    return `<row r="${i+1}" ht="${height}" customHeight="1">${row.map((v,j) =>
      `<c r="${"ABCD"[j]}${i+1}" t="inlineStr" s="${i < 2 ? i+1 : 3+i%2}"><is><t xml:space="preserve">${inline(v)}</t></is></c>`).join("")}</row>`;
  }).join("")}</sheetData><autoFilter ref="A2:D${rows.length}"/><mergeCells count="1"><mergeCell ref="A1:D1"/></mergeCells></worksheet>`);
  return new Blob([new Uint8Array(zipSync(files))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
