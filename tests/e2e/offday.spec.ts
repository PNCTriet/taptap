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

    // First scan opens the giraffe board with the six coach cards; the timer waits at 1:00.
    await expect(page.getByText(/Bạn có 60 giây để vẽ/)).toBeVisible();
    await expect(page.getByRole("timer")).toContainText("1:00");
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Hươu cao cổ" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Gợi ý" })).toBeVisible();
    await expect(page.getByText("1/12")).toBeVisible();

    const box = (await page.getByTestId("od-canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, { steps: 8 });
    await page.mouse.up();
    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();

    // Showcase, then sign-in (Google only; on a preview without Supabase it continues locally).
    await expect(page.getByText("Tin tức lớn!!!")).toBeVisible();
    await expect(page.getByText(/không con nào giống con nào/)).toBeVisible();
    await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
    await expect(page.getByText("Đăng nhập để vào map")).toBeVisible();
    await expect(page.getByText(/không đăng nhập/)).toHaveCount(0);
    await page.getByTestId("od-google").click();

    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.locator('[data-cell="huou"].drawn img')).toHaveCount(1);
    await expect(page.locator(".od-v2-mk.undrawn")).toHaveCount(11);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.order).toEqual(["huou"]);
    expect(stored.drawings.huou.dataUrl).toMatch(/^data:image\/png;base64,/);

    await page.getByRole("button", { name: /Thư viện của bạn/ }).click();
    await expect(page.getByRole("heading", { name: "Thư viện của bạn" })).toBeVisible();
    await page.getByRole("button", { name: "Đóng" }).last().click();
    await expect(page.getByRole("heading", { name: "Thư viện của bạn" })).toHaveCount(0);
  });

  test("old /offday NFC links still open the artboard for a kept animal id", async ({ page }) => {
    await open(page, "/offday?tag=voi", []);
    await expect(page).toHaveURL(/\/$/);
    await skipIntro(page);
    await expect(page.getByRole("heading", { name: "Voi châu Á" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();
    await expect(page.getByText(/Cụ voi Chuông/)).toBeVisible();
  });

  test("map: nearest → directions → arrived → scan opens the board", async ({ page }) => {
    await open(page, "/?step=map", ["huou"]);
    await expect(page.getByTestId("od-near")).toContainText("Gần bạn nhất");
    await page.getByTestId("od-near").click();
    await expect(page.getByRole("button", { name: /Dẫn đường/ })).toBeVisible();
    await page.getByRole("button", { name: /Dẫn đường/ }).click();
    await expect(page.getByTestId("od-near")).toContainText("Trên đường đến");
    await page.getByTestId("od-near").click();
    await expect(page.getByTestId("od-near")).toContainText("Đã đến nơi!");
    await page.getByTestId("od-near").click();
    await expect(page.getByTestId("od-canvas")).toBeVisible();
  });

  test("Finish the walk → confirm → recap, collection and badge", async ({ page }) => {
    await open(page, "/", ["voi"]);
    await skipIntro(page);
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.getByRole("button", { name: "Hoàn thành hành trình" }).click();
    await page.getByRole("button", { name: "Xác nhận" }).click();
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
    await expect(page.getByRole("heading", { name: "Hồ sơ" })).toBeVisible();
    await expect(page.getByText("2/12")).toBeVisible();
    await page.getByTestId("od-profile-back").click();
    await expect(page.getByTestId("od-map")).toBeVisible();
  });

  test("the drawing board zooms in and back out", async ({ page, isMobile }) => {
    test.skip(isMobile, "The mouse wheel stands in for a pinch on desktop.");
    await open(page, "/?tag=voi", []);
    await skipIntro(page);
    const canvas = page.getByTestId("od-canvas");
    await expect(canvas).toHaveAttribute("data-zoom", "1.00");
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -400);
    await expect.poll(async () => Number(await canvas.getAttribute("data-zoom"))).toBeGreaterThan(1.5);
    await page.getByTestId("od-zoom-reset").click();
    await expect(canvas).toHaveAttribute("data-zoom", "1.00");
  });

  test("photo studio: live filter strip + gallery upload + B&W ink drawing", async ({ page }) => {
    await open(page, "/?tag=voi", []);
    await skipIntro(page);
    await expect(page.getByRole("heading", { name: "Voi châu Á" })).toBeVisible();

    await page.getByRole("button", { name: "Chụp ảnh" }).click();
    const dialog = page.getByRole("dialog", { name: "Chụp ảnh và chọn filter" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("option", { name: /Nắng Trưa/ })).toBeVisible();
    await expect(dialog.getByRole("option", { name: /Dazz CPM/ })).toBeVisible();

    await dialog.locator('input[type="file"]').setInputFiles({
      name: "zoo.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
        "base64"
      ),
    });

    await expect(dialog.getByText("Chỉnh lại & vẽ lên ảnh")).toBeVisible();
    await dialog.getByRole("option", { name: /Picnic/ }).click();
    await dialog.getByRole("button", { name: "Vẽ lên ảnh" }).click();
    await expect(dialog).toHaveCount(0);

    const whiteBtn = page.getByRole("button", { name: "Bút màu trắng" });
    const blackBtn = page.getByRole("button", { name: "Bút màu đen" });
    await expect(whiteBtn).toHaveAttribute("aria-pressed", "true");
    await expect(blackBtn).toHaveAttribute("aria-pressed", "false");

    const box = (await page.getByTestId("od-canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4, { steps: 6 });
    await page.mouse.up();

    await blackBtn.click();
    await expect(blackBtn).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();
    await expect(page.getByText(/Cụ voi Chuông/)).toBeVisible();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.drawings.voi.photoDataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(stored.drawings.voi.filterId).toBe("picnic");
    expect(stored.drawings.voi.frame).toBe(true);
  });

  test("locate button asks for GPS and explains an uncalibrated map", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 10.7875, longitude: 106.7055 });
    await open(page, "/?step=map", ["huou"]);
    await page.getByRole("button", { name: "Vị trí của tôi" }).click();
    await expect(page.getByRole("status")).toContainText(/chưa căn toạ độ bản đồ|Đang tìm vị trí/);
  });
});
