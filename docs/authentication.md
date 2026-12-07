# Operator sign-in

Deploy this release to a Render **Web Service**. A Private Service is reachable only inside Render and has no public dashboard URL. The launcher now uses Render's documented `RENDER_EXTERNAL_URL` if `APP_ORIGIN` is missing or still ends in `.invalid`. For a custom domain, explicitly set `APP_ORIGIN` to that HTTPS origin without a trailing slash. `https://rankfactory.invalid` is a placeholder, not an address you can use. A Private Service has no assigned public URL and cannot supply this fallback. Keep the persistent disk mounted at `/app/data`.

This update uses the existing `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` environment variables. No new API secrets or browser environment variables are needed. Sign in with email and password; manual token entry is removed. An old manual `rf-token` session must sign in again after deployment.

## Create the operator

1. Open your dedicated Supabase project.
2. Under Authentication → Users, choose Add user → Create new user.
3. Enter your own email and set a strong password directly in Supabase. Do not put the password in chat, scripts or Git.
4. Provision the user's organization membership through an administrator session. The application will not grant access merely because a user exists.

Use the SQL below only through the Supabase SQL editor or another administrative database connection. Replace `YOUR_OPERATOR_EMAIL` with the account you created. It creates one organization when the user has no membership, and does nothing if that user already has membership. It refuses to create access for an absent or unconfirmed user.

```sql
do $$
declare operator_id uuid; org_id uuid;
begin
  select id into operator_id from auth.users
  where lower(email)=lower('YOUR_OPERATOR_EMAIL') and email_confirmed_at is not null;
  if operator_id is null then
    raise exception 'Create and confirm the operator account first';
  end if;
  if not exists(select 1 from public.memberships where user_id=operator_id) then
    insert into public.organizations(name) values('RankFactory') returning id into org_id;
    insert into public.memberships(organization_id,user_id) values(org_id,operator_id);
  end if;
end $$;
```

Public application registration is not exposed. Disable public signups in Supabase Auth settings if no other app needs them. Password resets remain an administrator action in this release; RankFactory does not send recovery emails.

## Verify after deployment

- Open the actual dashboard URL in a private browser window. It should show Sign in, not a token field.
- Sign in with the operator email/password; reload and confirm the session persists.
- Open a preview or export and confirm authorization still applies.
- Sign out and confirm the workspace is no longer accessible. Failed membership checks must not leave a signed-in browser cookie behind.

Session cookies are HttpOnly and Secure in production. Tokens are absent from JSON responses, localStorage and client JavaScript. Every protected route verifies the Supabase user and checks membership. Refresh cookies are forwarded on both successful and failed responses. A server-only setup owns refresh-token rotation; do not add a competing browser Supabase auth client without redesigning this flow.

Local verification commands: `pnpm test` and `pnpm test:auth`. The latter starts a local Supabase test double, uses port 3002 and stores disposable data under `data/auth-browser`. Stop the regular dev server before browser verification because Next uses a shared development build directory. Real operator credentials are never used in tests.
