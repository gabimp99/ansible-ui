import {
  IPageAction,
  PageActionSelection,
  PageActionType,
  useGetPageUrl,
} from '@ansible/ansible-ui-framework';
import { ButtonVariant } from '@patternfly/react-core';
import { PlusCircleIcon, TrashIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { useDeleteProjectEnvironments } from './useDeleteProjectEnvironments';

export function useProjectEnvironmentToolbarActions(options: {
  projectId: string;
  canCreate: boolean;
  onDeleted: (environments: ProjectEnvironment[]) => void;
}) {
  const { projectId, canCreate, onDeleted } = options;
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const deleteEnvironments = useDeleteProjectEnvironments(onDeleted);

  return useMemo<IPageAction<ProjectEnvironment>[]>(
    () => [
      {
        type: PageActionType.Link,
        selection: PageActionSelection.None,
        isPinned: true,
        variant: ButtonVariant.primary,
        icon: PlusCircleIcon,
        label: t('Create environment'),
        isDisabled: canCreate
          ? undefined
          : t(
              'You do not have permission to create an environment. Please contact your organization administrator if there is an issue with your access.'
            ),
        href: getPageUrl(AwxRoute.CreateProjectEnvironment, { params: { id: projectId } }),
      },
      { type: PageActionType.Seperator },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Multiple,
        icon: TrashIcon,
        label: t('Delete environments'),
        onClick: deleteEnvironments,
        isDanger: true,
      },
    ],
    [canCreate, deleteEnvironments, getPageUrl, projectId, t]
  );
}
