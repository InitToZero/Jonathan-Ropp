
## Run browser tests

From the repository root, the Playwright tests start a local HTTP server so browser modules load as they do on the hosted site. They cover shared navigation and sign-in, recipe and authorized adventure editing access, the 12-hour idle sign-out and redirect, recipe form layout, footer layout, and the adventure log's public view and post-save flow using a mocked Supabase client.

```powershell
Set-Location .\tests
npm install
npx playwright install chromium
npm test
```