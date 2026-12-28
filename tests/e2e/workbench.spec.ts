import { expect, test, type Page } from "@playwright/test";

/**
 * End-to-end coverage of the five-verb journey:
 * Bring → Understand → Remember → Arrange → Publish.
 * Runs against the production build (playwright.config webServer).
 */

const MEMORY_NAMES = [
  "Snapshot",
  "Signals",
  "Timeline",
  "Risks",
  "Decisions",
  "Actions",
];

// Entrance animations settle immediately, so
// tests wait on state rather than on choreography.
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

function memNames(page: Page) {
  return page.locator("ul[aria-label='Memory Blocks in order'] .mem .name");
}

/**
 * The app opens on the home screen. Every workbench test starts by bringing
 * the board brief in, which is also the journey a first-time visitor takes.
 */
async function enterWorkbench(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Open a sample brief" }).click();
  await page.locator(".shell").waitFor();
}

async function openMobileTab(page: Page, tab: "Bring" | "Memories" | "Publish", isMobile: boolean) {
  if (isMobile) {
    await page
      .getByRole("navigation", { name: "Workbench sections" })
      .getByRole("button", { name: tab, exact: true })
      .click();
  }
}

test.describe("home screen", () => {
  test("offers file and paste entry with a real sample and clear purpose", async ({ page }) => {
    await page.goto("/");

    const home = page.getByTestId("home-screen");
    await expect(home.getByRole("heading", { level: 1, name: "Your log knows when you change your mind" })).toBeVisible();
    await expect(home.getByRole("heading", { name: "Give it a document. It shows you what matters." })).toBeVisible();
    await expect(home.locator(".home-card")).toHaveCount(2);
    await expect(home.getByText("Drop a file")).toBeVisible();
    await expect(home.getByText("Paste text")).toBeVisible();
    await expect(home.getByRole("button", {name: "Open this sample"})).toBeVisible();
    await expect(home.locator(".rd-out")).toContainText("To do");

    // None of the workbench is on show before there is anything to work on.
    await expect(page.locator(".shell")).toHaveCount(0);
    await expect(page.locator(".journey")).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCount(0);
  });

  test("the hero searches a demo memory live, with the current decision first", async ({ page }) => {
    await page.goto("/");
    const hero = page.getByRole("search");
    await hero.getByRole("searchbox").fill("why did we stop using Redis?");
    const results = page.locator(".hx-result");
    await expect(results.first()).toContainText("Edge Config");
    await expect(results.first()).toContainText("Current decision");
    await expect(page.locator(".hx-result.is-stale")).toContainText("Redis for 10 minutes");
    await expect(page.locator(".hx-receipt")).toContainText(/ms, on this device, no model/);
    // Real public issues are linked to GitHub.
    await hero.getByRole("searchbox").fill("turbopack memory");
    await expect(page.locator(".hx-result a[href^='https://github.com/vercel/next.js/']").first()).toBeVisible();
  });

  test("the home screen is back after a reload", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("home-screen")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("home-screen")).toBeVisible();
  });

  test("denied session storage still opens the home screen", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "sessionStorage", {
        configurable: true,
        get() { throw new DOMException("Storage denied", "SecurityError"); },
      });
    });
    await page.goto("/");
    await expect(page.getByTestId("home-screen")).toBeVisible();
  });

  test("the first screen catches a changed decision, and what you type wins over the example", async ({ page }) => {
    await page.goto("/");
    const line = page.getByLabel("Write a line in the sample log");
    await line.fill("Raise the request timeout to 30 seconds");
    await page.getByRole("button", { name: "Yes, replace it" }).click();
    const old = page.locator(".lg-lines .is-old");
    await expect(old).toContainText("Request timeout is 5 seconds");
    await expect(old).toContainText("now “Raise the request timeout to 30 seconds”");
    await expect(line).toHaveValue("");
    await line.fill("Logs were missing for 2 days");
    await expect(page.getByRole("button", { name: "Yes, replace it" })).toHaveCount(0);
  });

  test("your own log is within reach: right after the first screen, not at the end of a tour", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel("Entry text")).toBeVisible();
    const top = await page.getByLabel("Entry text").evaluate((el) => el.getBoundingClientRect().top + scrollY);
    expect(top).toBeLessThan(page.viewportSize()!.height * 2);
  });

  test("pasting text moves the visitor into the workbench", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("button", { name: /Paste text/ }).click();
    await page
      .getByLabel("Paste JSON, Markdown or plain text")
      .fill("# Field notes\n\nThe pilot held.\n\n## Risks\n\n- Vendor lead times slipped\n");
    await page.getByRole("button", { name: "Remember this" }).click();

    await expect(page.locator(".shell")).toBeVisible();
    await expect(page.locator(".doc-title .t")).toHaveText("Field notes");
    await expect(memNames(page)).toHaveCount(6);
  });

  test("the wordmark returns to the start", async ({ page }) => {
    await enterWorkbench(page);
    await page.getByRole("button", { name: "memoRABLE home" }).click();
    await expect(page.getByTestId("home-screen")).toBeVisible();
    await expect(page.locator(".shell")).toHaveCount(0);
  });

  test("counts what this browser has done, and says where the count lives", async ({ page }) => {
    await page.goto("/");

    // A first visit has nothing to report, and three zeros are worse than silence.
    await expect(page.getByTestId("local-tally")).toHaveCount(0);

    await page.getByRole("button", { name: "Open a sample brief" }).click();
    await page.locator(".shell").waitFor();
    await page.getByRole("button", { name: "memoRABLE home" }).click();

    const tally = page.getByTestId("local-tally");
    await expect(tally).toContainText("1 document remembered · 6 memories");
    await expect(tally).toContainText("counted in this browser and nowhere else");
  });

  test("has no critical or serious accessibility violations", async ({ page }) => {
    const { AxeBuilder } = await import("@axe-core/playwright");
    await page.goto("/");
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });
});

