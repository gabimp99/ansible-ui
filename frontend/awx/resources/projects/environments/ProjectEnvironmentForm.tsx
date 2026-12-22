import {
  LoadingPage,
  PageHeader,
  PageLayout,
  useGetPageUrl,
  usePageNavigate,
} from '@ansible/ansible-ui-framework';
import { PageFormTextArea } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormTextArea';
import { PageFormTextInput } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormTextInput';
import { PageFormSubmitHandler } from '@ansible/ansible-ui-framework/PageForm/PageForm';
import { useGet } from '@ansible/common-ui/crud/useGet';
import { usePatchRequest } from '@ansible/common-ui/crud/usePatchRequest';
import { usePostRequest } from '@ansible/common-ui/crud/usePostRequest';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { AwxError } from '../../../common/AwxError';
import { AwxPageForm } from '../../../common/AwxPageForm';
import { awxAPI } from '../../../common/api/awx-utils';
import { Project } from '../../../interfaces/Project';
import { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../main/AwxRoutes';

type ProjectEnvironmentFields = Pick<ProjectEnvironment, 'name' | 'description' | 'scm_branch'>;

function useProjectEnvironmentBreadcrumbs(projectId: string, projectName: string, title: string) {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const params = { id: projectId };
  return [
    { label: t('Projects'), to: getPageUrl(AwxRoute.Projects) },
    { label: projectName, to: getPageUrl(AwxRoute.ProjectDetails, { params }) },
    { label: t('Environments'), to: getPageUrl(AwxRoute.ProjectEnvironments, { params }) },
    { label: title },
  ];
}

export function CreateProjectEnvironment() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const { data: project, error, refresh } = useGet<Project>(awxAPI`/projects/${id}/`);
  const postRequest = usePostRequest<ProjectEnvironmentFields, ProjectEnvironment>();
  const title = t('Create environment');
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(id, project?.name ?? '', title);
  const goToList = () => pageNavigate(AwxRoute.ProjectEnvironments, { params: { id } });

  const onSubmit: PageFormSubmitHandler<ProjectEnvironmentFields> = async (values) => {
    await postRequest(awxAPI`/projects/${id}/environments/`, values);
    goToList();
  };

  if (error) return <AwxError error={error} handleRefresh={refresh} />;
  if (!project) return <LoadingPage breadcrumbs />;

  return (
    <PageLayout>
      <PageHeader title={title} breadcrumbs={breadcrumbs} />
      <AwxPageForm<ProjectEnvironmentFields>
        submitText={title}
        onSubmit={onSubmit}
        onCancel={goToList}
        defaultValue={{ name: '', description: '', scm_branch: '' }}
        optionsUrl={awxAPI`/project_environments/`}
      >
        <ProjectEnvironmentInputs />
      </AwxPageForm>
    </PageLayout>
  );
}

export function EditProjectEnvironment() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const { id = '', environment_id = '' } = useParams<{ id: string; environment_id: string }>();
  const {
    data: environment,
    error,
    refresh,
  } = useGet<ProjectEnvironment>(awxAPI`/project_environments/${environment_id}/`);
  const patchRequest = usePatchRequest<ProjectEnvironmentFields, ProjectEnvironment>();
  const title = t('Edit {{environmentName}}', { environmentName: environment?.name ?? '' });
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    id,
    environment?.summary_fields?.project?.name ?? '',
    title
  );
  const goToList = () => pageNavigate(AwxRoute.ProjectEnvironments, { params: { id } });

  const onSubmit: PageFormSubmitHandler<ProjectEnvironmentFields> = async (values) => {
    await patchRequest(awxAPI`/project_environments/${environment_id}/`, values);
    goToList();
  };

  if (error) return <AwxError error={error} handleRefresh={refresh} />;
  if (!environment) return <LoadingPage breadcrumbs />;

  return (
    <PageLayout>
      <PageHeader title={title} breadcrumbs={breadcrumbs} />
      <AwxPageForm<ProjectEnvironmentFields>
        submitText={t('Save environment')}
        onSubmit={onSubmit}
        onCancel={goToList}
        defaultValue={{
          name: environment.name,
          description: environment.description,
          scm_branch: environment.scm_branch,
        }}
        optionsUrl={awxAPI`/project_environments/`}
      >
        <ProjectEnvironmentInputs />
      </AwxPageForm>
    </PageLayout>
  );
}

function ProjectEnvironmentInputs() {
  const { t } = useTranslation();
  return (
    <>
      <PageFormTextInput<ProjectEnvironmentFields>
        name="name"
        label={t('Name')}
        placeholder={t('Enter name')}
        isRequired
      />
      <PageFormTextInput<ProjectEnvironmentFields>
        name="scm_branch"
        label={t('Source control branch/tag/commit')}
        labelHelpTitle={t('Source control branch/tag/commit')}
        labelHelp={t(
          'Branch, tag or commit that jobs using this environment check out. Changing it affects every job template, schedule and workflow that uses the environment.'
        )}
        placeholder={t('Enter branch, tag or commit')}
        isRequired
      />
      <PageFormTextArea<ProjectEnvironmentFields>
        name="description"
        label={t('Description')}
        placeholder={t('Enter description')}
      />
    </>
  );
}
