import { expect, test } from "@playwright/test";
import { routeQuillAssets } from "./quill-assets.js";

const supabaseSdkUrl = "https://esm.sh/@supabase/supabase-js@2";
const supabaseSdkMock = `
export function createClient() {
    const state = window.__siteSignInTestState;
    const authListeners = state.authListeners;
    return {
        auth: {
            onAuthStateChange(callback) {
                state.authStateListener = callback;
                authListeners.push(callback);
                queueMicrotask(() => {
                    state.initialAuthStateReady = true;
                    callback("INITIAL_SESSION", state.session);
                });
                return { data: { subscription: { unsubscribe() {} } } };
            },
            async getSession() {
                return { data: { session: state.session }, error: null };
            },
            async signInWithOtp(request) {
                state.requests.push(request);
                return { error: null };
            },
            async signOut() {
                state.signOutCount += 1;
                state.session = null;
                authListeners.forEach((listener) => listener("SIGNED_OUT", null));
                window.sessionStorage.setItem("site-auth-test-sign-outs", String(state.signOutCount));
                return { error: null };
            }
        },
        async rpc() {
            return { data: state.isAdventureAuthor, error: null };
        },
        from(table) {
            const rows = table === "tbl_adventure_posts" ? state.posts : state.recipes;
            let operation = "select";
            let values;
            let recordId;
            const query = {
                select() { return query; },
                eq(_column, value) {
                    recordId = value;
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
                    const saved = operation === "update"
                        ? {
                            ...rows.find((row) => row.uid_primary_key === recordId),
                            ...values,
                            tmz_updated_at: new Date().toISOString(),
                        }
                        : { ...values, uid_primary_key: "recipe-new" };
                    if (operation === "update") {
                        const index = rows.findIndex((row) => row.uid_primary_key === recordId);
                        rows[index] = saved;
                    } else {
                        rows.push(saved);
                    }
                    return Promise.resolve({
                        data: { uid_primary_key: saved.uid_primary_key },
                        error: null,
                    }).then(resolve, reject);
                },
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

test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
        window.__siteSignInTestState = {
            requests: [],
            authListeners: [],
            session: null,
            isAdventureAuthor: false,
            recipes: [],
            posts: [],
            signOutCount: 0,
            authStateListener: null,
            initialAuthStateReady: false,
        };
    });
    await page.route("https://**/*", (route) => route.abort());
    await page.route(supabaseSdkUrl, (route) => route.fulfill({
        status: 200,
        contentType: "application/javascript",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: supabaseSdkMock,
    }));
    await routeQuillAssets(page);
});

async function signInThroughSharedModal(page, path, email, isAdventureAuthor = false) {
    await page.goto(path);
    await expect(page.locator(".recipe-access, .adventure-access")).toHaveCount(0);
    await expect(page.locator("#recipe-edit-prompt, #adventure-edit-prompt").first()).toBeVisible();
    await page.waitForFunction(() => window.__siteSignInTestState.authListeners.length >= 2);

    await page.getByRole("link", { name: "Sign in" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Sign in" });
    await dialog.getByLabel("Authorized Email Address").fill(email);
    await dialog.getByRole("button", { name: "Email me a sign-in link" }).click();
    await expect(dialog.getByRole("status")).toHaveText(
        "If email is authorized, a sign-in link is on its way. The email will be from 'Supabase Auth'."
    );
    await dialog.getByRole("button", { name: "Close sign-in dialog" }).click();

    const request = await page.evaluate(({ isAuthor }) => {
        const state = window.__siteSignInTestState;
        state.isAdventureAuthor = isAuthor;
        state.session = { user: { id: "authorized-user", email: state.requests[0].email } };
        state.authListeners.forEach((listener) => listener("SIGNED_IN", state.session));
        return state.requests[0];
    }, { isAuthor: isAdventureAuthor });
    expect(request.email).toBe(email);
    expect(request.options.shouldCreateUser).toBe(false);
}

test("navigation opens the authorized one-time sign-in modal", async ({ page }) => {
    await page.goto("/about.html");
    await page.getByRole("link", { name: "Sign in" }).first().click();

    const dialog = page.getByRole("dialog", { name: "Sign in" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS("resize", "both");
    const initialBounds = await dialog.boundingBox();
    const dragHandle = await dialog.locator(".site-sign-in-dialog-header").boundingBox();
    await page.mouse.move(dragHandle.x + 16, dragHandle.y + dragHandle.height / 2);
    await page.mouse.down();
    await page.mouse.move(dragHandle.x + 56, dragHandle.y + dragHandle.height / 2 + 30, { steps: 4 });
    await page.mouse.up();
    const movedBounds = await dialog.boundingBox();
    expect(movedBounds.x).toBeGreaterThan(initialBounds.x + 20);
    expect(movedBounds.y).toBeGreaterThan(initialBounds.y + 20);

    await expect(dialog.locator("#site-sign-in-description")).toContainText("temporary sign-in link");
    await dialog.getByLabel("Authorized Email Address").fill("  editor@example.com  ");
    await dialog.getByRole("button", { name: "Email me a sign-in link" }).click();

    await expect(dialog.getByRole("status")).toHaveText(
        "If email is authorized, a sign-in link is on its way. The email will be from 'Supabase Auth'."
    );
    const requests = await page.evaluate(() => window.__siteSignInTestState.requests);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
        email: "editor@example.com",
        options: {
            shouldCreateUser: false,
            emailRedirectTo: "http://127.0.0.1:4173/about.html",
        },
    });
});

test("the shared account link offers sign out while signed in", async ({ page }) => {
    await page.addInitScript(() => {
        window.__siteSignInTestState.session = {
            user: { id: "authorized-user", email: "editor@example.com" },
        };
    });
    await page.goto("/about.html");
    const accountLink = page.locator(".main-navigation .site-sign-in-link");
    const accountLabel = page.locator(".site-account-user");
    const footer = page.locator(".site-footer");

    await expect(accountLink).toHaveText("Sign out");
    await expect(accountLabel).toHaveText("Signed in as: editor@example.com");
    await expect(accountLabel).toBeVisible();
    await expect(footer.getByRole("heading")).toHaveCount(3);
    await expect(footer.getByRole("link", { name: "Sign in" })).toHaveCount(0);

    await accountLink.click();
    const signOutDialog = page.getByRole("dialog", { name: "Sign out?" });
    await expect(signOutDialog).toBeVisible();
    await expect(signOutDialog).toContainText("If you sign out, you will need to get another one-time sign-in link to access editing abilities.");
    await signOutDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(signOutDialog).toBeHidden();
    await expect(accountLink).toHaveText("Sign out");
    expect(await page.evaluate(() => window.__siteSignInTestState.signOutCount)).toBe(0);

    await accountLink.click();
    await page.getByRole("dialog", { name: "Sign out?" })
        .getByRole("button", { name: "Sign out" }).click();
    await expect(accountLink).toHaveText("Sign in");
    await expect(accountLabel).toBeHidden();
    expect(await page.evaluate(() => window.__siteSignInTestState.signOutCount)).toBe(1);
});

test("the shared sign-in grants recipe editing access", async ({ page }) => {
    await signInThroughSharedModal(page, "/recipes.html", "recipe-editor@example.com");

    await expect(page.locator("#new-recipe-button")).toBeVisible();
    await expect(page.locator(".site-account-user")).toHaveText("Signed in as: recipe-editor@example.com");
    await expect(page.locator(".recipe-user")).toHaveCount(0);
    await page.getByRole("button", { name: "Add New Recipe" }).click();
    await expect(page.locator("#recipe-editor")).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await page.getByLabel("Recipe name").fill("Test recipe");
    await page.getByLabel("Recipe Description").fill("A recipe for access testing.");
    const servingsInput = page.getByLabel("Servings");
    await expect(servingsInput).toHaveAttribute("maxlength", "30");
    await servingsInput.fill("4-6");
    await page.locator("#recipe-ingredients-editor .ql-editor").fill("1 cup flour");
    await page.locator("#recipe-directions-editor .ql-editor").fill("Mix and bake.");
    await page.getByRole("button", { name: "Save recipe" }).click();
    await expect(page.locator("#recipe-status")).toHaveText("Recipe saved.");
    await expect(page.locator("#recipe-editor")).toBeHidden();
    await expect(page.locator(".recipe-meta-item").nth(0).locator("dt")).toHaveText("Servings:");
    await expect(page.locator(".recipe-meta-item").nth(0).locator("dd")).toHaveText("4-6");
    await expect(page.locator(".recipe-meta-item").nth(1).locator("dt")).toHaveText("Chef:");
});

test("recipe servings can be left blank", async ({ page }) => {
    await signInThroughSharedModal(page, "/recipes.html", "recipe-editor@example.com");
    await page.getByRole("button", { name: "Add New Recipe" }).click();
    await page.getByLabel("Recipe Name").fill("Recipe without a serving count");
    await page.getByLabel("Recipe Description").fill("A recipe without a serving count.");
    await page.locator("#recipe-ingredients-editor .ql-editor").fill("1 cup flour");
    await page.locator("#recipe-directions-editor .ql-editor").fill("Mix and bake.");
    await page.getByLabel("Notes").fill("Bake until golden.");
    await page.getByRole("button", { name: "Save Recipe" }).click();

    await expect(page.locator("#recipe-status")).toHaveText("Recipe saved.");
    await expect(page.locator(".recipe-meta dt", { hasText: "Servings:" })).toHaveCount(0);
    await expect(page.locator(".recipe-meta-item").first().locator("dt")).toHaveText("Chef:");
    const directions = page.locator(".recipe-section").nth(1).locator(".ql-editor");
    await expect(directions.getByRole("heading", { name: "Notes:" })).toBeVisible();
    await expect(directions.locator("li").last()).toHaveText("Bake until golden.");
});

test("recipe ingredient and direction editors reject empty content", async ({ page }) => {
    await signInThroughSharedModal(page, "/recipes.html", "recipe-editor@example.com");
    await page.getByRole("button", { name: "Add New Recipe" }).click();
    await page.getByLabel("Recipe Name").fill("Recipe without rich text");
    await page.getByLabel("Recipe Description").fill("A recipe that needs ingredients and directions.");

    await page.getByRole("button", { name: "Save Recipe" }).click();
    await expect(page.locator("#form-status")).toHaveText("Add at least one ingredient before saving.");

    await page.locator("#recipe-ingredients-editor .ql-editor").fill("1 cup flour");
    await page.getByRole("button", { name: "Save Recipe" }).click();
    await expect(page.locator("#form-status")).toHaveText("Add at least one direction before saving.");
});

test("recipe ingredient and direction formatting round-trips as Quill Delta", async ({ page }) => {
    await signInThroughSharedModal(page, "/recipes.html", "recipe-editor@example.com");
    await page.getByRole("button", { name: "Add New Recipe" }).click();
    await page.getByLabel("Recipe Name").fill("Layered casserole");
    await page.getByLabel("Recipe Description").fill("A dish with separately formatted ingredients and directions.");

    const ingredients = page.locator("#recipe-ingredients-editor .ql-editor");
    await ingredients.fill("2 cups rice\n1 cup broth");
    await ingredients.press("Control+A");
    await page.locator("#recipe-ingredients-fieldset .ql-toolbar .ql-bold").click();
    await page.locator('#recipe-ingredients-fieldset .ql-toolbar .ql-list[value="bullet"]').click();

    const directions = page.locator("#recipe-directions-editor .ql-editor");
    await directions.fill("Cook the rice.\nSprinkle breadcrumbs on top.");
    await directions.press("Control+A");
    await page.locator('#recipe-directions-fieldset .ql-toolbar .ql-list[value="ordered"]').click();
    await page.getByRole("button", { name: "Save Recipe" }).click();

    await expect(page.locator("#recipe-status")).toHaveText("Recipe saved.");
    const savedRecipe = await page.evaluate(() => window.__siteSignInTestState.recipes[0]);
    expect(savedRecipe.jsb_ingredients.ops.some((op) => op.attributes?.bold)).toBe(true);
    expect(savedRecipe.jsb_ingredients.ops.some((op) => op.attributes?.list === "bullet")).toBe(true);
    expect(savedRecipe.jsb_directions.ops.some((op) => op.attributes?.list === "ordered")).toBe(true);
    await expect(page.locator(".recipe-section").nth(0).locator(".ql-editor li")).toHaveCount(2);
    await expect(page.locator(".recipe-section").nth(1).locator(".ql-editor li")).toHaveCount(2);
    await expect(page.getByText("1 cup broth")).toBeVisible();
    await expect(page.getByText("Sprinkle breadcrumbs on top.")).toBeVisible();

    await page.getByRole("button", { name: "Edit Layered casserole" }).click();
    await expect(page.locator("#recipe-ingredients-editor .ql-editor")).toContainText("2 cups rice");
    await expect(page.locator("#recipe-directions-editor .ql-editor")).toContainText("Cook the rice.");
});

test("editing a recipe opens its populated form and cancel discards changes", async ({ page }) => {
    await page.addInitScript(() => {
        window.__siteSignInTestState.recipes = [{
            uid_primary_key: "recipe-1",
            txt_title: "Family Pancakes",
            txt_description: "A weekend favorite.",
            txt_chef: "Grandma",
            txt_servings: "6-8 servings",
            jsb_ingredients: ["1 cup flour"],
            jsb_directions: ["Mix and cook."],
            jsb_notes: [],
            txt_photo_path: null,
            tmz_updated_at: "2026-01-02T12:00:00Z",
        }];
    });
    await signInThroughSharedModal(page, "/recipes.html", "recipe-editor@example.com");
    const editButton = page.getByRole("button", { name: "Edit Family Pancakes" });
    const directions = page.locator(".recipe-section").nth(1).locator(".ql-editor");

    await expect(editButton).toBeVisible();
    await expect(directions.getByRole("heading", { name: "Notes:" })).toHaveCount(0);
    await expect(page.locator(".recipe-section").nth(0).locator(".ql-editor")).toContainText("1 cup flour");
    await expect(page.locator(".recipe-section").nth(1).locator(".ql-editor")).toContainText("Mix and cook.");
    await editButton.click();
    await expect(page.locator("#recipe-editor")).toBeVisible();
    await expect(page.getByLabel("Recipe name")).toHaveValue("Family Pancakes");
    await expect(page.getByLabel("Servings")).toHaveValue("6-8 servings");
    await expect(page.locator("#recipe-ingredients-editor .ql-editor")).toContainText("1 cup flour");
    await expect(page.locator("#recipe-directions-editor .ql-editor")).toContainText("Mix and cook.");
    await page.getByLabel("Recipe name").fill("Unsaved recipe change");
    await page.getByLabel("Servings").fill("7-9 servings");
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(page.locator("#recipe-editor")).toBeHidden();
    await editButton.click();
    await expect(page.getByLabel("Recipe name")).toHaveValue("Family Pancakes");
    await expect(page.getByLabel("Servings")).toHaveValue("6-8 servings");
    await page.getByLabel("Recipe name").fill("Family Pancakes Updated");
    await page.getByLabel("Servings").fill("8 servings");
    await page.getByRole("button", { name: "Save recipe" }).click();

    await expect(page.locator("#recipe-editor")).toBeHidden();
    await expect(page.getByRole("heading", { name: "Family Pancakes Updated" })).toBeVisible();
    await expect(page.locator(".recipe-meta-item").nth(0).locator("dt")).toHaveText("Servings:");
    await expect(page.locator(".recipe-meta-item").nth(0).locator("dd")).toHaveText("8 servings");
    await expect(page.locator(".recipe-meta-item").nth(1).locator("dt")).toHaveText("Chef:");
});

test("the shared sign-in grants adventure editing access to the authorized author", async ({ page }) => {
    await signInThroughSharedModal(page, "/adventure-log.html", "adventure-author@example.com", true);

    await expect(page.locator("#adventure-edit-button")).toBeVisible();
    await expect(page.locator(".site-account-user")).toHaveText("Signed in as: adventure-author@example.com");
    await expect(page.locator(".adventure-user")).toHaveCount(0);
    await page.getByRole("button", { name: "Edit" }).click();
    await expect(page.locator("#adventure-editor")).toBeVisible();
});

test("footer omits account links and header account action aligns responsively", async ({ page }) => {
    await page.goto("/about.html");
    const header = page.locator(".main-navigation");
    const signInLink = header.getByRole("link", { name: "Sign in" });
    const footer = page.locator(".site-footer");
    await expect(footer.getByRole("heading")).toHaveCount(3);
    await expect(footer.getByRole("link", { name: "Sign in" })).toHaveCount(0);
    const { headerRight, linkRight } = await header.evaluate((element) => ({
        headerRight: element.getBoundingClientRect().right,
        linkRight: element.querySelector(".site-sign-in-link").getBoundingClientRect().right,
    }));
    expect(headerRight - linkRight).toBeCloseTo(16, 0);

    await signInLink.click();
    await expect(page.getByRole("dialog", { name: "Sign in" })).toBeVisible();
    await expect(signInLink).toBeVisible();

    await page.getByRole("button", { name: "Close sign-in dialog" }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    const mobilePositions = await header.evaluate((element) => {
        const nav = element.querySelector("nav").getBoundingClientRect();
        const link = element.querySelector(".site-sign-in-link").getBoundingClientRect();
        const bounds = element.getBoundingClientRect();
        return {
            headerCenter: (bounds.left + bounds.right) / 2,
            navBottom: nav.bottom,
            linkCenter: (link.left + link.right) / 2,
            linkTop: link.top,
        };
    });
    expect(mobilePositions.linkCenter).toBeCloseTo(mobilePositions.headerCenter, 0);
    expect(mobilePositions.linkTop).toBeGreaterThanOrEqual(mobilePositions.navBottom);
});

test("activity resets the 12-hour countdown and idle sign-out redirects to About", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-02T12:00:00Z") });
    await page.goto("/professional.html");
    await page.waitForFunction(() => window.__siteSignInTestState.initialAuthStateReady);

    await page.evaluate(() => {
        const session = { user: { id: "authorized-user", email: "editor@example.com" } };
        window.__siteSignInTestState.authListeners.forEach((listener) => {
            listener("SIGNED_IN", session);
        });
    });
    await page.clock.runFor(1);
    await page.clock.runFor(11 * 60 * 60 * 1000 + 59 * 60 * 1000);
    expect(await page.evaluate(() => window.__siteSignInTestState.signOutCount)).toBe(0);
    const previousActivityTimestamp = await page.evaluate(() => {
        return Number(window.localStorage.getItem("site-auth-last-activity:https://rbqmntokyfswlabjthmz.supabase.co"));
    });
    await page.evaluate(() => window.dispatchEvent(new Event("mousemove")));
    const activityTimestamp = await page.evaluate(() => {
        return Number(window.localStorage.getItem("site-auth-last-activity:https://rbqmntokyfswlabjthmz.supabase.co"));
    });
    expect(activityTimestamp).toBeGreaterThan(previousActivityTimestamp);
    expect(await page.evaluate(() => Date.now()) - activityTimestamp).toBeLessThanOrEqual(1000);
    await page.clock.runFor(12 * 60 * 60 * 1000 - 2000);
    expect(await page.evaluate(() => window.__siteSignInTestState.signOutCount)).toBe(0);
    await page.clock.runFor(3000);
    await expect(page).toHaveURL("http://127.0.0.1:4173/about.html");
    expect(await page.evaluate(() => window.sessionStorage.getItem("site-auth-test-sign-outs"))).toBe("1");
});
