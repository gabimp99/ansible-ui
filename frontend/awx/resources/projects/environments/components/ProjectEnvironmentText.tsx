import { useGetItem } from '@ansible/common-ui/crud/useGet';
import { awxAPI } from '../../../../common/api/awx-utils';
import type { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import type { SummaryFieldProjectEnvironment } from '../../../../interfaces/summary-fields/summary-fields';
import { formatProjectEnvironment } from '../projectEnvironmentUtils';

/** Shows the name and the branch of an environment of which a form only knows the id. */
export function ProjectEnvironmentText(props: {
  readonly id: number | undefined;
  /** What is already known, even if the user is not allowed to read the environment. */
  readonly templateDefault?: SummaryFieldProjectEnvironment;
}) {
  const { id, templateDefault } = props;
  const isDefault = templateDefault?.id === id;
  const { data } = useGetItem<ProjectEnvironment>(
    awxAPI`/project_environments/`,
    isDefault ? undefined : id
  );
  return formatProjectEnvironment(isDefault ? templateDefault : data);
}
