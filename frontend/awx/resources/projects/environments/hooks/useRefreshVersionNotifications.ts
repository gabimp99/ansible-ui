import { useCallback } from 'react';
import { useSWRConfig } from 'swr';
import { awxAPI } from '../../../../common/api/awx-utils';

/** Refreshes the notifications of the versions to approve, instead of waiting for the next poll. */
export function useRefreshVersionNotifications() {
  const { mutate } = useSWRConfig();
  return useCallback(() => {
    const url = awxAPI`/project_environment_versions/`;
    void mutate((key) => typeof key === 'string' && key.split('?')[0] === url);
  }, [mutate]);
}
