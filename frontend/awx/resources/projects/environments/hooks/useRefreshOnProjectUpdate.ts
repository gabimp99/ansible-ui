import { useCallback } from 'react';
import { useAwxWebSocketSubscription } from '../../../../common/useAwxWebSocket';

/** The commit and the playbooks of an environment are known when an update of its project finishes. */
export function useRefreshOnProjectUpdate(projectId: number | undefined, refresh: () => unknown) {
  const handleWebSocketMessage = useCallback(
    (message: unknown) => {
      const { type, project_id } = (message ?? {}) as { type?: string; project_id?: number };
      if (type === 'project_update' && project_id === projectId) void refresh();
    },
    [projectId, refresh]
  );
  useAwxWebSocketSubscription(
    { control: ['limit_reached_1'], jobs: ['status_changed'] },
    handleWebSocketMessage
  );
}
