import {
  LoadingPage,
  PageFormDataEditor,
  PageHeader,
  PageLayout,
  usePageNavigate,
} from '@ansible/ansible-ui-framework';
import { PageFormSection } from '@ansible/ansible-ui-framework/PageForm/Utils/PageFormSection';
import { PageFormCheckbox } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormCheckbox';
import { PageFormTextArea } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormTextArea';
import { PageFormTextInput } from '@ansible/ansible-ui-framework/PageForm/Inputs/PageFormTextInput';
import { PageFormSubmitHandler } from '@ansible/ansible-ui-framework/PageForm/PageForm';
import { useGet } from '@ansible/common-ui/crud/useGet';
import { usePatchRequest } from '@ansible/common-ui/crud/usePatchRequest';
import { usePostRequest } from '@ansible/common-ui/crud/usePostRequest';
import { Alert } from '@patternfly/react-core';
import { useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { PageFormCredentialSelect } from '../../../access/credentials/components/PageFormCredentialSelect';
import { AwxError } from '../../../common/AwxError';
import { AwxPageForm } from '../../../common/AwxPageForm';
import { awxAPI } from '../../../common/api/awx-utils';
import { getAddedAndRemoved } from '../../../common/util/getAddedAndRemoved';
import { Project } from '../../../interfaces/Project';
import { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../main/AwxRoutes';
import { PageFormInventorySelect } from '../../inventories/components/PageFormInventorySelect';
import { useProjectEnvironmentBreadcrumbs } from './hooks/useProjectEnvironmentBreadcrumbs';

const acceptableCredentialKinds = ['ssh', 'vault', 'cloud', 'net', 'kubernetes'];

type ProjectEnvironmentFields = Pick<
  ProjectEnvironment,
  | 'name'
  | 'description'
  | 'scm_branch'
  | 'inventory'
  | 'extra_vars'
  | 'locked'
  | 'requires_approval'
> & { credentials: { id: number; name: string }[] };
type ProjectEnvironmentPayload = Omit<ProjectEnvironmentFields, 'credentials'> &
  Pick<ProjectEnvironment, 'missing_resources'>;

export function CreateProjectEnvironment() {
  const { t } = useTranslation();
  const pageNavigate = usePageNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const { data: project, error, refresh } = useGet<Project>(awxAPI`/projects/${id}/`);
  const postRequest = usePostRequest<ProjectEnvironmentPayload, ProjectEnvironment>();
  const patchRequest = usePatchRequest<Partial<ProjectEnvironmentPayload>, ProjectEnvironment>();
  const updateCredentials = useUpdateCredentials();
  const created = useRef<{ id: string; fields: ProjectEnvironmentPayload }>(undefined);
  const title = t('Create environment');
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    { project: { id, name: project?.name } },
    { label: title }
  );
  const goToList = () => pageNavigate(AwxRoute.ProjectEnvironments, { params: { id } });

  const onSubmit: PageFormSubmitHandler<ProjectEnvironmentFields> = async (values) => {
    const { credentials, ...fields } = getPayload(values);
    // If the credentials fail, the environment already exists the next time that it is submitted
    if (created.current) {
      await patchRequest(
        awxAPI`/project_environments/${created.current.id}/`,
        omitUnchanged(fields, created.current.fields)
      );
      created.current.fields = fields;
    } else {
      const environment = await postRequest(awxAPI`/projects/${id}/environments/`, fields);
      created.current = { id: environment.id.toString(), fields };
    }
    const environmentId = created.current.id;
    await updateCredentials(environmentId, [], credentials);
    pageNavigate(AwxRoute.ProjectEnvironmentDetails, { params: { id: environmentId } });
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
        defaultValue={{
          name: '',
          description: '',
          scm_branch: '',
          inventory: null,
          credentials: [],
          extra_vars: '',
          locked: false,
          requires_approval: false,
        }}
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
  // The form keeps the values that it was opened with, even if someone else changes them
  const [opened, setOpened] = useState<ProjectEnvironment>();
  if (environment && !opened) setOpened(environment);
  const patchRequest = usePatchRequest<Partial<ProjectEnvironmentPayload>, ProjectEnvironment>();
  const updateCredentials = useUpdateCredentials();
  const title = t('Edit {{environmentName}}', { environmentName: environment?.name ?? '' });
  const breadcrumbs = useProjectEnvironmentBreadcrumbs(
    { project: { id, name: environment?.summary_fields?.project?.name }, environment },
    { label: title }
  );
  const goToDetails = () =>
    pageNavigate(AwxRoute.ProjectEnvironmentDetails, { params: { id: environment_id } });

  const onSubmit: PageFormSubmitHandler<ProjectEnvironmentFields> = async (values) => {
    const { credentials, ...fields } = getPayload(values);
    // Goes first, because saving the rest makes an environment with missing resources usable again
    await updateCredentials(environment_id, opened?.summary_fields?.credentials ?? [], credentials);
    await patchRequest(
      awxAPI`/project_environments/${environment_id}/`,
      omitUnchanged(fields, opened)
    );
    goToDetails();
  };

  if (error) return <AwxError error={error} handleRefresh={refresh} />;
  if (!environment) return <LoadingPage breadcrumbs />;

  return (
    <PageLayout>
      <PageHeader title={title} breadcrumbs={breadcrumbs} />
      <AwxPageForm<ProjectEnvironmentFields>
        submitText={t('Save environment')}
        onSubmit={onSubmit}
        onCancel={goToDetails}
        defaultValue={{
          name: environment.name,
          description: environment.description,
          scm_branch: environment.scm_branch,
          inventory: environment.inventory,
          credentials: environment.summary_fields.credentials ?? [],
          extra_vars: environment.extra_vars,
          locked: environment.locked,
          requires_approval: environment.requires_approval,
        }}
        optionsUrl={awxAPI`/project_environments/`}
      >
        {environment.missing_resources && (
          <PageFormSection singleColumn>
            <Alert
              variant="warning"
              isInline
              title={t('The inventory or a credential of this environment was deleted.')}
            >
              {t(
                'Jobs can not use this environment until you review the fields below and save it. If they are empty, jobs use the inventory and credentials of the job template.'
              )}
            </Alert>
          </PageFormSection>
        )}
        {environment.protected && !environment.summary_fields.user_capabilities.admin && (
          <PageFormSection singleColumn>
            <Alert variant="info" isInline title={t('This environment is protected.')}>
              {t('Only the admins of the environment can change its branch and its inventory.')}
            </Alert>
          </PageFormSection>
        )}
        {environment.status === 'failed' && (
          <PageFormSection singleColumn>
            <Alert
              variant="danger"
              isInline
              title={t('The last update of {{scmBranch}} failed.', {
                scmBranch: environment.scm_branch,
              })}
            >
              {t(
                'Check that it exists in the repository. Save the environment to try again. Other environments of the project are not affected.'
              )}
            </Alert>
          </PageFormSection>
        )}
        <ProjectEnvironmentInputs environment={environment} />
      </AwxPageForm>
    </PageLayout>
  );
}

function getPayload(values: ProjectEnvironmentFields) {
  return {
    ...values,
    inventory: values.inventory || null,
    credentials: values.credentials ?? [],
    missing_resources: false,
  };
}

/**
 * Leaves out what decides which code runs and where if it was not changed in the form. Sending the
 * old value would undo what someone else changed in the meantime, such as an approved version.
 */
function omitUnchanged(
  fields: ProjectEnvironmentPayload,
  saved: Partial<ProjectEnvironmentPayload> | undefined
): Partial<ProjectEnvironmentPayload> {
  const changed: Partial<ProjectEnvironmentPayload> = { ...fields };
  for (const name of ['scm_branch', 'inventory', 'locked', 'requires_approval'] as const) {
    if (saved && fields[name] === (saved[name] ?? null)) delete changed[name];
  }
  return changed;
}

/**
 * Attaches and detaches the credentials that changed. If something fails and the form is submitted
 * again, it only does what is missing.
 */
function useUpdateCredentials() {
  const postRequest = usePostRequest<{ id: number; disassociate?: boolean }>();
  const attached = useRef<{ id: number }[]>(undefined);
  return async (
    environmentId: string,
    oldCredentials: { id: number }[],
    newCredentials: { id: number }[]
  ) => {
    const url = awxAPI`/project_environments/${environmentId}/credentials/`;
    attached.current ??= oldCredentials;
    const { added, removed } = getAddedAndRemoved(attached.current, newCredentials);
    const detach = async ({ id }: { id: number }) => {
      await postRequest(url, { id, disassociate: true });
      attached.current = attached.current?.filter((credential) => credential.id !== id);
    };
    const attach = async ({ id }: { id: number }) => {
      await postRequest(url, { id });
      attached.current = [...(attached.current ?? []), { id }];
    };
    // Only one of each type is allowed, so the old ones have to be removed first
    await waitForAll(removed.map(detach));
    await waitForAll(added.map(attach));
  };
}

/** Same as Promise.all, but if one fails it waits for the others, so that their result is known. */
async function waitForAll(promises: Promise<void>[]) {
  const results = await Promise.allSettled(promises);
  const failed = results.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
}

function ProjectEnvironmentInputs({ environment }: { readonly environment?: ProjectEnvironment }) {
  const { t } = useTranslation();
  // The user who creates an environment is its admin
  const isAdmin = !environment || environment.summary_fields.user_capabilities.admin;
  const adminsOnly = t('Only the admins of the environment can change this.');
  // The API does not accept another branch, there is an action to request it
  const needsApproval = Boolean(environment?.requires_approval);
  const isProtected = Boolean(environment?.protected) && !isAdmin;
  const branchHelperText = needsApproval
    ? t(
        'It needs approval. Use the actions to change the version or to promote another environment.'
      )
    : isProtected
      ? adminsOnly
      : undefined;
  const isLocked = useWatch<ProjectEnvironmentFields, 'locked'>({ name: 'locked' });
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
        isReadOnly={isProtected || needsApproval}
        helperText={branchHelperText}
      />
      <PageFormTextArea<ProjectEnvironmentFields>
        name="description"
        label={t('Description')}
        placeholder={t('Enter description')}
      />
      <PageFormInventorySelect<ProjectEnvironmentFields>
        name="inventory"
        isRequired={isLocked}
        isDisabled={isProtected ? adminsOnly : undefined}
        // The select can not show the name to users who do not have access to the inventory
        helperText={isProtected ? environment?.summary_fields.inventory?.name : undefined}
        labelHelp={t(
          'Inventory to use instead of the one of the job template. If nothing is selected, the one of the job template is used.'
        )}
      />
      <PageFormCredentialSelect<ProjectEnvironmentFields>
        name="credentials"
        label={t('Credentials')}
        placeholder={t('Select credentials')}
        labelHelp={t(
          'They replace the credentials of the job template of the same type. The other credentials of the job template are still used. Credentials that prompt for a password on launch are not allowed.'
        )}
        isMultiple
        preventCredentialsThatNeedPasswordsOnLaunch
        queryParams={{ credential_type__kind__in: acceptableCredentialKinds.join(',') }}
      />
      <PageFormSection singleColumn>
        <PageFormCheckbox<ProjectEnvironmentFields>
          name="locked"
          label={t('Lock the inventory and the branch')}
          labelHelpTitle={t('Lock the inventory and the branch')}
          labelHelp={t(
            'Jobs in this environment always use its inventory and its branch. Launches, schedules and workflows can not provide others, so each version of the code only runs on the machines it is meant for. Only the admins of the environment can change this option and, while it is locked, its inventory and its branch.'
          )}
          isDisabled={!isAdmin}
          description={isAdmin ? undefined : adminsOnly}
        />
        <PageFormCheckbox<ProjectEnvironmentFields>
          name="requires_approval"
          label={t('Require approval to change the version')}
          labelHelpTitle={t('Require approval to change the version')}
          labelHelp={t(
            'Another person has to approve each new version of this environment. Jobs of the approved version do not need approval. The environment always uses a commit, so if it has a branch or a tag it is replaced by its commit. Another branch can not be provided on launch.'
          )}
          isDisabled={!isAdmin}
          description={isAdmin ? undefined : adminsOnly}
        />
        <PageFormDataEditor<ProjectEnvironmentFields>
          name="extra_vars"
          label={t('Variables')}
          labelHelpTitle={t('Variables')}
          labelHelp={t(
            'Added to the variables of the job template. If both have the same variable, the one of the environment is used.'
          )}
          format="yaml"
        />
      </PageFormSection>
    </>
  );
}
