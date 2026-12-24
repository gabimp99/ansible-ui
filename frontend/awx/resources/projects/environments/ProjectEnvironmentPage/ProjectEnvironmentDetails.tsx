import {
  DateTimeCell,
  PageDetail,
  PageDetails,
  useGetPageUrl,
  usePageNavigate,
} from '@ansible/ansible-ui-framework';
import { PageDetailCodeEditor } from '@ansible/ansible-ui-framework/PageDetails/PageDetailCodeEditor';
import { LastModifiedPageDetail } from '@ansible/common-ui/LastModifiedPageDetail';
import { StatusCell } from '@ansible/common-ui/Status';
import { useGetItem } from '@ansible/common-ui/crud/useGet';
import { Label, LabelGroup } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { awxAPI } from '../../../../common/api/awx-utils';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { DeployedVersion } from '../components/DeployedVersion';
import { formatEnvironmentVersion, formatVersion } from '../projectEnvironmentUtils';

const inventoryUrlPaths: Record<string, string> = {
  smart: 'smart_inventory',
  constructed: 'constructed_inventory',
};

export function ProjectEnvironmentDetails() {
  const params = useParams<{ id: string }>();
  const { data: environment } = useGetItem<ProjectEnvironment>(
    awxAPI`/project_environments/`,
    params.id
  );
  return environment ? <ProjectEnvironmentDetailInner environment={environment} /> : null;
}

function ProjectEnvironmentDetailInner({
  environment,
}: {
  readonly environment: ProjectEnvironment;
}) {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const pageNavigate = usePageNavigate();
  const {
    project,
    inventory,
    credentials,
    created_by,
    modified_by,
    pending_version,
    last_deployment,
  } = environment.summary_fields;
  const goToUser = (id: number | undefined) =>
    pageNavigate(AwxRoute.UserDetails, { params: { id } });

  return (
    <PageDetails>
      <PageDetail label={t('Name')}>{environment.name}</PageDetail>
      <PageDetail label={t('Description')}>{environment.description}</PageDetail>
      <PageDetail label={t('Status')}>
        {environment.missing_resources ? (
          <Label status="danger">{t('Missing resources')}</Label>
        ) : (
          <StatusCell status={environment.status.replace(' ', '-')} />
        )}
      </PageDetail>
      <PageDetail label={t('Project')}>
        <Link to={getPageUrl(AwxRoute.ProjectDetails, { params: { id: project.id } })}>
          {project.name}
        </Link>
      </PageDetail>
      <PageDetail label={t('Source control branch/tag/commit')}>
        <LabelGroup>
          <span title={environment.scm_branch}>{formatEnvironmentVersion(environment)}</span>
          {pending_version && (
            <Label
              status="warning"
              isClickable
              key="pending"
              render={({ content, className }) => (
                <Link
                  className={className}
                  to={getPageUrl(AwxRoute.ProjectEnvironmentVersions, {
                    params: { id: environment.id },
                  })}
                >
                  {content}
                </Link>
              )}
            >
              {t('{{version}} is pending approval', { version: formatVersion(pending_version) })}
            </Label>
          )}
        </LabelGroup>
      </PageDetail>
      <PageDetail
        label={t('Deployed')}
        helpText={t(
          'Version that the last successful job used. After changing the version of the environment, it is different until a job runs.'
        )}
      >
        {last_deployment && <DeployedVersion deployment={last_deployment} />}
      </PageDetail>
      <PageDetail
        label={t('Inventory')}
        helpText={t(
          'Inventory to use instead of the one of the job template. If nothing is selected, the one of the job template is used.'
        )}
      >
        {inventory && (
          <Link
            to={getPageUrl(AwxRoute.InventoryDetails, {
              params: {
                id: inventory.id,
                inventory_type: inventoryUrlPaths[inventory.kind] ?? 'inventory',
              },
            })}
          >
            {inventory.name}
          </Link>
        )}
      </PageDetail>
      <PageDetail label={t('Credentials')} isEmpty={!credentials?.length}>
        <LabelGroup>
          {credentials?.map((credential) => (
            <Label
              isClickable
              color="blue"
              key={credential.id}
              render={({ content, className }) => (
                <Link
                  className={className}
                  to={getPageUrl(AwxRoute.CredentialDetails, { params: { id: credential.id } })}
                >
                  {content}
                </Link>
              )}
            >
              {credential.name}
            </Label>
          ))}
        </LabelGroup>
      </PageDetail>
      <PageDetail
        label={t('Inventory and branch')}
        helpText={t(
          'If they are locked, jobs in this environment always use them. If the environment is protected, because it is locked, its versions need approval or a locked inventory allows it, only its admins can change them.'
        )}
      >
        <LabelGroup>
          <Label color={environment.locked ? 'blue' : undefined}>
            {environment.locked ? t('Locked') : t('Not locked')}
          </Label>
          {environment.requires_approval && (
            <Label color="blue">{t('Versions need approval')}</Label>
          )}
          {environment.protected && <Label color="blue">{t('Protected')}</Label>}
        </LabelGroup>
      </PageDetail>
      <PageDetail label={t('Created')}>
        <DateTimeCell
          value={environment.created}
          author={created_by?.username}
          onClick={() => goToUser(created_by?.id)}
        />
      </PageDetail>
      <LastModifiedPageDetail
        value={environment.modified}
        author={modified_by?.username}
        onClick={() => goToUser(modified_by?.id)}
      />
      {environment.extra_vars && (
        <PageDetailCodeEditor
          label={t('Variables')}
          showCopyToClipboard
          value={environment.extra_vars}
        />
      )}
    </PageDetails>
  );
}
