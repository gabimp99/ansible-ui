import { describe, expect, it } from 'vitest';
import type { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import type { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import {
  formatEnvironmentVersion,
  formatProjectEnvironment,
  formatVersion,
  getBranchOverride,
  getDefaultInventory,
  getEffectiveProjectEnvironmentId,
  getInitialExtraVars,
  getInitialProjectEnvironment,
  getInitialScmBranch,
  isInventoryInherited,
  isInventoryMissing,
  omitInheritedExtraVars,
  replaceDefaultExtraVars,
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

describe('formatVersion', () => {
  const commit = '1a2b3c4d'.repeat(5);
  it.each([
    ['a branch without commit', { scm_branch: 'main', scm_revision: '' }, 'main'],
    ['a branch and its commit', { scm_branch: 'main', scm_revision: commit }, 'main (1a2b3c4d)'],
    ['only a commit', { scm_branch: commit, scm_revision: commit }, '1a2b3c4d'],
    ['a subversion revision', { scm_branch: '', scm_revision: '1234' }, '1234'],
    ['nothing', undefined, ''],
  ])('should format %s', (_, version, expected) => {
    expect(formatVersion(version)).toBe(expected);
  });

  it('should show where the commit of an environment comes from only if it uses it', () => {
    const environment = (scm_branch: string, pinned: boolean) =>
      ({
        scm_branch,
        summary_fields: { current_version: { scm_branch: 'v1', scm_revision: commit, pinned } },
      }) as ProjectEnvironment;
    expect(formatEnvironmentVersion(environment(commit, true))).toBe('v1 (1a2b3c4d)');
    expect(formatEnvironmentVersion(environment('v1', false))).toBe('v1');
    expect(formatEnvironmentVersion(environment('other', true))).toBe('other');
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
    expect(getInitialProjectEnvironment(launchConfig(true), staging)).toEqual(staging);
    expect(getInitialProjectEnvironment(launchConfig(false), staging)).toBeUndefined();
  });
});

describe('getEffectiveProjectEnvironmentId', () => {
  const template = { project_environment: 1, ask_project_environment_on_launch: true };

  it('should prefer the prompted environment, then the default', () => {
    expect(getEffectiveProjectEnvironmentId({ project_environment: staging }, template)).toBe(2);
    expect(getEffectiveProjectEnvironmentId({ project_environment: { id: null } }, template)).toBe(
      1
    );
  });

  it('should ignore the prompt if the template does not ask for it', () => {
    const prompt = { project_environment: staging };
    expect(getEffectiveProjectEnvironmentId(prompt, { project_environment: 1 })).toBe(1);
    expect(getEffectiveProjectEnvironmentId(prompt, {})).toBeUndefined();
  });
});

describe('getBranchOverride', () => {
  it('should hide the branch of the template if there is an environment', () => {
    expect(getBranchOverride('main', { scm_branch: 'main' }, true)).toBeUndefined();
    expect(getBranchOverride('main', { scm_branch: 'main' }, false)).toBe('main');
    expect(getBranchOverride('fix', { scm_branch: 'main' }, true)).toBe('fix');
  });
});

describe('isInventoryMissing', () => {
  it.each([
    [{}, true],
    [{ inventory: null, project_environment: null }, true],
    [{ inventory: 1 }, false],
    [{ project_environment: 1 }, false],
    [{ ask_inventory_on_launch: true }, false],
    [{ ask_project_environment_on_launch: true }, false],
  ])('should be for %s: %s', (template, expected) => {
    expect(isInventoryMissing(template)).toBe(expected);
  });
});

describe('getDefaultInventory', () => {
  const template = { summary_fields: { inventory: { id: 1, name: 'test' } } };
  it('should be the one of the environment, or else the one of the template', () => {
    const config = { defaults: { inventory: { id: 8, name: 'prod' } } } as LaunchConfiguration;
    expect(getDefaultInventory(config, template)).toEqual({ id: 8, name: 'prod' });
    const empty = { defaults: { inventory: {} } } as LaunchConfiguration;
    expect(getDefaultInventory(empty, template)).toEqual({ id: 1, name: 'test' });
    expect(getDefaultInventory(null, undefined)).toBeUndefined();
  });
});

describe('values inherited from the environment', () => {
  const config = {
    ask_project_environment_on_launch: true,
    defaults: {
      scm_branch: 'main',
      inventory: { id: 8, name: 'prod' },
      extra_vars: '{"app": "shop", "replicas": 5}',
    },
  } as LaunchConfiguration;
  const project_environment = { id: 1 };

  it('should start the form with them', () => {
    expect(getInitialScmBranch(config, { project_environment })).toBe('');
    expect(getInitialScmBranch(config)).toBe('main');
    expect(getInitialExtraVars(config, { project_environment })).toBe('app: shop\nreplicas: 5\n');
    // The text of the template is not changed
    expect(getInitialExtraVars(config)).toBe('{"app": "shop", "replicas": 5}');
  });

  it('should not save them as overrides', () => {
    expect(isInventoryInherited({ project_environment, inventory: { id: 8 } }, config)).toBe(true);
    expect(isInventoryInherited({ project_environment, inventory: { id: 9 } }, config)).toBe(false);
    expect(isInventoryInherited({ project_environment, inventory: null }, config)).toBe(false);
    expect(isInventoryInherited({ inventory: { id: 8 } }, config)).toBe(false);

    const extra_vars = 'app: shop\nreplicas: 9\ndebug: true';
    expect(omitInheritedExtraVars({ project_environment, extra_vars }, config)).toBe(
      'replicas: 9\ndebug: true\n'
    );
    expect(omitInheritedExtraVars({ extra_vars }, config)).toBe(extra_vars);
  });

  it('should replace them and keep the added variables when the environment changes', () => {
    const newConfig = {
      ask_project_environment_on_launch: true,
      defaults: { extra_vars: '{"app": "shop", "replicas": 1, "region": "eu"}' },
    } as LaunchConfiguration;
    expect(replaceDefaultExtraVars('app: shop\nreplicas: 9', config, newConfig, 2)).toBe(
      'app: shop\nreplicas: 1\nregion: eu\n'
    );
    expect(replaceDefaultExtraVars('region: us\ndebug: true', config, newConfig, 2)).toBe(
      'app: shop\nreplicas: 1\nregion: eu\ndebug: true\n'
    );
  });
});
