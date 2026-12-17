# BrainyBitz Web | private Facebook pilot
Operator source package. **A client opens one HTTPS invitation link; they do not install or download anything.** This package has not been deployed or tested with a live Facebook account. Do not give a client the existing static Vercel link as a working pilot.

## Hosting
Use one small persistent Node 24 container behind an HTTPS reverse proxy. Mount a writable persistent disk at /data for SQLite; run one instance only. A Vercel Function or static site alone is not the backend for this package. Keep your existing deployment until staging passes. Build using the Dockerfile or run npm ci and npm start on the Node host. The service listens on PORT, default 8080.

Set BB_ORIGIN to the exact final HTTPS origin, and BB_DB to the storage path. Use the hosting provider's environment secrets for BROWSERBASE_API_KEY, BROWSERBASE_PROJECT_ID (optional if inferred), GEMINI_API_KEY, and GEMINI_MODEL. Never paste keys in chat, GitHub, or client workspaces. Clients do not need Gemini keys. No Electron, Windows, or extension is required. Browserbase charges/limits depend on the operator's plan. Do not turn on paid usage without approval.

## Operator creates one pilot workspace
In the running container, with the same persistent volume and BB_ORIGIN, run:
  npm run invite -- "Private Facebook pilot"
Treat the generated one-time link as private. Only share it with the intended pilot operator. It expires after 24 hours and is consumed once. The workspace persists; to issue a replacement invite for the same workspace run:
  npm run invite -- "Private Facebook pilot" WORKSPACE_ID
The workspace session lasts seven days or until sign-out. This is bearer-invite authentication, not email/SSO, billing, or a production client administrator portal.

## Live acceptance procedure
1. Open the private invite in a normal browser. Confirm no downloads and no client-side provider keys.
2. Use the + picker to open Facebook 1, approve Browserbase use, sign in directly at facebook.com in the interactive right pane and press Save login. Complete verification yourself. Session recording, session logging, and CAPTCHA solving are disabled in the Browserbase session configuration. The user should consent to hosted browser use and local operator review; inspect provider data retention and permission settings before using client credentials. If Facebook does not allow sign-in or asks for verification that cannot be completed, stop; do not bypass it.
3. Search one example, such as book groups in Islamabad. Observe Facebook in the embedded cloud browser. Verify that the group URLs and account match. Select one group with permission to post, draft with Gemini, then use separate written review for join and publish. Real Facebook confirmation text must match; otherwise check manually and do not retry an uncertain action.
4. Test a second private workspace: it must not show the first workspace’s browser or saved account. Confirm sign-out and Disconnect remove access and that the separate provider context is deleted. Confirm stopping an operation prevents subsequent actions.
5. Reopen a completed browser session and verify persistence on the selected provider plan. Browser sessions are capped at ten minutes per open and may end earlier depending on provider quota. Do not promise saved login until this is verified.
6. After the signed-in tests pass, perform security and privacy review before wider rollout. Facebook-only, text posts only. No automatic CAPTCHA solving, joining through membership questions, bulk autopublishing, or official Meta OAuth for personal profiles.

## Technical tests
npm test exercises invite reuse, browser isolation, and approval gates against a simulated provider. Live Browserbase, Facebook, deployment, and cloud-context persistence need an actual staging environment. See official docs:
- https://docs.browserbase.com/platform/browser/observability/session-live-view
- https://docs.browserbase.com/reference/api/create-a-session
- https://www.browserbase.com/pricing
