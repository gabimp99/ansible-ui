import { usesProjectEnvironment } from '../../../projects/environments/projectEnvironmentUtils';
import type { PromptFormValues } from '../types';

/**
 * Removes the inventory and the branch that were saved in a node if it gets them from the project
 * environment now. Otherwise the node would keep running on the inventory of the previous one.
 */
export function clearInheritedPrompts(
  payload: Record<string, unknown>,
  prompt: Partial<PromptFormValues> | undefined
): void {
  const launchConfig = prompt?.original?.launch_config;
  if (!prompt || !launchConfig || !usesProjectEnvironment(launchConfig, prompt)) return;
  // The API does not ask for them if the environment is locked
  if (!launchConfig.ask_inventory_on_launch || ('inventory' in prompt && !prompt.inventory?.id)) {
    payload.inventory = null;
  }
  if (!launchConfig.ask_scm_branch_on_launch) {
    payload.scm_branch = null;
  }
}
