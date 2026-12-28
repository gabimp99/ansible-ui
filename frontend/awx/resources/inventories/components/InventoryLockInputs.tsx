import { PageFormCheckbox } from '@ansible/ansible-ui-framework';
import { PageFormSection } from '@ansible/ansible-ui-framework/PageForm/Utils/PageFormSection';
import { useMemo } from 'react';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PageFormMultiSelectAwxResource } from '../../../common/PageFormMultiSelectAwxResource';
import { awxAPI } from '../../../common/api/awx-utils';
import { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import { useProjectEnvironmentsColumns } from '../../projects/environments/hooks/useProjectEnvironmentsColumns';
import { useProjectEnvironmentsFilters } from '../../projects/environments/hooks/useProjectEnvironmentsFilters';

export interface InventoryLockFields {
  locked?: boolean;
  allowedEnvironments?: ProjectEnvironment[];
}

/** Names of environments are only unique in a project. */
export function getEnvironmentLabel(environment: ProjectEnvironment) {
  const project = environment.summary_fields?.project?.name;
  return project ? `${environment.name} (${project})` : environment.name;
}

/** Inputs to only accept jobs of some project environments in an inventory. */
export function InventoryLockInputs() {
  const { t } = useTranslation();
  const isLocked = useWatch<InventoryLockFields, 'locked'>({ name: 'locked' });
  const environmentColumns = useProjectEnvironmentsColumns({ disableLinks: true });
  const toolbarFilters = useProjectEnvironmentsFilters();
  const tableColumns = useMemo<typeof environmentColumns>(
    () =>
      environmentColumns.flatMap((column) =>
        column.id === 'name'
          ? [
              column,
              {
                id: 'project',
                header: t('Project'),
                type: 'text',
                value: (environment) => environment.summary_fields?.project?.name,
                sort: 'project__name',
              },
            ]
          : [column]
      ),
    [environmentColumns, t]
  );

  return (
    <PageFormSection singleColumn>
      <PageFormCheckbox<InventoryLockFields>
        name="locked"
        label={t('Lock the inventory')}
        labelHelpTitle={t('Lock the inventory')}
        labelHelp={t(
          'Only jobs of the allowed environments can run on this inventory, and only with the branch of the environment. This also applies to smart and constructed inventories that have hosts of this one. Ad hoc commands are not affected.'
        )}
      />
      {isLocked && (
        <PageFormMultiSelectAwxResource<ProjectEnvironment>
          id="allowed-environments"
          name="allowedEnvironments"
          label={t('Allowed environments')}
          labelHelp={t(
            'Project environments that can use this inventory while it is locked. They can be from several projects.'
          )}
          helperText={t('If nothing is selected, no job can run on this inventory.')}
          placeholder={t('Select project environments')}
          queryPlaceholder={t('Loading project environments...')}
          queryErrorText={t('Error loading project environments')}
          url={awxAPI`/project_environments/`}
          tableColumns={tableColumns}
          toolbarFilters={toolbarFilters}
          compareOptionValues={(a: ProjectEnvironment, b: ProjectEnvironment) => a.id === b.id}
          hasRepeatedNames
          formatLabel={getEnvironmentLabel}
          formatSelectedLabel={getEnvironmentLabel}
        />
      )}
    </PageFormSection>
  );
}
