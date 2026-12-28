import {
  LoadingPage,
  PageHeader,
  PageLayout,
  usePageAlertToaster,
  usePageNavigate,
} from '@ansible/ansible-ui-framework';
import { PageFormSelect } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormSelect';
import { PageFormTextArea } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormTextArea';
import { PageFormTextInput } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormTextInput';
import { PageFormSection } from '@ansible/ansible-ui-framework/PageForm/Utils/PageFormSection';
import { formatDateString } from '@ansible/ansible-ui-framework/utils/formatDateString';
import { useGet } from '@ansible/common-ui/crud/useGet';
import { usePostRequest } from '@ansible/common-ui/crud/usePostRequest';
import { Alert } from '@patternfly/react-core';
import { useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { AwxError } from '../../../common/AwxError';
import { AwxItemsResponse } from '../../../common/AwxItemsResponse';
import { AwxPageForm } from '../../../common/AwxPageForm';
import { awxErrorAdapter } from '../../../common/adapters/awxErrorAdapter';
import { awxAPI } from '../../../common/api/awx-utils';
import { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import {
  ProjectEnvironmentDeployment,
  ProjectEnvironmentVersion,
} from '../../../interfaces/ProjectEnvironmentVersion';
import { AwxRoute } from '../../../main/AwxRoutes';
import { useProjectEnvironmentBreadcrumbs } from './hooks/useProjectEnvironmentBreadcrumbs';
import { useRefreshVersionNotifications } from './hooks/useRefreshVersionNotifications';
import { formatEnvironmentVersion, formatVersion } from './projectEnvironmentUtils';

type VersionPayload = {
  source_environment?: number;
  scm_revision?: string;
  scm_branch?: string;
  description: string;
};

/** Changes the version of an environment, and then shows its history. */
function useChangeVersion() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const alertToaster = usePageAlertToaster();
  const postRequest = usePostRequest<VersionPayload, ProjectEnvironmentVersion>();
  const refreshNotifications = useRefreshVersionNotifications();
  return async (environmentId: number, payload: VersionPayload) => {
    const version = await postRequest(
      awxAPI`/project_environments/${environmentId.toString()}/versions/`,
      payload
    ).catch((error: unknown) => {
      // The form does not have an input that could show it
      const { fieldErrors } = awxErrorAdapter(error);
      const sourceError = fieldErrors.find(({ name }) => name === 'source_environment');
      throw sourceError ? new Error(String(sourceError.message)) : error;
    });
    refreshNotifications();
    const names = {
      environment: version.summary_fields.environment.name,
      version: formatVersion(version),
    };
    alertToaster.addAlert(
      version.status === 'pending'
        ? {
            variant: 'info',
            title: t('{{version}} is waiting for approval in {{environment}}', names),
            children: t('The environment does not change until another person approves it.'),
          }
        : {
            variant: 'success',
            title: t('{{environment}} now uses {{version}}', names),
            children: t('Launch your job templates to deploy it.'),
          }
    );
    pageNavigate(AwxRoute.ProjectEnvironmentVersions, { params: { id: environmentId } });
  };
}

function ApprovalAlert({ environment }: { readonly environment?: ProjectEnvironment }) {
  const { t } = useTranslation();
  if (!environment) return null;
  return (
    <PageFormSection singleColumn>
      {environment.requires_approval ? (
        <Alert
          variant="info"
          isInline
          title={t('{{name}} requires approval.', { name: environment.name })}
        >
          {t('It keeps its current version until another person approves this one.')}
        </Alert>
      ) : (
        <Alert
          variant="info"
          isInline
          title={t('The version of {{name}} changes now.', { name: environment.name })}
        >
          {t('This does not run any job. Launch your job templates to deploy it.')}
        </Alert>
      )}
    </PageFormSection>
  );
}

type PromoteFields = { target: number; scm_revision: string; description: string };

/** Promotes what is deployed in an environment to another one of the same project. */
export function PromoteProjectEnvironment() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const source = useGet<ProjectEnvironment>(awxAPI`/project_environments/${id}/`);
  const deployments = useGet<AwxItemsResponse<ProjectEnvironmentDeployment>>(
    awxAPI`/project_environments/${id}/deployments/`,
    { page_size: 200, order_by: '-finished' }
  );
  const environments = useGet<AwxItemsResponse<ProjectEnvironment>>(
    source.data ? awxAPI`/project_environments/` : undefined,
    { page_size: 200, order_by: 'name', project: source.data?.project ?? '' }
  );
  const changeVersion = useChangeVersion();
  const environment = source.data;
  const title = t('Promote {{name}}', { name: environment?.name ?? '' });
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    { project: environment?.summary_fields.project, environment },
    { label: title }
  );

  const failed = [source, deployments, environments].find(({ error }) => error);
  if (failed?.error) return <AwxError error={failed.error} handleRefresh={failed.refresh} />;
  if (!environment || !deployments.data || !environments.data) return <LoadingPage breadcrumbs />;

  return (
    <PageLayout>
      <PageHeader
        title={title}
        description={t(
          'Use in another environment the version that is deployed in this one. The inventory, credentials and variables of the other environment do not change.'
        )}
        breadcrumbs={breadcrumbs}
      />
      <AwxPageForm<PromoteFields>
        submitText={t('Promote')}
        onSubmit={({ target, ...fields }) =>
          changeVersion(target, { ...fields, source_environment: environment.id })
        }
        onCancel={() => pageNavigate(AwxRoute.ProjectEnvironmentDetails, { params: { id } })}
        defaultValue={{ scm_revision: deployments.data.results[0]?.scm_revision, description: '' }}
      >
        <PromoteInputs
          deployments={deployments.data.results}
          targets={environments.data.results.filter((target) => target.id !== environment.id)}
        />
      </AwxPageForm>
    </PageLayout>
  );
}

