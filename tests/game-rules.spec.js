import { expect, test } from "@playwright/test";
import { routeQuillAssets } from "./quill-assets.js";

const games = [
    { uid_primary_key: "1", txt_title: "Crazy Eights", txt_number_of_players: "2-7", txt_estimated_game_time: "15 minutes", txt_description: "Match a card by suit or rank.", jsb_materials: ["A standard deck of cards"], jsb_rules: ["Deal five cards to each player.", "Play a card matching the top card's suit or rank.", "An eight can be played at any time and changes the active suit."], bool_active: true },
    ...Array.from({ length: 8 }, (_, index) => ({
        uid_primary_key: String(index + 2),
        txt_title: `Game ${index + 2}`,
        txt_number_of_players: "2-4",
        txt_estimated_game_time: "30 minutes",
        txt_description: "",
        jsb_materials: ["A deck of cards"],
        jsb_rules: ["Take turns."],
        bool_active: true,
    })),
];

async function connectGameFixture(page, { signedIn = false } = {}) {
    await routeQuillAssets(page);
    await page.route("https://esm.sh/@supabase/supabase-js@2", (route) => {
        return route.fulfill({
            contentType: "application/javascript",
            body: `
                const games = ${JSON.stringify(games)};
                window.__gameRulesTestGames = games;
                const session = ${signedIn}
                    ? { user: { id: "test-user" } }
                    : null;
                export function createClient() {
                    return {
                        auth: {
                            onAuthStateChange() {},
                            async getSession() {
                                return { data: { session }, error: null };
                            }
                        },
                        from(table) {
                            return {
                                select() {
                                    return {
                                        eq() {
                                            return {
                                                async order() {
                                                    return { data: games, error: null };
                                                }
                                            };
                                        }
                                    };
                                },
                                insert(record) {
                                    return {
                                        select() {
                                            return {
                                                async single() {
                                                    const saved = { ...record, uid_primary_key: "new-game" };
                                                    games.push(saved);
                                                    return { data: { uid_primary_key: saved.uid_primary_key }, error: null };
                                                }
                                            };
                                        }
                                    };
                                },
                                update(record) {
                                    return {
                                        eq(_column, id) {
                                            return {
                                                select() {
                                                    return {
                                                        async single() {
                                                            const saved = games.find((game) => game.uid_primary_key === id);
                                                            Object.assign(saved, record);
                                                            return { data: { uid_primary_key: id }, error: null };
                                                        }
                                                    };
                                                }
                                            };
                                        }
                                    };
                                }
                            };
                        }
                    };
                }
            `,
        });
    });
}

test("game cards fill a three-column library and open the complete rules", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectGameFixture(page);
    await page.goto("/game-rules.html");

    const cards = page.locator(".game-card");
    await expect(cards).toHaveCount(9);
    await expect(cards.first()).toContainText("Crazy Eights");
    await expect(cards.first()).toContainText("2-7");
    await expect(cards.first()).toContainText("15 minutes");
    const cardBounds = await cards.first().boundingBox();
    const titleBounds = await cards.first().locator(".game-card-title").boundingBox();
    const metadataBounds = await cards.first().locator(".game-card-meta").boundingBox();
    expect(metadataBounds.y - (titleBounds.y + titleBounds.height)).toBeLessThanOrEqual(12);
    expect(cardBounds.y + cardBounds.height - (metadataBounds.y + metadataBounds.height)).toBeLessThanOrEqual(24);
    const columnCount = await page.locator("#game-grid").evaluate((grid) =>
        getComputedStyle(grid).gridTemplateColumns.split(" ").length
    );
    expect(columnCount).toBe(3);

    await cards.first().click();
    const details = page.locator("#game-detail-dialog");
    await expect(details).toBeVisible();
    await expect(details.locator("h2")).toHaveText("Crazy Eights");
    await expect(details.locator("#game-detail-materials")).toContainText("A standard deck of cards");
    await expect(details.locator("#game-detail-rules")).toContainText("An eight can be played at any time");
    await expect(details.locator("#game-detail-rules .ql-editor")).toHaveCSS("padding", "0px");
    const rulesLineHeight = await details.locator("#game-detail-rules .ql-editor").evaluate((element) => {
        const style = getComputedStyle(element);
        return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
    });
    expect(rulesLineHeight).toBeCloseTo(1.55, 2);
});

