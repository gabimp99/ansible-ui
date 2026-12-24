import { PageDialogProvider } from '@ansible/ansible-ui-framework';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../../common/api/awx-utils';
import { ProjectEnvironmentDetails } from './ProjectEnvironmentDetails';
import { ProjectEnvironmentPage } from './ProjectEnvironmentPage';
import { ProjectEnvironmentTeamAccess } from './ProjectEnvironmentTeamAccess';
import { ProjectEnvironmentUserAccess } from './ProjectEnvironmentUserAccess';

vi.mock('@ansible/ansible-ui-framework/components/DataEditor', () => ({
  DataEditor: () => null,
}));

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
  missing_resources: false,
  status: 'successful',
  created: '2026-01-01T10:00:00Z',
  modified: '2026-01-01T10:00:00Z',
  summary_fields: {
    project: { id: 7, name: 'Demo' },
    inventory: { id: 8, name: 'Production servers', kind: '' },
    credentials: [{ id: 11, name: 'Production SSH', credential_type: 1 }],
    user_capabilities: { edit: false, delete: false, use: true, admin: false },
  },
};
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
    for (const name of ['Details', 'User Access', 'Team Access']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    for (const text of ['v1.2', 'Production servers', 'Production SSH', 'Locked', 'Protected']) {
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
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
