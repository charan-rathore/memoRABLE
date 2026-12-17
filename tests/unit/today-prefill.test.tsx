// @vitest-environment jsdom
import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { Composer } from "@/components/today/composer";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

// "Replace this decision" fills the composer with a template. It used to
// overwrite whatever was already typed there, with no way back.

async function setup() {
  const engine = await DailyEngine.open({ workspaceId: "w", store: new MemoryStore(), now: () => new Date("2026-12-17T09:00:00Z"), deviceId: "t" });
  const run = async <T,>(fn: (x: DailyEngine) => Promise<T> | T) => fn(engine);
  const inputRef = createRef<HTMLTextAreaElement>();
  const props = { engine, rev: 0, run, onSaved: () => {}, inputRef };
  const view = render(<Composer {...props} prefill={null} />);
  await act(async () => {});
  const box = () => within(view.container).getByRole("textbox", { name: "Entry text" }) as HTMLTextAreaElement;
  const replace = async (text: string) => {
    view.rerender(<Composer {...props} prefill={{ text, select: [8, 9], n: Date.now() }} />);
    await act(async () => {});
  };
  return { box, replace };
}

beforeEach(() => localStorage.clear());

describe("replacing a decision from the composer", () => {
  it("keeps what was already typed and adds the template below it", async () => {
    const { box, replace } = await setup();
    fireEvent.change(box(), { target: { value: "Half a thought about the cache" } });
    await replace("Decided … Replaces #12");
    expect(box().value).toBe("Half a thought about the cache\n\nDecided … Replaces #12");
    const at = box().value.indexOf("…");
    await waitFor(() => expect([box().selectionStart, box().selectionEnd]).toEqual([at, at + 1]));
  });

  it("uses the template as is when the box is empty", async () => {
    const { box, replace } = await setup();
    await replace("Decided … Replaces #12");
    expect(box().value).toBe("Decided … Replaces #12");
    await waitFor(() => expect([box().selectionStart, box().selectionEnd]).toEqual([8, 9]));
  });
});
