import { IToolbarFilter, QueryParams, ToolbarFilterType } from '@ansible/ansible-ui-framework';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useLabelsToolbarFilter,
  useLaunchedByToolbarFilter,
  useSearchToolbarFilter,
  useLimitToolbarFilter,
} from '../../../common/awx-toolbar-filters';
import { useDynamicToolbarFilters } from '../../../common/useDynamicFilters';

export function useJobsFilters(queryParams: QueryParams = {}) {
  const searchFilter = useSearchToolbarFilter();
  const labelsToolbarFilter = useLabelsToolbarFilter();
  const launchedByFilter = useLaunchedByToolbarFilter();
  const limitFilter = useLimitToolbarFilter();
  const { t } = useTranslation();
  const environmentFilter = useMemo<IToolbarFilter>(
    () => ({
      key: 'project-environment',
      label: t('Project environment'),
      type: ToolbarFilterType.MultiText,
      // Only the jobs of job templates have it, the other types of jobs are left out
      query: 'job__project_environment__name__icontains',
      comparison: 'contains',
    }),
    [t]
  );
  const toolBarFilters = useDynamicToolbarFilters({
    optionsPath: 'unified_jobs',
    preSortedKeys: ['search', 'name', 'labels', 'description', 'status', 'launched-by'],
    preFilledValueKeys: {
      name: {
        apiPath: 'unified_jobs',
        queryParams: queryParams,
      },
      id: {
        apiPath: 'unified_jobs',
        queryParams: queryParams,
      },
    },
    additionalFilters: [
      searchFilter,
      labelsToolbarFilter,
      launchedByFilter,
      limitFilter,
      environmentFilter,
    ],
  });

  return toolBarFilters;
}
