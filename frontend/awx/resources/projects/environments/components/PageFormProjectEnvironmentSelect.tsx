import { ReactNode, useMemo } from 'react';
import { FieldPath, FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PageFormSingleSelectAwxResource } from '../../../../common/PageFormSingleSelectAwxResource';
import { awxAPI } from '../../../../common/api/awx-utils';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { useProjectEnvironmentsColumns } from '../hooks/useProjectEnvironmentsColumns';
import { useProjectEnvironmentsFilters } from '../hooks/useProjectEnvironmentsFilters';

/**
 * A form input for selecting one of the environments of a project.
 *
 * Uses the top level endpoint and not the project sublist, because users who can only run a job
 * template are allowed to list its environments but not to read its project.
 */
export function PageFormProjectEnvironmentSelect<
  TFieldValues extends FieldValues = FieldValues,
  TFieldName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(props: {
  readonly name: TFieldName;
  readonly projectId: number;
  readonly helperText?: string;
  readonly additionalControls?: ReactNode;
}) {
  const { t } = useTranslation();
  const tableColumns = useProjectEnvironmentsColumns({ disableLinks: true });
  const toolbarFilters = useProjectEnvironmentsFilters();
  const queryParams = useMemo(() => ({ project: props.projectId.toString() }), [props.projectId]);

  return (
    <PageFormSingleSelectAwxResource<ProjectEnvironment, TFieldValues, TFieldName>
      id="project-environment"
      name={props.name}
      label={t('Project environment')}
      labelHelp={t(
        'Provides the branch, tag or commit of the project to run and, if the environment has them, the inventory, credentials and variables to use instead of the ones of the template. Environments are defined in the Environments tab of the project.'
      )}
      placeholder={t('Select project environment')}
      queryPlaceholder={t('Loading project environments...')}
      queryErrorText={t('Error loading project environments')}
      noResultsMessage={t('This project has no environments')}
      helperText={props.helperText}
      url={awxAPI`/project_environments/`}
      queryParams={queryParams}
      summaryFieldsPath="project_environment"
      tableColumns={tableColumns}
      toolbarFilters={toolbarFilters}
      additionalControls={props.additionalControls}
    />
  );
}
