import { expect, test } from "@playwright/test";
import { routeQuillAssets } from "./quill-assets.js";

const viewports = [
    { name: "desktop", width: 1280, height: 900 },
    { name: "mobile", width: 390, height: 844 },
];

for (const viewport of viewports) {
    test(`recipe editor fields do not overlap on ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.route("https://**/*", (route) => route.abort());
        await routeQuillAssets(page);
        await page.goto("/recipes.html");

        const editor = page.locator("#recipe-editor");
        await expect(editor).toBeHidden();
        await expect(page.locator("#recipe-edit-prompt")).toBeVisible();
        await editor.evaluate((element) => {
            element.showModal();
        });
        await expect(editor).toBeVisible();

        const fields = await page.locator(".recipe-form-grid > label, .recipe-form-grid > fieldset").evaluateAll((fields) => {
            return fields.map((field) => {
                const isFieldset = field instanceof HTMLFieldSetElement;
                const control = isFieldset ? field : field.querySelector("input, textarea");
                const fieldBounds = field.getBoundingClientRect();
                const controlBounds = control.getBoundingClientRect();

                return {
                    label: isFieldset ? field.querySelector("legend").textContent : field.textContent.trim(),
                    left: controlBounds.left,
                    right: controlBounds.right,
                    top: controlBounds.top,
                    bottom: controlBounds.bottom,
                    labelLeft: fieldBounds.left,
                    labelRight: fieldBounds.right,
                };
            });
        });

        expect(fields).toHaveLength(8);
        for (const field of fields) {
            expect(field.left, `${field.label} extends beyond its column on the left`).toBeGreaterThanOrEqual(field.labelLeft - 1);
            expect(field.right, `${field.label} extends beyond its column on the right`).toBeLessThanOrEqual(field.labelRight + 1);
        }

        for (let firstIndex = 0; firstIndex < fields.length; firstIndex += 1) {
            for (let secondIndex = firstIndex + 1; secondIndex < fields.length; secondIndex += 1) {
                const first = fields[firstIndex];
                const second = fields[secondIndex];
                const overlapsHorizontally = first.left < second.right && first.right > second.left;
                const overlapsVertically = first.top < second.bottom && first.bottom > second.top;

                expect(
                    overlapsHorizontally && overlapsVertically,
                    `${first.label} overlaps ${second.label} on ${viewport.name}`,
                ).toBe(false);
            }
        }
    });
}

test("ingredient and direction fieldsets size to their own content", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.route("https://**/*", (route) => route.abort());
    await routeQuillAssets(page);
    await page.goto("/recipes.html");

    const editor = page.locator("#recipe-editor");
    await editor.evaluate((element) => element.showModal());
    await page.locator("#recipe-ingredients-editor").evaluate((container) => {
        for (let index = 0; index < 4; index += 1) {
            const paragraph = document.createElement("p");
            paragraph.textContent = `Ingredient paragraph ${index + 1}`;
            container.append(paragraph);
        }
    });
    await page.locator("#recipe-directions-editor").evaluate((container) => {
        const paragraph = document.createElement("p");
        paragraph.textContent = "One direction paragraph.";
        container.append(paragraph);
    });

    const fieldsetHeights = await page.locator(".recipe-rich-fieldset").evaluateAll((fieldsets) => {
        return fieldsets.map((fieldset) => fieldset.getBoundingClientRect().height);
    });

    expect(fieldsetHeights[0]).toBeGreaterThan(fieldsetHeights[1]);
});
