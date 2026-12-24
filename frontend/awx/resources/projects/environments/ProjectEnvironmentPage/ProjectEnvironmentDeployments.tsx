import {
  DateTimeCell,
  ITableColumn,
  PageTable,
  TextCell,
  useGetPageUrl,
} from '@ansible/ansible-ui-framework';
import { Label } from '@patternfly/react-core';
import { CubesIcon } from '@patternfly/react-icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useAwxView } from '../../../../common/useAwxView';
import { ProjectEnvironmentDeployment } from '../../../../interfaces/ProjectEnvironmentVersion';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { OutdatedLabel } from '../components/DeployedVersion';
import { formatVersion } from '../projectEnvironmentUtils';

/** The version that each job template has deployed in the environment. */
export function ProjectEnvironmentDeployments() {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const { id = '' } = useParams<{ id: string }>();
  const tableColumns = useMemo<ITableColumn<ProjectEnvironmentDeployment>[]>(
    () => [
      {
        id: 'job-template',
        header: t('Job template'),
        cell: ({ summary_fields: { job_template } }) => (
          <TextCell
            text={job_template.name}
            to={getPageUrl(AwxRoute.JobTemplateDetails, { params: { id: job_template.id } })}
          />
        ),
        sort: 'job_template__name',
        card: 'name',
        list: 'name',
      },
      {
        id: 'version',
        header: t('Deployed version'),
        cell: (deployment) => (
          <span title={deployment.scm_revision}>{formatVersion(deployment)}</span>
        ),
      },
      {
        id: 'state',
        header: t('State'),
        cell: ({ is_current }) => {
          if (is_current === null) return null;
          return is_current ? <Label status="success">{t('Up to date')}</Label> : <OutdatedLabel />;
        },
      },
      {
        id: 'finished',
        header: t('Deployed'),
        cell: ({ finished }) => <DateTimeCell value={finished} />,
        sort: 'finished',
        defaultSortDirection: 'desc',
        defaultSort: true,
      },
      {
        id: 'job',
        header: t('Job'),
        cell: ({ job }) =>
          job ? (
            <TextCell
              text={job.toString()}
              to={getPageUrl(AwxRoute.JobOutput, { params: { id: job, job_type: 'playbook' } })}
            />
          ) : (
            t('Deleted')
          ),
      },
    ],
    [getPageUrl, t]
  );
  const view = useAwxView<ProjectEnvironmentDeployment>({
    url: awxAPI`/project_environments/${id}/deployments/`,
    tableColumns,
    disableQueryString: true,
  });

  return (
    <PageTable<ProjectEnvironmentDeployment>
      id="awx-project-environment-deployments-table"
      tableColumns={tableColumns}
      errorStateTitle={t('Error loading deployments')}
      emptyStateTitle={t('Nothing is deployed yet')}
      emptyStateDescription={t(
        'The last successful job of each job template in this environment is shown here.'
      )}
      emptyStateIcon={CubesIcon}
      defaultSubtitle={t('Deployment')}
      {...view}
    />
  );
}
