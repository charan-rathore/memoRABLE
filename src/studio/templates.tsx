import { useState } from "react";
import { focusLabels, recipeSchema, themes, type Recipe } from "./design";
import { download } from "./publish";
import { Dialog } from "./ui";

const key = "memorable.studio.designs.v1";
function readSaved(): Recipe[] {
  const value = JSON.parse(localStorage.getItem(key) ?? "[]");
  return recipeSchema.array().max(24).parse(value);
}

export function Templates({ recipe, apply, close }: { recipe: Recipe; apply: (next: Recipe) => void; close: () => void }) {
  const [saved, setSaved] = useState<Recipe[] | null>(() => {
    try { return readSaved(); } catch { return null; }
  });
  const [note, setNote] = useState("");
  function store(next: Recipe[]) {
    try {
      if (next.length > 24) { setNote("Remove a template first. This browser holds 24."); return; }
      localStorage.setItem(key, JSON.stringify(next));
      setSaved(next);
      setNote("Template library updated.");
    } catch { setNote("Storage unavailable. Download the JSON instead."); }
  }
  async function load(file?: File) {
    if (!file) return;
    try {
      if (file.size > 4096) throw new Error();
      apply(recipeSchema.parse(JSON.parse(await file.text())));
    } catch { setNote("Choose a valid version 1 design recipe. No changes were made."); }
  }
  return <Dialog title="Design templates" close={close}>
    <p>Reuse this format, theme and highlight rule on your next file. Templates contain no document text, edits or filenames.</p>
    <div className="st-row">
      <button className="st-primary" disabled={!saved} onClick={() => store([recipe, ...(saved ?? []).filter((v) => JSON.stringify(v) !== JSON.stringify(recipe))])}>Save in browser</button>
      <button className="st-btn" onClick={() => download(new Blob([JSON.stringify(recipe, null, 2)], { type: "application/json" }), "memorable-design.json")}>Download JSON</button>
    </div>
    <h3>Saved in this browser</h3>
    {!saved ? <p>Local templates unavailable.</p> : saved.length === 0 ? <p>No saved templates yet.</p> :
      saved.map((v, i) => <div className="st-library" key={i}>
        <button onClick={() => apply(v)}>{themes[v.theme].name}{v.paper ? ` ${v.paper}` : ""} · {v.format} · {focusLabels[v.focus]} ({v.count})</button>
        <button onClick={() => store(saved.filter((_, n) => n !== i))}>Remove</button>
      </div>)}
    <h3>Import an agent’s design</h3>
    <p>Ask your agent to adapt the JSON recipe. Importing resets the selection and keeps your edits. Only the listed options are accepted.</p>
    <input type="file" aria-label="Import design" accept=".json" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} />
    <p role="status">{note}</p>
  </Dialog>;
}
