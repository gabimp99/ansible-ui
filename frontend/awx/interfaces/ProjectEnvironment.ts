import type { LaunchConfigCredential } from './LaunchConfiguration';
import type { SummaryFieldInventory, SummaryFieldsByUser } from './summary-fields/summary-fields';

/**
 * Where the job templates of a project can run: a branch, tag or commit, and optionally the
 * inventory, credentials and variables to use instead of the ones of the job template.
 */
export interface ProjectEnvironment {
  id: number;
  type: 'project_environment';
  url: string;
  name: string;
  description: string;
  project: number;
  scm_branch: string;
  inventory: number | null;
  extra_vars: string;
  /** Its inventory or a credential was deleted. It can not be used until it is saved again. */
  missing_resources: boolean;
  /** Jobs always use its inventory and branch, others can not be provided on launch. */
  locked: boolean;
  /**
   * It is locked, or a locked inventory only allows some environments and this is one of them. Only
   * its admins can change its branch and inventory.
   */
  protected: boolean;
  /** Result of the last update of its branch, which is how its playbooks are known. */
  status: 'never updated' | 'pending' | 'successful' | 'failed';
  created: string;
  modified: string;
  related: {
    project: string;
    inventory?: string;
    credentials: string;
    playbooks: string;
    activity_stream: string;
  };
  summary_fields: {
    project: { id: number; name: string };
    inventory?: SummaryFieldInventory;
    credentials: LaunchConfigCredential[];
    created_by?: SummaryFieldsByUser;
    modified_by?: SummaryFieldsByUser;
    user_capabilities: {
      edit: boolean;
      delete: boolean;
      /** Can select it to run a job, a schedule or a workflow node. */
      use: boolean;
      /** Can lock and unlock it, change what is protected, and manage who has access. */
      admin: boolean;
    };
  };
}