test("open dialogs can be dragged and resized", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectGameFixture(page);
    await page.goto("/game-rules.html");
    await page.locator(".game-card").first().click();

    const dialog = page.locator("#game-detail-dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS("resize", "both");
    const initialBounds = await dialog.boundingBox();
    const handleBounds = await dialog.locator(".game-dialog-heading").boundingBox();
    await page.mouse.move(handleBounds.x + handleBounds.width / 2, handleBounds.y + handleBounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBounds.x + handleBounds.width / 2 + 60, handleBounds.y + handleBounds.height / 2 + 50, { steps: 4 });
    await page.mouse.up();

    const movedBounds = await dialog.boundingBox();
    expect(movedBounds.x).toBeGreaterThan(initialBounds.x + 40);
    expect(movedBounds.y).toBeGreaterThan(initialBounds.y + 30);

    await page.mouse.move(movedBounds.x + movedBounds.width - 4, movedBounds.y + movedBounds.height - 4);
    await page.mouse.down();
    await page.mouse.move(movedBounds.x + movedBounds.width + 40, movedBounds.y + movedBounds.height + 40, { steps: 4 });
    await page.mouse.up();

    const resizedBounds = await dialog.boundingBox();
    expect(resizedBounds.width).toBeGreaterThan(movedBounds.width + 20);
    expect(resizedBounds.height).toBeGreaterThan(movedBounds.height + 20);
});

test("open dialogs stay within the viewport when it shrinks", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectGameFixture(page);
    await page.goto("/game-rules.html");
    await page.locator(".game-card").first().click();

    const dialog = page.locator("#game-detail-dialog");
    const handleBounds = await dialog.locator(".game-dialog-heading").boundingBox();
    await page.mouse.move(handleBounds.x + handleBounds.width / 2, handleBounds.y + handleBounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBounds.x + handleBounds.width / 2 + 1000, handleBounds.y + handleBounds.height / 2 + 700, { steps: 4 });
    await page.mouse.up();

    await page.setViewportSize({ width: 420, height: 480 });
    const viewportBounds = await dialog.evaluate((element) => {
        const bounds = element.getBoundingClientRect();
        return {
            left: bounds.left,
            top: bounds.top,
            right: bounds.right,
            bottom: bounds.bottom,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
        };
    });

    expect(viewportBounds.left).toBeGreaterThanOrEqual(0);
    expect(viewportBounds.top).toBeGreaterThanOrEqual(0);
    expect(viewportBounds.right).toBeLessThanOrEqual(viewportBounds.viewportWidth);
    expect(viewportBounds.bottom).toBeLessThanOrEqual(viewportBounds.viewportHeight);
});

test("open dialogs stay within the visible area when zoomed in", async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 800 });
    await connectGameFixture(page);
    await page.goto("/game-rules.html");
    await page.locator(".game-card").first().click();

    const dialog = page.locator("#game-detail-dialog");
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setDeviceMetricsOverride", {
        width: 420,
        height: 800,
        deviceScaleFactor: 1,
        mobile: true,
    });
    await client.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
    await expect.poll(() => page.evaluate(() => window.visualViewport.scale)).toBe(2);

    const bounds = await dialog.evaluate((element) => {
        const dialogBounds = element.getBoundingClientRect();
        const viewport = window.visualViewport;
        return {
            bottom: dialogBounds.bottom,
            viewportBottom: viewport.offsetTop + viewport.height,
            height: dialogBounds.height,
            maxHeight: getComputedStyle(element).maxHeight,
        };
    });

    expect(bounds.height).toBeLessThanOrEqual(parseFloat(bounds.maxHeight));
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewportBottom);
    await client.detach();
});

test("the game rules content uses the shared site width", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectGameFixture(page);
    await page.goto("/about.html");
    const sharedWidth = await page.locator("main.main").evaluate((main) => main.getBoundingClientRect().width);

    await page.goto("/game-rules.html");
    await expect(page.locator(".game-card").first()).toBeVisible();
    const gameRulesWidth = await page.locator("main.main").evaluate((main) => main.getBoundingClientRect().width);

    expect(gameRulesWidth).toBe(sharedWidth);
});

test("the game card grid adapts to narrow screens and has a project-page link", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await connectGameFixture(page);
    await page.goto("/game-rules.html");

    const columnCount = await page.locator("#game-grid").evaluate((grid) =>
        getComputedStyle(grid).gridTemplateColumns.split(" ").length
    );
    expect(columnCount).toBe(1);
    const cardBounds = await page.locator(".game-card").first().boundingBox();
    const metadataBounds = await page.locator(".game-card-meta").first().boundingBox();
    expect(cardBounds.y + cardBounds.height - (metadataBounds.y + metadataBounds.height)).toBeLessThanOrEqual(24);
    const pageWidths = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
    }));
    expect(pageWidths.document).toBeLessThanOrEqual(pageWidths.viewport);

    await page.goto("/personal-projects.html");
    await expect(page.getByRole("link", { name: "Explore game rules" })).toHaveAttribute("href", "game-rules.html");
});

