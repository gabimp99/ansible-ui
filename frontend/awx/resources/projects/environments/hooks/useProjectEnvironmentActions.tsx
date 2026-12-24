import {
  IPageAction,
  PageActionSelection,
  PageActionType,
  usePageNavigate,
} from '@ansible/ansible-ui-framework';
import { ButtonVariant } from '@patternfly/react-core';
import { ArrowUpIcon, CodeBranchIcon, PencilAltIcon, TrashIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { useDeleteProjectEnvironments } from './useDeleteProjectEnvironments';

export function useProjectEnvironmentActions(
  onDeleted: (environments: ProjectEnvironment[]) => void
) {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const deleteEnvironments = useDeleteProjectEnvironments(onDeleted);

  return useMemo<IPageAction<ProjectEnvironment>[]>(
    () => [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        variant: ButtonVariant.primary,
        isPinned: true,
        icon: PencilAltIcon,
        label: t('Edit environment'),
        isDisabled: (environment) =>
          environment.summary_fields?.user_capabilities?.edit
            ? ''
            : t('The environment cannot be edited due to insufficient permissions.'),
        onClick: (environment) =>
          pageNavigate(AwxRoute.EditProjectEnvironment, {
            params: { id: environment.project, environment_id: environment.id },
          }),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: ArrowUpIcon,
        label: t('Promote'),
        isDisabled: (environment) =>
          environment.summary_fields?.last_deployment
            ? ''
            : t('No job has finished successfully in this environment.'),
        onClick: ({ id }) => pageNavigate(AwxRoute.PromoteProjectEnvironment, { params: { id } }),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: CodeBranchIcon,
        label: t('Change version'),
        isDisabled: (environment) => {
          if (!environment.summary_fields?.user_capabilities?.change_version) {
            return t('The version cannot be changed due to insufficient permissions.');
          }
          return environment.summary_fields.pending_version
            ? t('There is already a version that waits for approval.')
            : '';
        },
        onClick: ({ id }) =>
          pageNavigate(AwxRoute.ChangeProjectEnvironmentVersion, { params: { id } }),
      },
      { type: PageActionType.Seperator },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: TrashIcon,
        label: t('Delete environment'),
        isDisabled: (environment) =>
          environment.summary_fields?.user_capabilities?.delete
            ? ''
            : t('The environment cannot be deleted due to insufficient permissions.'),
        onClick: (environment) => deleteEnvironments([environment]),
        isDanger: true,
      },
    ],
    [deleteEnvironments, pageNavigate, t]
  );
}
