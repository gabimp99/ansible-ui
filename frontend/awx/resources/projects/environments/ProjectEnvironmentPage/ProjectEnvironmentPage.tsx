import {
  LoadingPage,
  PageActions,
  PageHeader,
  PageLayout,
  usePageNavigate,
} from '@ansible/ansible-ui-framework';
import { PageRoutedTabs } from '@ansible/common-ui/PageRoutedTabs';
import { useGetItem } from '@ansible/common-ui/crud/useGet';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { AwxError } from '../../../../common/AwxError';
import { awxAPI } from '../../../../common/api/awx-utils';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { useProjectEnvironmentActions } from '../hooks/useProjectEnvironmentActions';
import { useProjectEnvironmentBreadcrumbs } from '../hooks/useProjectEnvironmentBreadcrumbs';
import { useRefreshOnProjectUpdate } from '../hooks/useRefreshOnProjectUpdate';

export function ProjectEnvironmentPage() {
  const { t } = useTranslation();
  const params = useParams<{ id: string }>();
  const pageNavigate = usePageNavigate();
  const {
    data: environment,
    error,
    refresh,
  } = useGetItem<ProjectEnvironment>(awxAPI`/project_environments/`, params.id);
  useRefreshOnProjectUpdate(environment?.project, refresh);
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    { project: environment?.summary_fields.project },
    { label: environment?.name }
  );
  const projectParams = { id: environment?.project };
  const actions = useProjectEnvironmentActions((deleted) => {
    // It is empty if the environment could not be deleted, for example because it is in use
    if (deleted.length > 0) pageNavigate(AwxRoute.ProjectEnvironments, { params: projectParams });
  });

  if (error) return <AwxError error={error} handleRefresh={refresh} />;
  if (!environment) return <LoadingPage breadcrumbs tabs />;

  return (
    <PageLayout>
      <PageHeader
        title={environment.name}
        breadcrumbs={breadcrumbs}
        headerActions={
          <PageActions<ProjectEnvironment>
            actions={actions}
            position="right"
            selectedItem={environment}
          />
        }
      />
      <PageRoutedTabs
        backTab={{
          label: t('Back to Environments'),
          page: AwxRoute.ProjectEnvironments,
          persistentFilterKey: 'project-environments',
          params: projectParams,
        }}
        tabs={[
          { label: t('Details'), page: AwxRoute.ProjectEnvironmentDetails },
          { label: t('Deployments'), page: AwxRoute.ProjectEnvironmentDeployments },
          { label: t('Versions'), page: AwxRoute.ProjectEnvironmentVersions },
          { label: t('User Access'), page: AwxRoute.ProjectEnvironmentUserAccess },
          { label: t('Team Access'), page: AwxRoute.ProjectEnvironmentTeamAccess },
        ]}
        params={{ id: environment.id }}
      />
    </PageLayout>
  );
}