test("the game library uses the active theme colors", async ({ page }) => {
    await connectGameFixture(page);
    await page.goto("/game-rules.html");
    await expect(page.locator(".game-card").first()).toBeVisible();

    for (const theme of ["default", "forest", "ocean", "christmas"]) {
        await page.getByLabel("Theme").selectOption(theme);
        const colors = await page.evaluate(() => {
            function resolveToken(property, token) {
                const probe = document.createElement("span");
                probe.style.setProperty(property, `var(${token})`);
                document.body.append(probe);
                const value = getComputedStyle(probe).getPropertyValue(property);
                probe.remove();
                return value;
            }

            return {
                cardBackground: getComputedStyle(document.querySelector(".game-card")).backgroundColor,
                libraryBackground: getComputedStyle(document.querySelector(".game-library")).backgroundColor,
                cardTitle: getComputedStyle(document.querySelector(".game-card-title")).color,
                surface: resolveToken("background-color", "--surface-background"),
                soft: resolveToken("background-color", "--soft-background"),
                heading: resolveToken("color", "--heading-color"),
                link: resolveToken("color", "--link-color"),
            };
        });

        expect(colors.cardBackground, `${theme} card surface`).toBe(colors.surface);
        expect(colors.libraryBackground, `${theme} library surface`).toBe(colors.soft);
        expect(colors.cardTitle, `${theme} card heading`).toBe(colors.heading);
        await expect(page.locator(".game-card").first()).toHaveCSS("border-left-color", colors.link);
    }
});

test("signed-in users can add a game and open its saved rules", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await connectGameFixture(page, { signedIn: true });
    await page.goto("/game-rules.html");

    await page.locator(".game-card").first().click();
    await page.getByRole("button", { name: "Edit game" }).click();
    const editor = page.locator("#game-editor-dialog");
    await expect(editor.locator("#game-materials .ql-editor")).toContainText("A standard deck of cards");
    await expect(editor.locator("#game-rules .ql-editor")).toContainText("Deal five cards to each player.");
    await editor.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Add a game" }).click();
    await editor.getByLabel("Game title").fill("Three-card brag");
    await editor.getByLabel("Number of players").fill("3-8");
    await editor.getByLabel("Estimated game time").fill("20 minutes");
    const materials = editor.locator("#game-materials .ql-editor");
    await materials.fill("A standard deck of cards");
    await materials.press("Control+A");
    await editor.locator("#game-materials-field .ql-bold").click();
    await editor.getByRole("button", { name: "Save game" }).click();

    const rules = editor.locator("#game-rules .ql-editor");
    await rules.fill("Deal three cards to each player.\nCompare hands to determine the winner.");
    await rules.press("Control+A");
    await editor.locator('#game-rules-field .ql-list[value="ordered"]').click();

    await expectRichFieldToFit(page, "#game-rules-field");
    await page.setViewportSize({ width: 390, height: 844 });
    await expectRichFieldToFit(page, "#game-rules-field");
    await page.setViewportSize({ width: 1280, height: 900 });

    await editor.getByRole("button", { name: "Save game" }).click();

    await expect(page.locator("#game-detail-dialog")).toBeVisible();
    await expect(page.locator("#game-detail-title")).toHaveText("Three-card brag");
    await expect(page.locator("#game-detail-materials")).toContainText("A standard deck of cards");
    await expect(page.locator("#game-detail-rules")).toContainText("Compare hands to determine the winner.");
    await expect(page.locator("#game-detail-materials strong")).toHaveText("A standard deck of cards");
    await expect(page.locator("#game-detail-rules ol li")).toHaveCount(2);
    const savedGame = await page.evaluate(() =>
        window.__gameRulesTestGames.find((game) => game.uid_primary_key === "new-game")
    );
    expect(savedGame.jsb_materials.ops.some((operation) => operation.attributes?.bold)).toBe(true);
    expect(savedGame.jsb_rules.ops.some((operation) => operation.attributes?.list === "ordered")).toBe(true);

    await page.getByRole("button", { name: "Edit game" }).click();
    await editor.getByLabel("Game title").fill("Three-card brag (updated)");
    await editor.locator("#game-rules .ql-editor").fill("Deal three cards to each player.\nThe best hand wins.");
    await editor.getByRole("button", { name: "Save game" }).click();

    await expect(page.locator("#game-detail-title")).toHaveText("Three-card brag (updated)");
    await expect(page.locator("#game-detail-rules")).toContainText("The best hand wins.");
});

async function expectRichFieldToFit(page, selector) {
    const dimensions = await page.locator(selector).evaluate((field) => {
        const fieldBounds = field.getBoundingClientRect();
        const toolbarBounds = field.querySelector(".ql-toolbar").getBoundingClientRect();
        const editorBounds = field.querySelector(".ql-container").getBoundingClientRect();
        return {
            fieldLeft: fieldBounds.left,
            fieldRight: fieldBounds.right,
            toolbarLeft: toolbarBounds.left,
            toolbarRight: toolbarBounds.right,
            editorLeft: editorBounds.left,
            editorRight: editorBounds.right,
            documentWidth: document.documentElement.scrollWidth,
            viewportWidth: document.documentElement.clientWidth,
        };
    });

    expect(dimensions.toolbarLeft).toBeGreaterThanOrEqual(dimensions.fieldLeft - 1);
    expect(dimensions.toolbarRight).toBeLessThanOrEqual(dimensions.fieldRight + 1);
    expect(dimensions.editorLeft).toBeGreaterThanOrEqual(dimensions.fieldLeft - 1);
    expect(dimensions.editorRight).toBeLessThanOrEqual(dimensions.fieldRight + 1);
    expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
}
