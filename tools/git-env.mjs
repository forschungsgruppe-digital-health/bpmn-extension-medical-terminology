/**
 * Environment for git child processes that must work on the repository of
 * their `cwd`, not on the repository of the git process that started them.
 *
 * A git hook passes repository-local variables to every program it starts. In
 * a linked worktree, `pre-push` and `pre-commit` get an absolute `GIT_DIR`;
 * `pre-commit` also gets `GIT_INDEX_FILE`. A git command that inherits them
 * uses that repository whatever its `cwd` is. A test that runs `git init` and
 * `git add` in a temporary folder under the pre-push hook would then write
 * `core.bare = true` into the shared `.git/config` and stage its file in the
 * worktree's index.
 *
 * Used by:
 *   - tools/check-demo-gates.mjs                    (git ls-files in `root`)
 *   - extension/test/tools/check-demo-gates.test.js (throwaway repositories)
 */

/**
 * Git's repository-local variables, as `git rev-parse --local-env-vars` lists
 * them (git 2.50). Git itself clears this list before it runs a command in
 * another repository, such as a submodule.
 */
export const GIT_LOCAL_ENV_VARS = Object.freeze([
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_CONFIG',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
  'GIT_OBJECT_DIRECTORY',
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_IMPLICIT_WORK_TREE',
  'GIT_GRAFT_FILE',
  'GIT_INDEX_FILE',
  'GIT_NO_REPLACE_OBJECTS',
  'GIT_REPLACE_REF_BASE',
  'GIT_PREFIX',
  'GIT_SHALLOW_FILE',
  'GIT_COMMON_DIR'
]);

/**
 * A copy of `env` without git's repository-local variables, for
 * `spawnSync('git', args, { cwd, env: withoutGitLocalEnv() })`.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {NodeJS.ProcessEnv}
 */
export function withoutGitLocalEnv(env = process.env) {
  const result = { ...env };
  for (const name of GIT_LOCAL_ENV_VARS) delete result[name];
  return result;
}
