import { jsonToYaml, yamlToJson } from '@ansible/ansible-ui-framework/utils/codeEditorUtils';
import { requestGet } from '@ansible/common-ui/crud/Data';
import { RequestError } from '@ansible/common-ui/crud/RequestError';
import { awxAPI } from '../../../common/api/awx-utils';
import type { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import type { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import type { SCMType } from '../../../interfaces/Project';
import type { SummaryFieldProjectEnvironment } from '../../../interfaces/summary-fields/summary-fields';

/** Only projects that can check out other branches support environments. */
export function supportsProjectEnvironments(scmType: SCMType | undefined): boolean {
  return scmType === 'git' || scmType === 'svn';
}

/** Shortens the reference if it is a commit, and leaves branches and tags as they are. */
export function shortenCommit(reference: string): string {
  return /^([0-9a-f]{40}|[0-9a-f]{64})$/i.test(reference) ? reference.slice(0, 8) : reference;
}

/** Text for a version that is easy to recognize, e.g. "release-1.2 (1a2b3c4d)". */
export function formatVersion(
  version: { scm_branch?: string; scm_revision?: string } | null | undefined
): string {
  const { scm_branch: branch = '', scm_revision: revision = '' } = version ?? {};
  if (!branch || !revision || branch === revision) return shortenCommit(branch || revision);
  return `${shortenCommit(branch)} (${shortenCommit(revision)})`;
}

/** What an environment uses now: a branch that it follows, or a commit and where it comes from. */
export function formatEnvironmentVersion(
  environment: Pick<ProjectEnvironment, 'scm_branch' | 'summary_fields'>
): string {
  const version = environment.summary_fields?.current_version;
  return version?.pinned && version.scm_revision === environment.scm_branch
    ? formatVersion(version)
    : shortenCommit(environment.scm_branch);
}

/** Text for an environment that includes what it checks out, e.g. "Production (release-1.2)". */
export function formatProjectEnvironment(
  environment: Pick<SummaryFieldProjectEnvironment, 'name' | 'scm_branch'> | null | undefined
): string | undefined {
  return environment ? `${environment.name} (${shortenCommit(environment.scm_branch)})` : undefined;
}

/** Tells if a job template can not run because nothing provides its inventory. */
export function isInventoryMissing(template: {
  inventory?: number | null;
  project_environment?: number | null;
  ask_inventory_on_launch?: boolean;
  ask_project_environment_on_launch?: boolean;
}): boolean {
  return !(
    template.inventory ||
    template.ask_inventory_on_launch ||
    template.project_environment ||
    template.ask_project_environment_on_launch
  );
}

/**
 * The environment a prompt form starts with: the one saved in the schedule or workflow node, or
 * else the default of the job template. It is empty if the template does not prompt for it.
 */
export function getInitialProjectEnvironment(
  launchConfig: LaunchConfiguration | null | undefined,
  saved?: { id: number; name: string } | null
): { id: number; name: string } | undefined {
  if (!launchConfig?.ask_project_environment_on_launch) return undefined;
  if (saved) return saved;
  const templateDefault = launchConfig.defaults?.project_environment;
  return templateDefault?.id ? { id: templateDefault.id, name: templateDefault.name } : undefined;
}

type PromptedEnvironment = { project_environment?: { id?: number | null } | null } | undefined;

/** The environment a job will use: the prompted one, or else the default of the job template. */
export function getEffectiveProjectEnvironmentId(
  prompt: PromptedEnvironment,
  template: {
    ask_project_environment_on_launch?: boolean;
    project_environment?: number | null;
  }
): number | undefined {
  if (template.ask_project_environment_on_launch && prompt?.project_environment?.id) {
    return prompt.project_environment.id;
  }
  return template.project_environment ?? undefined;
}

/**
 * The branch to show for a job. An environment has its own branch, so a branch is only relevant if
 * it was provided to replace it.
 */
export function getBranchOverride(
  scmBranch: string | null | undefined,
  template: { scm_branch?: string | null } | undefined,
  hasEnvironment: boolean
): string | undefined {
  return hasEnvironment && scmBranch === template?.scm_branch
    ? undefined
    : (scmBranch ?? undefined);
}

/** The branch a prompt form starts with, which is empty to use the one of the environment. */
export function getInitialScmBranch(
  launchConfig: LaunchConfiguration | null | undefined,
  prompt?: PromptedEnvironment
): string {
  return usesProjectEnvironment(launchConfig, prompt)
    ? ''
    : (launchConfig?.defaults?.scm_branch ?? '');
}

/**
 * Gets the launch configuration of a job template with the default values that apply if an
 * environment is selected.
 */
export async function getJobTemplateLaunchConfig(
  templateId: number | string,
  environmentId?: number | null
): Promise<LaunchConfiguration> {
  const url = awxAPI`/job_templates/${templateId.toString()}/launch/`;
  return requestGet<LaunchConfiguration>(
    environmentId ? `${url}?project_environment=${environmentId}` : url
  );
}

/**
 * Same as getJobTemplateLaunchConfig, for the environment that is saved in a schedule or workflow
 * node. That environment could be no longer valid, for example if the project of the template was
 * changed or it does not prompt for it now, and that must not prevent from editing it.
 */
export async function getSavedLaunchConfig(
  templateId: number | string,
  environmentId?: number | null
): Promise<LaunchConfiguration> {
  if (environmentId) {
    try {
      const launchConfig = await getJobTemplateLaunchConfig(templateId, environmentId);
      if (launchConfig.ask_project_environment_on_launch) return launchConfig;
    } catch (error) {
      if (!(error instanceof RequestError) || error.statusCode !== 400) throw error;
    }
  }
  return getJobTemplateLaunchConfig(templateId);
}

/** Tells if the job of a schedule or workflow node will use an environment. */
export function usesProjectEnvironment(
  launchConfig: LaunchConfiguration | null | undefined,
  prompt: PromptedEnvironment
): boolean {
  return Boolean(
    launchConfig &&
      getEffectiveProjectEnvironmentId(prompt, {
        ask_project_environment_on_launch: launchConfig.ask_project_environment_on_launch,
        project_environment: launchConfig.defaults?.project_environment?.id,
      })
  );
}

/**
 * Tells if a schedule or workflow node has to get its inventory from the environment. The forms are
 * filled in with the values of the environment. Saving those as overrides would keep the old values
 * when the environment is edited.
 */
export function isInventoryInherited(
  prompt: (PromptedEnvironment & { inventory?: { id?: number | null } | null }) | undefined,
  launchConfig: LaunchConfiguration | null | undefined
): boolean {
  return (
    usesProjectEnvironment(launchConfig, prompt) &&
    Boolean(prompt?.inventory?.id) &&
    prompt?.inventory?.id === launchConfig?.defaults?.inventory?.id
  );
}

/** The inventory that a job uses if the form does not provide one. */
export function getDefaultInventory(
  launchConfig: LaunchConfiguration | null | undefined,
  template: { summary_fields?: { inventory?: { id: number; name: string } } } | undefined
): { id: number; name: string } | undefined {
  const inventory = launchConfig?.defaults?.inventory;
  return inventory?.id ? inventory : template?.summary_fields?.inventory;
}

/** The variables of a schedule or workflow node without the ones that the environment provides. */
export function omitInheritedExtraVars(
  prompt: (PromptedEnvironment & { extra_vars?: string }) | undefined,
  launchConfig: LaunchConfiguration | null | undefined
): string {
  const extraVars = prompt?.extra_vars ?? '';
  if (!extraVars || !usesProjectEnvironment(launchConfig, prompt)) return extraVars;
  const defaults = parseVars(launchConfig?.defaults?.extra_vars);
  const overrides = Object.entries(parseVars(extraVars)).filter(
    ([name, value]) =>
      !(name in defaults) || JSON.stringify(value) !== JSON.stringify(defaults[name])
  );
  return jsonToYaml(JSON.stringify(Object.fromEntries(overrides)));
}

/**
 * The variables to show after selecting another environment: the ones that apply with that
 * environment, and the ones that were added by hand.
 */
export function replaceDefaultExtraVars(
  extraVars: string | undefined,
  oldConfig: LaunchConfiguration | null | undefined,
  newConfig: LaunchConfiguration,
  environmentId: number | null
): string {
  const oldVars = parseVars(oldConfig?.defaults?.extra_vars);
  const newVars = parseVars(newConfig.defaults.extra_vars);
  const added = Object.entries(parseVars(extraVars)).filter(
    ([name]) => !(name in oldVars) && !(name in newVars)
  );
  return added.length > 0
    ? jsonToYaml(JSON.stringify({ ...newVars, ...Object.fromEntries(added) }))
    : getInitialExtraVars(newConfig, { project_environment: { id: environmentId } });
}

/** The variables that apply after adding the ones of a schedule or workflow node. */
export function mergeExtraVars(defaults: string | undefined, extraVars: string | undefined) {
  return jsonToYaml(JSON.stringify({ ...parseVars(defaults), ...parseVars(extraVars) }));
}

/**
 * The variables a prompt form starts with. The API returns JSON if an environment adds variables to
 * the ones of the template, but the forms show YAML.
 */
export function getInitialExtraVars(
  launchConfig: LaunchConfiguration | null | undefined,
  prompt?: PromptedEnvironment
): string {
  const extraVars = launchConfig?.defaults?.extra_vars ?? '';
  return usesProjectEnvironment(launchConfig, prompt) && extraVars.startsWith('{')
    ? jsonToYaml(extraVars)
    : extraVars;
}

function parseVars(extraVars: string | undefined): Record<string, unknown> {
  try {
    return (JSON.parse(yamlToJson(extraVars || '{}')) as Record<string, unknown> | null) ?? {};
  } catch {
    return {}; // the form shows the error
  }
}
