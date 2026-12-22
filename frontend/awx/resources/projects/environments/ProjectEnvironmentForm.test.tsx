import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../common/api/awx-utils';
import { AwxRoute } from '../../../main/AwxRoutes';
import { CreateProjectEnvironment, EditProjectEnvironment } from './ProjectEnvironmentForm';

const pageNavigate = vi.fn();
vi.mock('@ansible/ansible-ui-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ansible/ansible-ui-framework')>()),
  usePageNavigate: () => pageNavigate,
}));

const server = setupServer(
  http.options(awxAPI`/project_environments/`, () => HttpResponse.json({ actions: { POST: {} } })),
  http.get(awxAPI`/projects/7/`, () => HttpResponse.json({ id: 7, name: 'Demo' })),
  http.get(awxAPI`/project_environments/1/`, () =>
    HttpResponse.json({
      id: 1,
      name: 'Production',
      description: 'Live',
      project: 7,
      scm_branch: 'v1.2',
      summary_fields: { project: { id: 7, name: 'Demo' } },
    })
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
beforeEach(() => pageNavigate.mockClear());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderForm(path: string, url: string, element: ReactElement) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={path} element={element} />
      </Routes>
    </MemoryRouter>
  );
}

const renderCreate = () =>
  renderForm(
    '/projects/:id/environments/create',
    '/projects/7/environments/create',
    <CreateProjectEnvironment />
  );

const branchInput = { name: /Source control branch/ };

describe('CreateProjectEnvironment', () => {
  it('should create the environment in the project and go back to the list', async () => {
    let body: unknown;
    server.use(
      http.post(awxAPI`/projects/7/environments/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 3 }, { status: 201 });
      })
    );
    const user = userEvent.setup();
    renderCreate();
    await user.type(await screen.findByRole('textbox', { name: /Name/ }), 'Staging');
    await user.type(screen.getByRole('textbox', branchInput), 'develop');
    await user.click(screen.getByRole('button', { name: 'Create environment' }));

    await waitFor(() =>
      expect(pageNavigate).toHaveBeenCalledWith(AwxRoute.ProjectEnvironments, {
        params: { id: '7' },
      })
    );
    expect(body).toEqual({ name: 'Staging', description: '', scm_branch: 'develop' });
  });

  it('should require a branch', async () => {
    const onPost = vi.fn();
    server.use(
      http.post(awxAPI`/projects/7/environments/`, () => {
        onPost();
        return HttpResponse.json({ id: 3 }, { status: 201 });
      })
    );
    const user = userEvent.setup();
    renderCreate();
    await user.type(await screen.findByRole('textbox', { name: /Name/ }), 'Staging');
    const submit = screen.getByRole('button', { name: 'Create environment' });
    await user.click(submit);
    expect(onPost).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', branchInput), 'develop');
    await user.click(submit);
    await waitFor(() => expect(onPost).toHaveBeenCalledTimes(1));
  });

  it('should show the errors of the API', async () => {
    server.use(
      http.post(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json(
          { __all__: ['Project environment with this Project and Name already exists.'] },
          { status: 400 }
        )
      )
    );
    const user = userEvent.setup();
    renderCreate();
    await user.type(await screen.findByRole('textbox', { name: /Name/ }), 'Production');
    await user.type(screen.getByRole('textbox', branchInput), 'develop');
    await user.click(screen.getByRole('button', { name: 'Create environment' }));
    expect(await screen.findByText(/already exists/)).toBeInTheDocument();
    expect(pageNavigate).not.toHaveBeenCalled();
  });
});

describe('EditProjectEnvironment', () => {
  it('should change the branch of the environment', async () => {
    let body: unknown;
    server.use(
      http.patch(awxAPI`/project_environments/1/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 1 });
      })
    );
    const user = userEvent.setup();
    renderForm(
      '/projects/:id/environments/:environment_id/edit',
      '/projects/7/environments/1/edit',
      <EditProjectEnvironment />
    );
    const branch = await screen.findByRole('textbox', branchInput);
    expect(branch).toHaveValue('v1.2');
    await user.clear(branch);
    await user.type(branch, 'v1.3');
    await user.click(screen.getByRole('button', { name: 'Save environment' }));

    await waitFor(() => expect(pageNavigate).toHaveBeenCalled());
    expect(body).toEqual({ name: 'Production', description: 'Live', scm_branch: 'v1.3' });
  });
});
