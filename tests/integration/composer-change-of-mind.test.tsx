// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Composer } from "@/components/today/composer";
import { DailyEngine } from "@/daily/engine";
import { MemoryStore } from "@/daily/store";

const DECIDED = [
  "Store sessions in Redis", "Request timeout is 5 seconds", "Use npm in the monorepo", "Deploy the API on Vercel",
  "Run the backup job nightly", "We use Jest for unit tests", "Logs are kept for 30 days", "Use Postgres for the main database",
  "Feature flags live in Edge Config",
];

async function type(text: string) {
  const engine = await DailyEngine.open({ workspaceId: "t", store: new MemoryStore(), deviceId: "d" });
  for (const line of DECIDED) await engine.record({ kind: "decided", text: line });
  render(<Composer engine={engine} rev={0} run={async (fn) => fn(engine)} onSaved={() => {}} inputRef={createRef()} />);
  fireEvent.change(screen.getByLabelText("Entry text"), { target: { value: text } });
}
const asked = () => screen.queryByText(/Does this replace it\?/) !== null;

describe("noticing a changed mind without being told it is a decision", () => {
  afterEach(() => { cleanup(); localStorage.clear(); });

  it.each([
    "Sessions move to Postgres", "Raise the request timeout to 30 seconds", "Use pnpm in the monorepo",
    "Deploy the API on Railway", "Run the backup job weekly", "Keep logs for 90 days",
    "We use Vitest for unit tests now", "Move the main database to MySQL", "The backup job is now hourly",
    "Let's go with yarn in the monorepo",
  ])("asks about %j", async (text) => {
    await type(text);
    expect(asked()).toBe(true);
    expect(screen.getByRole("radio", { name: "Decided" })).toHaveProperty("ariaChecked", "true");
  });

  it.each([
    "Spent 2 hours on the request timeout bug", "The monorepo build takes 90 seconds with yarn",
    "Sessions were lost when Redis restarted", "Backup job failed, ran it hourly to test", "Logs were missing for 2 days",
    "Tested MySQL and Postgres for the main database", "Request timeout still 5 seconds in staging",
    "Looked at why feature flags in Redis were slow", "Moved the test database to MySQL to reproduce it",
    "Use Playwright for the checkout test",
  ])("stays quiet about %j", async (text) => {
    await type(text);
    expect(asked()).toBe(false);
  });

  it("leaves the kind alone once the person has picked one", async () => {
    await type("Sessions move to Postgres");
    fireEvent.click(screen.getByRole("radio", { name: "Learned" }));
    expect(asked()).toBe(false);
  });
});
