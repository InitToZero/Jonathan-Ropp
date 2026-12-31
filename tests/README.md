
## Run browser tests

From the repository root, the Playwright tests start a local HTTP server so browser modules load as they do on the hosted site. They cover shared navigation and sign-in, recipe and authorized adventure editing access, the 12-hour idle sign-out and redirect, recipe form layout, footer layout, and the adventure log's public view and post-save flow using a mocked Supabase client.

```powershell
Set-Location .\tests
npm install
npx playwright install chromium
npm test
```

The recipe, game-rules, and adventure-log pages load a pinned Quill version from its CDN. Browser tests serve the same pinned Quill package locally so they do not depend on external network access.

## Manually try signed-in editing

This opt-in test opens the About page as a mocked admin, with a sample adventure and recipe. The mock grants adventure-admin access; changes persist across page navigation in the test tab but are not sent to Supabase. You can navigate to the adventure log or recipes page to try editing. Run it from the `tests` directory in PowerShell:

```powershell
cd c:\jonathan-ropp\tests
$env:RUN_SIGNED_IN_EDITING = "1"
npx playwright test signed-in-editing.spec.js
```

The browser opens visibly on the About page as a mocked admin with sample adventure and recipe data. You can navigate to the adventure log or recipes and try the editors; changes are kept in the test tab and are not sent to Supabase. Close the browser when finished. There is no Playwright Inspector pause or Resume step. Without the environment variable, the test runs headlessly and exits after opening the About page.