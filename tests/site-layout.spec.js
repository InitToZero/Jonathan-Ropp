import { expect, test } from "@playwright/test";
import { routeQuillAssets } from "./quill-assets.js";

test.beforeEach(async ({ page }) => {
    await routeQuillAssets(page);
});

async function expectStyleToUseThemeToken(page, selector, property, token) {
    const expectedValue = await page.locator("body").evaluate((body, { property, token }) => {
        const probe = document.createElement("div");
        probe.style.cssText = "position: fixed; visibility: hidden;";
        probe.style.setProperty(property, `var(${token})`);
        body.appendChild(probe);
        const value = getComputedStyle(probe).getPropertyValue(property);
        probe.remove();
        return value;
    }, { property, token });

    await expect(page.locator(selector).first()).toHaveCSS(property, expectedValue);
}

test("the shared site title links to About on every page", async ({ page }) => {
    const pages = [
        "/about.html",
        "/adventure-log.html",
        "/personal-projects.html",
        "/professional.html",
        "/recipes.html",
        "/game-rules.html",
    ];

    for (const path of pages) {
        await page.goto(path);
        const titleLink = page.locator(".site-header h1 a");
        await expect(titleLink).toHaveText("Jonathan Ropp");
        await expect(titleLink).toHaveAttribute("href", "about.html");
    }
});

test("the theme picker sits to the right of the shared site title", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/about.html");

    const header = page.locator(".site-header");
    const positions = await header.evaluate((element) => {
        const title = element.querySelector("h1").getBoundingClientRect();
        const picker = element.querySelector(".site-theme-picker").getBoundingClientRect();
        const select = element.querySelector(".site-theme-picker select").getBoundingClientRect();
        return {
            titleRight: title.right,
            pickerLeft: picker.left,
            pickerFontSize: parseFloat(getComputedStyle(element.querySelector(".site-theme-picker")).fontSize),
            selectWidth: select.width,
            selectHeight: select.height,
        };
    });
    expect(positions.pickerLeft).toBeGreaterThan(positions.titleRight);

    await page.setViewportSize({ width: 375, height: 812 });
    const mobilePositions = await header.evaluate((element) => {
        const title = element.querySelector("h1").getBoundingClientRect();
        const picker = element.querySelector(".site-theme-picker").getBoundingClientRect();
        const select = element.querySelector(".site-theme-picker select").getBoundingClientRect();
        return {
            titleRight: title.right,
            pickerLeft: picker.left,
            pickerRight: picker.right,
            headerRight: element.getBoundingClientRect().right,
            pickerFontSize: parseFloat(getComputedStyle(element.querySelector(".site-theme-picker")).fontSize),
            selectWidth: select.width,
            selectHeight: select.height,
        };
    });
    expect(mobilePositions.pickerLeft).toBeGreaterThan(mobilePositions.titleRight);
    expect(mobilePositions.pickerRight).toBeLessThanOrEqual(mobilePositions.headerRight);
    expect(mobilePositions.pickerFontSize).toBeLessThan(positions.pickerFontSize);
    expect(mobilePositions.selectWidth).toBeLessThan(positions.selectWidth);
    expect(mobilePositions.selectHeight).toBeLessThan(positions.selectHeight);
});

test("a previously saved Test theme is migrated to Forest", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("site-theme", "test"));
    await page.goto("/about.html");

    await expect(page.getByLabel("Theme")).toHaveValue("forest");
    await expect(page.locator("body")).toHaveAttribute("data-theme", "forest");
    expect(await page.evaluate(() => localStorage.getItem("site-theme"))).toBe("forest");
});

