"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { OUTPUT_MODE_LABELS, type OutputMode } from "@/domain/memory/types";
import { ElementsStory } from "./elements-story";
import { LiveGuidancePanel } from "./live-guidance-panel";
import type { PublishThemeId } from "@/render/themes";
import { onDarkPaper } from "@/render/night";
import { useTheme } from "../ui/theme-toggle";

/**
 * Sandboxed iframe of Elements HTML.
 * allow-same-origin lets us wire in-document #section-* jumps (Cover, Signals…)
 * without enabling scripts.
 */
export function PreviewPane({
  mode,
  html: made,
  stale,
  error,
  documentTitle: _documentTitle,
  blockCount,
  theme = "editorial",
}: {
  mode: OutputMode;
  html: string | null;
  stale: boolean;
  error: string | null;
  documentTitle: string;
  blockCount: number;
  theme?: PublishThemeId;
}) {
  // The paper follows the site until you choose. What you publish is always on white.
  const site = useTheme(), [choice, setChoice] = useState<"light" | "dark" | null>(null), paper = choice ?? site;
  const html = useMemo(() => (made && paper === "dark" ? onDarkPaper(made, theme) : made), [made, paper, theme]);
  const [displayed, setDisplayed] = useState(html);
  const [fading, setFading] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (html !== displayed) {
      setFading(true);
      const t = setTimeout(() => {
        setDisplayed(html);
        setFading(false);
      }, 150);
      return () => clearTimeout(t);
    }
    // A cancelled transition can return to the already displayed source.
    // Its timer was cleared, so settle the fade explicitly.
    setFading(false);
    return undefined;
  }, [html, displayed]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe || !displayed) return;

    const wire = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;

      const scrollToHash = (hash: string) => {
        const id = hash.replace(/^#/, "");
        if (!id) return;
        const target =
          doc.querySelector(`[name="${CSS.escape(id)}"]`) ||
          doc.getElementById(id) ||
          doc.querySelector(`a[name="${CSS.escape(id)}"]`);
        if (target) {
          if (id === "inspect-source") { const details = doc.querySelector("#source-inspector") as HTMLDetailsElement | null; if (details) details.open = true; }
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      };

      doc.querySelectorAll('a[href^="#"]').forEach((anchor) => {
        const el = anchor as HTMLAnchorElement;
        el.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          scrollToHash(el.getAttribute("href") || "");
        });
      });
    };

    iframe.addEventListener("load", wire);
    // srcDoc may already be loaded when we attach.
    try {
      wire();
    } catch {
      /* cross-origin or empty */
    }
    return () => iframe.removeEventListener("load", wire);
  }, [displayed, mode]);



  return (
    <div>
      <div className="doc-tools">
        <span className="crumb">
          publish: <b>{mode}</b> · {blockCount} memories · {mode === "email" ? "600px" : mode === "document" ? "A4 · print-ready" : mode === "market-research" ? "page" : "fluid"}
        </span>
        <span className="composed-chip" key={mode} data-testid="composed-chip">
          Composed using Elements
        </span>
        <span className="spacer" />
        <span className="paper-pick" role="group" aria-label="Paper">{(["light", "dark"] as const).map((p) => <button key={p} type="button" aria-pressed={paper === p} onClick={() => setChoice(p)}>{p === "light" ? "Light" : "Dark"}</button>)}</span>
        {stale && <span className="crumb">showing last good output</span>}
      </div>
      {error && !displayed && (
        <div className="mode-error" role="alert">
          The {OUTPUT_MODE_LABELS[mode]} output couldn’t be rendered. Your source and the other outputs are
          unaffected.
        </div>
      )}
      {displayed && (
        <div className={`preview-frame ${mode === "email" ? "email" : ""}`}>
          <iframe
            ref={iframeRef}
            title={`${OUTPUT_MODE_LABELS[mode]} output preview`}
            sandbox="allow-same-origin"
            referrerPolicy="no-referrer"
            srcDoc={displayed}
            style={{ opacity: fading ? 0.4 : 1 }}
          />
        </div>
      )}
      <div className="preview-foot">
        <span>Created from {blockCount} source-linked Memory Blocks</span>
        <span aria-hidden="true">·</span>
        <span>rendered with Unlayer Elements 0.1.20</span>
      </div>
      <details className="composition-about"><summary>About this output</summary><ElementsStory mode={mode} blockCount={blockCount} theme={theme} /></details>
      {mode === "market-research" ? <LiveGuidancePanel /> : null}
    </div>
  );
}
