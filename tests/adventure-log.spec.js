import { expect, test } from "@playwright/test";

const supabaseSdkUrl = "https://esm.sh/@supabase/supabase-js@2";
const adventurePageUrl = "/adventure-log.html";
const adventureFixture = {
    uid_primary_key: "post-1",
    txt_title: "A Weekend in Yosemite",
    txt_location: "Yosemite National Park",
    txt_summary: "A short trip among the granite cliffs.",
    txt_content: "We hiked early and watched the sunset.",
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
                select() { return query; },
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

async function setupAdventurePage(page, { session = null, isAuthor = false } = {}) {
    await page.addInitScript((state) => {
        window.__adventureLogTestState = {
            session: state.session,
            isAuthor: state.isAuthor,
            posts: [state.post],
        };
    }, { session, isAuthor, post: adventureFixture });
    await page.route("https://**/*", (route) => route.abort());
    await page.route(supabaseSdkUrl, (route) => route.fulfill({
        status: 200,
        contentType: "application/javascript",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: supabaseSdkMock,
    }));
    await page.goto(adventurePageUrl);
}

test("the published-post view renders for visitors without the author editor", async ({ page }) => {
    await setupAdventurePage(page);

    await expect(page.getByRole("heading", { name: "A Weekend in Yosemite" })).toBeVisible();
    await expect(page.getByText("We hiked early and watched the sunset.")).toBeVisible();
    await expect(page.locator("#adventure-edit-prompt")).toBeVisible();
    await expect(page.locator("#adventure-edit-button")).toBeHidden();
    await expect(page.locator("#adventure-editor")).toBeHidden();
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
    await page.locator("#adventure-content").fill("The trail led to a quiet beach.");
    await page.getByRole("button", { name: "Save story" }).click();

    await expect(page.getByText("Story saved.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "A New Adventure" })).toBeVisible();
});
