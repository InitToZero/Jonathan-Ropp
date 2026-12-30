import { expect, test } from "@playwright/test";
import { routeQuillAssets } from "./quill-assets.js";

const supabaseSdkUrl = "https://esm.sh/@supabase/supabase-js@2";
const recipeFixture = {
    uid_primary_key: "interactive-recipe",
    txt_title: "Interactive Test Recipe",
    txt_description: "A sample recipe for trying the editor.",
    txt_chef: "Test Kitchen",
    txt_servings: "4-6",
    jsb_ingredients: ["1 cup flour"],
    jsb_directions: ["Mix and cook."],
    jsb_notes: ["Changes are kept in memory only."],
    txt_photo_path: null,
    uid_created_by: "interactive-admin",
    tmz_created_at: "2026-01-02T12:00:00Z",
    uid_updated_by: "interactive-admin",
    tmz_updated_at: "2026-01-02T12:00:00Z",
    bool_active: true,
};
const adventureFixture = {
    uid_primary_key: "interactive-adventure",
    txt_title: "Interactive Test Adventure",
    txt_location: "Test Valley",
    txt_summary: "A sample adventure for trying the editor.",
    txt_content: "Changes are kept in memory only.",
    dte_start_date: "2026-01-02",
    dte_end_date: "2026-01-03",
    txt_photo_path: null,
    uid_created_by: "interactive-admin",
    uid_updated_by: "interactive-admin",
    tmz_created_at: "2026-01-02T12:00:00Z",
    tmz_updated_at: "2026-01-02T12:00:00Z",
    bool_active: true,
};

const supabaseSdkMock = `
export function createClient() {
    const state = window.__signedInEditingState;
    const authListeners = [];
    function persistState() {
        window.sessionStorage.setItem("signed-in-editing-state", JSON.stringify(state));
    }

    return {
        auth: {
            onAuthStateChange(callback) {
                authListeners.push(callback);
                queueMicrotask(() => callback("INITIAL_SESSION", state.session));
                return { data: { subscription: { unsubscribe() {} } } };
            },
            async getSession() {
                return { data: { session: state.session }, error: null };
            },
            async signOut() {
                state.session = null;
                persistState();
                authListeners.forEach((listener) => listener("SIGNED_OUT", null));
                return { error: null };
            },
            async signInWithOtp() {
                return { error: null };
            },
        },
        async rpc() {
            return { data: true, error: null };
        },
        from(table) {
            const rows = table === "tbl_adventure_posts" ? state.adventures : state.recipes;
            let operation = "select";
            let values;
            let recordId;
            const query = {
                select() { return query; },
                eq(_column, value) {
                    if (operation === "update") {
                        recordId = value;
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
                single() { return query; },
                then(resolve, reject) {
                    if (operation === "select") {
                        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
                    }

                    let savedRecord;
                    const timestamp = new Date().toISOString();
                    if (operation === "update") {
                        const index = rows.findIndex((record) => record.uid_primary_key === recordId);
                        if (index < 0) {
                            return Promise.resolve({
                                data: null,
                                error: new Error("Entry not found."),
                            }).then(resolve, reject);
                        }
                        savedRecord = {
                            ...rows[index],
                            ...values,
                            uid_updated_by: state.session.user.id,
                            tmz_updated_at: timestamp,
                        };
                        rows[index] = savedRecord;
                    } else {
                        savedRecord = {
                            ...values,
                            uid_primary_key: \`interactive-new-\${rows.length + 1}\`,
                            tmz_created_at: timestamp,
                            tmz_updated_at: timestamp,
                        };
                        rows.push(savedRecord);
                    }
                    persistState();

                    return Promise.resolve({
                        data: { uid_primary_key: savedRecord.uid_primary_key },
                        error: null,
                    }).then(resolve, reject);
                },
            };
            return query;
        },
        storage: {
            from() {
                return {
                    getPublicUrl(path) { return { data: { publicUrl: path } }; },
                    async upload() { return { error: null }; },
                };
            },
        },
    };
}
`;

test("signed-in admin editing (manual when opted in)", async ({ page }) => {
    const pauseForManualTesting = process.env.RUN_SIGNED_IN_EDITING === "1";
    if (pauseForManualTesting) {
        test.setTimeout(0);
    }

    await page.addInitScript(({ recipe, adventure }) => {
        const savedState = window.sessionStorage.getItem("signed-in-editing-state");
        if (savedState) {
            window.__signedInEditingState = JSON.parse(savedState);
        } else {
            const admin = { id: "interactive-admin", email: "admin@example.com" };
            window.__signedInEditingState = {
                session: { user: admin },
                recipes: [recipe],
                adventures: [adventure],
            };
            window.sessionStorage.setItem(
                "signed-in-editing-state",
                JSON.stringify(window.__signedInEditingState),
            );
        }
    }, { recipe: recipeFixture, adventure: adventureFixture });
    await page.route("https://**/*", (route) => route.abort());
    await page.route(supabaseSdkUrl, (route) => route.fulfill({
        status: 200,
        contentType: "application/javascript",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: supabaseSdkMock,
    }));
    await routeQuillAssets(page);

    await page.goto("/about.html");
    if (pauseForManualTesting) {
        await page.waitForEvent("close");
    }
    //await expect(page.locator("#adventure-edit-button")).toBeVisible();
    //await expect(page.getByRole("heading", { name: adventureFixture.txt_title })).toBeVisible();

    //await page.goto("/recipes.html");
    //await expect(page.getByRole("button", { name: "Add New Recipe" })).toBeVisible();
    //await expect(page.getByRole("button", { name: `Edit ${recipeFixture.txt_title}` })).toBeVisible();

    //if (pauseForManualTesting) {
    //    await page.goto("/adventure-log.html");
    //    await page.pause();
    //}
});
