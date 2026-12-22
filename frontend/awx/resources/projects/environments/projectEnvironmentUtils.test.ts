import { describe, expect, it } from 'vitest';
import type { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import {
  formatProjectEnvironment,
  getEffectiveProjectEnvironmentId,
  getInitialProjectEnvironment,
  supportsProjectEnvironments,
} from './projectEnvironmentUtils';

const production = { id: 1, name: 'Production', scm_branch: 'v1.2' };
const staging = { id: 2, name: 'Staging', scm_branch: 'develop' };

function launchConfig(ask: boolean, defaultEnvironment: object = production) {
  return {
    ask_project_environment_on_launch: ask,
    defaults: { project_environment: defaultEnvironment },
  } as LaunchConfiguration;
}

describe('supportsProjectEnvironments', () => {
  it.each([
    ['git', true],
    ['svn', true],
    ['archive', false],
    ['insights', false],
    ['', false],
    [undefined, false],
  ] as const)('should return for %s projects: %s', (scmType, expected) => {
    expect(supportsProjectEnvironments(scmType)).toBe(expected);
  });
});

describe('formatProjectEnvironment', () => {
  it('should include the branch, and be empty without an environment', () => {
    expect(formatProjectEnvironment(production)).toBe('Production (v1.2)');
    expect(formatProjectEnvironment(null)).toBeUndefined();
  });
});

describe('getInitialProjectEnvironment', () => {
  it('should start with the default of the template', () => {
    expect(getInitialProjectEnvironment(launchConfig(true))).toEqual({ id: 1, name: 'Production' });
  });

  it('should be empty if the template has no default or does not prompt', () => {
    expect(getInitialProjectEnvironment(launchConfig(true, {}))).toBeUndefined();
    expect(getInitialProjectEnvironment(launchConfig(false))).toBeUndefined();
    expect(getInitialProjectEnvironment(undefined)).toBeUndefined();
  });

  it('should prefer the saved environment', () => {
    expect(
      getInitialProjectEnvironment(launchConfig(true), { project_environment: staging })
    ).toEqual(staging);
  });

  it('should not use the default if a branch is saved, because the branch replaces it', () => {
    expect(getInitialProjectEnvironment(launchConfig(true), { scm_branch: 'fix' })).toBeUndefined();
  });
});

describe('getEffectiveProjectEnvironmentId', () => {
  const template = {
    project_environment: 1,
    ask_project_environment_on_launch: true,
    ask_scm_branch_on_launch: true,
  };

  it('should prefer the prompted environment, then the prompted branch, then the default', () => {
    expect(
      getEffectiveProjectEnvironmentId({ project_environment: staging, scm_branch: 'x' }, template)
    ).toBe(2);
    expect(getEffectiveProjectEnvironmentId({ scm_branch: 'x' }, template)).toBeUndefined();
    expect(getEffectiveProjectEnvironmentId({ project_environment: { id: null } }, template)).toBe(
      1
    );
  });

  it('should ignore values that the template does not prompt for', () => {
    const prompt = { project_environment: staging, scm_branch: 'x' };
    expect(getEffectiveProjectEnvironmentId(prompt, { project_environment: 1 })).toBe(1);
    expect(getEffectiveProjectEnvironmentId(prompt, {})).toBeUndefined();
  });
});
