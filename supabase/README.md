# Supabase database

Database structure and access-control changes belong in `supabase/migrations/` as ordered SQL migration files. Do not keep a second hand-maintained schema definition separate from the migrations.

## Capture the existing project schema

The Supabase project already contains the recipe table, so pull its current schema instead of writing a `CREATE TABLE` migration that would try to create it again.

From the repository root, with the Supabase CLI installed:

```powershell
supabase init
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db pull
```

Find the project reference in the Supabase dashboard URL or Project Settings. The CLI may ask for the database password. `db pull` reads the linked remote schema and creates a timestamped migration under `supabase/migrations/`; inspect and commit that generated file.

Before relying on the migration, confirm it includes the `tbl_recipes` table, its constraints and defaults, RLS policies and grants, triggers, and any Storage policies you configured. Keep passwords, access tokens, and service-role/secret keys out of this repository.

## Future schema changes

Create a new migration for each database change, review the SQL, test it against a local Supabase database when possible, and only then push it to the linked project:

```powershell
supabase migration new describe_the_change
supabase start
supabase db reset
supabase db push
```

`supabase db reset` rebuilds the local development database from migrations. `supabase db push` applies pending migrations to the linked remote project, so inspect the migration list and SQL before running it.

## Dev tools password gate

The site sends the password over HTTPS to the `dev-tools-auth` Edge Function. The function checks it server-side against the `DEV_TOOLS_PASSWORD` secret; the password is not included in the site bundle or logged. Configure the secret in the Supabase Dashboard's Edge Function secrets with a randomly generated password of at least 32 characters. For example, PowerShell can generate 32 random bytes as a base64url value:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
$rng.Dispose()
```

Paste the generated value directly into the Supabase secret settings; do not put it in source control or a command saved in shell history. The function also restricts browser origins, but CORS is not authentication and does not stop non-browser requests. This initial gate does not implement per-IP rate limiting; the random high-entropy password makes guessing impractical, but add reliable throttling before exposing it to broader use.

Deploy the function from the repository root after setting the secret:

```powershell
supabase functions deploy dev-tools-auth
```

The browser stores only a 15-minute expiry marker in `sessionStorage` for the current tab and exposes `window.devToolsEnabled` while it is valid. This flag only controls front-end behavior and can be changed through browser developer tools; it does not protect data or server operations. Any future protected functionality must independently authenticate and authorize each server-side request.
