import { expect, test } from "@playwright/test";
import { routeQuillAssets } from "./quill-assets.js";

const supabaseSdkUrl = "https://esm.sh/@supabase/supabase-js@2";
const adventurePageUrl = "/adventure-log.html";
const adventureFixture = {
    uid_primary_key: "post-1",
    txt_title: "A Weekend in Yosemite",
    txt_location: "Yosemite National Park",
    txt_summary: "A short trip among the granite cliffs.",
    txt_content: "We hiked early and watched the sunset.",
    jsb_content: null,
    dte_start_date: "2026-06-12",
    dte_end_date: "2026-06-14",
    txt_photo_path: null,
    uid_created_by: "author-1",
    uid_updated_by: "author-1",
    tmz_created_at: "2026-06-12T12:00:00Z",
    tmz_updated_at: "2026-06-12T12:00:00Z",
    bool_active: true,
};

const supabaseSdkMock = `
export function createClient() {
    const state = window.__adventureLogTestState;
    const auth = {
        onAuthStateChange(callback) {
            queueMicrotask(() => callback("INITIAL_SESSION", state.session));
            return { data: { subscription: { unsubscribe() {} } } };
        },
        async getSession() {
            return { data: { session: state.session }, error: null };
        },
        async signInWithOtp() {
            return { error: null };
        },
        async signOut() {
            return { error: null };
        }
    };
    return {
        auth,
        async rpc() {
            return { data: state.isAuthor, error: null };
        },
        from() {
            let operation = "select";
            let values;
            const query = {
                select(columns) {
                    if (operation === "select" && !state.hasRichContentColumn && columns.includes("jsb_content")) {
                        operation = "missing-rich-content-column";
                    }
                    return query;
                },
                order() { return query; },
                insert(record) {
                    operation = "insert";
                    values = record;
                    return query;
                },
                update(record) {
                    operation = "update";
                    values = record;
                    return query;
                },
                eq() { return query; },
                single() { return query; },
                then(resolve, reject) {
                    if (operation === "missing-rich-content-column") {
                        return Promise.resolve({
                            data: null,
                            error: { code: "42703", message: "column tbl_adventure_posts.jsb_content does not exist" },
                        }).then(resolve, reject);
                    }
                    if (operation === "select") {
                        return Promise.resolve({ data: state.posts, error: null }).then(resolve, reject);
                    }

                    const savedPost = {
                        ...values,
                        uid_primary_key: "post-new",
                        tmz_created_at: new Date().toISOString(),
                        tmz_updated_at: new Date().toISOString(),
                    };
                    state.posts.push(savedPost);
                    return Promise.resolve({
                        data: { uid_primary_key: savedPost.uid_primary_key },
                        error: null,
                    }).then(resolve, reject);
                }
            };
            return query;
        },
        storage: {
            from() {
                return { getPublicUrl(path) { return { data: { publicUrl: path } }; } };
            }
        }
    };
}
`;

async function setupAdventurePage(page, { session = null, isAuthor = false, hasRichContentColumn = true } = {}) {
    await page.addInitScript((state) => {
        const post = { ...state.post };
        if (!state.hasRichContentColumn) {
            delete post.jsb_content;
        }
        window.__adventureLogTestState = {
            session: state.session,
            isAuthor: state.isAuthor,
            hasRichContentColumn: state.hasRichContentColumn,
            posts: [post],
        };
    }, { session, isAuthor, hasRichContentColumn, post: adventureFixture });
    await page.route("https://**/*", (route) => route.abort());
    await page.route(supabaseSdkUrl, (route) => route.fulfill({
        status: 200,
        contentType: "application/javascript",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: supabaseSdkMock,
    }));
    await routeQuillAssets(page);
    await page.goto(adventurePageUrl);
}

test("the published-post view renders for visitors without the author editor", async ({ page }) => {
    await setupAdventurePage(page);

    await expect(page.getByRole("heading", { name: "A Weekend in Yosemite" })).toBeVisible();
    await expect(page.getByText("We hiked early and watched the sunset.")).toBeVisible();
    await expect(page.locator(".adventure-story-content .ql-editor")).toHaveCSS("padding", "0px");
    const storyLineHeight = await page.locator(".adventure-story-content .ql-editor").evaluate((element) => {
        const style = getComputedStyle(element);
        return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
    });
    expect(storyLineHeight).toBeCloseTo(1.75, 2);
    await expect(page.locator("#adventure-edit-prompt")).toBeVisible();
    await expect(page.locator("#adventure-edit-button")).toBeHidden();
    await expect(page.locator("#adventure-editor")).toBeHidden();
});

