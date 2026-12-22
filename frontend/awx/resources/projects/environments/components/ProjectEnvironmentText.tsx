import { useGetItem } from '@ansible/common-ui/crud/useGet';
import { awxAPI } from '../../../../common/api/awx-utils';
import type { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import type { SummaryFieldProjectEnvironment } from '../../../../interfaces/summary-fields/summary-fields';
import { formatProjectEnvironment } from '../projectEnvironmentUtils';

/** Shows the name and the branch of an environment of which a form only knows the id. */
export function ProjectEnvironmentText(props: {
  readonly id: number | undefined;
  /** Shown if the user is not allowed to read the environment. */
  readonly templateDefault?: SummaryFieldProjectEnvironment;
}) {
  const { id, templateDefault } = props;
  const { data } = useGetItem<ProjectEnvironment>(awxAPI`/project_environments/`, id);
  return formatProjectEnvironment(data ?? (templateDefault?.id === id ? templateDefault : null));
}
