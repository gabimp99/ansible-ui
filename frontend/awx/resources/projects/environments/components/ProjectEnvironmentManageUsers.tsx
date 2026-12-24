import { LoadingPage, PageHeader, PageLayout, useGetPageUrl } from '@ansible/ansible-ui-framework';
import {
  ManageResourceRoles,
  ResourceType,
} from '@ansible/common-ui/access/components/ManageResourceRoles';
import { useGet } from '@ansible/common-ui/crud/useGet';
import { PlatformItemsResponse } from '@ansible/platform-ui/interfaces/PlatformItemsResponse';
import { PlatformUser } from '@ansible/platform-ui/interfaces/PlatformUser';
import { gatewayAPI } from '@ansible/platform-ui/utils/gateway-api-utils';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { awxAPI } from '../../../../common/api/awx-utils';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { useProjectEnvironmentBreadcrumbs } from '../hooks/useProjectEnvironmentBreadcrumbs';

export function ProjectEnvironmentManageUsers() {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const { resource_id = '', user_id = '' } = useParams<{
    resource_id: string;
    user_id: string;
  }>();
  const { data: environment } = useGet<ProjectEnvironment>(
    awxAPI`/project_environments/${resource_id}/`
  );
  const { data: users, isLoading } = useGet<PlatformItemsResponse<PlatformUser>>(
    gatewayAPI`/users/?resource__ansible_id=${user_id}`
  );
  const user = users?.results?.[0];
  const username = user?.username ?? '';
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    { project: environment?.summary_fields.project, environment },
    {
      label: t('User Access'),
      to: getPageUrl(AwxRoute.ProjectEnvironmentUserAccess, { params: { id: environment?.id } }),
    },
    { label: t('Manage roles directly assigned to {{username}}', { username }) }
  );

  if (isLoading || !environment) return <LoadingPage />;

  return (
    <PageLayout>
      <PageHeader
        title={t('Manage roles directly assigned to {{username}} for {{environmentName}}', {
          username,
          environmentName: environment.name,
        })}
        breadcrumbs={breadcrumbs}
      />
      <ManageResourceRoles resource={environment as unknown as ResourceType} user={user} />
    </PageLayout>
  );
}
