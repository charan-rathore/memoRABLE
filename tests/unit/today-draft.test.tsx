// @vitest-environment jsdom
import { act, fireEvent, render, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "@/components/today/composer";
import { DRAFT_KEY, readDraft } from "@/components/today/draft";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

// The Today composer used to keep typed text only in React state: a reload,
// a navigation or a crash lost it without a word. These tests pin the fix:
// the draft survives a remount, is cleared once the entry is saved, and an
// old tab can never save its stale copy over a newer one.

async function engine() {
  return DailyEngine.open({ workspaceId: "w", store: new MemoryStore(), now: () => new Date("2026-12-16T09:00:00Z"), deviceId: "t" });
}

type Run = <T>(fn: (x: DailyEngine) => Promise<T> | T) => Promise<T | undefined>;

async function mount(e: DailyEngine, runOverride?: Run) {
  const run: Run = runOverride ?? (async <T,>(fn: (x: DailyEngine) => Promise<T> | T) => fn(e));
  const inputRef = createRef<HTMLTextAreaElement>();
  const onSaved = vi.fn();
  const view = render(<Composer engine={e} rev={0} run={run} onSaved={onSaved} inputRef={inputRef} />);
  await act(async () => {});
  // Each mounted composer stands for one browser tab; query inside it only.
  const tab = within(view.container);
  const box = () => tab.getByRole("textbox", { name: "Entry text" }) as HTMLTextAreaElement;
  return { view, tab, box, onSaved };
}

function type(el: HTMLTextAreaElement, value: string) {
  fireEvent.change(el, { target: { value } });
}

function leaveIsBlocked(): boolean {
  const ev = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(ev);
  return ev.defaultPrevented;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("Today composer draft", () => {
  it("keeps typed text across a reload", async () => {
    const e = await engine();
    const first = await mount(e);
    type(first.box(), "Half a thought about the cache");
    first.view.unmount();

    const second = await mount(e);
    expect(second.box().value).toBe("Half a thought about the cache");
  });

  it("forgets the draft once the entry is saved", async () => {
    const e = await engine();
    const first = await mount(e);
    type(first.box(), "Shipped the importer");
    await act(async () => { fireEvent.click(first.tab.getByRole("button", { name: /save/i })); });
    expect(first.onSaved).toHaveBeenCalled();
    first.view.unmount();

    const second = await mount(e);
    expect(second.box().value).toBe("");
  });

  it("forgets the draft when the person clears it with Escape", async () => {
    const e = await engine();
    const first = await mount(e);
    type(first.box(), "Never mind");
    fireEvent.keyDown(first.box(), { key: "Escape" });
    first.view.unmount();

    const second = await mount(e);
    expect(second.box().value).toBe("");
  });

  it("an old tab cannot save its stale copy over a newer revision", async () => {
    const e = await engine();
    const oldTab = await mount(e);   // opened first, then left in the background
    const newTab = await mount(e);
    type(newTab.box(), "The newer draft, written in the second tab");

    // The old tab never heard about that edit and now types over its own copy.
    type(oldTab.box(), "Stale copy");

    expect(oldTab.tab.getByRole("alert")).toHaveTextContent(/another tab/i);
    oldTab.view.unmount();
    newTab.view.unmount();

    const reopened = await mount(e);
    expect(reopened.box().value).toBe("The newer draft, written in the second tab");
  });

  it("leaves a newer draft alone when another tab writes it mid-save", async () => {
    const e = await engine();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    // The save hangs until we let it finish, so another tab can write first.
    const tab = await mount(e, <T,>(fn: (x: DailyEngine) => Promise<T> | T) => gate.then(() => fn(e)));
    type(tab.box(), "Saved from this tab");

    await act(async () => { fireEvent.click(tab.tab.getByRole("button", { name: /save/i })); });

    await act(async () => {
      const before = readDraft();
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ text: "Written in the other tab", rev: (before?.rev ?? 0) + 1, at: 0 }));
      window.dispatchEvent(new StorageEvent("storage", { key: DRAFT_KEY }));
    });
    expect(tab.box().value).toBe("Written in the other tab");

    await act(async () => { release(); });

    expect(tab.onSaved).toHaveBeenCalled();
    expect(readDraft()?.text).toBe("Written in the other tab");
    expect(tab.box().value).toBe("Written in the other tab");
  });

  it("does not record a second entry when another tab already saved the draft", async () => {
    const e = await engine();
    const first = await mount(e);
    const second = await mount(e);
    // Both tabs end up holding the same text, and the second is told it is behind.
    type(first.box(), "Shipped the importer");
    type(second.box(), "Shipped the importer");
    expect(second.tab.getByRole("alert")).toHaveTextContent(/another tab/i);

    await act(async () => { fireEvent.click(first.tab.getByRole("button", { name: /save/i })); });
    expect(first.onSaved).toHaveBeenCalled();

    // The second tab saves its stale copy anyway: it must not land twice.
    await act(async () => { fireEvent.click(second.tab.getByRole("button", { name: /save/i })); });

    expect(e.timeline(20).filter((x) => x.text === "Shipped the importer")).toHaveLength(1);
    expect(second.box().value).toBe("");
    expect(second.tab.getByRole("status")).toHaveTextContent(/already saved/i);
  });

  it("records the same text filed under a different kind", async () => {
    const e = await engine();
    const first = await mount(e);
    const second = await mount(e);
    type(first.box(), "Shipped the importer");
    type(second.box(), "Shipped the importer");
    await act(async () => { fireEvent.click(first.tab.getByRole("button", { name: /save/i })); });

    // Same words, but this tab is filing a different kind: not the same entry.
    fireEvent.click(second.tab.getByRole("radio", { name: "Learned" }));
    await act(async () => { fireEvent.click(second.tab.getByRole("button", { name: /save/i })); });

    const entries = e.timeline(20).filter((x) => x.text === "Shipped the importer");
    expect(entries.map((x) => x.kind).sort()).toEqual(["learned", "worked"]);
  });

  it("keeps no copy of the entry text in the draft slot once it is saved", async () => {
    const e = await engine();
    const tab = await mount(e);
    type(tab.box(), "Something I would rather not leave behind");
    await act(async () => { fireEvent.click(tab.tab.getByRole("button", { name: /save/i })); });
    expect(tab.onSaved).toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT_KEY) ?? "").not.toContain("leave behind");
  });

  it("warns before leaving when the draft could not be kept", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("blocked", "SecurityError"); });
    const e = await engine();
    const tab = await mount(e);
    expect(leaveIsBlocked()).toBe(false);
    type(tab.box(), "Something I'd hate to lose");
    expect(leaveIsBlocked()).toBe(true);
  });

  it("warns before leaving while another tab holds a newer draft", async () => {
    const e = await engine();
    const oldTab = await mount(e);
    const newTab = await mount(e);
    type(newTab.box(), "Newer");
    type(oldTab.box(), "Older");
    newTab.view.unmount();
    expect(leaveIsBlocked()).toBe(true);
  });

  it("does not nag when the draft is safely kept", async () => {
    const e = await engine();
    const tab = await mount(e);
    type(tab.box(), "Kept on this device");
    expect(leaveIsBlocked()).toBe(false);
  });
});
