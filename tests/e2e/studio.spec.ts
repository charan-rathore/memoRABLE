import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const file = (page: Page) => page.getByLabel("Choose document");
const source = "# Dragonfly review\n\nClosed 26 field visits this week.\n\n## Risks\n- Delays could derail delivery.\n\n## Actions\n- Jon will send the schedule tomorrow.";
const upload = (page: Page, text = source) => file(page).setInputFiles({
  name: "confidential-sentinel.md", mimeType: "text/markdown", buffer: Buffer.from(text),
});

test("reads private files locally, preserves the preview on failure and clears the document", async ({page}) => {
  const requests: string[] = [];
  await page.goto("/studio");
  await expect(button(page, "PNG")).toBeEnabled();
  await page.route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== new URL(page.url()).origin || req.method() !== "GET" ||
      !/^\/(?:_next\/static\/|pdf\.worker\.min\.mjs$)/.test(url.pathname) || url.search ||
      /confidential-sentinel|Dragonfly/i.test(JSON.stringify(req.headers()) + url.href)) {
      requests.push(req.method() + " " + url.href);
      return route.abort();
    }
    await route.continue();
  });
  await upload(page);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Dragonfly review");
  await expect(page.locator(".st-list")).toContainText("Delays");
  await upload(page, "{oops");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator(".st-list")).toContainText("Delays");
  await file(page).setInputFiles("tests/fixtures/indent-po-grn.pdf");
  await expect(page.locator(".st-file")).toContainText("indent-po-grn.pdf", {timeout:20000});
  await expect(page.locator(".st-list")).not.toContainText("Dragonfly");
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toMatch(/Dragonfly|sentinel/);
  await button(page, "Clear document and return to sample").click();
  await expect(page.locator(".st-file")).toContainText("Sample document");
});

test("edits stay separate from evidence and rejected passages stay out of exports", async ({ page }) => {
  await page.goto("/studio");
  await button(page,"Paste text").click();
  await page.getByLabel("Document text").fill(source);
  await button(page,"Find highlights").click();
  await expect(page.locator(".st-list")).toContainText("Delays");
  await button(page, "Review highlight 1").click();
  await expect(page.locator("blockquote")).toContainText("26 field visits");
  await page.getByLabel("Display text").fill("Approved <img src='remote'> & reviewed");
  await button(page,"Apply edit").click();
  await page.getByLabel(/Include Delays/).uncheck();
  await button(page,"Email").click();
  await expect(page.locator(".st-mail img")).toHaveCount(0);
  await expect(page.locator(".st-mail")).not.toContainText("Delays");
  await button(page,"Gmail ↗").click();
  await expect(page.getByRole("dialog")).toContainText("Approved <img");
  await expect(page.getByRole("dialog")).not.toContainText("26 field visits");
  await button(page,"Close").click();
  for (const [mode, extension] of [["Postcard","PNG"],["Email","HTML"],["Sheet","XLSX"]]) {
    await button(page,mode!).click();
    const downloaded = page.waitForEvent("download");
    await button(page,extension!).click();
    expect((await downloaded).suggestedFilename()).toMatch(new RegExp("\\." + extension!.toLowerCase() + "$"));
  }
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});

test("saves design instructions only and reapplies them after reload", async ({page}) => {
  await page.goto("/studio");
  await upload(page);
  await expect(page.locator(".st-file")).toContainText("confidential-sentinel");
  await button(page,"Press").click();
  await button(page,"Sheet").click();
  await button(page,"Templates").click();
  await button(page,"Save in browser").click();
  await expect(page.locator(".st-library")).toContainText("Press");
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem("memorable.studio.designs.v1")!));
  expect(prefs).toEqual([{ version:1, theme:"press", format:"sheet", focus:"digest", count:5 }]);
  await page.reload();
  await button(page,"Templates").click();
  await page.getByRole("button",{ name:/Press · sheet/ }).click();
  await expect(button(page,"Sheet")).toHaveAttribute("aria-pressed","true");
  await expect(page.locator(".st-table")).toContainText("Alpine restoration");
  await button(page,"Templates").click();
  await page.getByLabel("Import design").setInputFiles({name:"recipe.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify({...prefs[0],theme:"orbit",format:"email",focus:"numbers",count:2}))});
  await expect(page.locator(".st-mail")).toContainText("12,840");
  await expect(page.locator(".st-mail")).not.toContainText("youngest trees");
});

test("every address the journal has had still opens it", async ({page}) => {
  for (const [from, to] of [["/#workspace", /\/#workspace$/], ["/workspace#find", /\/#find$/], ["/today", /\/#workspace$/]] as const) {
    await page.goto(from);
    await expect(page.locator("#workspace")).toBeAttached();
    await expect(page).toHaveURL(to);
  }
  // A link from an old email carries its instruction across the redirect.
  await page.goto("/workspace?letter=off#workspace");
  await expect(page.getByText("The Sunday letter is off.")).toBeVisible();
});

test("the studio and the journal link to each other", async ({page}) => {
  await page.goto("/");
  await page.getByRole("link", {name: /make postcards/i}).click();
  await expect(page.getByRole("heading", {name: "Document studio"})).toBeVisible();
  await page.getByRole("link", {name: "memoRABLE home"}).click();
  await expect(page.locator("#workspace")).toBeAttached();
});

test("uses the latest highlight count if the reader finishes after a template change", async ({page}) => {
  await page.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message) {
      if (message?.label === "confidential-sentinel.md") {
        window.addEventListener("release-reader", () => original.call(this, message), { once: true });
        document.documentElement.dataset.waiting = "yes";
      } else original.call(this, message);
    };
  });
  await page.goto("/studio");
  await upload(page);
  await expect(page.locator("html")).toHaveAttribute("data-waiting", "yes");
  await page.getByLabel("Template highlight count").selectOption("1");
  await page.evaluate(() => window.dispatchEvent(new Event("release-reader")));
  await expect(page.locator(".st-file")).toContainText("confidential-sentinel");
  await expect(page.locator(".st-list input:checked")).toHaveCount(1);
});
