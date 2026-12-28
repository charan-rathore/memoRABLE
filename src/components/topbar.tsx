"use client";

import { useEffect, useMemo, useState } from "react";
import { OUTPUT_MODES, OUTPUT_MODE_LABELS, type OutputMode } from "@/domain/memory/types";
import { ThemeToggle } from "./ui/theme-toggle";
import { BrandMark } from "./ui/brand-mark";
import { PUBLISH_THEMES, PUBLISH_THEME_IDS, type PublishThemeId } from "@/render/themes";
import { searchLibraryDocs, type LibraryDoc } from "@/stats/doc-library";

export function Topbar({
  documentTitle,
  blockCount,
  mode,
  onModeChange,
  theme,
  onThemeChange,
  onOpenRecent,
  aiEnabled,
  replayActive,
  onReplay,
  onPublish,
  canPublish,
  onHome,
  onNewDoc,
  onRegenerate,
  regenerateBusy,
}: {
  documentTitle: string;
  blockCount: number;
  mode: OutputMode;
  onModeChange: (mode: OutputMode) => void;
  theme: PublishThemeId;
  onThemeChange: (theme: PublishThemeId) => void;
  onOpenRecent: (text: string, label: string) => void;
  aiEnabled: boolean;
  replayActive: boolean;
  onReplay: () => void;
  onPublish: () => void;
  canPublish: boolean;
  onHome: () => void;
  onNewDoc: () => void;
  onRegenerate: () => void;
  regenerateBusy?: boolean;
}) {
  const [aiOpen, setAiOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [library, setLibrary] = useState<LibraryDoc[]>([]);

  useEffect(() => {
    if (searchOpen) setLibrary(searchLibraryDocs(query));
  }, [searchOpen, query]);

  useEffect(() => {
    if (!menuOpen) setPresetOpen(false);
  }, [menuOpen]);

  const results = useMemo(() => (searchOpen ? searchLibraryDocs(query) : library), [searchOpen, query, library]);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="menu-wrap">
          <button
            type="button"
            className="nav-menu"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
          {menuOpen && (
            <div className="menu-pop" role="menu" aria-label="Document actions">
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  onHome();
                  setMenuOpen(false);
                }}
              >
                Back to start
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  onNewDoc();
                  setMenuOpen(false);
                }}
              >
                New doc
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={!canPublish || regenerateBusy}
                onClick={() => {
                  onRegenerate();
                  setMenuOpen(false);
                }}
              >
                {regenerateBusy ? "Reading…" : "Regenerate"}
              </button>
              <div className="menu-sep" role="separator" />
              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-preset"
                aria-expanded={presetOpen}
                onClick={() => setPresetOpen((open) => !open)}
              >
                <span>
                  Preset · <b>{PUBLISH_THEMES[theme].label}</b>
                </span>
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path
                    d={presetOpen ? "M3 7.5L6 4.5L9 7.5" : "M3 4.5L6 7.5L9 4.5"}
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              {presetOpen && (
                <div className="menu-presets" role="listbox" aria-label="Publication presets">
                  <p className="menu-presets-hint">
                    One click retunes type, spacing, colour, charts and Unlayer Elements layout.
                  </p>
                  {PUBLISH_THEME_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="option"
                      aria-selected={id === theme}
                      className={`theme-opt${id === theme ? " on" : ""}`}
                      onClick={() => {
                        onThemeChange(id);
                        setPresetOpen(false);
                        setMenuOpen(false);
                      }}
                    >
                      <b>{PUBLISH_THEMES[id].label}</b>
                      <span>{PUBLISH_THEMES[id].description}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </span>

        <button type="button" className="brand" onClick={onHome} aria-label="memoRABLE home">
          <BrandMark size={28} />
          <span className="wordmark">
            memo<b>RABLE</b>
          </span>
        </button>
        <span className="vr" aria-hidden="true" />
        <div className="doc-title">
          <span className="t">{documentTitle}</span>
          <span className="n">{blockCount} memories</span>
        </div>
      </div>

      <div className="topbar-mid">
        <div className="doc-search" data-testid="doc-search">
          <label className="visually-hidden" htmlFor="doc-search-input">
            Search recent documents
          </label>
          <input
            id="doc-search-input"
            type="search"
            placeholder="Recent docs…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
            autoComplete="off"
          />
          {searchOpen && (
            <div className="doc-search-pop" role="listbox" aria-label="Recent documents (kept 7 days)">
              {results.length === 0 ? (
                <p className="doc-search-empty">No recent documents yet. Brought files stay here for 7 days.</p>
              ) : (
                results.slice(0, 8).map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="doc-search-item"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onOpenRecent(doc.sourceText, doc.label);
                      setSearchOpen(false);
                      setQuery("");
                    }}
                  >
                    <span className="dsi-title">{doc.title}</span>
                    <span className="dsi-meta">{doc.label}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <ThemeToggle />
        <span className="ai-wrap">
          <button
            type="button"
            className="ai-chip"
            aria-expanded={aiOpen}
            onClick={() => setAiOpen((open) => !open)}
          >
            {aiEnabled ? "AI on" : "AI off · local"}
          </button>
          {aiOpen && (
            <span className="ai-pop" role="status">
              {aiEnabled ? (
                <>
                  <b>AI is available on this deployment.</b> The local parser still runs first and produces the
                  result you see. AI only ever re-reads your source to improve that result, and you invoke it
                  deliberately from the Bring panel. It is never automatic.
                </>
              ) : (
                <>
                  <b>There is no switch, and that is the point.</b> Every memory on this page was recognized by a
                  parser running in your browser. Your document was never uploaded, so there is nothing to turn
                  off. AI is an optional server-side second pass an operator enables with an API key; on this
                  public demo it stays off so nothing you paste ever leaves the machine.
                </>
              )}
            </span>
          )}
        </span>

        <div className="seg seg-hero" role="group" aria-label="Output mode">
          {OUTPUT_MODES.map((m) => (
            <button
              key={m}
              type="button"
              className={m === mode ? "on" : undefined}
              aria-pressed={m === mode}
              onClick={() => onModeChange(m)}
            >
              {OUTPUT_MODE_LABELS[m]}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`btn ghost replay-btn${replayActive ? " active" : ""}`}
          onClick={onReplay}
          aria-pressed={replayActive}
          aria-label={replayActive ? "Stop replay" : "Replay the 20-second story"}
        >
          {replayActive ? (
            <>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="4" y="3" width="3" height="10" rx="0.5" fill="currentColor" />
                <rect x="9" y="3" width="3" height="10" rx="0.5" fill="currentColor" />
              </svg>
              Stop
            </>
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M4 3.5v9l9-4.5-9-4.5z" fill="currentColor" />
              </svg>
              Replay
            </>
          )}
        </button>

        <button
          type="button"
          className="btn pri magnetic"
          onClick={onPublish}
          disabled={!canPublish}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty("--mx", `${((e.clientX - rect.left) / rect.width) * 100}%`);
            e.currentTarget.style.setProperty("--my", `${((e.clientY - rect.top) / rect.height) * 100}%`);
          }}
        >
          Publish
        </button>
      </div>
    </header>
  );
}
