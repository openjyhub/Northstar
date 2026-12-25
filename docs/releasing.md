# Releasing

Releases are cut by pushing a version tag. `.github/workflows/release.yml` then:

1. Checks that the tag, `public/manifest.json` and `package.json` carry the same version.
2. Runs the audit, the i18n check and the build, and packs `release/northstar-<version>.zip`.
3. Creates a GitHub Release with the zip attached.
4. Uploads the zip to the Chrome Web Store and submits it for review (skipped until the store is configured).

## Cutting a release

```sh
# 1. Bump "version" in public/manifest.json and package.json, e.g. 0.2.0
# 2. Commit, tag and push
git commit -am "chore: release 0.2.0"
git tag v0.2.0
git push origin main v0.2.0
```

To retry a failed run, open **Actions → Release → Run workflow** and pick the tag as the ref.

## Configuration

All values live in the repository settings, never in the code.

Add the variables at repository level under **Settings → Secrets and variables → Actions → Variables**. `CWS_EXTENSION_ID` must be there: the job condition is evaluated before the environment is loaded, so an environment-level value is not seen and the store job is skipped.

Add the secrets at repository level too, or under **Settings → Environments → `chrome-web-store`** (created by the first run; or create it yourself and limit deployment to tags matching `v*`).

| Kind | Name | Value |
|---|---|---|
| Variable | `CWS_EXTENSION_ID` | The 32-character item ID from the Developer Dashboard. While unset, the store job is skipped. |
| Variable | `CWS_PUBLISHER_ID` | Developer Dashboard → Account / Publisher settings |
| Variable | `CWS_PUBLISH_TYPE` | Optional. `DEFAULT_PUBLISH` (default: goes live once approved) or `STAGED_PUBLISH` (waits for you to publish in the dashboard) |
| Secret | `CWS_CLIENT_ID` | OAuth client ID |
| Secret | `CWS_CLIENT_SECRET` | OAuth client secret |
| Secret | `CWS_REFRESH_TOKEN` | OAuth refresh token with the `https://www.googleapis.com/auth/chromewebstore` scope |

## One-time setup

1. Upload the first version by hand in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/). The API cannot create a new item.
2. In a Google Cloud project, enable the **Chrome Web Store API**.
3. Configure the OAuth consent screen (External) and set its publishing status to **In production**. In *Testing* status, refresh tokens expire after 7 days.
4. Create an OAuth client of type **Web application** with the redirect URI `https://developers.google.com/oauthplayground`.
5. In the [OAuth 2.0 Playground](https://developers.google.com/oauthplayground), tick *Use your own OAuth credentials*, enter the client ID and secret, authorize the scope `https://www.googleapis.com/auth/chromewebstore` with the account that owns the item, and exchange the code for a refresh token.
6. Add the variables and secrets above.

Reference: [Use the Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api).
