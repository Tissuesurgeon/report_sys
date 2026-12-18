import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import fs from "node:fs";
import { E2E_PASSWORD } from "../../playwright.config";

// APP_NOW is 2026-12-23 (Wed, week 52), so the current week starts empty.
const CURRENT = "2026-12-21";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`**/week/${CURRENT}`);
}

test.describe.configure({ mode: "serial" });

test("1. sign in: wrong password shows the error, right one lands on the current week", async ({ page }) => {
  expect((await page.request.get("/api/weeks")).status()).toBe(401);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText("Username or password is incorrect.");
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`**/week/${CURRENT}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Week 52");
  expect((await page.request.get("/api/weeks")).status()).toBe(200);
});

test("2. tap cycle, save pop-up requires a name, toast, History shows the inspector", async ({ page }) => {
  await signIn(page);
  const sq = page.getByTestId("sq-s03-cmp");
  await expect(sq).toHaveAttribute("data-value", "");
  await sq.click();
  await sq.click();
  await sq.click();
  await expect(sq).toHaveAttribute("data-value", "0");

  await page.getByRole("button", { name: "Save week" }).click();
  const dialog = page.getByRole("dialog", { name: "Save week" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save week" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter the inspector's name to save.");

  await dialog.getByLabel("Inspector's name").fill("K. Mensah");
  await dialog.getByRole("button", { name: "Save week" }).click();
  await expect(page.getByRole("status")).toHaveText("Week saved: 1 cabin by K. Mensah");
  await expect(dialog).toBeHidden();

  await page.getByRole("link", { name: "History" }).first().click();
  await expect(page.getByTestId(`week-${CURRENT}`).getByTestId("inspectors")).toHaveText("K. Mensah");
});

test("3. copy last week fills the board; reload warns about unsaved changes", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Copy last week" }).click();
  await expect(page.getByTestId("sq-s19-ecl")).toHaveAttribute("data-value", "-1");
  await expect(page.getByTestId("sq-s01-t4d")).toHaveAttribute("data-value", "1");
  await expect(page.getByTestId("counts")).toContainText("Not set 0");

  let warned = false;
  page.once("dialog", async (d) => { warned = d.type() === "beforeunload"; await d.dismiss(); });
  await page.reload({ timeout: 3000 }).catch(() => {});
  expect(warned).toBe(true);
});

test("4. report: November download has 3 sheets and ecl week 1 is 88%", async ({ page }) => {
  await signIn(page);
  await page.goto("/report");
  await page.getByRole("link", { name: "November 2026" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("November 2026");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download .xlsx" }).click()]);
  expect(download.suggestedFilename()).toBe("Cabins Occupancy Report 2026-11.xlsx");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(fs.readFileSync(await download.path()) as never);
  expect(wb.worksheets.map((w) => w.name)).toEqual(["Summary", "Faults", "Grid"]);
  const s = wb.getWorksheet("Summary")!;
  const eclRow = s.getColumn(1).values.findIndex((v) => v === "Eclipse Camera (Infiniti-Optics) or Axis Camera");
  expect(eclRow).toBeGreaterThan(0);
  expect(Math.round((s.getCell(eclRow, 2).value as number) * 100)).toBe(88); // week 45 column
});

test("5. sites: serial edit persists; added cabin appears; deactivated hides from Board but stays in exports", async ({ page }) => {
  await signIn(page);
  await page.goto("/sites");
  const row = page.getByTestId("site-row-s19");
  await row.getByLabel("Serial no").fill("230999");
  await row.getByLabel("Serial no").blur();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByTestId("site-row-s19").getByLabel("Serial no")).toHaveValue("230999");

  await page.getByRole("button", { name: "Add cabin" }).click();
  const d = page.getByRole("dialog", { name: "Add cabin" });
  await d.getByLabel("Command").selectOption({ label: "Tamale" });
  await d.getByLabel("Site name").fill("Test Ridge");
  await d.getByLabel("Cabin no").fill("51");
  await d.getByRole("button", { name: "Add cabin" }).click();
  await expect(page.getByRole("status")).toHaveText("Added Test Ridge");
  await page.goto(`/week/${CURRENT}`);
  await expect(page.getByText("Test Ridge")).toBeVisible();

  // Deactivate a cabin that has history.
  await page.goto("/sites");
  await page.getByTestId("site-row-s02").getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.goto(`/week/${CURRENT}`);
  await expect(page.getByTestId("tile-s01")).toBeVisible();
  await expect(page.getByTestId("tile-s02")).toHaveCount(0);

  const res = await page.request.get("/api/report.xlsx?from=2026-11-02&to=2026-11-30&sheets=grid");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await res.body()) as never);
  const names = wb.getWorksheet("Grid")!.getRow(2).values as unknown[];
  expect(names).toContain("Gware Paga Border");
});

test.describe("6. phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("bottom tab bar, 2 tiles per row, bottom sheet on tap", async ({ page }) => {
    await signIn(page);
    const nav = page.getByRole("navigation", { name: "Main" }).last();
    await expect(nav).toBeVisible();
    const box = (await nav.boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(830);

    const a = (await page.getByTestId("tile-s03").boundingBox())!; // Paga row 1 is s01 + s03 now that s02 is deactivated
    const b = (await page.getByTestId("tile-s01").boundingBox())!;
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(a.width).toBeGreaterThan(150);

    await expect(page.getByTestId("detail-panel")).toBeHidden();
    await page.getByRole("button", { name: /Pindai, cabin 47/ }).click();
    const sheet = page.getByTestId("detail-panel");
    await expect(sheet).toBeVisible();
    const sb = (await sheet.boundingBox())!;
    expect(sb.y).toBeGreaterThan(100);
    await page.getByRole("button", { name: "Close details" }).click();
    await expect(sheet).toBeHidden();
  });
});
