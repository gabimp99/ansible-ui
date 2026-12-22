import { PageDialogProvider } from '@ansible/ansible-ui-framework';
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

vi.mock('@ansible/ansible-ui-framework/components/DataEditor', () => ({
  DataEditor: () => null,
}));

const server = setupServer(
  ...['inventories', 'credentials', 'credential_types'].flatMap((resource) => [
    http.options(awxAPI`/${resource}/`, () => HttpResponse.json({ actions: {} })),
    http.get(awxAPI`/${resource}/`, () => HttpResponse.json({ count: 0, results: [] })),
  ]),
  http.options(awxAPI`/project_environments/`, () => HttpResponse.json({ actions: { POST: {} } })),
  http.get(awxAPI`/projects/7/`, () => HttpResponse.json({ id: 7, name: 'Demo' })),
  http.get(awxAPI`/inventories/8/`, () => HttpResponse.json({ id: 8, name: 'Production servers' })),
  http.get(awxAPI`/credentials/11/`, () =>
    HttpResponse.json({
      id: 11,
      name: 'Production SSH',
      kind: 'ssh',
      inputs: {},
      summary_fields: { credential_type: { id: 1, name: 'Machine' } },
    })
  ),
  http.get(awxAPI`/project_environments/1/`, () =>
    HttpResponse.json({
      id: 1,
      name: 'Production',
      description: 'Live',
      project: 7,
      scm_branch: 'v1.2',
      inventory: 8,
      extra_vars: 'replicas: 5',
      missing_resources: true,
      locked: true,
      status: 'failed',
      summary_fields: {
        project: { id: 7, name: 'Demo' },
        inventory: { id: 8, name: 'Production servers' },
        credentials: [{ id: 11, name: 'Production SSH', credential_type: 1 }],
      },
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
      <PageDialogProvider>
        <Routes>
          <Route path={path} element={element} />
        </Routes>
      </PageDialogProvider>
    </MemoryRouter>
  );
}

const renderCreate = () =>
  renderForm(
    '/projects/:id/environments/create',
    '/projects/7/environments/create',
    <CreateProjectEnvironment />
  );

const renderEdit = () =>
  renderForm(
    '/projects/:id/environments/:environment_id/edit',
    '/projects/7/environments/1/edit',
    <EditProjectEnvironment />
  );

const emptyResources = {
  inventory: null,
  extra_vars: '',
  locked: false,
  missing_resources: false,
};
const branchInput = { name: /Source control branch/ };

describe('CreateProjectEnvironment', { timeout: 30000 }, () => {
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
    expect(body).toEqual({
      name: 'Staging',
      description: '',
      scm_branch: 'develop',
      ...emptyResources,
    });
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

  it('should require an inventory to lock the environment', async () => {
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
    await user.type(screen.getByRole('textbox', branchInput), 'develop');
    const lock = screen.getByRole('checkbox', { name: /Lock the inventory/ });
    await user.click(lock);
    const submit = screen.getByRole('button', { name: 'Create environment' });
    await user.click(submit);
    expect(screen.getByText('Inventory').closest('.pf-v6-c-form__group')).toHaveTextContent('*');
    expect(onPost).not.toHaveBeenCalled();

    await user.click(lock);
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

describe('EditProjectEnvironment', { timeout: 30000 }, () => {
  it('should change the branch of the environment', async () => {
    let body: unknown;
    server.use(
      http.patch(awxAPI`/project_environments/1/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 1 });
      })
    );
    const user = userEvent.setup();
    renderEdit();
    const branch = await screen.findByRole('textbox', branchInput);
    expect(branch).toHaveValue('v1.2');
    expect(screen.getByText('The last update of v1.2 failed.')).toBeVisible();
    await user.clear(branch);
    await user.type(branch, 'v1.3');
    await user.click(screen.getByRole('button', { name: 'Save environment' }));

    await waitFor(() => expect(pageNavigate).toHaveBeenCalled());
    expect(body).toEqual({
      name: 'Production',
      description: 'Live',
      scm_branch: 'v1.3',
      inventory: 8,
      extra_vars: 'replicas: 5',
      locked: true,
      missing_resources: false,
    });
  });

  it('should warn if a resource was deleted, and detach the removed credentials', async () => {
    const requests: unknown[] = [];
    server.use(
      http.post(awxAPI`/project_environments/1/credentials/`, async ({ request }) => {
        requests.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
      http.patch(awxAPI`/project_environments/1/`, () => {
        requests.push('environment');
        return HttpResponse.json({ id: 1 });
      })
    );
    const user = userEvent.setup();
    renderEdit();
    expect(await screen.findByText(/credential of this environment was deleted/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Close Production SSH/ }));
    await user.click(screen.getByRole('button', { name: 'Save environment' }));
    await waitFor(() => expect(pageNavigate).toHaveBeenCalled());
    expect(requests).toEqual([{ id: 11, disassociate: true }, 'environment']);
  });
});
