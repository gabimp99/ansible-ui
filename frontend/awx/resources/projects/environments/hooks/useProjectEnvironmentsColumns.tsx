import { ITableColumn, TextCell, useGetPageUrl } from '@ansible/ansible-ui-framework';
import {
  useCreatedColumn,
  useDescriptionColumn,
  useIdColumn,
  useModifiedColumn,
  useNameColumn,
} from '@ansible/common-ui/columns';
import { StatusCell } from '@ansible/common-ui/Status';
import { Label, LabelGroup } from '@patternfly/react-core';
import { LockIcon } from '@patternfly/react-icons';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { DeployedVersion } from '../components/DeployedVersion';
import { formatEnvironmentVersion } from '../projectEnvironmentUtils';

export function useProjectEnvironmentsColumns(options?: {
  disableLinks?: boolean;
  disableSort?: boolean;
}) {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const { disableLinks, disableSort } = options ?? {};

  const nameTo = useCallback(
    (environment: ProjectEnvironment) =>
      getPageUrl(AwxRoute.ProjectEnvironmentDetails, { params: { id: environment.id } }),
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
        id: 'status',
        header: t('Status'),
        cell: (environment) =>
          environment.missing_resources ? (
            <Label status="danger">{t('Missing resources')}</Label>
          ) : (
            <StatusCell status={environment.status?.replace(' ', '-')} />
          ),
        sort: disableSort ? undefined : 'status',
      },
      descriptionColumn,
      {
        id: 'scm-branch',
        header: t('Source control branch/tag/commit'),
        cell: (environment) => (
          <LabelGroup>
            <TextCell text={formatEnvironmentVersion(environment)} />
            {environment.summary_fields?.pending_version && (
              <Label status="warning" key="pending">
                {t('Pending approval')}
              </Label>
            )}
          </LabelGroup>
        ),
        value: (environment) => environment.scm_branch,
        sort: disableSort ? undefined : 'scm_branch',
      },
      {
        id: 'deployed',
        header: t('Deployed'),
        cell: (environment) =>
          environment.summary_fields?.last_deployment && (
            <DeployedVersion
              deployment={environment.summary_fields.last_deployment}
              disableLinks={disableLinks}
            />
          ),
        value: (environment) => environment.summary_fields?.last_deployment?.scm_revision,
      },
      {
        id: 'inventory',
        header: t('Inventory'),
        cell: (environment) => (
          <TextCell
            text={environment.summary_fields?.inventory?.name}
            icon={environment.locked ? <LockIcon title={t('Locked')} /> : undefined}
          />
        ),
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
    [
      createdColumn,
      descriptionColumn,
      disableLinks,
      disableSort,
      idColumn,
      modifiedColumn,
      nameColumn,
      t,
    ]
  );
}