test.describe("the brief in the workbench", () => {
  test("arrives already remembered as six blocks", async ({ page, isMobile }) => {
    await enterWorkbench(page);

    await expect(page).toHaveTitle(/memoRABLE/i);
    await expect(page.locator(".doc-title .t")).toHaveText("Q3 Board Report");
    await expect(memNames(page)).toHaveText(MEMORY_NAMES.map((n) => n)); // exact order, all six

    // Document-first output: the Document preview in a sandboxed iframe.
    // Phones open on review, so the preview sits behind the Publish tab there.
    await openMobileTab(page, "Publish", isMobile);
    const frame = page.frameLocator("iframe[title='Document output preview']");
    await expect(frame.locator("text=Momentum, with room to compound.").first()).toBeVisible();

    // The journey strip shows the completed story.
    await expect(page.getByText("6 memories").first()).toBeVisible();
  });

  test("has no critical or serious accessibility violations", async ({ page, isMobile }) => {
    test.slow();
    const { AxeBuilder } = await import("@axe-core/playwright");
    await enterWorkbench(page);
    // Phones open on review; show the preview so the whole shell is audited.
    await openMobileTab(page, "Publish", isMobile);
    await page.locator("iframe[title='Document output preview']").waitFor();
    // Scope to the app shell: the previews are `sandbox=""` iframes, so axe can
    // never get its script into them and would block until the test times out.
    const results = await new AxeBuilder({ page }).exclude("iframe").analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    );
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });
});

