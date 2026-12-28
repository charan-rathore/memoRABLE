"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/ui/brand-mark";
import type { Brief, Point } from "./brief";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { defaults, focusLabels, formats, selectPoints, themeOf, themes, type Look, type Recipe, type Shade } from "./design";
import { takeForStudio } from "./handoff";
import { readLocal } from "./import";
import { MailPanel } from "./mail-panel";
import { drawPostcard } from "./postcard";
import { download, emailHtml, emailText } from "./publish";
import { columns, sheetRows, workbook } from "./sheet";
import { Templates } from "./templates";
import { Dialog, Icon } from "./ui";
import "./studio.css";

type Modal = "paste" | "templates" | "gmail" | "sources" | number | null;
const formatsLabel = { postcard: "Postcard", email: "Email", sheet: "Sheet" };
const extensions = { postcard: "PNG", email: "HTML", sheet: "XLSX" };

export function Studio({ sample }: { sample: Brief }) {
  const [brief, setBrief] = useState(sample);
  const [points, setPoints] = useState(sample.points);
  const [title, setTitle] = useState(sample.title);
  const [recipe, setRecipe] = useState(defaults);
  // An import can outlive several changes to the displayed template.
  const latestRecipe = useRef(recipe);
  useLayoutEffect(() => { latestRecipe.current = recipe; }, [recipe]);
  const [selected, setSelected] = useState(() => selectPoints(sample.points, defaults));
  const [page, setPage] = useState(0);
  const [modal, setModal] = useState<Modal>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [fits, setFits] = useState(true);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const job = useRef<AbortController | null>(null);
  const { theme, format, focus } = recipe;
  const style = themeOf(theme, recipe.paper), shade = style.shade;
  const picked = selected.map((id) => points[id]!);
  const current = picked[page];
  const heading = title.trim();
  const html = emailHtml(heading, picked, style);
  const valid = Boolean(heading && current && !busy);

  useEffect(() => {
    return () => job.current?.abort();
  }, []);
  // A document sent over from the home page. It was only ever in memory.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const sent = takeForStudio();
    if (sent) void load(new File([sent.text], sent.label, { type: "text/markdown" }));
  });
  useEffect(() => {
    if (format === "postcard" && current && canvas.current) {
      setFits(drawPostcard(canvas.current, theme, style, heading, current, page, selected.length));
    }
    // `style` is made from theme and paper.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, recipe.paper, heading, current, page, selected.length, format]);

  // The card you turn to slides in from its side; a new look settles in place.
  const shown = useRef({ page, look: theme + shade });
  useEffect(() => {
    const was = shown.current, el = canvas.current; shown.current = { page, look: theme + shade };
    if (!el?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (was.page !== page) el.animate([{ transform: `translateX(${page > was.page ? 46 : -46}px) rotate(${page > was.page ? 1.2 : -1.2}deg)`, opacity: 0.2 }, { transform: "none", opacity: 1 }], { duration: 460, easing: "cubic-bezier(0.2, 1, 0.3, 1)" });
    else if (was.look !== theme + shade) el.animate([{ transform: "scale(0.975)", opacity: 0.35 }, { transform: "none", opacity: 1 }], { duration: 360, easing: "cubic-bezier(0.2, 1, 0.3, 1)" });
  }, [page, theme, shade]);

  function apply(next: Recipe) {
    setRecipe(next);
    setSelected(selectPoints(points, next));
    setPage(0);
    setModal(null);
  }
  function replace(next: Brief) {
    job.current?.abort();
    setBrief(next); setPoints(next.points); setTitle(next.title);
    setSelected(selectPoints(next.points, latestRecipe.current));
    setPage(0); setBusy(""); setError(""); setModal(null);
  }
  async function load(source: File | string) {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setModal(null); setError(""); setBusy("Reading on this device…");
    try {
      const next = await readLocal(source, controller.signal, (progress) => {
        if (!controller.signal.aborted) setBusy(progress);
      });
      if (!controller.signal.aborted) replace(next);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Could not read this document.");
        setBusy("");
      }
    }
  }

  function toggle(id: number) {
    const next = selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id];
    setSelected(next);
    setPage(Math.max(0, next.indexOf(id)));
  }
  function save() {
    if (!valid) return;
    if (format === "postcard") {
      if (fits) canvas.current?.toBlob((blob) => {
        if (blob) download(blob, `postcard-${page + 1}.png`);
        else setError("Image export failed. Try again.");
      }, "image/png");
    } else if (format === "email") {
      download(new Blob(['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Brief</title>', html], { type: "text/html" }), "brief.html");
    } else download(workbook(heading, picked, style), "highlights.xlsx");
  }
  const close = () => setModal(null);
  return <main className="studio" spellCheck={false}>
    <header className="st-bar lp-nav">
      <Link className="st-logo" href="/" aria-label="memoRABLE home"><BrandMark size={29} /><span>memo<b>RABLE</b></span></Link>
      <div className="st-private"><Icon name="lock" /> Files stay on this device</div>
      <nav aria-label="Studio">
        <Link href="/#workspace">Your log</Link>
        <button className="st-btn" onClick={() => setModal("templates")}><Icon name="templates" />Templates</button>
        <ThemeToggle />
      </nav>
    </header>
    <div className="st-body">
      <div className="st-intro">
        <div><h1>Document studio</h1><p>Turn a document into postcards, an email or a spreadsheet. Nothing leaves this device.</p></div>
        <div className="st-row">
          <input ref={input} hidden aria-label="Choose document" type="file" accept=".txt,.md,.markdown,.pdf,.json" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }} />
          <button className="st-btn" onClick={() => setModal("paste")}>Paste text</button>
          <button className="st-primary" onClick={() => input.current?.click()}><Icon name="upload" />Open document</button>
        </div>
      </div>
      {error && <p className="st-error" role="alert">{error} Your previous preview is unchanged. <button onClick={() => setError("")}>Dismiss</button></p>}
      <div className="st-work" data-drag={drag} onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false); }}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files[0]) void load(e.dataTransfer.files[0]); }}>
        {drag && <div className="st-drop">Drop one document to open locally</div>}
        <div className="st-source">
          <div className="st-file"><Icon name="file" /><div>
            <strong>{brief.label}</strong>
            <span>{brief === sample ? "Sample document" : brief.type}</span>
          </div>
          {brief !== sample && <button aria-label="Clear document and return to sample" onClick={() => replace(sample)}><Icon name="close" /></button>}
          </div>
          <small>Drop a PDF, Markdown, TXT or memoRABLE JSON here.</small>
          {busy && <div role="status">{busy} <button onClick={() => { job.current?.abort(); setBusy(""); }}>Cancel</button></div>}
          {brief.label.toLowerCase().endsWith(".pdf") && <small>{brief.warnings[0]}</small>}
        </div>
        <section className="st-selection">
          <div className="st-between"><h2>Highlights</h2><span>{picked.length} of {points.length} selected</span></div>
          <div className="st-fields">
            <select aria-label="Highlight priority" value={focus} onChange={(e) => apply({ ...recipe, focus: e.target.value as Recipe["focus"] })}>
              {Object.entries(focusLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select aria-label="Template highlight count" value={recipe.count} onChange={(e) => apply({ ...recipe, count: Number(e.target.value) })}>
              {Array.from({length:12}, (_,i) => <option key={i} value={i+1}>Top {i+1}</option>)}
            </select>
          </div>
          <ul className="st-list">{points.map((point, i) =>
            <li key={i} data-active={format === "postcard" && selected[page] === i}>
              <input type="checkbox" aria-label={`Include ${point.text}`} checked={selected.includes(i)} onChange={() => toggle(i)} />
              <button onClick={() => setModal(i)}><strong>{point.label}{point !== brief.points[i] && " · Edited"}</strong>
                <span>{point.text}</span></button>
              <button aria-label={`Review highlight ${i+1}`} onClick={() => setModal(i)}><Icon name="edit" /></button>
            </li>)}</ul>
          <div className="st-between st-links">
            <button onClick={() => setModal("sources")}>Review sources</button>
            <button onClick={() => apply(recipe)}>Reset selection</button>
          </div>
        </section>
        <section className="st-preview" aria-label="Preview">
          <div className="st-tools">
            <div className="st-switch">{formats.map((id) =>
              <button key={id} aria-pressed={format === id} onClick={() => setRecipe({ ...recipe, format: id })}>
                <Icon name={id} />{formatsLabel[id]}</button>)}</div>
            <div className="st-row">
              {format === "email" && <button disabled={!valid} className="st-btn" onClick={() => setModal("gmail")}>Gmail ↗</button>}
              <button className="st-export" disabled={!valid || (format === "postcard" && !fits)} onClick={save}>
                <Icon name="download" />{extensions[format]}</button>
            </div>
          </div>
          <div className="st-stage" data-format={format}>
            {!current ? <p>Select a highlight to begin.</p> : !heading ? <p>Add a title below to continue.</p> :
              format === "postcard" ? <>
                <canvas width="2400" height="1520" ref={canvas} role="img" aria-label={heading + ". " + current.text} />
                {!fits && <button onClick={() => setModal(selected[page]!)}>Edit this passage to fit</button>}
                <div className="st-pages">
                  <button aria-label="Previous postcard" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="left" /></button>
                  <span aria-live="polite">{page + 1} / {picked.length}</span>
                  <button aria-label="Next postcard" disabled={page + 1 >= picked.length} onClick={() => setPage(page + 1)}><Icon name="right" /></button>
                </div>
              </> : format === "email" ? <div className="st-mail" dangerouslySetInnerHTML={{__html:html}} /> :
                <div className="st-table"><table style={{ color: style.ink, background: style.paper }}>
                  <caption style={{ background: style.dark }}>{heading}</caption>
                  <thead><tr>{columns.map((v) => <th key={v} style={{ background: style.dark }}>{v}</th>)}</tr></thead>
                  <tbody>{sheetRows(picked).map((row, i) => <tr key={i}>{row.map((v,j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
                </table></div>}
          </div>
          <div className="st-bottom">
            <label>Title<input autoComplete="off" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <div className="st-looks" role="group" aria-label="Template">
              {(Object.keys(themes) as Look[]).map((id) => <Thumb key={id} look={id} paper={recipe.paper} on={theme === id} title={heading} point={current ?? points[0]!} pick={() => setRecipe({ ...recipe, theme: id })} />)}
            </div>
            <div className="st-switch st-paper" role="group" aria-label="Paper">{(["light", "dark"] as Shade[]).map((p) =>
              <button key={p} aria-pressed={shade === p} onClick={() => setRecipe({ ...recipe, paper: p })}>{p === "light" ? "Light" : "Dark"}</button>)}</div>
          </div>
        </section>
      </div>
      <footer><span>Review extracted text before sharing. Clearing the document discards your edits.</span><Link href="/#briefs">Turn it into a brief instead</Link></footer>
    </div>
    {modal === "templates" && <Templates recipe={recipe} apply={apply} close={close} />}
    {modal === "gmail" && <MailPanel title={heading} html={html} plain={emailText(heading,picked)} close={close} />}
    {modal === "paste" && <Dialog title="Paste a document" close={close}>
      <form onSubmit={(e) => { e.preventDefault(); void load(String(new FormData(e.currentTarget).get("raw"))); }}>
        <textarea name="raw" autoComplete="off" aria-label="Document text" required rows={10} placeholder="Paste notes, a report or Markdown…" />
        <button className="st-primary">Find highlights</button>
      </form></Dialog>}
    {modal === "sources" && <Dialog title="Source evidence" close={close}>
      <p>Each excerpt covers a source block. Inferred summaries may combine or rephrase its contents.</p>
      {brief.points.map((p, i) => <div key={i}><h3>{p.label} · {p.locator}</h3><blockquote>{p.excerpt || "No excerpt available"}</blockquote></div>)}
      <details><summary>Parser notes</summary>{brief.warnings.map((v,i) => <p key={i}>{v}</p>)}</details>
    </Dialog>}
    {typeof modal === "number" && <Editor original={brief.points[modal]!} point={points[modal]!} close={close}
      save={(text) => {
        setPoints(points.map((p, i) => i !== modal ? p : text === brief.points[i]!.text ? brief.points[i]! : { ...p, text }));
        if (selected.includes(modal)) setPage(selected.indexOf(modal));
        close();
      }} />}
  </main>;
}

/** A template shown as itself: your title and your words, at a small size. */
function Thumb({ look, paper, on, title, point, pick }: { look: Look; paper?: Shade; on: boolean; title: string; point: Point; pick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const small = ref.current?.getContext("2d"); if (!small) return;
    const full = document.createElement("canvas"); full.width = 2400; full.height = 1520;
    if (!full.getContext("2d")) return;
    drawPostcard(full, look, themeOf(look, paper), title || "Title", point, 0, 1);
    small.imageSmoothingQuality = "high"; small.drawImage(full, 0, 0, 360, 228);
  }, [look, paper, title, point]);
  return <button aria-label={themes[look].name} aria-pressed={on} onClick={pick}><canvas ref={ref} width="360" height="228" aria-hidden="true" /><span>{themes[look].name}</span></button>;
}

function Editor({ original, point, close, save }: { original: Point; point: Point; close: () => void; save: (text:string) => void }) {
  const [text, setText] = useState(point.text);
  return <Dialog title={point.label} close={close}>
    <h3>Source block · {point.locator}</h3>
    <blockquote>{point.excerpt || "No excerpt available"}</blockquote>
    <label>Display text<textarea autoComplete="off" rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
    <div className="st-row"><button className="st-primary" disabled={!text.trim() || text.length > 5000} onClick={() => save(text.trim())}>Apply edit</button>
      <button className="st-btn" onClick={() => setText(original.text)}>Restore extraction</button></div>
  </Dialog>;
}
