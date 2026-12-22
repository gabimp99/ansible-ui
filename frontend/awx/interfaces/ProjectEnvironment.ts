import type { SummaryFieldsByUser } from './summary-fields/summary-fields';

/** A named branch, tag or commit of a project that job templates can use. */
export interface ProjectEnvironment {
  id: number;
  type: 'project_environment';
  url: string;
  name: string;
  description: string;
  project: number;
  scm_branch: string;
  created: string;
  modified: string;
  related: {
    project: string;
    activity_stream: string;
  };
  summary_fields: {
    project: { id: number; name: string };
    created_by?: SummaryFieldsByUser;
    modified_by?: SummaryFieldsByUser;
    user_capabilities: {
      edit: boolean;
      delete: boolean;
    };
  };
}
