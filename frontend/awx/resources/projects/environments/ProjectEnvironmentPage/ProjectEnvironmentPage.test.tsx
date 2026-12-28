import { PageDialogProvider } from '@ansible/ansible-ui-framework';
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../../common/api/awx-utils';
import { useAwxWebSocketSubscription } from '../../../../common/useAwxWebSocket';
import { useAwxNotifications } from '../../../../main/AwxMasthead';
import { ProjectEnvironmentDeployments } from './ProjectEnvironmentDeployments';
import { ProjectEnvironmentDetails } from './ProjectEnvironmentDetails';
import { ProjectEnvironmentPage } from './ProjectEnvironmentPage';
import { ProjectEnvironmentTeamAccess } from './ProjectEnvironmentTeamAccess';
import { ProjectEnvironmentUserAccess } from './ProjectEnvironmentUserAccess';
import { ProjectEnvironmentVersions } from './ProjectEnvironmentVersions';

vi.mock('@ansible/ansible-ui-framework/components/DataEditor', () => ({
  DataEditor: () => null,
}));

vi.mock('../../../../common/useAwxWebSocket', () => ({ useAwxWebSocketSubscription: vi.fn() }));

const environment = {
  id: 1,
  type: 'project_environment',
  name: 'Production',
  description: 'Live',
  project: 7,
  scm_branch: 'v1.2',
  inventory: 8,
  extra_vars: 'replicas: 5',
  locked: true,
  protected: true,
  requires_approval: true,
  missing_resources: false,
  status: 'successful',
  created: '2026-01-01T10:00:00Z',
  modified: '2026-01-01T10:00:00Z',
  summary_fields: {
    project: { id: 7, name: 'Demo' },
    inventory: { id: 8, name: 'Production servers', kind: '' },
    credentials: [{ id: 11, name: 'Production SSH', credential_type: 1 }],
    pending_version: { id: 22, scm_branch: 'v1.3', scm_revision: 'b'.repeat(40), pinned: true },
    last_deployment: {
      job: 90,
      scm_branch: 'v1.2',
      scm_revision: 'a'.repeat(40),
      finished: '2026-01-01T10:00:00Z',
      is_current: true,
    },
    user_capabilities: {
      edit: true,
      delete: false,
      use: true,
      admin: false,
      change_version: true,
      approve: true,
    },
  },
};
const version = (id: number, fields: object, canDecide = false) => ({
  id,
  type: 'project_environment_version',
  environment: 1,
  kind: 'edit',
  status: 'applied',
  is_current: false,
  scm_branch: 'v1.2',
  scm_revision: 'a'.repeat(40),
  pinned: true,
  description: '',
  created: '2026-01-01T10:00:00Z',
  finished: '2026-01-01T10:00:00Z',
  summary_fields: {
    environment: { id: 1, name: 'Production', scm_branch: 'v1.2' },
    project: { id: 7, name: 'Demo' },
    created_by: { id: 3, username: 'dana' },
    user_capabilities: { approve: canDecide, cancel: canDecide },
  },
  ...fields,
});
const pending = {
  status: 'pending',
  scm_branch: 'v1.3',
  scm_revision: 'b'.repeat(40),
  finished: null,
};
const versions = (...results: object[]) =>
  http.get(awxAPI`/project_environments/1/versions/`, () =>
    HttpResponse.json({ count: results.length, results })
  );
const requests: URL[] = [];
const recordRequest = ({ request }: { request: Request }) => {
  requests.push(new URL(request.url));
  return HttpResponse.json({ count: 0, results: [] });
};

const server = setupServer(
  http.get(awxAPI`/project_environments/1/`, () => HttpResponse.json(environment)),
  http.get('*/role_definitions/', () => HttpResponse.json({ count: 0, results: [] })),
  http.get('*/role_user_access/*', recordRequest),
  http.get('*/role_team_assignments/', recordRequest)
);
beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterEach(() => {
  server.resetHandlers();
  requests.length = 0;
});
afterAll(() => server.close());

function renderPage(tab: string) {
  render(
    <MemoryRouter initialEntries={[`/projects/environments/1/${tab}`]}>
      <PageDialogProvider>
        <Routes>
          <Route path="/projects/environments/:id" element={<ProjectEnvironmentPage />}>
            <Route path="details" element={<ProjectEnvironmentDetails />} />
            <Route path="deployments" element={<ProjectEnvironmentDeployments />} />
            <Route path="versions" element={<ProjectEnvironmentVersions />} />
            <Route path="user-access" element={<ProjectEnvironmentUserAccess />} />
            <Route path="team-access" element={<ProjectEnvironmentTeamAccess />} />
          </Route>
        </Routes>
      </PageDialogProvider>
    </MemoryRouter>
  );
}

