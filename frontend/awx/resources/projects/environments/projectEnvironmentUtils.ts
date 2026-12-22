import type { LaunchConfiguration } from '../../../interfaces/LaunchConfiguration';
import type { SCMType } from '../../../interfaces/Project';
import type { SummaryFieldProjectEnvironment } from '../../../interfaces/summary-fields/summary-fields';

/** Only projects that can check out other branches support environments. */
export function supportsProjectEnvironments(scmType: SCMType | undefined): boolean {
  return scmType === 'git' || scmType === 'svn';
}

/** Text for an environment that includes what it checks out, e.g. "Production (release-1.2)". */
export function formatProjectEnvironment(
  environment: Pick<SummaryFieldProjectEnvironment, 'name' | 'scm_branch'> | null | undefined
): string | undefined {
  return environment ? `${environment.name} (${environment.scm_branch})` : undefined;
}

/**
 * The environment a prompt form starts with: the one saved in the schedule or workflow node, or
 * else the default of the job template.
 *
 * The default is left out when it would not be used: if the template does not prompt for an
 * environment, or if a saved branch replaces it.
 */
export function getInitialProjectEnvironment(
  launchConfig: LaunchConfiguration | null | undefined,
  saved?: {
    project_environment?: { id: number; name: string } | null;
    scm_branch?: string | null;
  }
): { id: number; name: string } | undefined {
  if (!launchConfig?.ask_project_environment_on_launch) return undefined;
  if (saved?.project_environment) return saved.project_environment;
  if (saved?.scm_branch) return undefined;
  const templateDefault = launchConfig.defaults?.project_environment;
  return templateDefault?.id ? { id: templateDefault.id, name: templateDefault.name } : undefined;
}

/**
 * The environment a job will use, with the same precedence as the API: the prompted environment,
 * then none if a branch is prompted, then the default environment of the job template.
 */
export function getEffectiveProjectEnvironmentId(
  prompt:
    | { project_environment?: { id?: number | null } | null; scm_branch?: string | null }
    | undefined,
  template: {
    ask_scm_branch_on_launch?: boolean;
    ask_project_environment_on_launch?: boolean;
    project_environment?: number | null;
  }
): number | undefined {
  if (template.ask_project_environment_on_launch && prompt?.project_environment?.id) {
    return prompt.project_environment.id;
  }
  if (template.ask_scm_branch_on_launch && prompt?.scm_branch) return undefined;
  return template.project_environment ?? undefined;
}
