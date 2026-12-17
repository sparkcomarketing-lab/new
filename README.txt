BrainyBitz v0.8 | Windows Desktop
================================

This is the Windows desktop source bundle, not a signed installer or a
Vercel deployment. The right side is a real, clickable Chromium browser
inside the app (Electron WebContentsView); it is not an iframe, screenshot
preview or video. No separate Chrome window or Python install is needed.

Open it
-------
1. Install Node.js LTS for Windows (22.12 or later) from https://nodejs.org/.
2. Extract the ZIP. Double-click Start BrainyBitz.cmd. On first use it
   installs the pinned Electron packages and downloads the desktop browser,
   so keep the command window open and connected to the internet.
3. Use + by the chat field to pick Facebook 1–5. Sign in directly on
   facebook.com in the right pane and click Save login. Repeat for other
   slots. Finish Facebook security prompts yourself. The app does not collect
   Facebook passwords. It uses a separate persistent browser partition for
   each slot and stores a local hash to confirm the selected login.
   Existing Chrome logins and pre-v0.8 profiles are not imported.

Try it
------
- Use Find groups and enter a phrase such as "Find book groups in Islamabad".
  The agent tries the visible Facebook search field first and uses Facebook's
  Groups results. Watch the real browser on the right. Use Take over to stop
  the agent and focus the browser for manual control.
- Select candidate groups in chat. Review & join is separate from posting.
  The tool does not answer membership questions or publish without the
  exact action review. Use English Facebook UI for the automation labels.
- For draft generation, click the gear, enter your own Gemini key and an
  available model, and click Test connection. The key stays in this app
  session, not in the settings file. Only draft prompts go to Google.
- Choose Draft posts, enter your business brief, then review and optionally
  edit each draft before Review & publish. This version publishes text only.
- If Facebook does not clearly confirm an action, check it yourself before
  trying anything again. Live group workflows are not verified against a real
  account. Only use accounts you control and groups that allow the content.

Validation: npm test covers the input guards, window layout and mocked IPC
flows. The source bundle does not change GitHub, Vercel, or Facebook accounts
until you run it and sign in yourself.
