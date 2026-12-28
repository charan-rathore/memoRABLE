import type { Point } from "./brief";
import type { Look, Theme } from "./design";

type Pen = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const mono = "ui-monospace, Menlo, Consolas, monospace";

function disc(c: Pen, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

// A reproducible print, including its texture, on every repaint and export.
function generator() {
  let seed = 8761;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function alpine(c: Pen) {
  const random = generator();
  const sky = c.createLinearGradient(0, 0, 0, 420);
  sky.addColorStop(0, "#d9e7d7");
  sky.addColorStop(1, "#ffe2b5");
  c.fillStyle = sky;
  c.fillRect(0, 0, 600, 760);
  disc(c, 382, 200, 107, "#fb692b");
  const path = (shape: string, color: string) => {
    c.fillStyle = color;
    c.fill(new Path2D(shape));
  };
  path("M0 322L82 243 140 270 235 144 339 272 420 231 498 294 551 253 600 268V510H0Z", "#7dada5");
  path("M235 144L139 273 180 246 159 282 209 232 229 244 235 210 274 248 268 221 338 273Z", "#fff3d7");
  path("M235 144L268 221 338 273 398 321 299 301Z", "#457d78");
  path("M0 302L135 346 240 282 283 306 366 351 516 260 600 332V490H0Z", "#387775");
  path("M0 367L170 335 330 424 514 356 600 367V520H0Z", "#245a58");
  c.fillStyle = "#72b7a9";
  c.fillRect(0, 452, 600, 308);
  for (let i = 0; i < 270; i++) {
    const y = 454 + random() * 270;
    c.fillStyle = i % 4 ? "#498e89" : "#b9d6b6";
    c.fillRect(random() * 600, y, 6 + random() * 62, random() * 3);
    if (i % 3 === 0) {
      c.fillStyle = "#ffdb94";
      c.fillRect(358 + (random() - 0.5) * (y - 355), y, 8 + random() * 40, 2.6);
    }
  }
  function pine(x: number, y: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x - h / 65, y - h, h / 34, h);
    for (let j = 0; j < 9; j++) {
      const t = y - h + j * h * 0.08;
      const w = (0.04 + j * 0.014) * h;
      c.beginPath();
      c.moveTo(x, t);
      c.lineTo(x - w, t + h * 0.23);
      c.lineTo(x, t + h * 0.19);
      c.lineTo(x + w, t + h * 0.23);
      c.fill();
    }
  }
  for (let x = 0; x < 600; x += 3) {
    const right = x > 389;
    if (right || x < 300) {
      const y = right ? 450 + (x - 389) * 0.39 : 455 + (300 - x) * 0.16;
      const h = (right ? x - 389 : 300 - x) * (0.43 + random() * 0.48);
      pine(x, y, h + 4, "#124746");
      c.fillRect(x, y - 14, 4, 14);
    }
  }
  path("M0 557Q144 664 291 689Q418 738 600 686V760H0Z", "#0a3230");
  for (const x of [3, 28, 78, 117, 155, 205, 245, 532, 570, 595]) {
    pine(x, 737, (x > 500 ? x - 460 : 296 - x) * (1.15 + random()), "#0a3230");
  }
  path("M321 564Q360 570 404 559L391 573 341 576Z", "#e44b1b");
  disc(c, 365, 549, 6, "#102f2e");
  path("M357 564L361 552 370 552 374 565Z", "#102f2e");
  for (let i = 0; i < 65000; i++) {
    c.fillStyle = i % 2 ? "#fff7d724" : "#1b392320";
    c.fillRect(random() * 600, random() * 760, 1.6, 1.6);
  }
}

function graphic(c: Pen, orbit: boolean) {
  c.fillStyle = orbit ? "#0b1a33" : "#ff593e";
  c.fillRect(0, 0, 600, 760);
  if (orbit) {
    const rand = generator();
    for (let i = 0; i < 520; i++) disc(c, rand() * 600, rand() * 760, rand() * 1.65, "#dfe9f7");
    const light = c.createRadialGradient(210, 255, 10, 312, 385, 220);
    light.addColorStop(0, "#fff1d6");
    light.addColorStop(0.55, "#ff9f5a");
    light.addColorStop(1, "#a8401a");
    c.fillStyle = light;
    c.beginPath(); c.arc(300, 380, 220, 0, tau); c.fill();
    c.strokeStyle = "#fdf3e4";
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.ellipse(300, 380, 388, 62 + i * 13, -0.63, 0, Math.PI);
      c.stroke();
    }
    disc(c, 105, 134, 33, "#ffd9a0");
  } else {
    disc(c, 330, 290, 230, "#ffdfae");
    c.lineWidth = 16;
    c.strokeStyle = "#251925";
    for (let i = 0; i < 27; i++) {
      c.beginPath();
      c.moveTo(-20, 150 + i * 23);
      c.bezierCurveTo(230, 800 + i * 18, 275, -15 + i * 29, 650, 315 + i * 22);
      c.stroke();
    }
  }
}

