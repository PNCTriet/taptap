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

test.describe("Off Day (Thư's demo 7 / WIREFRAME v2)", () => {
  test("first scan → coach → draw → showcase → Google → map → library", async ({ page }) => {
    await page.goto("/offday?reset");
    await expect(page).toHaveURL(/\/offday$/);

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

  test("NFC tag link opens the artboard for a kept animal id", async ({ page }) => {
    await page.goto("/offday");
    await page.evaluate((value) => localStorage.setItem("taptap_offday_v1", value), seed([]));
    await page.goto("/offday?tag=voi");
    await expect(page).toHaveURL(/\/offday$/);
    await expect(page.getByRole("heading", { name: "Voi châu Á" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Hoàn thành", exact: true }).click();
    await expect(page.getByText(/Cụ voi Chuông/)).toBeVisible();
  });

  test("map: nearest → directions → arrived → scan opens the board", async ({ page }) => {
    await page.goto("/offday");
    await page.evaluate((value) => localStorage.setItem("taptap_offday_v1", value), seed(["huou"]));
    await page.goto("/offday?step=map");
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
    await page.goto("/offday");
    await page.evaluate((value) => localStorage.setItem("taptap_offday_v1", value), seed(["voi"]));
    await page.goto("/offday");
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.getByRole("button", { name: "Hoàn thành hành trình" }).click();
    await page.getByRole("button", { name: "Xác nhận" }).click();
    await expect(page).toHaveURL(/\/offday\/wrapped$/);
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
});
