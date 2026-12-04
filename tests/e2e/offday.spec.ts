import { expect, test } from "@playwright/test";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

test.describe("Off Day (WIREFRAME v2) core flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/offday");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test("first scan → coach → draw → showcase → guest → map → library", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Tap the tag" })).toBeVisible();
    await page.getByTestId("od-scan").click();

    await page.getByRole("button", { name: "What happened?" }).click();
    await page.getByRole("button", { name: "Then what?" }).click();
    await page.getByRole("button", { name: "I'll help!" }).click();
    await page.getByRole("button", { name: "Start drawing" }).click();

    // v2 coach: 6 cards, timer paused at 1:00, last card says Start.
    await expect(page.getByText(/You have 60 seconds to draw/)).toBeVisible();
    await expect(page.getByRole("timer")).toContainText("1:00");
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "Hint" })).toBeVisible();
    await expect(page.getByText("1/12")).toBeVisible();

    const box = (await page.getByTestId("od-canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Finish", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Your drawing glows. Giraffe is home!" })).toBeVisible();
    await page.getByRole("button", { name: "Fun fact" }).click();
    await expect(page.getByRole("heading", { name: "Giraffe" })).toBeVisible();
    await expect(page.getByText(/no two giraffes match/)).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Save your zoo to keep rescuing?" })).toBeVisible();
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.getByRole("button", { name: "Continue without signing in" }).click();

    // Map: the drawing sits on the giraffe cell; library shows 1/12.
    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.locator('[data-cell="huou"].drawn img')).toHaveCount(1);
    await expect(page.locator(".od-v2-cell.undrawn")).toHaveCount(11);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.order).toEqual(["huou"]);
    expect(stored.drawings.huou.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(stored.user).toEqual({ name: "Guest", email: "" });

    await page.getByRole("button", { name: /Your library/ }).click();
    await expect(page.getByRole("heading", { name: "Your library" })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).last().click();
    await expect(page.getByRole("heading", { name: "Your library" })).toHaveCount(0);
  });

  test("NFC tag link opens the artboard for a kept animal id", async ({ page }) => {
    await page.getByRole("button", { name: "VI", exact: true }).click();
    await page.evaluate(() =>
      localStorage.setItem("taptap_offday_v1", JSON.stringify({ user: { name: "Guest", email: "" }, drawings: {}, order: [], visited: {}, onboarded: true }))
    );
    await page.goto("/offday?tag=voi");
    await expect(page).toHaveURL(/\/offday$/);
    await expect(page.getByRole("heading", { name: "Voi châu Á" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();
    await page.getByRole("button", { name: "Xem điều thú vị" }).click();
    await expect(page.getByText(/Cụ voi Chuông/)).toBeVisible();
    await expect(page.getByText("Tin tức lớn!!!")).toBeVisible();
  });

  test("Finish the walk → confirm → Wrapped recap, collection and badge", async ({ page }) => {
    await page.evaluate((dataUrl) => {
      localStorage.setItem(
        "taptap_offday_v1",
        JSON.stringify({
          user: { name: "Guest", email: "" },
          drawings: { voi: { dataUrl, durationSec: 30, autoSubmit: false, createdAt: "2026-11-28T03:00:00.000Z" } },
          order: ["voi"],
          visited: {},
          onboarded: true,
        })
      );
    }, PNG);
    await page.reload();
    await page.getByRole("button", { name: "My map" }).click();
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.getByRole("button", { name: "Finish the walk" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/offday\/wrapped$/);
    await expect(page.getByRole("heading", { name: "Your journey" })).toBeVisible();
    await page.getByRole("button", { name: "Download" }).click();
    await expect(page.getByText("Download as")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("wrapped-collection")).toBeAttached();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("wrapped-titles")).toBeAttached();
    await expect(page.getByRole("textbox", { name: "Your name" })).toBeVisible();
  });
});
