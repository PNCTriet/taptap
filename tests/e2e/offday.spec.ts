import { expect, test } from "@playwright/test";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const seed = (drawings: string[]) =>
  JSON.stringify({
    user: { name: "Guest", email: "" },
    drawings: Object.fromEntries(drawings.map((id) => [id, { dataUrl: PNG, durationSec: 30, autoSubmit: false, createdAt: "2026-11-28T03:00:00.000Z" }])),
    order: drawings,
    visited: {},
    onboarded: true,
  });

/** Seeds progress (and marks the story as seen) before the app opens. */
async function open(page: import("@playwright/test").Page, path: string, drawings: string[] | null) {
  await page.goto("/taptap");
  await page.evaluate(
    (value) => {
      localStorage.setItem("taptap_offday_story_v1", "1");
      if (value) localStorage.setItem("taptap_offday_v1", value);
    },
    drawings ? seed(drawings) : null
  );
  await page.goto(path);
}

/** The OFF DAY motion intro plays on every open; a tap skips it. */
async function skipIntro(page: import("@playwright/test").Page) {
  await page.getByTestId("od-intro").click();
  await expect(page.getByTestId("od-intro")).toHaveCount(0);
}

test.describe("Off Day (Thư's demo 7 / WIREFRAME v2)", () => {
  test("intro → story → first scan → coach → draw → showcase → Google → map → library", async ({ page }) => {
    await page.goto("/?reset");
    await expect(page).toHaveURL(/\/$/);

    // OFF DAY motion intro, then the four visual story posters (first visit only).
    await expect(page.getByRole("img", { name: "offday" })).toBeVisible();
    await skipIntro(page);
    for (let i = 1; i <= 4; i++) {
      await expect(page.getByTestId("od-story")).toHaveAttribute("data-page", String(i));
      await page.locator(".od-story-stage").click();
    }

    const dialog = page.getByRole("dialog", { name: "Take a photo" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId("od-pose-frame")).toHaveAttribute("data-animal", "huou");
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "zoo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
        "base64"
      ),
    });
    await expect(dialog.getByTestId("od-photo-save")).toBeEnabled();
    await dialog.getByRole("button", { name: "Use this photo" }).click();

    await expect(page.getByText("Big news!!!")).toBeVisible();
    await expect(page.getByText(/no two giraffes match/)).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByText("Sign in to open the map")).toBeVisible();
    await expect(page.getByText(/without signing in/)).toHaveCount(0);
    await page.getByTestId("od-google").click();

    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.locator('[data-cell="huou"].drawn img')).toHaveCount(1);
    await expect(page.locator(".od-v2-mk.undrawn")).toHaveCount(11);
    await expect(page.locator("[data-kind=egg]")).toHaveCount(6);
    await expect(page.locator("[data-kind=enclosure]")).toHaveCount(12);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.order).toEqual(["huou"]);
    expect(stored.drawings.huou.photoDataUrl).toMatch(/^data:image\/jpeg;base64,/);

    await page.getByRole("button", { name: /Your photos/ }).click();
    await expect(page.getByRole("heading", { name: "Your photos" })).toBeVisible();
    await page.getByRole("button", { name: "Đóng" }).last().click();
    await expect(page.getByRole("heading", { name: "Your photos" })).toHaveCount(0);
  });

  test("old NFC links open the photo for a kept id, and nai opens the sika deer", async ({ page }) => {
    await open(page, "/offday?tag=voi", []);
    await expect(page).toHaveURL(/\/$/);
    await skipIntro(page);
    await expect(page.getByTestId("od-pose-frame")).toHaveAttribute("data-animal", "voi");

    await open(page, "/?tag=nai", []);
    await skipIntro(page);
    await expect(page.getByTestId("od-pose-frame")).toHaveAttribute("data-animal", "huousao");

    await open(page, "/?tag=sutu", []);
    await skipIntro(page);
    await expect(page.getByTestId("od-pose-frame")).toHaveAttribute("data-animal", "mimi");
  });

  test("map: nearest → directions → arrived → scan opens the board", async ({ page }) => {
    await open(page, "/?step=map", ["huou"]);
    await expect(page.getByTestId("od-near")).toContainText("Nearest");
    await page.getByTestId("od-near").click();
    await expect(page.getByRole("button", { name: /Directions/ })).toBeVisible();
    await page.getByRole("button", { name: /Directions/ }).click();
    await expect(page.getByTestId("od-near")).toContainText("On the way");
    await page.getByTestId("od-near").click();
    await expect(page.getByTestId("od-near")).toContainText("You're here");
    await page.getByTestId("od-near").click();
    await expect(page.getByRole("dialog", { name: "Take a photo" })).toBeVisible();
  });

  test("Finish the walk → confirm → recap, collection and badge", async ({ page }) => {
    await open(page, "/", ["voi"]);
    await skipIntro(page);
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.getByRole("button", { name: "Finish the walk" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/wrapped$/);
    await expect(page.getByRole("heading", { name: "Hành trình của bạn" })).toBeVisible();
    await page.getByRole("button", { name: "Tải xuống" }).click();
    await expect(page.getByText("Định dạng tải xuống")).toBeVisible();
    await page.getByRole("button", { name: "Đóng" }).click();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByTestId("wrapped-collection")).toBeAttached();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(page.getByTestId("wrapped-titles")).toBeAttached();
    await expect(page.getByRole("textbox", { name: "Tên của bạn" })).toBeVisible();
  });

  test("profile from the map shows the collection and goes back", async ({ page }) => {
    await open(page, "/?step=map", ["huou", "voi"]);
    await page.getByTestId("od-profile").click();
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    await expect(page.getByText("2/12")).toBeVisible();
    await page.getByTestId("od-profile-back").click();
    await expect(page.getByTestId("od-map")).toBeVisible();
  });

  test("photo studio: pose frame and trend collage, then save and share", async ({ page }) => {
    await open(page, "/?tag=voi", []);
    await skipIntro(page);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Take a photo");
    await expect(dialog.getByTestId("od-pose-frame")).toHaveAttribute("data-animal", "voi");
    await expect(dialog.getByRole("tab", { name: "Pose frame" })).toHaveAttribute("aria-selected", "true");

    await dialog.getByTestId("od-photo-lang").click();
    await expect(dialog.getByRole("tab", { name: "Khung tạo dáng" })).toBeVisible();
    await dialog.getByTestId("od-photo-lang").click();

    await dialog.getByRole("tab", { name: "Trend collage" }).click();
    await dialog.locator('input[type="file"]').setInputFiles({
      name: "zoo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
        "base64"
      ),
    });

    await expect(dialog.getByTestId("od-photo-result")).toBeVisible();
    await expect(dialog.getByTestId("od-photo-save")).toBeEnabled();
    await expect(dialog.getByTestId("od-photo-share")).toBeEnabled();
    await dialog.getByRole("button", { name: "Use this photo" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/Old Chuông/)).toBeVisible();
    await expect(page.getByTestId("od-result-save")).toBeVisible();
    await expect(page.getByTestId("od-result-share")).toBeVisible();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.drawings.voi.photoDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(stored.drawings.voi.filterId).toBe("collage");
    expect(stored.drawings.voi.frame).toBe(false);
  });

  test("locate button asks for GPS and explains an uncalibrated map", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 10.7875, longitude: 106.7055 });
    await open(page, "/?step=map", ["huou"]);
    await page.getByRole("button", { name: "Vị trí của tôi" }).click();
    await expect(page.getByRole("status")).toContainText(/chưa căn toạ độ bản đồ|Đang tìm vị trí/);
  });
});
