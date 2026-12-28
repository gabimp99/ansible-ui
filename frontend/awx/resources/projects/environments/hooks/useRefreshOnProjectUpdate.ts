import { useCallback, useEffect, useRef } from 'react';
import { useAwxWebSocketSubscription } from '../../../../common/useAwxWebSocket';

const finalStatuses = ['successful', 'failed', 'error', 'canceled'];

/** The commit and the playbooks of an environment are known when an update of its project finishes. */
export function useRefreshOnProjectUpdate(projectId: number | undefined, refresh: () => unknown) {
  // Another callback would subscribe again, and the messages in between would be lost
  const latest = useRef({ projectId, refresh });
  useEffect(() => {
    latest.current = { projectId, refresh };
  }, [projectId, refresh]);
  const handleWebSocketMessage = useCallback((message: unknown) => {
    const { type, project_id, status } = (message ?? {}) as {
      type?: string;
      project_id?: number;
      status?: string;
    };
    if (type !== 'project_update' || !finalStatuses.includes(status ?? '')) return;
    if (project_id === latest.current.projectId) void latest.current.refresh();
  }, []);
  useAwxWebSocketSubscription(
    { control: ['limit_reached_1'], jobs: ['status_changed'] },
    handleWebSocketMessage
  );
}
