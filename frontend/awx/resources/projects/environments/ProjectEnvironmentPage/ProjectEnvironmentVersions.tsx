import {
  DateTimeCell,
  ITableColumn,
  PageTable,
  useGetPageUrl,
} from '@ansible/ansible-ui-framework';
import { StatusCell } from '@ansible/common-ui/Status';
import { useGetItem } from '@ansible/common-ui/crud/useGet';
import { Label, LabelGroup } from '@patternfly/react-core';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useAwxView } from '../../../../common/useAwxView';
import { useAwxWebSocketSubscription } from '../../../../common/useAwxWebSocket';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { ProjectEnvironmentVersion } from '../../../../interfaces/ProjectEnvironmentVersion';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { useProjectEnvironmentVersionActions } from '../hooks/useProjectEnvironmentVersionActions';
import { formatVersion } from '../projectEnvironmentUtils';

/** The history of the versions of an environment, and the one that waits for approval. */
export function ProjectEnvironmentVersions() {
  const { t } = useTranslation();
  const { id = '' } = useParams<{ id: string }>();
  const { data: environment, refresh: refreshEnvironment } = useGetItem<ProjectEnvironment>(
    awxAPI`/project_environments/`,
    id
  );
  const tableColumns = useVersionsColumns();
  const view = useAwxView<ProjectEnvironmentVersion>({
    url: awxAPI`/project_environments/${id}/versions/`,
    tableColumns,
    disableQueryString: true,
  });
  const { refresh } = view;
  const refreshAll = useCallback(() => {
    void refresh();
    void refreshEnvironment();
  }, [refresh, refreshEnvironment]);

  // The commit of a version is known when a project update finishes
  const handleWebSocketMessage = useCallback(
    (message: unknown) => {
      const { type, project_id } = (message ?? {}) as { type?: string; project_id?: number };
      if (type === 'project_update' && project_id === environment?.project) refreshAll();
    },
    [environment?.project, refreshAll]
  );
  useAwxWebSocketSubscription(
    { control: ['limit_reached_1'], jobs: ['status_changed'] },
    handleWebSocketMessage
  );
  const confirmationColumns = useMemo(
    () => tableColumns.filter((column) => ['version', 'description'].includes(column.id ?? '')),
    [tableColumns]
  );
  const rowActions = useProjectEnvironmentVersionActions(
    environment,
    confirmationColumns,
    refreshAll
  );

  return (
    <PageTable<ProjectEnvironmentVersion>
      id="awx-project-environment-versions-table"
      tableColumns={tableColumns}
      rowActions={rowActions}
      errorStateTitle={t('Error loading versions')}
      emptyStateTitle={t('No versions yet')}
      defaultSubtitle={t('Version')}
      {...view}
    />
  );
}

function useVersionsColumns() {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  return useMemo<ITableColumn<ProjectEnvironmentVersion>[]>(() => {
    const originTexts = {
      initial: t('Initial version'),
      edit: t('Changed by hand'),
      promotion: t('Promotion'),
      rollback: t('Rollback'),
    };
    return [
      {
        id: 'version',
        header: t('Version'),
        cell: (version) => (
          <LabelGroup>
            <span title={version.scm_revision}>{formatVersion(version)}</span>
            {version.is_current && (
              <Label color="blue" key="current">
                {t('Current')}
              </Label>
            )}
          </LabelGroup>
        ),
        card: 'name',
        list: 'name',
      },
      {
        id: 'status',
        header: t('Status'),
        cell: (version) =>
          version.status === 'applied' ? (
            <Label status="success">{t('Applied')}</Label>
          ) : version.status === 'pending' ? (
            <Label status="warning">{t('Pending approval')}</Label>
          ) : (
            <StatusCell status={version.status} />
          ),
      },
      {
        id: 'origin',
        header: t('Origin'),
        cell: ({ kind, summary_fields: { source_environment } }) =>
          source_environment ? (
            <Link
              to={getPageUrl(AwxRoute.ProjectEnvironmentDetails, {
                params: { id: source_environment.id },
              })}
            >
              {t('Promoted from {{name}}', { name: source_environment.name })}
            </Link>
          ) : (
            originTexts[kind]
          ),
      },
      {
        id: 'requested',
        header: t('Requested'),
        cell: (version) => (
          <DateTimeCell
            value={version.created}
            author={version.summary_fields.created_by?.username}
          />
        ),
        sort: 'id',
        defaultSortDirection: 'desc',
        defaultSort: true,
      },
      {
        id: 'decided',
        header: t('Applied or decided'),
        cell: (version) =>
          version.finished && (
            <DateTimeCell
              value={version.finished}
              author={version.summary_fields.finished_by?.username}
            />
          ),
      },
      {
        id: 'description',
        header: t('Description'),
        type: 'description',
        value: (version) => version.description,
      },
    ];
  }, [getPageUrl, t]);
}