test("stories load from legacy text storage until the Delta migration is applied", async ({ page }) => {
    await setupAdventurePage(page, { hasRichContentColumn: false });

    await expect(page.getByRole("heading", { name: "A Weekend in Yosemite" })).toBeVisible();
    await expect(page.getByText("We hiked early and watched the sunset.")).toBeVisible();
    await expect(page.locator("#adventure-status")).toContainText("legacy text column");
});

test("the allowlisted author sees the editor after signing in", async ({ page }) => {
    await setupAdventurePage(page, {
        session: { user: { id: "author-1", email: "author@example.com" } },
        isAuthor: true,
    });

    await expect(page.locator(".site-account-user")).toHaveText("Signed in as: author@example.com");
    await expect(page.locator("#adventure-edit-button")).toBeVisible();
    await expect(page.locator("#adventure-editor")).toBeHidden();
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.locator("#adventure-editor")).toBeVisible();
    await page.getByRole("button", { name: /A Weekend in Yosemite/ }).click();
    await expect(page.locator("#adventure-post-title")).toHaveValue("A Weekend in Yosemite");
    await expect(page.locator("#adventure-content .ql-editor")).toContainText("We hiked early");
    await expectAdventureEditorToFit(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectAdventureEditorToFit(page);
});

test("a signed-in non-author cannot see the editor", async ({ page }) => {
    await setupAdventurePage(page, {
        session: { user: { id: "other-user", email: "reader@example.com" } },
    });

    await expect(page.getByText("This account is not authorized to add or edit adventure stories.")).toBeVisible();
    await expect(page.locator("#adventure-edit-button")).toBeHidden();
    await expect(page.locator("#adventure-editor")).toBeHidden();
});

test("the allowlisted author can save and publish a new story", async ({ page }) => {
    await setupAdventurePage(page, {
        session: { user: { id: "author-1", email: "author@example.com" } },
        isAuthor: true,
    });

    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "New story" }).click();
    await page.getByLabel("Title").fill("A New Adventure");
    await page.getByLabel("Short introduction").fill("A weekend exploring the coast.");
    const story = page.locator("#adventure-content .ql-editor");
    await story.fill("The trail led to a quiet beach.");
    await story.press("Control+A");
    await page.locator("#adventure-story-field .ql-bold").click();
    await expectAdventureEditorToFit(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectAdventureEditorToFit(page);
    await page.getByRole("button", { name: "Save story" }).click();

    await expect(page.getByText("Story saved.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "A New Adventure" })).toBeVisible();
    await expect(page.locator(".adventure-story-content strong")).toHaveText("The trail led to a quiet beach.");
    const savedPost = await page.evaluate(() =>
        window.__adventureLogTestState.posts.find((post) => post.uid_primary_key === "post-new")
    );
    expect(savedPost.txt_content).toBe("The trail led to a quiet beach.");
    expect(savedPost.jsb_content.ops.some((operation) => operation.attributes?.bold)).toBe(true);
});

test("the author cannot save a story longer than the database limit", async ({ page }) => {
    await setupAdventurePage(page, {
        session: { user: { id: "author-1", email: "author@example.com" } },
        isAuthor: true,
    });

    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "New story" }).click();
    await page.getByLabel("Title").fill("A Long Adventure");
    await page.getByLabel("Short introduction").fill("A very long story.");
    await page.locator("#adventure-content .ql-editor").fill("x".repeat(50001));
    await page.getByRole("button", { name: "Save story" }).click();

    await expect(page.getByText("Keep the story to 50,000 characters or fewer.")).toBeVisible();
    expect(await page.evaluate(() => window.__adventureLogTestState.posts.length)).toBe(1);
});

test("rich-text saves are blocked when the Delta migration is unavailable", async ({ page }) => {
    await setupAdventurePage(page, {
        session: { user: { id: "author-1", email: "author@example.com" } },
        isAuthor: true,
        hasRichContentColumn: false,
    });

    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "New story" }).click();
    await page.getByLabel("Title").fill("A New Adventure");
    await page.getByLabel("Short introduction").fill("A weekend exploring the coast.");
    await page.locator("#adventure-content .ql-editor").fill("A richly formatted story.");
    await page.getByRole("button", { name: "Save story" }).click();

    await expect(page.getByText("Rich-text storage is unavailable. Apply the adventure database migration before saving stories.")).toBeVisible();
    expect(await page.evaluate(() => window.__adventureLogTestState.posts.length)).toBe(1);
});

async function expectAdventureEditorToFit(page) {
    const dimensions = await page.locator("#adventure-story-field").evaluate((field) => {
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
