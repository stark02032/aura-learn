# Security policy

Aura Learn is a local application for one trusted operating system user. Run the latest source on loopback. Keep your browser, Node.js, Chrome and optional media tools up to date. See [Privacy](PRIVACY.md) for data flows and account boundaries.

## Report a security problem

Use the repository’s private vulnerability reporting feature if enabled. Otherwise, contact the maintainer privately through the repository host. If neither route is available, request a private contact in an issue without including details. Never post credentials, callback URLs, pairing codes, browser cookies, private lessons or exports.

Include the affected release or commit, operating system, expected behaviour, observed impact and minimal reproduction using synthetic data. Avoid testing on another person’s computer or account.

## If access was exposed

1. In AI settings, select **Disconnect all AI**. Stop and restart the Aura server to invalidate all browser sessions.
2. Revoke access through the affected provider and review usage. Sign out of Antigravity if its account is affected.
3. Generating a replacement code for the same provider invalidates an unused code. Never share a terminal screenshot containing a code.
4. Treat a shared study export as a disclosure of its contents. Revoking a sign-in cannot recall downloaded files.

## Release checks for maintainers

Run `npm ci`, `npm test`, `npm audit` and `npm run release`. Inspect the release contents and the staged Git diff for private material. Distribute only the generated source ZIP or a reviewed Git tree. The public release does not need any developer credentials. Enable private vulnerability reporting and secret scanning in the repository host when available.
