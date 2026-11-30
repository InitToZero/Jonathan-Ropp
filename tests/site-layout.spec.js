import { expect, test } from "@playwright/test";

test("the shared site title links to About on every page", async ({ page }) => {
    const pages = [
        "/about.html",
        "/adventure-log.html",
        "/personal-projects.html",
        "/professional.html",
        "/recipes.html",
    ];

    for (const path of pages) {
        await page.goto(path);
        const titleLink = page.locator(".site-header h1 a");
        await expect(titleLink).toHaveText("Jonathan Ropp");
        await expect(titleLink).toHaveAttribute("href", "about.html");
    }
});

test("the About, Projects, and Professional intro cards have matching desktop dimensions", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const pages = ["/about.html", "/personal-projects.html", "/professional.html"];
    const dimensions = [];

    for (const path of pages) {
        await page.goto(path);
        dimensions.push(await page.locator(".main-article").evaluate((article) => {
            const { width, height } = article.getBoundingClientRect();
            return { width, height };
        }));
    }

    for (const dimension of dimensions.slice(1)) {
        expect(dimension.width).toBeCloseTo(dimensions[0].width, 0);
        expect(dimension.height).toBeCloseTo(dimensions[0].height, 0);
    }
});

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
