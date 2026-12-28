import {
  IPageAction,
  ITableColumn,
  PageActionSelection,
  PageActionType,
} from '@ansible/ansible-ui-framework';
import { getItemKey } from '@ansible/common-ui/crud/Data';
import { usePostRequest } from '@ansible/common-ui/crud/usePostRequest';
import { ButtonVariant } from '@patternfly/react-core';
import { BanIcon, ThumbsDownIcon, ThumbsUpIcon, UndoIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useAwxBulkConfirmation } from '../../../../common/useAwxBulkConfirmation';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { ProjectEnvironmentVersion } from '../../../../interfaces/ProjectEnvironmentVersion';
import { formatEnvironmentVersion, formatVersion } from '../projectEnvironmentUtils';
import { useRefreshVersionNotifications } from './useRefreshVersionNotifications';

export function useProjectEnvironmentVersionActions(
  environment: ProjectEnvironment | undefined,
  confirmationColumns: ITableColumn<ProjectEnvironmentVersion>[],
  onComplete: () => void
) {
  const { t } = useTranslation();
  const confirm = useAwxBulkConfirmation<ProjectEnvironmentVersion>();
  const postRequest = usePostRequest<{ rollback_to?: number }>();
  const refreshNotifications = useRefreshVersionNotifications();

  return useMemo<IPageAction<ProjectEnvironmentVersion>[]>(() => {
    const ask = (
      version: ProjectEnvironmentVersion,
      texts: { title: string; confirmText: string; alert?: string; isDanger?: boolean },
      actionFn: (version: ProjectEnvironmentVersion) => Promise<unknown>
    ) =>
      confirm({
        title: texts.title,
        confirmText: texts.confirmText,
        actionButtonText: texts.title,
        alertPrompts: texts.alert ? [texts.alert] : undefined,
        items: [version],
        keyFn: getItemKey,
        isDanger: texts.isDanger,
        confirmationColumns,
        actionColumns: confirmationColumns.slice(0, 1),
        onComplete: () => {
          onComplete();
          refreshNotifications();
        },
        actionFn,
      });
    const act = (action: 'approve' | 'deny' | 'cancel') => (version: ProjectEnvironmentVersion) =>
      postRequest(awxAPI`/project_environment_versions/${version.id.toString()}/${action}/`, {});
    const isNotPending = (version: ProjectEnvironmentVersion) => version.status !== 'pending';
    const cannotDecide = (version: ProjectEnvironmentVersion) => {
      if (version.summary_fields.user_capabilities.approve) return '';
      return environment?.summary_fields.user_capabilities.approve
        ? t('Another person has to approve or deny the versions that you request.')
        : t('You do not have permission to approve versions of this environment.');
    };

    return [
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        variant: ButtonVariant.primary,
        isPinned: true,
        icon: ThumbsUpIcon,
        label: t('Approve'),
        isHidden: isNotPending,
        isDisabled: (version) =>
          cannotDecide(version) ||
          (version.scm_revision
            ? ''
            : t('Its commit is not known yet. Wait for the project update to finish.')),
        onClick: (version) =>
          ask(
            version,
            {
              title: t('Approve version'),
              confirmText: t('Yes, I confirm that {{environment}} has to use {{version}}.', {
                environment: version.summary_fields.environment.name,
                version: formatVersion(version),
              }),
              alert: t(
                'It replaces {{version}}. The jobs and schedules of this environment will use the new one, without asking for approval again.',
                { version: environment ? formatEnvironmentVersion(environment) : '' }
              ),
            },
            act('approve')
          ),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        isPinned: true,
        icon: ThumbsDownIcon,
        label: t('Deny'),
        isHidden: isNotPending,
        isDisabled: cannotDecide,
        isDanger: true,
        onClick: (version) =>
          ask(
            version,
            {
              title: t('Deny version'),
              confirmText: t('Yes, I confirm that I want to deny this version.'),
              isDanger: true,
            },
            act('deny')
          ),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: BanIcon,
        label: t('Cancel request'),
        isHidden: isNotPending,
        isDisabled: (version) =>
          version.summary_fields.user_capabilities.cancel
            ? ''
            : t('Only who requested it and the admins of the environment can cancel it.'),
        onClick: (version) =>
          ask(
            version,
            {
              title: t('Cancel request'),
              confirmText: t('Yes, I confirm that I want to cancel this request.'),
              isDanger: true,
            },
            act('cancel')
          ),
      },
      {
        type: PageActionType.Button,
        selection: PageActionSelection.Single,
        icon: UndoIcon,
        label: t('Go back to this version'),
        isHidden: (version) => version.status !== 'applied' || version.is_current,
        isDisabled: () => {
          if (!environment?.summary_fields.user_capabilities.change_version) {
            return t('The version cannot be changed due to insufficient permissions.');
          }
          return environment.summary_fields.pending_version
            ? t('There is already a version that waits for approval.')
            : '';
        },
        onClick: (version) =>
          ask(
            version,
            {
              title: t('Go back to this version'),
              confirmText: t('Yes, I confirm that {{environment}} has to use {{version}}.', {
                environment: version.summary_fields.environment.name,
                version: formatVersion(version),
              }),
              alert: environment?.requires_approval
                ? t('Another person has to approve it before it is used.')
                : t('This does not run any job. Launch your job templates to deploy it.'),
            },
            ({ id, environment: environmentId }) =>
              postRequest(awxAPI`/project_environments/${environmentId.toString()}/versions/`, {
                rollback_to: id,
              })
          ),
      },
    ];
  }, [confirm, confirmationColumns, environment, onComplete, postRequest, refreshNotifications, t]);
}
