// @vitest-environment jsdom
import { act, fireEvent, render, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "@/components/today/composer";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

// The Today composer used to keep typed text only in React state: a reload,
// a navigation or a crash lost it without a word. These tests pin the fix:
// the draft survives a remount, is cleared once the entry is saved, and an
// old tab can never save its stale copy over a newer one.

async function engine() {
  return DailyEngine.open({ workspaceId: "w", store: new MemoryStore(), now: () => new Date("2026-12-16T09:00:00Z"), deviceId: "t" });
}

async function mount(e: DailyEngine) {
  const run = async <T,>(fn: (x: DailyEngine) => Promise<T> | T) => fn(e);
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
