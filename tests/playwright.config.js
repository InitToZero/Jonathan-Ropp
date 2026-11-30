import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const serverPath = fileURLToPath(new URL("./static-server.js", import.meta.url));

export default defineConfig({
    testDir: ".",
    reporter: "list",
    use: {
        browserName: "chromium",
        headless: true,
        baseURL: "http://127.0.0.1:4173",
    },
    webServer: {
        command: `"${process.execPath}" "${serverPath}"`,
        url: "http://127.0.0.1:4173/about.html",
        reuseExistingServer: !process.env.CI,
    },
});