describe('ProjectEnvironmentPage', () => {
  it('should show the details and the tabs to manage access', async () => {
    renderPage('details');
    expect(await screen.findByRole('heading', { name: 'Production' })).toBeInTheDocument();
    for (const name of ['Details', 'Deployments', 'Versions', 'User Access', 'Team Access']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'v1.3 (bbbbbbbb) is pending approval' })).toBeVisible();
    expect(screen.getByText('v1.2 (aaaaaaaa)')).toBeInTheDocument();
    expect(screen.getByText('Versions need approval')).toBeInTheDocument();
    for (const text of ['v1.2', 'Production servers', 'Production SSH', 'Locked', 'Protected']) {
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
  });

  it('should refresh the details when an update of the project finishes', async () => {
    let status = 'pending';
    let count = 0;
    server.use(
      http.get(awxAPI`/project_environments/1/`, () => {
        count += 1;
        return HttpResponse.json({ ...environment, status });
      })
    );
    renderPage('details');
    expect(await screen.findByText('Pending')).toBeInTheDocument();
    status = 'successful';
    const send = (message: object) =>
      act(() => vi.mocked(useAwxWebSocketSubscription).mock.lastCall?.[1](message));
    const before = count;
    send({ type: 'project_update', project_id: 8, status: 'successful' });
    send({ type: 'project_update', project_id: 7, status: 'running' });
    send({ type: 'project_update', project_id: 7, status: 'successful' });
    expect(await screen.findByText('Success')).toBeInTheDocument();
    expect(count).toBe(before + 1);
    // Another callback would handle the last message again
    const callbacks = vi.mocked(useAwxWebSocketSubscription).mock.calls.map((call) => call[1]);
    expect(new Set(callbacks.slice(-2)).size).toBe(1);
  });

  it('should show an error if the environment is not accessible', async () => {
    server.use(
      http.get(awxAPI`/project_environments/1/`, () =>
        HttpResponse.json({ detail: 'You do not have permission' }, { status: 403 })
      )
    );
    renderPage('details');
    expect(await screen.findByRole('button', { name: /Refresh|Go back/ })).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('should list what each job template deployed', async () => {
    const deployment = (id: number, name: string, is_current: boolean | null) => ({
      id,
      job: id === 3 ? null : id + 90,
      scm_branch: 'v1.2',
      scm_revision: 'a'.repeat(40),
      finished: '2026-01-01T10:00:00Z',
      is_current,
      summary_fields: { job_template: { id, name } },
    });
    server.use(
      http.get(awxAPI`/project_environments/1/deployments/`, () =>
        HttpResponse.json({
          count: 3,
          results: [
            deployment(1, 'Web', true),
            deployment(2, 'Database', false),
            deployment(3, 'Cache', null),
          ],
        })
      )
    );
    renderPage('deployments');
    const getRow = async (name: string) => (await screen.findByText(name)).closest('tr');
    expect(await getRow('Web')).toHaveTextContent('Up to date');
    expect(await getRow('Database')).toHaveTextContent('Outdated');
    expect(await getRow('Cache')).toHaveTextContent('Deleted');
    expect(await getRow('Cache')).not.toHaveTextContent(/Up to date|Outdated/);
  });

  it('should approve the version that another person requested', async () => {
    const approved: string[] = [];
    let notificationRequests = 0;
    server.use(
      http.get(awxAPI`/workflow_approvals/`, () => HttpResponse.json({ count: 0, results: [] })),
      http.get(awxAPI`/project_environment_versions/`, () => {
        notificationRequests += 1;
        return HttpResponse.json({ count: 0, results: [] });
      }),
      versions(version(22, pending, true), version(21, { is_current: true })),
      http.post(awxAPI`/project_environment_versions/22/approve/`, ({ request }) => {
        approved.push(new URL(request.url).pathname);
        return HttpResponse.json(version(22, { is_current: true }));
      })
    );
    const user = userEvent.setup();
    renderHook(() => useAwxNotifications(), { wrapper: MemoryRouter });
    renderPage('versions');
    await vi.waitFor(() => expect(notificationRequests).toBe(1));
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('v1.3 (bbbbbbbb)');
    expect(dialog).toHaveTextContent('It replaces v1.2.');
    await user.click(within(dialog).getByRole('checkbox', { name: /Yes, I confirm/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await vi.waitFor(() => expect(approved).toHaveLength(1));
    // The masthead does not wait for the next poll
    await vi.waitFor(() => expect(notificationRequests).toBe(2));
  });

  it('should not let users approve their own version', async () => {
    server.use(versions(version(22, pending)));
    renderPage('versions');
    for (const name of ['Approve', 'Deny']) {
      expect(await screen.findByRole('button', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('should go back to a previous version', async () => {
    let body: unknown;
    server.use(
      http.get(awxAPI`/project_environments/1/`, () =>
        HttpResponse.json({
          ...environment,
          summary_fields: { ...environment.summary_fields, pending_version: undefined },
        })
      ),
      versions(
        version(21, { is_current: true, scm_branch: 'v1.3', scm_revision: 'b'.repeat(40) }),
        version(20, {})
      ),
      http.post(awxAPI`/project_environments/1/versions/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(version(23, pending), { status: 201 });
      })
    );
    const user = userEvent.setup();
    renderPage('versions');
    const row = (await screen.findByText('v1.2 (aaaaaaaa)')).closest('tr') as HTMLElement;
    const goBack = 'Go back to this version';
    if (!within(row).queryByRole('button', { name: goBack })) {
      await user.click(within(row).getByRole('button', { name: 'kebab dropdown toggle' }));
    }
    await user.click(await screen.findByRole('menuitem', { name: goBack }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Another person has to approve it before it is used.');
    await user.click(within(dialog).getByRole('checkbox', { name: /Yes, I confirm/ }));
    await user.click(within(dialog).getByRole('button', { name: goBack }));
    await vi.waitFor(() => expect(body).toEqual({ rollback_to: 20 }));
  });

  it('should list the users with access to the environment', async () => {
    renderPage('user-access');
    expect(await screen.findByText(/list of users with access/)).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(requests[0]?.pathname).toMatch(/role_user_access\/awx.projectenvironment\/1\/$/)
    );
  });

  it('should list the teams with access to the environment', async () => {
    renderPage('team-access');
    await vi.waitFor(() =>
      expect(Object.fromEntries(requests[0]?.searchParams ?? [])).toMatchObject({
        object_id: '1',
        content_type__api_slug: 'awx.projectenvironment',
      })
    );
  });
});
