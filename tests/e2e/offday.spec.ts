import { expect, test } from "@playwright/test";

test.describe("Off Day v5 core flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/offday");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("first scan → coach → draw → result → guest → collection", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Tap the tag" })).toBeVisible();
    await expect(page.getByText(new RegExp(["HOWL", "STUDIO"].join(""), "i"))).toHaveCount(0);
    await page.getByTestId("od-scan").click();

    await page.getByRole("button", { name: "What happened?" }).click();
    await page.getByRole("button", { name: "Then what?" }).click();
    await page.getByRole("button", { name: "I'll help!" }).click();
    await page.getByRole("button", { name: "Start drawing" }).click();

    // Tool coach; timer is paused at 1:00.
    await expect(page.getByText("You have 60s to draw the Capybara")).toBeVisible();
    await expect(page.getByRole("timer")).toContainText("1:00");
    for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "Hint" })).toBeVisible();

    const box = (await page.getByTestId("od-canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Finish", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Your drawing glows. Capybara is home!" })).toBeVisible();
    await page.getByRole("button", { name: "Fun fact" }).click();
    await expect(page.getByRole("heading", { name: "Capybara" })).toBeVisible();
    await expect(page.getByText(/three newborn capybaras/)).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Save your zoo to keep rescuing?" })).toBeVisible();
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Save your drawing" })).toBeVisible();
    await page.getByRole("button", { name: "Continue without signing in" }).click();

    // Personal map: the drawing sits on the Capybara cell, the rest are dashed outlines.
    await expect(page.getByRole("heading", { name: "Your map" })).toBeVisible();
    await expect(page.getByText("1 / 15")).toBeVisible();
    await expect(page.locator('[data-cell="capybara"] img')).toHaveCount(1);
    await expect(page.locator(".pad-empty")).toHaveCount(14);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.order).toEqual(["capybara"]);
    expect(stored.drawings.capybara.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(stored.user).toEqual({ name: "Guest", email: "" });

    await page.getByRole("button", { name: "Collection" }).click();
    await expect(page.getByRole("heading", { name: "Collection" })).toBeVisible();
    await page.getByRole("button", { name: "Skip", exact: true }).click().catch(() => undefined);
    await expect(page.getByText("1 of 15 enclosures drawn")).toBeVisible();
    await page.getByRole("button", { name: "Back to map" }).click();

    // Second scan goes to the simulated NFC picker, without onboarding.
    await page.getByRole("button", { name: "Scan NFC" }).click();
    await expect(page.getByRole("heading", { name: "Choose enclosure" })).toBeVisible();
  });

  test("NFC tag link opens the artboard and the lion gets the memorial screen in Vietnamese", async ({ page }) => {
    await page.getByRole("button", { name: "VI", exact: true }).click();
    await page.evaluate(() =>
      localStorage.setItem("taptap_offday_v1", JSON.stringify({ user: { name: "Guest", email: "" }, drawings: {}, order: [], visited: {}, onboarded: true }))
    );
    await page.goto("/offday?tag=sutu");
    await expect(page).toHaveURL(/\/offday$/);
    await expect(page.getByRole("heading", { name: "Sư tử" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Colourbox hint is off: no Hint toggle on the 11 stock animals.
    await expect(page.getByRole("switch", { name: "Gợi ý" })).toHaveCount(0);
    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();
    await page.getByRole("button", { name: "Xem điều thú vị" }).click();
    await expect(page.getByText(/Mimi mất chiều 21\/10\/2026/)).toBeVisible();
  });

  test("Finish the walk opens Wrapped for the drawings on the map", async ({ page }) => {
    const png =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
    await page.evaluate((dataUrl) => {
      localStorage.setItem(
        "taptap_offday_v1",
        JSON.stringify({
          user: { name: "Guest", email: "" },
          drawings: { capybara: { dataUrl, durationSec: 30, autoSubmit: false, createdAt: "2026-11-28T03:00:00.000Z" } },
          order: ["capybara"],
          visited: {},
          onboarded: true,
        })
      );
    }, png);
    await page.reload();
    await page.getByRole("button", { name: "My map" }).click();
    await expect(page.getByRole("heading", { name: "Your map" })).toBeVisible();
    await page.getByRole("button", { name: "Finish the walk" }).click();
    await expect(page).toHaveURL(/\/offday\/wrapped$/);
  });
});
