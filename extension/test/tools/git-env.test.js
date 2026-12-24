import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { GIT_LOCAL_ENV_VARS, withoutGitLocalEnv } from '../../../tools/git-env.mjs';

const hasGit = spawnSync('git', ['--version']).status === 0;

describe('git environment for child processes', () => {
  it('drops the repository-local variables and keeps the others', () => {
    const env = {
      GIT_DIR: '/repo/.git/worktrees/wt',
      GIT_INDEX_FILE: '/repo/.git/worktrees/wt/index',
      GIT_EDITOR: 'vi',
      PATH: '/usr/bin'
    };

    expect(withoutGitLocalEnv(env)).toEqual({ GIT_EDITOR: 'vi', PATH: '/usr/bin' });
    expect(env.GIT_DIR).toBe('/repo/.git/worktrees/wt');
  });

  it.skipIf(!hasGit)('covers every variable that git lists as repository-local', () => {
    const listed = spawnSync('git', ['rev-parse', '--local-env-vars'], {
      encoding: 'utf8',
      env: withoutGitLocalEnv()
    });

    expect(listed.status).toBe(0);
    expect(GIT_LOCAL_ENV_VARS).toEqual(expect.arrayContaining(listed.stdout.split('\n').filter(Boolean)));
  });
});
