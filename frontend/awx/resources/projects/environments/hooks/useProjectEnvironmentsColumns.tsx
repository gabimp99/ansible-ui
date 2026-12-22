import { ITableColumn, useGetPageUrl } from '@ansible/ansible-ui-framework';
import {
  useCreatedColumn,
  useDescriptionColumn,
  useIdColumn,
  useModifiedColumn,
  useNameColumn,
} from '@ansible/common-ui/columns';
import { Label } from '@patternfly/react-core';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';

export function useProjectEnvironmentsColumns(options?: {
  disableLinks?: boolean;
  disableSort?: boolean;
}) {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const { disableLinks, disableSort } = options ?? {};

  const nameTo = useCallback(
    (environment: ProjectEnvironment) =>
      environment.summary_fields?.user_capabilities?.edit
        ? getPageUrl(AwxRoute.EditProjectEnvironment, {
            params: { id: environment.project, environment_id: environment.id },
          })
        : '',
    [getPageUrl]
  );
  const idColumn = useIdColumn<ProjectEnvironment>();
  const nameColumn = useNameColumn<ProjectEnvironment>({ disableLinks, disableSort, to: nameTo });
  const descriptionColumn = useDescriptionColumn<ProjectEnvironment>({ disableSort });
  const createdColumn = useCreatedColumn({ disableLinks, disableSort });
  const modifiedColumn = useModifiedColumn({ disableLinks, disableSort });

  return useMemo<ITableColumn<ProjectEnvironment>[]>(
    () => [
      idColumn,
      nameColumn,
      {
        id: 'missing-resources',
        header: t('Status'),
        cell: (environment) =>
          environment.missing_resources ? (
            <Label status="danger">{t('Missing resources')}</Label>
          ) : null,
        value: (environment) => (environment.missing_resources ? true : undefined),
      },
      descriptionColumn,
      {
        id: 'scm-branch',
        header: t('Source control branch/tag/commit'),
        type: 'text',
        value: (environment) => environment.scm_branch,
        sort: disableSort ? undefined : 'scm_branch',
      },
      {
        id: 'inventory',
        header: t('Inventory'),
        type: 'text',
        value: (environment) => environment.summary_fields?.inventory?.name,
        sort: disableSort ? undefined : 'inventory__name',
      },
      {
        id: 'credentials',
        header: t('Credentials'),
        type: 'labels',
        value: (environment) =>
          environment.summary_fields?.credentials?.map((credential) => credential.name),
      },
      createdColumn,
      modifiedColumn,
    ],
    [createdColumn, descriptionColumn, disableSort, idColumn, modifiedColumn, nameColumn, t]
  );
}
