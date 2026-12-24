import { PageDialogProvider } from '@ansible/ansible-ui-framework';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { awxAPI } from '../../../common/api/awx-utils';
import { ProjectEnvironments } from './ProjectEnvironments';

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
    user_capabilities: { edit: canEdit, delete: canEdit, use: canEdit, admin: canEdit },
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

  it('should delete an environment after confirmation', { timeout: 15000 }, async () => {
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
