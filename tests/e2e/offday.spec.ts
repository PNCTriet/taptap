import { expect, test } from "@playwright/test";

test.describe("Off Day v5 core flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/offday");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("first scan → coach → draw → result → guest → collection", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Submit Your Drawing" })).toBeVisible();
    await expect(page.getByText(new RegExp(["HOWL", "STUDIO"].join(""), "i"))).toHaveCount(0);
    await page.getByTestId("od-scan").click();

    // First-scan intro + 5 coach marks; timer is paused at 1:00.
    await expect(page.getByText("You have 60s to draw the Capybara")).toBeVisible();
    await expect(page.getByRole("timer")).toContainText("1:00");
    for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    const box = (await page.getByTestId("od-canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Finish", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Capybara" })).toBeVisible();
    await expect(page.getByText(/three newborn capybaras/)).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Save your drawing" })).toBeVisible();
    await page.getByRole("button", { name: "Continue without signing in" }).click();

    await expect(page.getByRole("heading", { name: "Collection" })).toBeVisible();
    await page.getByRole("button", { name: "Skip", exact: true }).click().catch(() => undefined);
    await expect(page.getByText("1 of 15 enclosures drawn")).toBeVisible();

    // Second scan goes to the simulated NFC picker, without onboarding.
    await page.getByRole("button", { name: "Scan the next enclosure" }).click();
    await expect(page.getByRole("heading", { name: "Choose enclosure" })).toBeVisible();
  });

  test("NFC tag link opens the artboard and the lion gets the memorial screen in Vietnamese", async ({ page }) => {
    await page.getByRole("button", { name: "VI", exact: true }).click();
    await page.evaluate(() =>
      localStorage.setItem("offday:v1", JSON.stringify({ version: 1, onboarded: true, guest: true, drawings: {}, order: [] }))
    );
    await page.goto("/offday?tag=sutu");
    await expect(page).toHaveURL(/\/offday$/);
    await expect(page.getByRole("heading", { name: "Sư tử" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();
    await expect(page.getByText(/Mimi mất chiều 21\/10\/2026/)).toBeVisible();
  });
});
