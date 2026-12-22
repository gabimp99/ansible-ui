import { PageTable, useGetPageUrl } from '@ansible/ansible-ui-framework';
import { PageLoadingTable } from '@ansible/ansible-ui-framework/PageTable/PageLoadingTable';
import { PageTableEmptyState } from '@ansible/ansible-ui-framework/PageTable/PageTableEmptyState';
import { ButtonLink } from '@ansible/ansible-ui-framework/components/ButtonLink';
import { usePersistentFilters } from '@ansible/common-ui/PersistentFilters';
import { useOptions } from '@ansible/common-ui/crud/useOptions';
import { ButtonVariant } from '@patternfly/react-core';
import { CubesIcon, PlusCircleIcon } from '@patternfly/react-icons';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { awxAPI } from '../../../common/api/awx-utils';
import { useAwxView } from '../../../common/useAwxView';
import { useAwxWebSocketSubscription } from '../../../common/useAwxWebSocket';
import { ActionsResponse, OptionsResponse } from '../../../interfaces/OptionsResponse';
import { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../main/AwxRoutes';
import { useProjectEnvironmentActions } from './hooks/useProjectEnvironmentActions';
import { useProjectEnvironmentToolbarActions } from './hooks/useProjectEnvironmentToolbarActions';
import { useProjectEnvironmentsColumns } from './hooks/useProjectEnvironmentsColumns';
import { useProjectEnvironmentsFilters } from './hooks/useProjectEnvironmentsFilters';

export function ProjectEnvironments() {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const { id = '' } = useParams<{ id: string }>();
  const url = awxAPI`/projects/${id}/environments/`;

  const toolbarFilters = useProjectEnvironmentsFilters();
  const tableColumns = useProjectEnvironmentsColumns();
  const view = useAwxView<ProjectEnvironment>({ url, toolbarFilters, tableColumns });
  usePersistentFilters('project-environments');

  // The status of the environments changes when a project update finishes
  const { refresh } = view;
  const handleWebSocketMessage = useCallback(
    (message: unknown) => {
      const { type, project_id } = (message ?? {}) as { type?: string; project_id?: number };
      if (type === 'project_update' && project_id?.toString() === id) void refresh();
    },
    [id, refresh]
  );
  useAwxWebSocketSubscription(
    { control: ['limit_reached_1'], jobs: ['status_changed'] },
    handleWebSocketMessage
  );

  const { data, isLoading: isLoadingOptions } = useOptions<OptionsResponse<ActionsResponse>>(url);
  const canCreate = Boolean(data?.actions?.['POST']);
  const toolbarActions = useProjectEnvironmentToolbarActions({
    projectId: id,
    canCreate,
    onDeleted: view.unselectItemsAndRefresh,
  });
  const rowActions = useProjectEnvironmentActions(view.unselectItemsAndRefresh);

  if (isLoadingOptions) return <PageLoadingTable />;

  return (
    <PageTable<ProjectEnvironment>
      id="awx-project-environments-table"
      toolbarFilters={toolbarFilters}
      toolbarActions={toolbarActions}
      tableColumns={tableColumns}
      rowActions={rowActions}
      errorStateTitle={t('Error loading environments')}
      emptyState={
        canCreate ? (
          <PageTableEmptyState
            title={t('No environments yet')}
            description={t(
              'Create an environment for each branch or tag you deploy from, so that one job template can run any of them.'
            )}
          >
            <ButtonLink
              icon={<PlusCircleIcon />}
              variant={ButtonVariant.primary}
              href={getPageUrl(AwxRoute.CreateProjectEnvironment, { params: { id } })}
            >
              {t('Create environment')}
            </ButtonLink>
          </PageTableEmptyState>
        ) : (
          <PageTableEmptyState
            icon={CubesIcon}
            title={t('No environments yet')}
            description={t(
              'You do not have permission to create an environment. Please contact your organization administrator if there is an issue with your access.'
            )}
          />
        )
      }
      defaultSubtitle={t('Environment')}
      {...view}
    />
  );
}
