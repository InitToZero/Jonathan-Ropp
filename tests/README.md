
## Run browser tests

From the repository root, the Playwright tests start a local HTTP server so browser modules load as they do on the hosted site. They cover recipe form layout, footer layout, and the adventure log's public view, author gating, and post-save flow using a mocked Supabase client.

```powershell
Set-Location .\tests
npm install
npx playwright install chromium
npm test
```