test("the theme picker applies and preserves the selected theme across pages", async ({ page }) => {
    await page.goto("/about.html");
    const themePicker = page.getByLabel("Theme");
    await expect(themePicker).toHaveValue("default");
    await themePicker.selectOption("forest");

    const themedPages = [
        { path: "/about.html", surface: ".main-article" },
        { path: "/adventure-log.html", surface: ".adventure-heading" },
        { path: "/personal-projects.html", surface: ".project-card" },
        { path: "/professional.html", surface: ".milestone-card" },
        { path: "/recipes.html", surface: ".recipes-heading" },
    ];

    for (const { path, surface } of themedPages) {
        await page.goto(path);
        await expect(page.getByLabel("Theme")).toHaveValue("forest");
        await expect(page.locator("body")).toHaveAttribute("data-theme", "forest");
        await expectStyleToUseThemeToken(page, ".site-header", "background-color", "--header-background");
        await expectStyleToUseThemeToken(page, ".site-theme-picker select", "background-color", "--theme-picker-background");
        await expectStyleToUseThemeToken(page, ".main-navigation a", "color", "--link-color");
        await expectStyleToUseThemeToken(page, surface, "background-color", "--surface-background");
        await expectStyleToUseThemeToken(page, ".site-footer", "background-color", "--footer-background");
    }

    await page.getByLabel("Theme").selectOption("christmas");
    await expect(page.locator("body")).toHaveAttribute("data-theme", "christmas");
    await expectStyleToUseThemeToken(page, ".site-theme-picker select", "background-color", "--theme-picker-background");
    const pageBackground = await page.locator("body").evaluate((element) => {
        const style = getComputedStyle(element, "::before");
        return {
            image: style.backgroundImage,
            inset: style.left,
            repeat: style.backgroundRepeat,
            size: style.backgroundSize,
        };
    });
    expect(pageBackground.image).toContain("https://rbqmntokyfswlabjthmz.supabase.co/storage/v1/object/public/static-photos/Backgrounds/snow-overlay-16x9.gif");
    expect(pageBackground.inset).toBe("0px");
    expect(pageBackground.repeat).toBe("repeat");
    expect(pageBackground.size).toBe("700px auto");
    await page.locator("body").evaluate((element) => {
        element.style.setProperty("--page-background-insert", "18px");
    });
    const updatedBackgroundInset = await page.locator("body").evaluate((element) =>
        getComputedStyle(element, "::before").left
    );
    expect(updatedBackgroundInset).toBe("18px");

    const headerBackgroundImage = await page.locator(".site-header").evaluate((element) => getComputedStyle(element).backgroundImage);
    expect(headerBackgroundImage).toContain("https://rbqmntokyfswlabjthmz.supabase.co/storage/v1/object/public/static-photos/Backgrounds/CandyCane1%20-%20Angle.svg");

    await page.goto("/professional.html");
    await expectStyleToUseThemeToken(
        page,
        "#career-timeline .section-heading",
        "background-color",
        "--surface-background"
    );
    const headingAndArticleWidths = await page.evaluate(() => ({
        heading: document.querySelector("#career-timeline .section-heading").getBoundingClientRect().width,
        article: document.querySelector(".main-article").getBoundingClientRect().width,
    }));
    expect(headingAndArticleWidths.heading).toBeCloseTo(headingAndArticleWidths.article, 0);

    await page.goto("/about.html");
    await expect(page.getByLabel("Theme")).toHaveValue("christmas");
    await expect(page.locator("body")).toHaveAttribute("data-theme", "christmas");

    await page.getByLabel("Theme").selectOption("ocean");
    await expect(page.locator("body")).toHaveAttribute("data-theme", "ocean");
    await expectStyleToUseThemeToken(page, "body", "background-color", "--page-background");
    await expectStyleToUseThemeToken(page, ".site-header", "background-color", "--header-background");
    await expectStyleToUseThemeToken(page, ".site-theme-picker select", "background-color", "--theme-picker-background");
    await expectStyleToUseThemeToken(page, ".main-navigation a", "color", "--link-color");
    await expectStyleToUseThemeToken(page, ".main-article h2", "color", "--heading-color");
    await expectStyleToUseThemeToken(page, ".main-article", "background-color", "--surface-background");

    await page.goto("/recipes.html");
    await expect(page.getByLabel("Theme")).toHaveValue("ocean");
    await expectStyleToUseThemeToken(page, ".site-footer", "background-color", "--footer-background");

    await page.getByLabel("Theme").selectOption("default");
    await expect(page.locator("body")).toHaveAttribute("data-theme", "default");
    await expectStyleToUseThemeToken(page, ".site-theme-picker select", "background-color", "--theme-picker-background");
    await expectStyleToUseThemeToken(page, ".site-header", "background-color", "--header-background");
});

test("content links use the selected theme's link color", async ({ page }) => {
    await page.goto("/recipes.html");
    const signInLink = page.locator("#recipe-edit-prompt a");
    const navigationLink = page.locator(".main-navigation a").first();
    const themes = await page.getByLabel("Theme").locator("option").evaluateAll((options) =>
        options.map((option) => option.value).filter(Boolean)
    );

    for (const theme of themes) {
        await page.getByLabel("Theme").selectOption(theme);
        await expectStyleToUseThemeToken(page, "#recipe-edit-prompt a", "color", "--link-color");
        await expect(signInLink).toHaveCSS("color", await navigationLink.evaluate((link) => getComputedStyle(link).color));
    }
});

test("the About, Projects, and Professional intro cards size to their content", async ({ page }) => {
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
    }
    expect(dimensions[1].height).toBeLessThan(dimensions[0].height);
    expect(dimensions[1].height).toBeLessThan(dimensions[2].height);

    await page.goto("/personal-projects.html");
    const article = page.locator(".main-article");
    const initialHeight = await article.evaluate((element) => element.getBoundingClientRect().height);
    await article.locator(".main-article-div").evaluate((content) => {
        const addedContent = document.createElement("div");
        addedContent.style.height = "240px";
        content.appendChild(addedContent);
    });
    const expandedHeight = await article.evaluate((element) => element.getBoundingClientRect().height);
    expect(expandedHeight).toBeGreaterThan(initialHeight + 200);
});

test("footer columns have consistent horizontal spacing", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/about.html");

    const columnGaps = await page.locator(".site-footer-content > section").evaluateAll((sections) =>
        sections.slice(1).map((section, index) => {
            const previousRight = sections[index].getBoundingClientRect().right;
            return section.getBoundingClientRect().left - previousRight;
        })
    );

    for (const gap of columnGaps.slice(1)) {
        expect(gap).toBeCloseTo(columnGaps[0], 0);
    }
});

test("footer content aligns with the main article width", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/personal-projects.html");

    const horizontalEdges = await page.evaluate(() => {
        const article = document.querySelector(".main-article").getBoundingClientRect();
        const sections = document.querySelectorAll(".site-footer-content > section");
        const firstSection = sections[0].getBoundingClientRect();
        const lastSection = sections[sections.length - 1].getBoundingClientRect();
        return {
            articleLeft: article.left,
            articleRight: article.right,
            footerLeft: firstSection.left,
            footerRight: lastSection.right,
        };
    });

    expect(horizontalEdges.footerLeft).toBeCloseTo(horizontalEdges.articleLeft, 0);
    expect(horizontalEdges.footerRight).toBeCloseTo(horizontalEdges.articleRight, 0);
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
