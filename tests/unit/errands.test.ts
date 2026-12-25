import { describe, expect, it } from "vitest";
import { importSource } from "@/import/import-source";
import { errandOf } from "@/understanding/errands";

describe("an instruction with a day is something to do", () => {
  it.each([
    ["Pay Asha 500 by Friday", "Pay Asha 500", "Friday"],
    ["Renew passport before March.", "Renew passport", "March"],
    ["Send Ravi the contract tomorrow", "Send Ravi the contract", "tomorrow"],
    ["Call the bank on Monday", "Call the bank", "Monday"],
    ["book the vet by the end of the week", "Book the vet", "the end of the week"],
    ["Please return the parcel by 3 January", "Return the parcel", "3 January"],
    ["Email Priya on Tuesday at 9am", "Email Priya", "Tuesday"],
    ["Pick up the cake this Saturday", "Pick up the cake", "this Saturday"],
  ])("%s", (line, task, due) => expect(errandOf(line)).toEqual({ task, due }));
});

describe("a line that only looks like one is left alone", () => {
  it.each([
    "Book club meets Monday", "Order numbers must be unique", "Call volume dropped on Friday", "The office closes on Friday",
    "Return flight lands Sunday", "Test results arrive tomorrow", "Post office closes on Friday", "Send Friday's numbers",
    "Renew passport", "Update notes from Monday", "Check the oven is off tonight", "Call the bank if it fails on Monday",
    "Should we send it tomorrow?", "We sent the contract on Friday", "File uploads failed on Tuesday", "May 2024",
  ])("%s", (line) => expect(errandOf(line)).toBeNull());
});

it("reaches the list of things to do, with or without bullets", () => {
  for (const raw of ["Call the bank on Monday.\nSend Ravi the contract tomorrow.\n", "- Call the bank on Monday\n- Send Ravi the contract tomorrow\n- Milk\n"]) {
    const result = importSource({ raw, label: "notes" });
    if (!result.ok) throw new Error("not read");
    const actions = result.value.blocks.find((b) => b.kind === "actions")!;
    expect((actions.payload as { items?: unknown[]; entries?: unknown[] }).entries).toMatchObject([{ task: "Call the bank", due: "Monday" }, { task: "Send Ravi the contract", due: "tomorrow" }]);
  }
});
