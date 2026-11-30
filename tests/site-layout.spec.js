import { expect, test } from "@playwright/test";

test("site footer stays at the bottom on short pages and follows long content", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1600 });
    await page.goto("/personal-projects.html");

    const footer = page.locator(".site-footer");
    await expect(footer).toBeVisible();
    const shortPageFooterBottom = await footer.evaluate((element) => element.getBoundingClientRect().bottom);
    expect(shortPageFooterBottom).toBeCloseTo(1600, 0);

    await page.locator("main").evaluate((main) => {
        const longContent = document.createElement("div");
        longContent.style.height = "1800px";
        main.appendChild(longContent);
    });

    const longPageFooterTop = await footer.evaluate((element) => element.getBoundingClientRect().top);
    expect(longPageFooterTop).toBeGreaterThan(1600);
});