export function wrap(c: Pick<Pen, "measureText">, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (c.measureText(next).width <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && c.measureText(line + char).width > width) { lines.push(line); line = ""; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The picture is the same on every card, so it is painted once and kept. */
const painted = new Map<Look, HTMLCanvasElement>();
function art(id: Look) {
  let sheet = painted.get(id);
  if (!sheet) {
    sheet = document.createElement("canvas"); sheet.width = 1200; sheet.height = 1520;
    const c = sheet.getContext("2d")!; c.scale(2, 2);
    if (id === "alpine") alpine(c); else graphic(c, id === "orbit");
    painted.set(id, sheet);
  }
  return sheet;
}

/** 2400 × 1520. Return false rather than silently cutting off a qualifier. */
export function drawPostcard(canvas: HTMLCanvasElement, id: Look, theme: Theme, title: string, point: Point, index: number, count: number) {
  const c = canvas.getContext("2d")!;
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.fillStyle = theme.paper;
  c.fillRect(0, 0, 1200, 760);
  c.save();
  c.beginPath(); c.rect(0, 0, 600, 760); c.clip();
  c.drawImage(art(id), 0, 0, 600, 760);
  if (theme.shade === "dark" && id !== "orbit") { c.fillStyle = theme.paper + "66"; c.fillRect(0, 0, 600, 760); }
  c.restore();
  c.fillStyle = theme.ink;
  c.font = "bold 20px " + mono;
  c.fillText(point.label.toUpperCase(), 660, 86, 315);
  c.strokeStyle = theme.ink;
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(660, 648); c.lineTo(1140, 648); c.stroke();
  c.font = "20px " + mono;
  c.fillText("memoRABLE", 660, 696);
  c.textAlign = "right";
  c.fillText([index + 1, count].map((n) => String(n).padStart(2, "0")).join(" / "), 1140, 696);
  c.textAlign = "left";
  c.save();
  c.translate(1090, 94); c.rotate(0.14);
  c.strokeStyle = theme.accent; c.fillStyle = theme.accent;
  c.setLineDash([6, 4]); c.strokeRect(-43, -49, 86, 98); c.setLineDash([]);
  for (let i = 0; i < 12; i++) { c.rotate(tau / 12); c.fillRect(-3, -30, 6, 23); }
  c.restore();
  for (let size = 92; size >= 36; size -= 2) {
    const head = (id === "alpine" ? "" : "bold ") + size + "px " + theme.font;
    const bodySize = Math.max(24, Math.min(33, size * 0.48));
    const body = bodySize + "px Arial,sans-serif";
    c.font = head;
    const h = wrap(c, title, 480);
    c.font = body;
    const lines = wrap(c, point.text, 480);
    const height = h.length * size * 1.03 + 32 + lines.length * bodySize * 1.36;
    if (height > 435) continue;
    let y = 172 + (435 - height) / 2;
    c.textBaseline = "top";
    c.font = head;
    for (const line of h) { c.fillText(line, 660, y); y += size * 1.03; }
    y += 32; c.font = body;
    for (const line of lines) { c.fillText(line, 660, y); y += bodySize * 1.36; }
    c.textBaseline = "alphabetic";
    return true;
  }
  c.font = "30px Arial";
  c.fillText("Shorten the title or this passage", 655, 360);
  c.fillText("to fit the postcard.", 655, 405);
  return false;
}
