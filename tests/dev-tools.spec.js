import { expect, test } from "@playwright/test";

const authFunctionUrl = "https://rbqmntokyfswlabjthmz.supabase.co/functions/v1/dev-tools-auth";
const corsHeaders = {
    "Access-Control-Allow-Origin": "http://127.0.0.1:4173",
    "Access-Control-Allow-Headers": "apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
};

test("valid password enables dev tools for a limited time in this tab", async ({ page }) => {
    await page.route(authFunctionUrl, (route) => route.fulfill({
        status: 204,
        headers: corsHeaders,
    }));
    await page.goto("/about.html");
    await page.getByRole("link", { name: "Dev tools" }).click();
    await page.getByLabel("Password").fill("test-password");
    await page.getByRole("button", { name: "Unlock" }).click();

    await expect.poll(() => page.evaluate(() => window.devToolsEnabled)).toBe(true);
    expect(await page.evaluate(() => {
        return Number(sessionStorage.getItem("siteDevToolsAccessExpiresAt")) > Date.now();
    })).toBe(true);
    await expect(page.getByText("Dev tools enabled for 15 minutes in this tab.")).toBeVisible();
});

test("rejected password does not enable dev tools", async ({ page }) => {
    await page.route(authFunctionUrl, (route) => route.fulfill({
        status: 401,
        headers: corsHeaders,
    }));
    await page.goto("/about.html");
    await page.getByRole("link", { name: "Dev tools" }).click();
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Unlock" }).click();

    await expect(page.getByText("That password was not accepted.")).toBeVisible();
    expect(await page.evaluate(() => window.devToolsEnabled)).toBe(false);
    expect(await page.evaluate(() => sessionStorage.getItem("siteDevToolsAccessExpiresAt"))).toBeNull();
});

test("expired dev tools access is removed when a page loads", async ({ page }) => {
    await page.addInitScript(() => {
        sessionStorage.setItem("siteDevToolsAccessExpiresAt", String(Date.now() - 1));
    });
    await page.goto("/about.html");

    await expect.poll(() => page.evaluate(() => window.devToolsEnabled)).toBe(false);
    expect(await page.evaluate(() => sessionStorage.getItem("siteDevToolsAccessExpiresAt"))).toBeNull();
});
