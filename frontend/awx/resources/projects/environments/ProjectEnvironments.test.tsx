import { PageDialogProvider } from '@ansible/ansible-ui-framework';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../common/api/awx-utils';
import { ProjectEnvironments } from './ProjectEnvironments';

const refreshNotifications = vi.fn();
vi.mock('./hooks/useRefreshVersionNotifications', () => ({
  useRefreshVersionNotifications: () => refreshNotifications,
}));

const environment = (
  id: number,
  name: string,
  scm_branch: string,
  canEdit: boolean,
  fields?: object
) => ({
  id,
  type: 'project_environment',
  name,
  description: '',
  project: 7,
  scm_branch,
  summary_fields: {
    project: { id: 7, name: 'Demo' },
    user_capabilities: {
      edit: canEdit,
      delete: canEdit,
      use: canEdit,
      admin: canEdit,
      change_version: canEdit,
    },
  },
  status: 'successful',
  ...fields,
});

const server = setupServer(
  http.options(awxAPI`/projects/7/environments/`, () =>
    HttpResponse.json({ actions: { GET: {}, POST: {} } })
  ),
  http.get(awxAPI`/projects/7/environments/`, () =>
    HttpResponse.json({
      count: 2,
      results: [
        environment(1, 'Production', 'v1.2', true),
        environment(2, 'Staging', 'develop', false),
      ],
    })
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/projects/7/environments']}>
      <PageDialogProvider>
        <Routes>
          <Route path="/projects/:id/environments" element={<ProjectEnvironments />} />
        </Routes>
      </PageDialogProvider>
    </MemoryRouter>
  );
}

async function findRow(name: string) {
  const row = (await screen.findByText(name)).closest('tr');
  if (!row) throw new Error(`There is no row for ${name}`);
  return row;
}

describe('ProjectEnvironments', () => {
  it('should list the environments of the project with their branch', async () => {
    renderPage();
    expect(await findRow('Production')).toHaveTextContent('v1.2');
    expect(await findRow('Staging')).toHaveTextContent('develop');
  });

  it('should show which branches could not be updated', async () => {
    server.use(
      http.get(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json({
          count: 3,
          results: [
            environment(1, 'Production', 'v1.2', true),
            environment(2, 'Staging', 'develop', true, { status: 'failed' }),
            environment(3, 'QA', 'qa', true, { status: 'never updated' }),
          ],
        })
      )
    );
    renderPage();
    expect(await findRow('Production')).toHaveTextContent('Success');
    expect(await findRow('Staging')).toHaveTextContent('Failed');
    expect(await findRow('QA')).toHaveTextContent('Never updated');
  });

  it('should show what is deployed and what waits for approval', async () => {
    const summary_fields = {
      project: { id: 7, name: 'Demo' },
      user_capabilities: { change_version: true },
      last_deployment: {
        job: 90,
        scm_branch: 'v1.2',
        scm_revision: 'a'.repeat(40),
        finished: '2026-01-01T10:00:00Z',
        is_current: false,
      },
      pending_version: { id: 5, scm_branch: 'v1.3', scm_revision: '' },
    };
    server.use(
      http.get(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json({
          count: 2,
          results: [
            environment(1, 'Production', 'v1.2', true, { summary_fields }),
            environment(2, 'Staging', 'develop', true),
          ],
        })
      )
    );
    const user = userEvent.setup();
    renderPage();
    const production = await findRow('Production');
    expect(production).toHaveTextContent('Pending approval');
    expect(production).toHaveTextContent('Outdated');
    expect(within(production).getByText('v1.2 (aaaaaaaa)')).toBeInTheDocument();
    const staging = await findRow('Staging');
    expect(staging).not.toHaveTextContent(/Pending approval|Outdated/);

    const kebab = { name: 'kebab dropdown toggle' };
    await user.click(within(production).getByRole('button', kebab));
    expect(await screen.findByRole('menuitem', { name: 'Promote' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Change version' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    await user.click(within(production).getByRole('button', kebab));
    await user.click(within(staging).getByRole('button', kebab));
    expect(await screen.findByRole('menuitem', { name: 'Promote' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('should delete an environment after confirmation', { timeout: 30000 }, async () => {
    const deleted: string[] = [];
    server.use(
      http.delete(awxAPI`/project_environments/1/`, ({ request }) => {
        deleted.push(new URL(request.url).pathname);
        return new HttpResponse(null, { status: 204 });
      })
    );
    const user = userEvent.setup();
    renderPage();
    const row = await findRow('Production');
    await user.click(within(row).getByRole('button', { name: 'kebab dropdown toggle' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete environment' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Yes, I confirm/ }));
    await user.click(within(dialog).getByRole('button', { name: /^Delete environment/ }));
    await waitFor(() => expect(deleted).toEqual([awxAPI`/project_environments/1/`]));
    await waitFor(() => expect(refreshNotifications).toHaveBeenCalled());
  });

  it('should offer to create the first environment only to users who are allowed to', async () => {
    server.use(
      http.get(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json({ count: 0, results: [] })
      )
    );
    renderPage();
    expect(await screen.findByText('No environments yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create environment' })).toBeInTheDocument();
  });

  it('should explain the missing permission in the empty state', async () => {
    server.use(
      http.options(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json({ actions: { GET: {} } })
      ),
      http.get(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json({ count: 0, results: [] })
      )
    );
    renderPage();
    expect(
      await screen.findByText(/do not have permission to create an environment/)
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Create environment' })).not.toBeInTheDocument();
  });
});