test.describe("bring + understand", () => {
  test("invalid JSON is rejected all-or-nothing with a friendly error and last-good intact", async ({
    page,
    isMobile,
  }) => {
    await enterWorkbench(page);
    await openMobileTab(page, "Bring", isMobile);

    await page.getByRole("button", { name: /Bring something else/ }).click();
    await page.getByRole("button", { name: "Paste", exact: true }).click();
    await page.getByLabel("Paste JSON, Markdown or plain text").fill('{"version": 1, "title": "broken"');
    await page.getByRole("button", { name: "Remember this information" }).click();

    const alert = page.locator(".error-box[role='alert']");
    await expect(alert).toContainText("Nothing was changed");
    await expect(alert).toContainText("line");

    // Last good is untouched: all six memories, document preview still there.
    await expect(memNames(page)).toHaveCount(6);
    await openMobileTab(page, "Publish", isMobile);
    await expect(page.locator("iframe[title='Document output preview']")).toBeAttached();
  });

  test("the Markdown example is recognized locally and lands on the Document output", async ({
    page,
    isMobile,
  }) => {
    await enterWorkbench(page);
    await openMobileTab(page, "Bring", isMobile);

    await page.getByRole("button", { name: /Bring something else/ }).click();
    await page.getByRole("button", { name: /Launch notes/ }).click();

    await expect(memNames(page)).toHaveCount(6);
    await expect(page.locator(".doc-title .t")).toHaveText("Atlas Launch Notes");
    await openMobileTab(page, "Publish", isMobile);
    // Document-first: every import lands on the Document output.
    await expect(page.locator("iframe[title='Document output preview']")).toBeAttached();
    await expect(
      page.getByRole("button", { name: "Document", exact: true }).first(),
    ).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("remember + arrange", () => {
  test("selecting a memory shows 'Remembered from' provenance and the source excerpt", async ({
    page,
    isMobile,
  }) => {
    await enterWorkbench(page);
    await openMobileTab(page, "Memories", isMobile);

    await page.getByRole("button", { name: "Signals: show details" }).click();

    const inspector = page.getByTestId("inspector");
    await expect(inspector.getByText("Remembered from")).toBeVisible();
    await expect(inspector.getByText("Exact JSON")).toBeVisible();
    await expect(inspector.getByText(/blocks\[1\]/)).toBeVisible();
  });

  test("up/down buttons rearrange the memories and the new order sticks", async ({ page, isMobile }) => {
    test.skip(isMobile === true, "arrange is covered on desktop");
    await enterWorkbench(page);

    await page.getByRole("button", { name: "Signals: show details" }).click();
    await page.getByRole("button", { name: "Close source view" }).click();
    await page.getByRole("button", { name: "Move Signals down" }).click();

    await expect(memNames(page)).toHaveText([
      "Snapshot",
      "Timeline",
      "Signals",
      "Risks",
      "Decisions",
      "Actions",
    ]);

    // Edge controls: the first memory cannot move up, the last cannot move down.
    await page.getByRole("button", { name: "Snapshot: show details" }).click();
    await expect(page.getByRole("button", { name: "Move Snapshot up" })).toBeDisabled();
    await page.getByRole("button", { name: "Close source view" }).click();
    await page.getByRole("button", { name: "Actions: show details" }).click();
    await expect(page.getByRole("button", { name: "Move Actions down" })).toBeDisabled();
  });
});

test.describe("publish", () => {
  test("mode switch swaps the sandboxed preview", async ({ page, isMobile }) => {
    await enterWorkbench(page);
    await openMobileTab(page, "Publish", isMobile);

    await page.getByRole("button", { name: "Email", exact: true }).click();
    await expect(page.locator("iframe[title='Email output preview']")).toBeAttached();

    await page.getByRole("button", { name: "Document", exact: true }).click();
    await expect(page.locator("iframe[title='Document output preview']")).toBeAttached();
  });

  test("Publish ends on 'Published.' with working downloads", async ({ page }) => {
    await enterWorkbench(page);
    await page.locator(".topbar").getByRole("button", { name: "Publish", exact: true }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Published." })).toBeVisible();
    await expect(dialog.getByText("one memory, four useful outputs")).toBeVisible();

    // Four output cards (web, email, document, market research), each
    // offering HTML, PDF, Word and design JSON.
    const htmlButtons = dialog.getByRole("button", { name: "HTML", exact: true });
    await expect(htmlButtons).toHaveCount(4);
    await expect(dialog.getByRole("button", { name: "PDF", exact: true })).toHaveCount(4);
    await expect(dialog.getByRole("button", { name: "Word", exact: true })).toHaveCount(4);

    const downloadPromise = page.waitForEvent("download");
    await htmlButtons.first().click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/-web\.html$/);

    const wordPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Word", exact: true }).first().click();
    const word = await wordPromise;
    expect(word.suggestedFilename()).toMatch(/-web\.doc$/);

    const canonicalPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "memoRABLE JSON (canonical)" }).click();
    const canonical = await canonicalPromise;
    expect(canonical.suggestedFilename()).toMatch(/\.memorable\.json$/);

    await dialog.getByRole("button", { name: "Close publish panel" }).click();
    await expect(dialog).not.toBeVisible();
  });
});

test.describe("replay", () => {
  test("the story starts instantly and Escape stops it, restoring state", async ({ page }) => {
    await enterWorkbench(page);

    await page.getByRole("button", { name: "Replay the 20-second story" }).click();
    // Reduced motion collapses the choreography to its end state, so the
    // banner's wording depends on the setting. that it narrates at all does not.
    const banner = page.locator(".replay-banner");
    await expect(banner).toBeVisible();
    await expect(banner.locator(".rb-msg")).not.toBeEmpty();

    await page.keyboard.press("Escape");
    await expect(banner).not.toBeVisible();

    // Everything restored: still the Atlas document, all six memories.
    await expect(page.locator(".doc-title .t")).toHaveText("Q3 Board Report");
    await expect(memNames(page)).toHaveCount(6);
  });
});

test.describe("mobile shell", () => {
  test("bottom tabs switch between Bring, Memories and Publish", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile-only layout");
    await enterWorkbench(page);

    const tabs = page.getByRole("navigation", { name: "Workbench sections" });
    await expect(tabs).toBeVisible();

    // Review before export: the brief and its receipt come first, not Publish.
    await expect(tabs.getByRole("button", { name: "Memories" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("region", { name: /source-linked blocks/ })).toBeVisible();
    await expect(memNames(page)).toHaveCount(6);

    await tabs.getByRole("button", { name: "Publish" }).click();
    await expect(page.locator("iframe[title='Document output preview']")).toBeAttached();

    await tabs.getByRole("button", { name: "Memories" }).click();
    await expect(memNames(page)).toHaveCount(6);

    await tabs.getByRole("button", { name: "Bring" }).click();
    await expect(page.getByRole("button", { name: /Bring something else/ })).toBeVisible();
  });
});

test.describe("source-backed entry and AI request contract", () => {
  for (const id of ["research", "invoice"]) test(`${id} AI improvement sends a valid semantic candidate`, async ({ page, isMobile }) => {
    let outgoing: unknown;
    await page.route("**/api/extract", async route => {
      if (route.request().method() === "GET") return route.fulfill({json:{enabled:true}});
      outgoing = route.request().postDataJSON();
      await route.fulfill({status:503,json:{ok:false,message:"Test provider unavailable; local result unchanged."}});
    });
    await page.goto("/");
    await page.getByLabel("Choose a PDF, JSON, Markdown or text file").setInputFiles(`tests/fixtures/archetypes/${id}.md`);
    await expect(page.locator(".shell")).toBeVisible();
    await openMobileTab(page,"Bring",isMobile);
    await page.getByRole("button",{name:/Bring something else/}).click();
    await page.getByRole("button",{name:"Improve with AI (explicit)",exact:true}).click();
    await expect.poll(()=>outgoing!==undefined).toBe(true);
    const request = outgoing as {sourceText:string;candidate:{version:number;blocks:Array<{kind:string;payload:unknown}>}};
    expect(request.sourceText.length).toBeGreaterThan(0);
    expect(request.candidate.blocks.map(b=>b.kind).sort()).toEqual(["actions","decisions","risks","signals","snapshot","timeline"]);
    expect(JSON.stringify(request.candidate)).toContain(id==="research"?"research-finding":"invoice-date");
    expect((outgoing as {candidate:{version:number}}).candidate.version).toBe(2);
    await expect(page.locator(".shell")).toBeVisible();
  });
  test("the live reader checks the sum as you type, and opens what you typed", async ({ page }) => {
    await page.goto("/");
    await page.locator(".rd").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Invoice", exact: true }).click();
    await expect(page.locator(".rd-check").first()).toHaveAttribute("data-ok", "true");
    const box = page.getByRole("textbox", { name: /Sample document/ });
    await box.fill((await box.inputValue()).replace("$3,500", "$4,500"));
    await expect(page.locator(".rd-check").first()).toContainText("add up to $16,500, but it says $15,500");
    await page.getByRole("button", { name: "Open this sample", exact: true }).click();
    await expect(page.locator(".doc-title .t")).toContainText("INV-2044");
    const preview = await page.locator(".preview-frame").boundingBox();
    if (page.viewportSize()!.width > 960) expect(preview!.width).toBeGreaterThan(500);
  });
  test("light mode has no serious accessibility problem either", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("memorable.theme.v1", "light"));
    for (const path of ["/", "/studio"]) {
      await page.goto(path); await page.waitForTimeout(1500);
      const { AxeBuilder } = await import("@axe-core/playwright");
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => `${path} ${v.id}: ${v.nodes.slice(0, 5).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    }
  });
  test("light and dark hold across pages and a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Switch to light mode" }).first().click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.goto("/studio");
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".studio")!).backgroundColor)).toBe("rgb(255, 255, 255)");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
  test("the reader hands a document to the studio without storing it", async ({ page }) => {
    await page.goto("/");
    await page.locator(".rd").scrollIntoViewIfNeeded();
    await page.getByRole("textbox", { name: /Sample document/ }).fill("# Kite review\n\nWe agreed to ship on Monday.\n1,204 kites sold.");
    await page.getByRole("link", { name: /Make postcards/ }).click();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Kite review");
    expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain("kites");
  });
});
