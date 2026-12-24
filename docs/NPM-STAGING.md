# npm staging automation

`release-please.yml` runs all checks of `validate.yml` on the pushed commit
first and lets Release Please create a tag and release only after they have
passed. It calls `npm-stage.yml` only after creating an RC release.

The staging workflow has three jobs:

1. `pack` checks out the exact release tag, checks coupled versions, runs
   `npm run verify` and prepares one registry-neutral archive. It can only read
   the repository. The source `publishConfig` remains unchanged.
2. `stage` stages that archive on npm.
3. `publish-github-packages` then publishes the identical archive to GitHub
   Packages under `rc`.

The jobs that can write to a registry check out nothing, install nothing and run
no code of the repository. They compare the archive with the SHA-256 digest that
`pack` reported and publish only that file. Stable GitHub publishing stays in
`publish.yml`, which is split into `pack` and `publish` in the same way; RC
release events are excluded there to avoid duplicate uploads.

Stable releases are not staged on npm. They are published to GitHub Packages by
`publish.yml`. If the release was created by Release Please and the release
event does not start that workflow, run `publish.yml` manually on `main` with
the exact stable release tag.

GitHub publishing uses `GH_PACKAGES_TOKEN` if configured, otherwise the job's
`GITHUB_TOKEN` with package write access. If GitHub publishing fails after npm
staging succeeded, the npm stage remains; the run is failed, not rolled back.
To recover, use *Re-run failed jobs* on that run: it repeats only the GitHub
publishing, with the same archive, for up to 30 days. Or use the existing manual
GitHub publishing workflow with the exact release tag. Do not rerun npm staging
for a version that still has a stage, so do not use *Re-run all jobs*.

Prereleases are staged with the `rc` tag; stable versions use `latest`. Staging
never approves or rejects a version automatically. The receipt and stage ID
appear in the run log and summary. Duplicate staged/published versions fail
explicitly; retries do not overwrite them.

After rejecting an RC, use the next version, for example `1.0.0-rc.2`, for a
changed candidate. Optionally delete the rejected GitHub package version as a
package admin. No workflow automatically deletes or replaces existing versions,
and npm rejection does not automatically remove the GitHub copy.

## Initial setup

The workflow uses npm Trusted Publishing via OIDC; no npm token secret is used.
The staging step explicitly clears `NODE_AUTH_TOKEN` so any runner-level token
cannot override OIDC authentication. It uses the npm version that comes with
Node.js 24 and stops if that is older than 11.15.0.
Configure two stage-only GitHub Trusted Publishers on npm:

- Owner: `forschungsgruppe-digital-health`.
- Repository: `bpmn-extension-medical-terminology`.
- Workflow `release-please.yml` for automatic staging through the reusable workflow.
- Workflow `npm-stage.yml` for manual staging.
- Allow staging only; do not allow direct publishing.

npm validates the calling workflow identity for reusable workflows, so the
automatic and manual entry points each need a publisher. Both caller and
callee declare `id-token: write`.

An initial stage of a new package creates a public `0.0.0-stage` placeholder.
The candidate's contents remain staged until approval. Rejecting a candidate
does not necessarily remove that placeholder. npm's `latest` tag points to it as
long as only release candidates are published there, so install instructions must
name the `rc` tag.

Trusted Publisher setup and stage rejection require maintainer 2FA. The
workflow cannot approve its own stages.

## Reviewing and approving a staged release

Requires npm CLI 11.15.0 or newer and an npm maintainer account with interactive
2FA. Replace `<stage-id>` with the stage ID printed in the staging workflow run
summary.

Download the staged tarball and install it in a Vite host application:

```bash
npm login --registry=https://registry.npmjs.org
npm stage view <stage-id> --registry=https://registry.npmjs.org
npm stage download <stage-id> --registry=https://registry.npmjs.org
npm install --legacy-peer-deps /path/to/downloaded-package.tgz
npm ls @forschungsgruppe-digital-health/bpmn-extension-medical-terminology
```

Verify the candidate using synthetic clinical data following the
[developer test](DEVELOPER-TEST.md) and [designer test](DESIGNER-TEST.md). Then
an authenticated maintainer approves or rejects the exact stage ID with 2FA:

```bash
npm stage approve <stage-id> --registry=https://registry.npmjs.org
# Or reject:
npm stage reject <stage-id> --registry=https://registry.npmjs.org
```

Approving publishes the exact staged version (an RC is not promoted to a stable
`1.0.0`). Until then `@rc` keeps installing the previous candidate. After the
approval, refresh the
[version matrix](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/contributing/#how-a-release-is-cut).

## Manual smoke test

An optional smoke test may use `test_version: X.Y.Z-rc.N` and, when needed,
`smoke_commit` with the full SHA of a verified commit. It stages an RC tarball
for authentication/transport testing; it does not create a release or change
source metadata. A normal staging run leaves both overrides empty and requires
an actual `terminology-vX.Y.Z-rc.N` tag.

Download and inspect the stage as described above, then reject the exact stage
ID:

```bash
npm stage reject <stage-id> --registry=https://registry.npmjs.org
```

Reject requires interactive 2FA and cannot be performed by the staging token
or GitHub OIDC. Do not approve the smoke test. Verify its removal with
`npm stage list` before running a real candidate with the same version.

For normal manual retries, supply only the release tag and leave `test_version`
empty. All checked-out release metadata must already agree.

References: [npm stage](https://docs.npmjs.com/cli/v11/commands/npm-stage/),
[trusted publishers](https://docs.npmjs.com/trusted-publishers/).
