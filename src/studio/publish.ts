import type { Point } from "./brief";
import type { Theme } from "./design";

export const escapeMarkup = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function emailHtml(title: string, points: Point[], theme: Theme) {
  const { paper, ink, accent, dark, font } = theme;
  const press = theme.name === "Press";
  const orbit = theme.name === "Orbit";
  const masthead = orbit ? "◉ &nbsp; SIGNAL REPORT" : press ? "✺ &nbsp; THE DISPATCH" : "✳ &nbsp; FIELD NOTES";
  const divider = press ? "3px solid " + ink : orbit ? "1px dashed " + accent : "1px solid " + accent;
  const entries = points.map(({ text, label }, i) =>
    `<tr><td style="padding:${press ? "16px" : "22px"} 7%;border-top:${divider};background-color:${orbit && i % 2 ? dark : paper};color:${ink};word-break:break-word">
    <div style="font:bold 12px/1.5 ${orbit ? "monospace" : "Arial,sans-serif"};letter-spacing:1.5px;color:${ink}">${String(i+1).padStart(2,"0")} &nbsp; / &nbsp; ${escapeMarkup(label.toUpperCase())}</div>
    <p style="margin:8px 0 0;font:normal ${i === 0 ? "23px" : "17px"}/1.45 ${i === 0 ? font : "Arial,sans-serif"}">${escapeMarkup(text).replace(/\r?\n/g, "<br>")}</p>
    </td></tr>`).join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:620px;margin:auto;background-color:${paper};border-collapse:collapse;table-layout:fixed">
  <tr><td style="background-color:${dark};color:#fff;padding:${press ? "24px" : "36px"} 7%;text-align:${orbit ? "center" : "left"};word-break:break-word">
  <div style="font:bold 12px/1.4 Arial,sans-serif;letter-spacing:2px">${masthead}</div>
  <h1 style="font:${press ? "bold" : "normal"} 38px/1.12 ${font};margin:24px 0 0;color:#fff">${escapeMarkup(title)}</h1>
  </td></tr>${entries}</table>`;
}

export function emailText(title: string, points: Point[]) {
  return [title, ...points.map((p) => p.label + "\n" + p.text)].join("\n\n");
}

export function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
