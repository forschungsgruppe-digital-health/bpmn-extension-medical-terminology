# Publishing

For maintainers: where a release goes, and the setup that npmjs.com and GitHub
Packages need, once per repository. How to make a release is under
[Releasing](releasing.md).

Two repository variables (*Settings → Secrets and variables → Actions →
Variables*) decide where a release goes:

| Variable | Value | A release |
|----------|-------|-----------|
| `NPM_PUBLISH` | `true` | goes to npmjs.com |
| | `stage` | waits on npmjs.com until a person approves it with 2FA |
| `GH_PACKAGES_PUBLISH` | `true` | goes to GitHub Packages |

Unset or `false` means off; any other value fails the checks. The second name
starts with `GH_`, because GitHub refuses a variable or secret whose name starts
with `GITHUB_`.

This repository uses `stage` and `true`: a person looks at each version before it
is public on npmjs.com, because a published version can never be replaced. Every
release goes to both registries, a candidate and a stable version alike.

## 1. Choose the names

The package is
`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`, and both
registries have versions of it. Do not rename it: for npm, a renamed package is a
new package, and its users have to change their code. GitHub Packages accepts only
a name in the scope of the owner of the repository, in lowercase.

The lint plugin `bpmnlint-plugin-terminology` is private and is not published.

## 2. Run the publish check

```bash
npm run publish:check -- --npm stage --github-packages true --repository forschungsgruppe-digital-health/bpmn-extension-medical-terminology --private false
```

It fails on everything in the repository that would stop a release, and says how
to fix it. Once a variable is set, CI runs it on every pull request and before
each tag. It cannot see the accounts and settings on the registries.

## 3. Set up npmjs.com

The repository must be public, and your npm account needs 2FA.

1. **Create the environment `npm`** (*Settings → Environments*) and allow only
   the branch `main` to deploy. Do not skip this: GitHub would create the
   environment by itself, without that limit. With *Required reviewers*, a person
   must also approve each run.
2. **Set `NPM_PUBLISH` to `stage`.** The package is on npmjs.com already, so it
   needs no token: never add a secret `NPM_TOKEN`. npm would use it without a
   word whenever the trusted publisher does not work.
3. **Right before the next release, set the trusted publisher.** On npmjs.com,
   open the settings of the package, delete every trusted publisher that is
   there, and add one:

   | Field | Value |
   |-------|-------|
   | Publisher | GitHub Actions |
   | Organization or user | `forschungsgruppe-digital-health` |
   | Repository | `bpmn-extension-medical-terminology` |
   | Workflow | `release-please.yml` |
   | Environment | `npm` |
   | Allowed action | only `npm stage publish` |

   Upper and lower case matter, and npm does not check what you type. A new
   trusted publisher expires if no publish succeeds with it within 2 days.
4. Under *Publishing access*, choose *Require two-factor authentication and
   disallow tokens*.
5. **Merge the release pull request.** If `publish-npm` fails, delete the trusted
   publisher and add it again, because npm cannot edit one. Approve what was
   staged. Then [re-run the failed job](releasing.md#when-a-release-run-fails).

Repeat steps 3 to 5 if you rename `release-please.yml`.

### Approve a staged version

The summary of the job `publish-npm` lists what waits. A published version is
final, so check first:

- The version is the one of the release pull request, and the tag is `latest`
  (for a candidate, `rc`).
- The `shasum` is the one in `publish-plan.json`, in the artifact `packages` of
  the run. `npm stage download <stage-id>` gets the package itself, to try it.

Then approve it on npmjs.com, under *Staged Packages* in the menu of your avatar,
or here. This needs npm 11.15 or later:

```bash
npm login --registry https://registry.npmjs.org
npm stage list @forschungsgruppe-digital-health/bpmn-extension-medical-terminology --registry https://registry.npmjs.org
npm stage view <stage-id> --registry https://registry.npmjs.org
npm stage approve <stage-id> --registry https://registry.npmjs.org
```

`npm stage reject <stage-id>` rejects it. Release the fix as the next version,
because the tag and the release on GitHub exist already.

## 4. Set up GitHub Packages

1. Create the environment `github-packages`, for the branch `main` only and
   without a secret. Add *Required reviewers*: this job does not wait for the
   approval on npmjs.com, so without a reviewer the version is on GitHub Packages
   before anybody has looked at it.
2. Open the package on GitHub, then its *Package settings*. Under *Manage Actions
   access*, this repository needs the role *Write*: the job publishes with the
   token of the workflow, not with a personal one.
3. Set `GH_PACKAGES_PUBLISH` to `true` and merge the next release pull
   request.

The package is private there. You can change that under *Danger Zone*, but a
public package can never become private again.
[Installation](../docs-site/src/content/docs/compatibility.md) says how to
install from there.

## Good to know

- **To stop publishing,** delete the variable.
- **Never publish by hand,** not even to fix a mistake: release the next version.
- **While a release run waits for a reviewer,** merge nothing into `main`, as
  for any run that is [not finished](releasing.md#the-release-pull-request).
- **To see what is set:** `npm run template:status -- --settings` reads the two
  variables and both environments, and lists what is left to do. It changes
  nothing.
- **Candidates** get a tag of their own: `1.0.0-rc.4` is installed with
  `npm install <package>@rc`, never by a plain `npm install`. How to release one
  is under [Release candidates](releasing.md#release-candidates).
- **Versions up to `1.0.0-rc.3`** were published by other workflows: the stable
  `0.x` versions and `1.0.0-rc.3` to GitHub Packages only (`0.11.0` to neither
  registry), `1.0.0-rc.1` and `1.0.0-rc.2` to both.
- **To check where a package comes from:**
  `gh attestation verify <file>.tgz --repo forschungsgruppe-digital-health/bpmn-extension-medical-terminology`.
