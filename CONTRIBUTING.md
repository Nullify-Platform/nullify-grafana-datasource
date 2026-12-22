# Contributing

## Try the plugin with sample data

You need Node.js 24 and Docker.

```bash
npm ci
npm run build
npm run server
```

Open <http://localhost:3000/d/nullify-overview>. Docker Compose starts Grafana with the plugin, a provisioned data source and dashboard, and a sample Nullify API with made-up data. You do not need a Nullify account.

To use your own Nullify account, set these variables before you run `npm run server`:

```bash
export NULLIFY_API_HOST_URL=https://api.YOUR_NULLIFY_ID.nullify.ai
export NULLIFY_GITHUB_OWNER_ID=123456789
export NULLIFY_API_TOKEN=...
```

To run another version of Grafana, set `GRAFANA_VERSION`, for example `GRAFANA_VERSION=12.3.0 npm run server`.

## Develop

| Command             | Result                                                     |
| ------------------- | ---------------------------------------------------------- |
| `npm run dev`       | Builds the plugin again after each change                  |
| `npm run typecheck` | Checks the types                                           |
| `npm run lint`      | Runs ESLint                                                |
| `npm run test:ci`   | Runs the unit tests                                        |
| `npm run e2e`       | Runs the browser tests against Grafana on `localhost:3000` |

The browser tests sign in, so start Grafana with `ANONYMOUS_AUTH_ENABLED=false npm run server`. Install the browser once with `npm exec playwright install chromium`.

Files in `.config` come from [`@grafana/create-plugin`](https://grafana.com/developers/plugin-tools/). Do not edit them. Run `npx @grafana/create-plugin@latest update` to update them.

Use [conventional commits](https://www.conventionalcommits.org) for commit messages.

## Release

1. Set the new version with `npm version --no-git-tag-version <version>`, and add a dated section for it to `CHANGELOG.md`.
2. Merge the change to `main`, then push a tag with the same version, for example `v1.0.0`.
3. The release workflow checks that the tag, the package version and the changelog agree. It then builds, validates and attests the plugin, and creates a draft GitHub release. It also signs the plugin when the repository has the `GRAFANA_ACCESS_POLICY_TOKEN` secret.
4. Check the draft release, publish it, and submit the link to the zip file and its SHA1 on grafana.com.

The secret is a grafana.com access policy token with the `plugins:write` scope. Grafana accepts signatures for this plugin only after the plugin passes its first review.
