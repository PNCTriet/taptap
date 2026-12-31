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

const TWELVE = ["voi", "huou", "hama", "ngua", "casau", "tegiac", "capybara", "soc", "gaumeo", "huousao", "vooc", "meerkat"];

const SAMPLE = {
  name: "zoo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
    "base64"
  ),
};

test.describe("Off Day ink UI", () => {
  test("one question once, then guest → map → collection", async ({ page }) => {
    await page.goto("/?reset");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("od-intro")).toBeVisible();
    await page.getByTestId("od-intro-skip").click();
    await page.getByTestId("od-intro-go").click();
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("od-map")).toBeVisible();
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
    await open(page, "/", TWELVE);
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.getByRole("button", { name: "Finish the walk" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await expect(page).toHaveURL(/\/wrapped$/);
    await page.getByTestId("od-reveal-next").click();
    await expect(page.getByTestId("wrapped-carousel")).toBeVisible();
    await expect(page.getByTestId("wrap-slide-7")).toBeAttached();
    await page.getByTestId("wrap-save").click();
    await expect(page.getByTestId("od-save")).toContainText("Save 7 slides");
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

  test("group A: camera filters, capture, result and fun fact", async ({ page }) => {
    await open(page, "/?tag=voi&p=P01&g=A", []);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Take a photo");
    await expect(dialog).toHaveAttribute("data-animal", "voi");
    await expect(dialog.getByRole("tab", { name: "Frame" })).toHaveAttribute("aria-selected", "true");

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
    await dialog.getByRole("tab", { name: "Photobooth" }).click();
    await expect(dialog.getByTestId("od-template-live")).toBeVisible();
    await dialog.locator('input[type="file"]').setInputFiles([SAMPLE, SAMPLE]);
    await expect(page.getByTestId("od-photo-result")).toBeVisible();
    await page.getByTestId("od-template-save").click();
    await expect(page.getByTestId("od-save")).toContainText("Save for Instagram");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
    expect(stored.drawings.huou.filterId).toBe("booth");
  });

  // Every stop, both versions: its own animal, its own template, and a picture that is saved.
  const STOPS: Record<string, string> = {
    voi: "ticket", tegiac: "ticket", soc: "ticket", casau: "ticket",
    huou: "booth", hama: "booth", huousao: "booth", capybara: "booth",
    ngua: "cover", gaumeo: "cover", vooc: "cover", meerkat: "cover",
    mimi: "hidden", honghac: "hidden", vuonbuom: "hidden", tuongech: "hidden", tuongkhi: "hidden", tuonghuou: "hidden",
  };
  test("all 18 stops open their own template and save it", async ({ page }) => {
    test.setTimeout(120_000);
    const missing: string[] = [];
    page.on("response", (res) => {
      if (res.url().includes("/offday/") && res.status() >= 400 && !res.url().includes("/api/")) missing.push(res.url());
    });
    for (const [id, template] of Object.entries(STOPS)) {
      await open(page, `/?tag=${id}&g=B`, []);
      const dialog = page.getByRole("dialog");
      await expect(dialog).toHaveAttribute("data-animal", id);
      await dialog.getByTestId("od-photo-mode-template").click();
      await expect(dialog.getByTestId("od-template-live")).toHaveAttribute("data-template", template);
      await dialog.locator('input[type="file"]').setInputFiles(SAMPLE);
      await expect(page.getByTestId("od-photo-result")).toBeVisible();
      const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("taptap_offday_v1") ?? "{}"));
      expect(stored.drawings[id].filterId).toBe(template);
    }
    expect(missing).toEqual([]);
  });

  test("group A: every stop has its own cut-out, lined up with its outline", async ({ page }) => {
    for (const id of Object.keys(STOPS)) {
      await open(page, `/?tag=${id}&g=A`, []);
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("tab", { name: "Cutout" }).click();
      const art = id === "tuonghuou" ? "huou" : id;
      await expect(dialog.locator(".sil")).toHaveAttribute("src", `/offday/animals/${art}-outline.svg`);
      const feed = dialog.locator(".od-cam-feed");
      await expect(feed).toHaveCSS("mask-image", new RegExp(`${art}-mask\\.svg`));
      // Mirroring belongs to the video inside; a mirrored cut-out would leave its outline.
      await expect(feed).toHaveCSS("transform", "none");
    }
  });

  test("the map shows the visitor's photos in group B, the animal stickers in group A", async ({ page }) => {
    await open(page, "/?p=P01&g=B", ["voi", "mimi"]);
    await expect(page.locator('[data-cell="voi"] .od-stop-photo img')).toHaveCount(1);
    await expect(page.locator('[data-egg="mimi"] .od-stop-photo img')).toHaveCount(1);
    await expect(page.locator("[data-kind=enclosure] .od-stop-photo:not(.has-photo)")).toHaveCount(11);
    await open(page, "/?p=P01&g=A", ["voi"]);
    await expect(page.locator('[data-cell="voi"] .pin img')).toHaveAttribute("src", "/offday/animals/voi-sticker.svg");
    await expect(page.locator(".od-stop-photo")).toHaveCount(0);
  });

  test("an instant print gets a line by itself, falls into the wrap, and the third one opens the album", async ({ page }) => {
    // A station tag as the first thing opened: the question, then straight to that station's camera.
    await page.goto("/?reset&tag=voi");
    await page.getByTestId("od-intro-skip").click();
    await page.getByTestId("od-intro-go").click();
    await expect(page.getByTestId("od-photo-live")).toHaveAttribute("data-animal", "voi");
    const clues = new Set<string>();
    for (const [i, id] of ["voi", "huou", "hama"].entries()) {
      if (i) await page.goto(`/?tag=${id}`);
      await page.locator('input[type="file"]').setInputFiles(SAMPLE);
      await expect(page.getByTestId("od-photo-result")).toBeVisible();
      await expect(page.getByTestId("od-print-line")).toHaveAccessibleName(/^Change the words: .+/);
      await page.getByTestId("od-print-next").click();
      const strip = page.getByTestId("od-wrap-strip");
      await expect(strip).toHaveAttribute("data-count", String(i + 1));
      await expect(strip.getByTestId("od-strip-next")).toBeVisible();
      await expect(strip.getByTestId("od-strip-open")).toHaveCount(i === 2 ? 1 : 0);
      clues.add(await strip.getByTestId("od-strip-clue").innerText());
    }
    expect(clues.size).toBe(3);
    const line = (await page.locator('li[data-stop="hama"] span').innerText()).replace(/\s+/g, " ");
    await page.getByTestId("od-strip-open").click();
    await expect(page.getByTestId("wrap-note")).toContainText("only on this phone");
    await expect(page.locator('[data-testid="wrap-line-c:hama"]')).toHaveAccessibleName(`Change: ${line}`);

    // Only the words under a photo can be written by hand. Other lines swap to another one.
    await page.locator('[data-testid="wrap-line-c:hama"]').click();
    await page.getByTestId("od-words-own").click();
    await page.getByRole("textbox").fill("our own words");
    await page.getByTestId("od-words-done").click();
    await expect(page.locator('[data-testid="wrap-line-c:hama"]')).toHaveAccessibleName("Change: our own words");
    const title = (await page.getByTestId("wrap-line-album").getAttribute("aria-label"))!;
    await page.getByTestId("wrap-line-album").click();
    await expect(page.getByTestId("od-words")).toHaveCount(0);
    await expect(page.getByTestId("wrap-line-album")).not.toHaveAccessibleName(title);
    await page.reload();
    await expect(page.locator('[data-testid="wrap-line-c:hama"]')).toHaveAccessibleName("Change: our own words");

    // The album is a stop on the way: it saves on its own and leads back to the map.
    await page.getByTestId("wrap-save").click();
    await expect(page.getByTestId("od-save")).toContainText("Save 3 slides");
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: "Keep going" }).click();
    await expect(page.getByTestId("od-map")).toBeVisible();
  });

  test("the words on a print: lines for this stop, lines for any stop, or your own", async ({ page }) => {
    await open(page, "/?tag=casau", []);
    await page.locator('input[type="file"]').setInputFiles(SAMPLE);
    const line = page.getByTestId("od-print-line");
    await page.getByTestId("od-print-swap").click();
    await expect(page.getByTestId("od-words-stop")).toHaveText("Crocodile");
    const options = page.locator(".od-words-list button");
    expect(await options.count()).toBeGreaterThanOrEqual(5);
    await options.filter({ hasText: "a red flag" }).click();
    await expect(line).toHaveAccessibleName("Change the words: a red flag that swims");
    await page.getByTestId("od-words-any").click();
    await expect(options.filter({ hasText: "a red flag" })).toHaveCount(0);
    await options.last().click();
    const shared = (await options.last().innerText()).replace(/\s+/g, " ");
    await expect(line).toHaveAccessibleName(`Change the words: ${shared}`);
    await page.getByTestId("od-words-own").click();
    await page.getByRole("textbox").fill("met the boss");
    await expect(line).toHaveAccessibleName("Change the words: met the boss");
    // Nothing written: the last picked line is back.
    await page.getByRole("textbox").fill("");
    await expect(line).toHaveAccessibleName(`Change the words: ${shared}`);
    await page.getByRole("textbox").fill("met the boss");
    await page.getByTestId("od-words-done").click();
    await page.getByTestId("od-print-next").click();
    await expect(page.locator('li[data-stop="casau"] span')).toHaveText("met the boss");
  });

  test("film looks: the choice is kept, and the rare film opens at the finals", async ({ page }) => {
    await open(page, "/?tag=voi", []);
    await expect(page.getByTestId("od-film-nang")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("od-film-dem").click();
    await expect(page.getByTestId("od-film-dem")).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("status")).toContainText("stop 8");
    await page.getByTestId("od-film-den").click();
    await page.locator('input[type="file"]').setInputFiles(SAMPLE);
    await expect(page.getByTestId("od-photo-result")).toBeVisible();

    await open(page, "/?tag=ngua", TWELVE.filter((id) => id !== "ngua").slice(0, 8));
    await expect(page.getByTestId("od-film-den")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("od-film-dem").click();
    await expect(page.getByTestId("od-film-dem")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("tab").nth(1).click();
    await expect(page.getByTestId("od-film-dem")).toHaveCount(0);
  });

  test("milestones: the album before the last stop, two finalists at 8, the reveal and the wrap at 12", async ({ page }) => {
    await open(page, "/?tag=soc", TWELVE.slice(0, 7));
    await page.locator('input[type="file"]').setInputFiles(SAMPLE);
    await page.getByTestId("od-print-next").click();
    await page.getByTestId("od-strip-finals").click();
    const pair = (await page.getByTestId("od-finals").getAttribute("data-pair"))!.split(",");
    expect(new Set(pair).size).toBe(2);
    await page.getByTestId("od-finals-album").click();
    await expect(page.getByTestId("wrapped-carousel")).toBeVisible();
    await expect(page.getByTestId("od-reveal")).toHaveCount(0);

    await open(page, "/wrapped", TWELVE);
    await expect(page.getByTestId("od-reveal")).toBeVisible();
    await page.getByTestId("od-reveal-next").click();
    await expect(page.getByTestId("wrapped-carousel")).toBeVisible();
    await page.getByTestId("wrap-slide-7").scrollIntoViewIfNeeded();
    await page.getByTestId("wrap-reveal-again").click();
    await expect(page.getByTestId("od-reveal")).toBeVisible();
  });

  test("the growing wrap points to the nearest stop on the map", async ({ page }) => {
    await open(page, "/?step=map", ["voi"]);
    await page.getByTestId("od-wrap-progress").click();
    await expect(page.getByTestId("od-wrap-strip")).toHaveAttribute("data-count", "1");
    await page.getByTestId("od-strip-go").click();
    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.getByRole("button", { name: /Directions|Dẫn đường|Start/ })).toBeVisible();
  });

  test("pilot group A keeps the old camera and recap; a group B link switches the phone", async ({ page }) => {
    await page.goto("/?reset&p=P01&g=A");
    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.getByTestId("od-intro")).toHaveCount(0);
    await open(page, "/?p=P01&g=A", ["huou"]);
    await expect(page.getByTestId("od-map")).toBeVisible();
    // Station tags carry no group: the phone has to remember it.
    await page.goto("/?tag=voi&src=nfc");
    await expect(page.getByRole("tab", { name: "Frame" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab")).toHaveCount(3);
    await page.locator('input[type="file"]').setInputFiles(SAMPLE);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByTestId("od-map")).toBeVisible();
    await expect(page.getByTestId("od-wrap-progress")).toHaveCount(0);
    await page.goto("/wrapped");
    await expect(page.getByTestId("wrapped-strava")).toBeVisible();
    await expect(page.getByTestId("wrapped-carousel")).toHaveCount(0);

    await page.goto("/?p=P06&g=b");
    await expect(page.getByTestId("od-map")).toBeVisible();
    await page.goto("/?tag=voi&src=nfc");
    await expect(page.getByRole("tab", { name: "Instant" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tab")).toHaveCount(2);
    await expect(page.getByRole("tab", { name: "Frame" })).toHaveCount(0);
    await page.goto("/wrapped");
    await expect(page.getByTestId("wrapped-carousel")).toBeVisible();
  });

  test("wrap cover: the visitor can swap the photo, and the choice is kept", async ({ page }) => {
    await open(page, "/wrapped", ["voi", "huou", "ngua"]);
    const wrap = page.getByTestId("wrapped-carousel");
    await expect(wrap).toHaveAttribute("data-cover", "voi");
    await page.getByTestId("wrap-cover-swap").click();
    await expect(wrap).toHaveAttribute("data-cover", "huou");
    await page.reload();
    await expect(wrap).toHaveAttribute("data-cover", "huou");
  });

  test("locate button asks for GPS and explains an uncalibrated map", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 10.7875, longitude: 106.7055 });
    await open(page, "/?step=map", ["huou"]);
    await page.getByRole("button", { name: "My location" }).click();
    await expect(page.getByRole("status")).toContainText(/chưa căn toạ độ bản đồ|Đang tìm vị trí/);
  });
});
