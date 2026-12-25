import { expect, test, type Page } from "@playwright/test";

/** A decision applies when it says it does. The clock moves; nothing is written in between. */
const ws = (page: Page) => page.locator("#workspace");
const open = async (page: Page) => {
  await page.goto("/workspace");
  await page.getByTestId("brand-splash").waitFor({ state: "detached" });
  await ws(page).scrollIntoViewIfNeeded();
  await expect(ws(page).getByText("Saved on this device")).toBeVisible();
};
const SHOTS = process.env.SHOTS;

test("a planned replacement waits for its date, and an expired decision asks", async ({ page }, info) => {
  const shot = async (n: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-${n}.png` }); };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setSystemTime(new Date("2026-12-23T10:00:00"));
  await open(page);
  const entry = ws(page).getByRole("textbox", { name: "Entry text" });
  const save = async () => { await entry.press("ControlOrMeta+Enter"); await expect(entry).toHaveValue(""); };
  const row = (text: string) => page.locator(".td-entry", { hasText: text });

  await entry.fill("Decided: store sessions in Redis"); await save();
  await entry.fill("Decided: freeze deploys until 2 January");
  await expect(ws(page).locator(".td-input-bar")).toContainText(/Until (2 Jan|Jan 2)/);
  await save();
  await entry.fill("Decided: from 1 April sessions move to Postgres");
  await ws(page).getByRole("button", { name: /Yes, it replaces/ }).click();
  await expect(ws(page).locator(".td-chip-replace")).toContainText(/from 1 apr|from apr 1/i);
  await shot("typing");
  await save();

  // Both are recorded, and Redis is still what's true today.
  await expect(row("store sessions in Redis")).not.toHaveClass(/is-stale/);
  await expect(row("store sessions in Redis")).toContainText(/Until (31 Mar|Mar 31)/);
  await expect(row("sessions move to Postgres")).toContainText(/From (1 Apr|Apr 1)/);
  await row("store sessions in Redis").scrollIntoViewIfNeeded();
  await shot("december");

  await page.clock.setSystemTime(new Date("2027-04-02T10:00:00"));
  await open(page);
  await expect(row("store sessions in Redis")).toHaveClass(/is-stale/);
  await expect(row("freeze deploys")).toContainText(/Ended/);
  await shot("april");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
