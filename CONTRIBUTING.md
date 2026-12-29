# Contributing to Aura Learn

Use Node.js 22.13 or newer and Chrome. Run `npm ci` and `npm test`. The test runner builds the browser bundle, starts an isolated loopback server on port 13971 and uses temporary browser storage and mock providers. Stop any process using that test port before running it.

Edit browser modules in `src/`. Register new modules in `build.mjs` in dependency order. Run `npm run build` and include the generated `public/app.js` with your changes. Keep local study usable without credentials, network access or optional media tools. Add regression tests for changes to consent, data handling and recovery.

Describe the change and your test results in the pull request. Submit only material you can share under the [MIT license](LICENSE). Use synthetic fixtures. Keep account files, study materials, OAuth callback URLs, downloaded models and logs out of commits and bug reports. Report credential exposures privately to the maintainer and revoke exposed credentials through the provider.
