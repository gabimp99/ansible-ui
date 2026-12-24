import type { SummaryFieldsByUser } from './summary-fields/summary-fields';

/** An entry in the history of the versions of a project environment. */
export interface ProjectEnvironmentVersion {
  id: number;
  type: 'project_environment_version';
  url: string;
  description: string;
  environment: number;
  kind: 'initial' | 'edit' | 'promotion' | 'rollback';
  /** Pending versions wait for approval. */
  status: 'pending' | 'applied' | 'denied' | 'canceled' | 'failed';
  /** It is the version that the environment uses now. */
  is_current: boolean;
  scm_branch: string;
  /** Commit of the version. It is empty until it is known. */
  scm_revision: string;
  /** The environment uses the commit, instead of following the branch. */
  pinned: boolean;
  source_environment: number | null;
  rollback_to: number | null;
  created: string;
  /** When it was applied, denied or canceled. */
  finished: string | null;
  summary_fields: {
    environment: { id: number; name: string; scm_branch: string };
    project: { id: number; name: string };
    source_environment?: { id: number; name: string };
    created_by?: SummaryFieldsByUser;
    finished_by?: SummaryFieldsByUser;
    user_capabilities: { approve: boolean; cancel: boolean };
  };
}

/** The last successful job of a job template in a project environment. */
export interface ProjectEnvironmentDeployment {
  id: number;
  type: 'project_environment_deployment';
  job_template: number;
  /** It is null if the job was deleted. */
  job: number | null;
  scm_branch: string;
  scm_revision: string;
  finished: string;
  /** If it is the version that the environment has now. It is null if that is not known. */
  is_current: boolean | null;
  summary_fields: { job_template: { id: number; name: string } };
}
