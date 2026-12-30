import { fileURLToPath } from "node:url";

const quillDistUrl = new URL("./node_modules/quill/dist/", import.meta.url);

export async function routeQuillAssets(page) {
    await page.route("https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/quill.js", (route) => {
        return route.fulfill({
            path: fileURLToPath(new URL("quill.js", quillDistUrl)),
        });
    });
    await page.route("https://cdn.jsdelivr.net/npm/quill@2.0.2/dist/quill.snow.css", (route) => {
        return route.fulfill({
            path: fileURLToPath(new URL("quill.snow.css", quillDistUrl)),
        });
    });
}
