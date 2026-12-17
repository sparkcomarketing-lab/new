# BrainyBitz Web | GitHub + Vercel handoff

This is the **online** version. Once both services are deployed, clients need only one private website link. It does not use the earlier Windows ZIP, Electron, or a browser extension. Nothing has been deployed by this package.

## 1. Push to GitHub

Extract this archive. Put the files and folders **inside** it at the root of a new private repository. Keep `website/` and `backend/` as siblings. Commit the examples (`.env.example`), never your real environment files or API keys.

## 2. Prepare the Vercel project

Import the repo in Vercel. Set **Root Directory: `website`**, choose **Other**, and leave the output directory specified by `vercel.json` (`public`). Don't choose Electron or add a custom build command. Reserve the stable production HTTPS domain; use that exact domain in the environment variables. Keep the existing public project unchanged until this pilot is tested. A temporary configuration message is normal before both services are wired.

## 3. Deploy the browser backend

Deploy the same repo as a long-running Docker/Node service. Set **Root Directory: `backend`**. Mount persistent storage at `/data`, use one instance, and expose the service over HTTPS. This is where browser connections and the workspace database run; the Vercel frontend alone cannot run them.

Set these backend environment variables in its dashboard:

| Name | Value |
| --- | --- |
| `BB_ORIGIN` | Exact Vercel production origin, no trailing slash |
| `BB_DB` | `/data/brainybitz.sqlite` |
| `BB_PROXY_SECRET` | A new random secret, minimum 32 characters |
| `BROWSERBASE_API_KEY` | Browserbase project key, server-side only |
| `BROWSERBASE_PROJECT_ID` | Browserbase project ID, if needed |
| `GEMINI_API_KEY` | Operator’s Gemini key, server-side only |
| `GEMINI_MODEL` | An available model ID, such as `gemini-3.5-flash-lite` |

The container uses `PORT=8080` unless the host provides another port. Generate the relay secret locally with a password manager or `openssl rand -hex 32`. Do not share it with clients.

## 4. Finish Vercel variables

Set the following **server-side** variables in Vercel Production and redeploy:

- `BB_FRONTEND_ORIGIN` → the same exact Vercel origin as backend `BB_ORIGIN`.
- `BB_BACKEND_ORIGIN` → the browser backend’s HTTPS origin, with no path.
- `BB_PROXY_SECRET` → the same secret as on the backend.

Do not add `NEXT_PUBLIC_` prefixes. The Vercel API relays only the workspace endpoint; no Browserbase or Gemini keys are exposed to the frontend. The backend rejects requests that lack the shared relay secret when it is configured.

## 5. Create a private test invite and verify

In the running backend service console, run `npm run invite -- "Private Facebook pilot"`. Use the generated one-time Vercel link yourself first. In the chat use **+ → Facebook 1**. Sign in directly in the right-hand Facebook browser; press **Save login**. Start with a search. Check account isolation with a second invite before using a client account. See `backend/README.md` for the full acceptance checklist.

This bundle was checked locally with a simulated browser provider plus relay/authentication tests. **No live deployment, Facebook sign-in, join, or publish has been verified.** Do not present it as client-ready until those tests pass. Confirmation remains required before joining or publishing. Use Browserbase only within your approved plan/usage limit; browser-host plans and availability can change.

References:
- Vercel: https://vercel.com/docs/project-configuration
- Browserbase Live View: https://docs.browserbase.com/platform/browser/observability/session-live-view
