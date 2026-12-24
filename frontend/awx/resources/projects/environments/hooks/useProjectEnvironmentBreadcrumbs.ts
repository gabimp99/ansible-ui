import { ICatalogBreadcrumb, useGetPageUrl } from '@ansible/ansible-ui-framework';
import { useTranslation } from 'react-i18next';
import { AwxRoute } from '../../../../main/AwxRoutes';

type Parents = {
  project?: { id: number | string; name?: string };
  environment?: ParentEnvironment;
};
type ParentEnvironment = { id: number; name: string };

/** The breadcrumbs of a page of a project environment. */
export function useProjectEnvironmentBreadcrumbs(
  { project, environment }: Parents,
  ...lastItems: ICatalogBreadcrumb[]
): ICatalogBreadcrumb[] {
  const { t } = useTranslation();
  const getPageUrl = useGetPageUrl();
  const params = { id: project?.id ?? '' };
  return [
    { label: t('Projects'), to: getPageUrl(AwxRoute.Projects) },
    { label: project?.name ?? '', to: getPageUrl(AwxRoute.ProjectDetails, { params }) },
    { label: t('Environments'), to: getPageUrl(AwxRoute.ProjectEnvironments, { params }) },
    ...(environment
      ? [
          {
            label: environment.name,
            to: getPageUrl(AwxRoute.ProjectEnvironmentDetails, { params: { id: environment.id } }),
          },
        ]
      : []),
    ...lastItems,
  ];
}
