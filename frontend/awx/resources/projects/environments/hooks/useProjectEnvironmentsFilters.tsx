import { IToolbarFilter, ToolbarFilterType } from '@ansible/ansible-ui-framework';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useDescriptionToolbarFilter,
  useNameToolbarFilter,
} from '../../../../common/awx-toolbar-filters';

export function useProjectEnvironmentsFilters() {
  const { t } = useTranslation();
  const nameFilter = useNameToolbarFilter();
  const descriptionFilter = useDescriptionToolbarFilter();
  return useMemo<IToolbarFilter[]>(
    () => [
      nameFilter,
      descriptionFilter,
      {
        key: 'scm-branch',
        label: t('Source control branch/tag/commit'),
        type: ToolbarFilterType.MultiText,
        query: 'scm_branch__icontains',
        comparison: 'contains',
      },
    ],
    [descriptionFilter, nameFilter, t]
  );
}
