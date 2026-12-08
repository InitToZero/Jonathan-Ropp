
## Run browser tests

From the repository root, the Playwright tests start a local HTTP server so browser modules load as they do on the hosted site. They cover shared navigation and sign-in, recipe and authorized adventure editing access, the 12-hour idle sign-out and redirect, recipe form layout, footer layout, and the adventure log's public view and post-save flow using a mocked Supabase client.

```powershell
Set-Location .\tests
npm install
npx playwright install chromium
npm test
```

## Manually try signed-in editing

This opt-in test opens the adventure log as a mocked admin, with a sample adventure and recipe. The mock grants adventure-admin access; changes persist across page navigation in the test tab but are not sent to Supabase. You can try editing the adventure, then use the site footer to open the recipes page and try recipe editing. Run it from the `tests` directory in PowerShell:

```powershell
$env:RUN_SIGNED_IN_EDITING = "1"
npx playwright test signed-in-editing.spec.js --debug
```

The browser and Playwright Inspector pause on the sample adventure page so you can use the author tools. Resume the test in the Inspector when finished; the browser closes when the test ends. Without the environment variable, the same test runs as a quick check that the mocked admin can open both editors but does not pause.