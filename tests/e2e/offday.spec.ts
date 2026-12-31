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

async function open(page: import("@playwright/test").Page, path: string, drawings: string[] | null) {
  await page.goto("/taptap");
  await page.evaluate(
    (value) => {
      if (value) localStorage.setItem("taptap_offday_v1", value);
      else localStorage.removeItem("taptap_offday_v1");
    },
    drawings ? seed(drawings) : null
  );
  await page.goto(path);
}

const SAMPLE = {
  name: "zoo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
    "base64"
  ),
};

test.describe("Off Day ink UI", () => {
  test("guest → map → collection, with no intro or story", async ({ page }) => {
    await page.goto("/?reset");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("od-intro")).toHaveCount(0);
    await expect(page.getByTestId("od-story")).toHaveCount(0);
    await expect(page.getByText("Sign in to explore!")).toHaveCount(0);
    await expect(page.getByRole("img", { name: "offday" })).toBeVisible();

    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.locator("[data-kind=egg]")).toHaveCount(6);
    await expect(page.locator("[data-kind=enclosure]")).toHaveCount(12);

    await page.getByRole("button", { name: /Collection/ }).click();
    await expect(page.getByRole("heading", { name: "Collection" })).toBeVisible();
    await page.locator(".od-ink-close").getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("heading", { name: "Collection" })).toHaveCount(0);
  });

  test("old NFC links open the photo for a kept id, and nai opens the sika deer", async ({ page }) => {
    await open(page, "/offday?tag=voi", []);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("od-photo-live")).toHaveAttribute("data-animal", "voi");

    await open(page, "/?tag=nai", []);
    await expect(page.getByTestId("od-photo-live")).toHaveAttribute("data-animal", "huousao");

    await open(page, "/?tag=sutu", []);
    await expect(page.getByTestId("od-photo-live")).toHaveAttribute("data-animal", "mimi");
  });

  test("map: nearest → directions → arrived → scan opens the camera", async ({ page }) => {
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

  test("Finish the walk → confirm → recap, souvenir and persona", async ({ page }) => {
    await open(page, "/", ["voi"]);
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.getByRole("button", { name: "Finish the walk" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/wrapped$/);
    await expect(page.getByTestId("wrapped-carousel")).toBeVisible();
    await expect(page.getByTestId("wrap-slide-3")).toBeAttached();
    await page.getByTestId("wrap-save").click();
    await expect(page.getByTestId("od-save")).toContainText("Save 3 slides");
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("wrapped-strava")).toBeVisible();
    await page.getByRole("button", { name: "Download" }).click();
    await expect(page.getByText("Download as")).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("wrapped-collection")).toBeAttached();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByTestId("wrapped-titles")).toBeAttached();
    await expect(page.getByText("You are:")).toBeVisible();
    await expect(page.getByRole("button", { name: "Back to profile" })).toBeVisible();
  });

  test("profile from the map shows the collection and goes back", async ({ page }) => {
    await open(page, "/?step=map", ["huou", "voi"]);
    await page.getByTestId("od-profile").click();
    await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
    await expect(page.getByText("2/12")).toBeVisible();
    await page.getByTestId("od-profile-back").click();
    await expect(page.getByTestId("od-map")).toBeVisible();
  });

  test("camera filters, capture, result and fun fact", async ({ page }) => {
    await open(page, "/?tag=voi", []);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Take a photo");
    await expect(dialog).toHaveAttribute("data-animal", "voi");
    await expect(dialog.getByRole("tab", { name: "Ticket" })).toHaveAttribute("aria-selected", "true");
    await expect(dialog.getByTestId("od-template-live")).toBeVisible();

    await dialog.getByTestId("od-lang").click();
    await expect(dialog.getByRole("tab", { name: "Khung" })).toBeVisible();
    await dialog.getByTestId("od-lang").click();

    await dialog.getByRole("tab", { name: "Stickers" }).click();
    await dialog.locator('input[type="file"]').setInputFiles(SAMPLE);

    await expect(page.getByTestId("od-photo-result")).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Flip" }).click();
    await expect(page.getByText(/Old Chuông/)).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.drawings.voi.photoDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(stored.drawings.voi.filterId).toBe("scatter");
  });

  test("each stop opens its template: photobooth strip from the library", async ({ page }) => {
    await open(page, "/?tag=huou", []);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("tab", { name: "Photobooth" })).toHaveAttribute("aria-selected", "true");
    await dialog.locator('input[type="file"]').setInputFiles([SAMPLE, SAMPLE]);
    await expect(page.getByTestId("od-photo-result")).toBeVisible();
    await page.getByTestId("od-template-save").click();
    await expect(page.getByTestId("od-save")).toContainText("Save for Instagram");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.drawings.huou.filterId).toBe("booth");
  });

  test("pilot group A keeps the old camera and recap; a group B link switches the phone", async ({ page }) => {
    await open(page, "/?p=P01&g=A", ["huou"]);
    await expect(page.getByTestId("od-map")).toBeVisible();
    // Station tags carry no group: the phone has to remember it.
    await page.goto("/?tag=voi&src=nfc");
    await expect(page.getByRole("tab", { name: "Frame" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab")).toHaveCount(3);
    await page.goto("/wrapped");
    await expect(page.getByTestId("wrapped-strava")).toBeVisible();
    await expect(page.getByTestId("wrapped-carousel")).toHaveCount(0);

    await page.goto("/?p=P06&g=b");
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.goto("/?tag=voi&src=nfc");
    await expect(page.getByRole("tab", { name: "Ticket" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab")).toHaveCount(4);
    await page.goto("/wrapped");
    await expect(page.getByTestId("wrapped-carousel")).toBeVisible();
  });

  test("wrap cover: whole photos by default, cut-out only on request, and the choice is kept", async ({ page }) => {
    const models: string[] = [];
    page.on("request", (r) => /tasks-vision|tflite/.test(r.url()) && models.push(r.url()));
    await open(page, "/wrapped", ["voi", "huou", "ngua"]);
    const wrap = page.getByTestId("wrapped-carousel");
    await expect(wrap).toHaveAttribute("data-cover", "voi");
    await expect(wrap).toHaveAttribute("data-person", "photo");
    await page.getByTestId("wrap-cover-swap").click();
    await expect(wrap).toHaveAttribute("data-cover", "huou");
    expect(models).toEqual([]);
    await page.getByTestId("wrap-cover-cut").click();
    await expect(page.getByTestId("wrap-cover-cut")).toHaveText("Cut-out: on");
    await expect.poll(() => models.length).toBeGreaterThan(0);
    await page.reload();
    await expect(wrap).toHaveAttribute("data-cover", "huou");
    await expect(page.getByTestId("wrap-cover-cut")).toHaveAttribute("aria-pressed", "true");
  });

  test("locate button asks for GPS and explains an uncalibrated map", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 10.7875, longitude: 106.7055 });
    await open(page, "/?step=map", ["huou"]);
    await page.getByRole("button", { name: "My location" }).click();
    await expect(page.getByRole("status")).toContainText(/chưa căn toạ độ bản đồ|Đang tìm vị trí/);
  });
});
