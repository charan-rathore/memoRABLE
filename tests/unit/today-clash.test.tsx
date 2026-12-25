// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Composer } from "@/components/today/composer";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

async function setup() {
  const engine = await DailyEngine.open({ workspaceId: "t", store: new MemoryStore() });
  const old = await engine.record({ kind: "decided", text: "Decided: store sessions in Redis" });
  const onSaved = vi.fn();
  render(<Composer engine={engine} rev={0} run={async (fn) => fn(engine)} onSaved={onSaved} inputRef={createRef()} />);
  fireEvent.change(screen.getByLabelText("Entry text"), { target: { value: "Decided: sessions move to Postgres" } });
  return { engine, old, onSaved };
}

it("asks when a new decision contradicts one in force, and links them on yes", async () => {
  const { engine, old, onSaved } = await setup();
  expect(screen.getByText(/can't both be true/)).toBeTruthy();
  fireEvent.click(screen.getByText(`Yes, it replaces #${old.handle}`));
  expect(screen.getByText(`Replaces #${old.handle}`)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(engine.entry(old.id)!.supersededBy).toBeTruthy();
});

it("keeps both when told both hold", async () => {
  const { engine, old, onSaved } = await setup();
  fireEvent.click(screen.getByText("No, both hold"));
  expect(screen.queryByText(/can't both be true/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
  await vi.waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(engine.entry(old.id)!.supersededBy).toBeUndefined();
});
