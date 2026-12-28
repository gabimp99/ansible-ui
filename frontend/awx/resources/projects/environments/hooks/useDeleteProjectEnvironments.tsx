import { compareStrings } from '@ansible/ansible-ui-framework';
import { useNameColumn } from '@ansible/common-ui/columns';
import { getItemKey, requestDelete } from '@ansible/common-ui/crud/Data';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useAwxBulkConfirmation } from '../../../../common/useAwxBulkConfirmation';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { useProjectEnvironmentsColumns } from './useProjectEnvironmentsColumns';
import { useRefreshVersionNotifications } from './useRefreshVersionNotifications';

export function useDeleteProjectEnvironments(
  onComplete: (environments: ProjectEnvironment[]) => void
) {
  const { t } = useTranslation();
  const confirmationColumns = useProjectEnvironmentsColumns({
    disableLinks: true,
    disableSort: true,
  });
  const nameColumn = useNameColumn<ProjectEnvironment>({ disableLinks: true, disableSort: true });
  const actionColumns = useMemo(() => [nameColumn], [nameColumn]);
  const refreshNotifications = useRefreshVersionNotifications();
  const bulkAction = useAwxBulkConfirmation<ProjectEnvironment>();

  const cannotDelete = (environment: ProjectEnvironment) =>
    environment.summary_fields?.user_capabilities?.delete
      ? undefined
      : t('The environment cannot be deleted due to insufficient permissions.');

  return (environments: ProjectEnvironment[]) => {
    const undeletable = environments.filter(cannotDelete);
    bulkAction({
      title: t('Permanently delete environments', { count: environments.length }),
      confirmText: t('Yes, I confirm that I want to delete these {{count}} environments.', {
        count: environments.length - undeletable.length,
      }),
      actionButtonText: t('Delete environments', { count: environments.length }),
      items: [...environments].sort((l, r) => compareStrings(l.name, r.name)),
      alertPrompts:
        undeletable.length > 0
          ? [
              t(
                '{{count}} of the selected environments cannot be deleted due to insufficient permissions.',
                { count: undeletable.length }
              ),
            ]
          : undefined,
      isItemNonActionable: cannotDelete,
      keyFn: getItemKey,
      isDanger: true,
      confirmationColumns,
      actionColumns,
      onComplete: (deleted) => {
        refreshNotifications(); // their pending versions are also deleted
        onComplete(deleted);
      },
      actionFn: (environment, signal) =>
        requestDelete(awxAPI`/project_environments/${environment.id.toString()}/`, signal),
    });
  };
}
