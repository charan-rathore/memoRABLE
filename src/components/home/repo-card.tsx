"use client";

import { useMemo } from "react";
import { LexicalIndex, stem, tokenize } from "@/daily/lexical";
import { GitHubMark } from "../ui/github-mark";

const ITEMS: Array<[kind: "pr" | "issue", n: number, title: string]> = [
  ["pr", 212, "Keep sessions when the server restarts"],
  ["issue", 198, "Upload fails after a 5 second timeout"],
  ["pr", 187, "Install packages once for the whole monorepo"],
  ["issue", 171, "People get logged out after every deploy"],
  ["pr", 164, "Send each email only once"],
];

/** A sample of what a connected repo adds. It is searched by the same index as your own lines. */
export function RepoCard({ text, onConnect }: { text: string; onConnect: () => void }) {
  const index = useMemo(() => { const ix = new LexicalIndex(); ITEMS.forEach(([, n, title]) => ix.upsert(String(n), title, [])); return ix; }, []);
  const hits = useMemo(() => new Map(index.search(text).hits.map((h) => [h.id, new Set(h.matched)])), [index, text]);
  return (
    <aside className="lg-repo" aria-labelledby="lg-repo-h">
      <header><GitHubMark size={40} /><h2 id="lg-repo-h">It searches your GitHub repos too</h2></header>
      <ul>
        {ITEMS.map(([kind, n, title]) => {
          const found = hits.get(String(n));
          return (
            <li key={n} data-hit={Boolean(found) || undefined}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" role="img" aria-label={kind === "pr" ? "Pull request" : "Issue"}>{kind === "pr" ? <><path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z" /></> : <><path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" /><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z" /></>}</svg>
              <span>{title.split(" ").map((w, i) => <span key={i} data-on={(found && tokenize(w).some((t) => found.has(stem(t)))) || undefined}>{w} </span>)}</span>
              <small>#{n}</small>
            </li>
          );
        })}
      </ul>
      <button type="button" onClick={onConnect}><GitHubMark size={18} />Connect a repo</button>
    </aside>
  );
}