function PromoteInputs(props: {
  readonly deployments: ProjectEnvironmentDeployment[];
  readonly targets: ProjectEnvironment[];
}) {
  const { deployments, targets } = props;
  const { t } = useTranslation();
  const targetId = useWatch<PromoteFields, 'target'>({ name: 'target' });
  const revision = useWatch<PromoteFields, 'scm_revision'>({ name: 'scm_revision' });

  // Job templates can have deployed different versions
  const versionOptions = useMemo(
    () =>
      [...new Set(deployments.map(({ scm_revision }) => scm_revision))].map((value) => {
        const same = deployments.filter(({ scm_revision }) => scm_revision === value);
        return {
          value,
          label: formatVersion(same[0]),
          description: t('Deployed by {{names}} on {{date}}', {
            names: same.map(({ summary_fields }) => summary_fields.job_template.name).join(', '),
            date: formatDateString(same[0].finished),
          }),
        };
      }),
    [deployments, t]
  );
  const getUnavailableReason = (target: ProjectEnvironment) => {
    const { pending_version, user_capabilities } = target.summary_fields;
    if (!user_capabilities.change_version) return t('You do not have permission to change it');
    if (pending_version) return t('It already has a version that waits for approval');
    if (target.scm_branch === revision) return t('It already uses this version');
    return undefined;
  };
  const targetOptions = targets.map((target) => {
    const unavailable = getUnavailableReason(target);
    return {
      value: target.id,
      label: target.name,
      description:
        unavailable ?? t('Now uses {{version}}', { version: formatEnvironmentVersion(target) }),
      isDisabled: unavailable,
    };
  });

  return (
    <>
      <PageFormSelect<PromoteFields>
        name="scm_revision"
        label={t('Version to promote')}
        labelHelpTitle={t('Version to promote')}
        labelHelp={t(
          'Commits that the last successful job of each job template used. Newer commits of the branch are not promoted until they are deployed here.'
        )}
        placeholderText={
          deployments.length
            ? t('Select version')
            : t('Nothing is deployed in this environment yet')
        }
        options={versionOptions}
        isRequired
      />
      <PageFormSelect<PromoteFields>
        name="target"
        label={t('Promote to')}
        placeholderText={
          targets.length ? t('Select environment') : t('The project has no other environments')
        }
        options={targetOptions}
        isRequired
      />
      <PageFormTextArea<PromoteFields>
        name="description"
        label={t('Description')}
        placeholder={t('Enter the reason or a reference to the change')}
      />
      <ApprovalAlert environment={targets.find(({ id }) => id === targetId)} />
    </>
  );
}

type ChangeFields = { scm_branch: string; description: string };

/** Uses another branch, tag or commit in an environment. */
export function ChangeProjectEnvironmentVersion() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const {
    data: environment,
    error,
    refresh,
  } = useGet<ProjectEnvironment>(awxAPI`/project_environments/${id}/`);
  const changeVersion = useChangeVersion();
  const title = t('Change version of {{name}}', { name: environment?.name ?? '' });
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    { project: environment?.summary_fields.project, environment },
    { label: title }
  );

  if (error) return <AwxError error={error} handleRefresh={refresh} />;
  if (!environment) return <LoadingPage breadcrumbs />;

  return (
    <PageLayout>
      <PageHeader title={title} breadcrumbs={breadcrumbs} />
      <AwxPageForm<ChangeFields>
        submitText={environment.requires_approval ? t('Request version') : t('Change version')}
        onSubmit={(values) => changeVersion(environment.id, values)}
        onCancel={() => pageNavigate(AwxRoute.ProjectEnvironmentDetails, { params: { id } })}
        defaultValue={{ scm_branch: '', description: '' }}
      >
        <PageFormTextInput<ChangeFields>
          name="scm_branch"
          label={t('Source control branch/tag/commit')}
          placeholder={t('Enter branch, tag or commit')}
          helperText={t('Now uses {{version}}', { version: formatEnvironmentVersion(environment) })}
          isRequired
        />
        <PageFormTextArea<ChangeFields>
          name="description"
          label={t('Description')}
          placeholder={t('Enter the reason or a reference to the change')}
        />
        <ApprovalAlert environment={environment} />
      </AwxPageForm>
    </PageLayout>
  );
}
