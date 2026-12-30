import { expect, test } from "@playwright/test";
import { heroAvailability, heroTechStack } from "../../src/data/recruiter";

test.describe("portfolio smoke suite", () => {
  test("list view renders hero tech pills, availability, clean nav, and folded services", async ({
    page,
  }) => {
    await page.goto("/?view=list");

    const hero = page.locator("section.world-hero-section");
    for (const tech of heroTechStack) {
      await expect(hero.getByText(tech, { exact: true })).toBeVisible();
    }
    await expect(hero.getByText(heroAvailability)).toBeVisible();

    const nav = page.getByRole("navigation", { name: "เมนูหลัก" });
    await expect(nav).not.toContainText("รับงานอิสระ");

    const servicesDetails = page.locator("details", { has: page.locator("#services") });
    const isOpen = await servicesDetails.evaluate((el) => (el as HTMLDetailsElement).open);
    expect(isOpen).toBe(false);
  });

  test("LINE Direct Ordering detail modal shows slip verification and Kradok POS shows Trial status", async ({
    page,
  }) => {
    await page.goto("/?view=list");

    const lineCard = page.locator("article.compact-work-card", {
      has: page.getByRole("heading", { name: "LINE Direct Ordering" }),
    });
    await lineCard.getByRole("button", { name: "รายละเอียด & สถาปัตยกรรม" }).click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("ตรวจยอด");
    await expect(dialog).toContainText("Lalamove Sandbox API");

    await dialog.getByRole("button", { name: "ปิดรายละเอียดโครงการ" }).click();
    await expect(dialog).toBeHidden();

    const posCard = page.locator("article.compact-work-card", {
      has: page.getByRole("heading", { name: "Kradok POS" }),
    });
    await expect(posCard.getByText("Trial / ทดลองใช้งานจริง")).toBeVisible();
    await posCard.getByRole("button", { name: "รายละเอียด & สถาปัตยกรรม" }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Trial / ทดลองใช้งานจริง");
  });

  test("tarot flow completes with mocked /api/tarot and no page errors", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await page.emulateMedia({ reducedMotion: "reduce" });

    const mockedHeadline = "เส้นทางใหม่เปิดกว้างจากเดโม";
    await page.route("**/api/tarot", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          source: "gemini",
          rejectedQuestion: false,
          headline: mockedHeadline,
          cardReadings: [
            { position: 1, insight: "คำทำนายจำลองใบที่หนึ่ง" },
            { position: 2, insight: "คำทำนายจำลองใบที่สอง" },
            { position: 3, insight: "คำทำนายจำลองใบที่สาม" },
          ],
          synthesis: "ภาพรวมจำลองสำหรับการทดสอบ",
          essenceNote: "ไพ่แก่นแท้จำลองสำหรับการทดสอบ",
          closingAdvice: "คำแนะนำจำลองสำหรับการทดสอบ",
        }),
      });
    });

    await page.goto("/tarot");

    await page.getByRole("button", { name: "สับไพ่" }).click();
    await page.getByRole("button", { name: "ข้าม" }).click();
    await page.getByRole("button", { name: "ให้พ่อหมอจ๋ายหยิบที่เหลือ" }).click();
    await page.getByRole("button", { name: "เปิดทั้งหมด" }).click();

    await expect(page.getByText(mockedHeadline)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("home canvas renders and HR quick-read link navigates to list view", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("canvas").first()).toBeVisible();
    await page.getByRole("link", { name: "ดูพอร์ตแบบอ่านไว (HR)" }).click();

    await expect(page).toHaveURL(/[?&]view=list/);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "พัฒนาเว็บแอปและระบบ AI ที่ใช้งานได้จริงจากโจทย์หน้างาน",
      }),
    ).toBeVisible();
  });

  test("Tech & AI Product CV PDF responds with HTTP 200", async ({ request }) => {
    const res = await request.get("/resume/sirichok-ponsuwan-tech-ai-cv.pdf");
    expect(res.status()).toBe(200);
  });
});
