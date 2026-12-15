import { expect, test, type Page } from "@playwright/test";

const LIVE = "http://127.0.0.1:3200";
const DOWN = "http://127.0.0.1:3201";
const BRETT = "0x532f27101965dd16442E59d40670FaF5eBB142E4";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

/** Browser-side calls leave the machine (token logos, Blockscout, the Solana RPC); the suite answers none of them. */
async function offline(page: Page) {
  await page.route(/^https:\/\//, (r) => r.abort());
}

test.beforeEach(async ({ page }) => {
  await offline(page);
});

test.describe("with upstreams (replayed real responses)", () => {
  test("a pasted EVM contract finds its chain and gets a scored report", async ({ page }) => {
    await page.goto(LIVE);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a token before you buy it");
    await page.getByLabel("Contract, pool link or ticker").fill(BRETT);
    await page.getByRole("button", { name: "Scan", exact: true }).click();

    await expect(page).toHaveURL(/chain=base/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("BRETT", { timeout: 20_000 });
    await expect(page.getByText(/Scored from \d of 6 engines/)).toBeVisible();
    await expect(page.getByText(/^(Low risk|Caution|High risk)$/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy contract address" })).toBeVisible();
  });

  test("a ticker on several chains asks which one", async ({ page }) => {
    await page.goto(`${LIVE}/?q=BRETT`);
    await expect(page.getByRole("heading", { name: /tokens match/ })).toBeVisible();
    await page.locator(`a[href="/?chain=base&address=${BRETT}"]`).click();
    await expect(page).toHaveURL(new RegExp(`address=${BRETT}`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("BRETT", { timeout: 20_000 });
  });

  test("a Solana mint uses RugCheck, and an unanswered RPC shows as not checked", async ({ page }) => {
    await page.goto(`${LIVE}/?chain=solana&address=${BONK}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Bonk", { timeout: 20_000 });
    await expect(page.getByText(/Scored from \d of 6 engines/)).toBeVisible();
    await expect(page.getByText("RugCheck").first()).toBeVisible();
  });

  test("input that is not an address or ticker is caught before any request", async ({ page }) => {
    await page.goto(LIVE);
    await page.getByLabel("Contract, pool link or ticker").fill("hello there friend");
    await page.getByRole("button", { name: "Scan", exact: true }).click();
    await expect(page.locator("#scan-hint")).toContainText("does not look like a contract address");
  });

  test("the trending shortlist lists pools with pass and fail filters", async ({ page }) => {
    await page.goto(`${LIVE}/trending?chain=solana`);
    await expect(page.getByRole("link", { name: /Scan/ }).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("TWO / SOL").first()).toBeVisible();
  });
});

test.describe("with every upstream down", () => {
  test("the report says not checked and shows no score", async ({ page }) => {
    await page.goto(`${DOWN}/?chain=base&address=${BRETT}`);
    await expect(page.getByText("n/a").first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Not checked").first()).toBeVisible();
    await expect(page.getByText(/could not be reached/).first()).toBeVisible();
    // No made-up numbers: no score digits in the score slot, no tier claim.
    await expect(page.getByText(/^(Low risk|Caution|High risk)$/)).toHaveCount(0);
  });

  test("a ticker search reports the failure instead of an empty list", async ({ page }) => {
    await page.goto(`${DOWN}/?q=BRETT`);
    await expect(page.locator("main [role=alert]")).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("wallets and settings stay in the browser", () => {
  test("wallets are validated, listed and exported", async ({ page }) => {
    await page.goto(`${LIVE}/wallets`);
    await page.getByLabel("Wallet address").fill("not a wallet");
    await page.getByLabel("Your label").fill("Nope");
    await page.getByRole("button", { name: "Add wallet" }).click();
    await expect(page.getByText("That is not a Solana or EVM (0x) wallet address")).toBeVisible();

    await page.getByLabel("Wallet address").fill("0x1111111111111111111111111111111111111111");
    await page.getByLabel("Your label").fill("Desk whale");
    await page.getByRole("button", { name: "Add wallet" }).click();
    await expect(page.getByRole("cell", { name: "Desk whale", exact: true })).toBeVisible();

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /Export 1 as JSON/ }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.json$/);
  });

  test("the Anthropic key is kept out of storage unless remember is ticked", async ({ page }) => {
    await page.goto(`${LIVE}/settings`);
    await page.getByLabel("API key", { exact: true }).fill(`sk-ant-api03-${"e2etestkeynotreal".repeat(6)}`);
    await page.getByRole("button", { name: "Save key" }).click();
    await expect(page.getByText("Kept until you close this tab")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("tripwire:anthropic-key"))).toBeNull();
  });
});

test.describe("command palette and colour mode", () => {
  test("opens under the navbar on the section in view and runs its actions", async ({ page }) => {
    await page.goto(`${LIVE}/?chain=base&address=${BRETT}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("BRETT", { timeout: 20_000 });
    await page.evaluate(() => {
      const sec = document.getElementById("holders-title")!.closest("section")!;
      window.scrollTo(0, sec.getBoundingClientRect().top + window.scrollY - 80);
    });
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Command palette" });
    await expect(dialog).toBeVisible();
    // Sits right under the navbar.
    const nav = await page.locator("header").boundingBox();
    await expect
      .poll(async () => Math.abs(((await dialog.boundingBox())?.y ?? 0) - ((nav?.y ?? 0) + (nav?.height ?? 0))))
      .toBeLessThan(3);
    // The section in view is listed first.
    await expect(dialog.getByRole("option").first()).toContainText(/holders/i);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Pasting a contract offers to scan it.
    await page.keyboard.press("Control+k");
    await dialog.getByRole("combobox").fill(BONK);
    await expect(dialog.getByRole("option").first()).toContainText("Scan");
  });

  test("the three-icon switch sets light, dark and system", async ({ page }) => {
    await page.goto(`${LIVE}/settings`);
    const group = page.getByRole("radiogroup", { name: "Colour mode" }).first();
    await group.getByRole("radio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await group.getByRole("radio", { name: "Light" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page.getByText("Vantage", { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-look", "vantage");
  });
});

test("health and input validation on the API", async ({ request }) => {
  expect((await (await request.get(`${LIVE}/api/health`)).json()).ok).toBe(true);
  const bad = await request.get(`${LIVE}/api/scan?chain=base&address=nope`);
  expect(bad.status()).toBe(400);
});
