import { PageDialogProvider } from '@ansible/ansible-ui-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../common/api/awx-utils';
import type { ProjectEnvironment } from '../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../main/AwxRoutes';
import { CreateProjectEnvironment, EditProjectEnvironment } from './ProjectEnvironmentForm';

type ProjectEnvironmentCapabilities = ProjectEnvironment['summary_fields']['user_capabilities'];

const pageNavigate = vi.fn();
vi.mock('@ansible/ansible-ui-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ansible/ansible-ui-framework')>()),
  usePageNavigate: () => pageNavigate,
}));

vi.mock('@ansible/ansible-ui-framework/components/DataEditor', () => ({
  DataEditor: () => null,
}));

const admin = {
  edit: true,
  delete: true,
  use: true,
  admin: true,
  change_version: true,
  approve: true,
};
const editor = { ...admin, delete: false, admin: false, approve: false };

const getEnvironment = (
  user_capabilities: ProjectEnvironmentCapabilities,
  isLocked = true,
  needsApproval = false
) =>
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
      locked: isLocked,
      requires_approval: needsApproval,
      protected: isLocked || needsApproval,
      status: 'failed',
      summary_fields: {
        project: { id: 7, name: 'Demo' },
        inventory: { id: 8, name: 'Production servers' },
        credentials: [{ id: 11, name: 'Production SSH', credential_type: 1 }],
        user_capabilities,
      },
    })
  );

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
  getEnvironment(admin)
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
  requires_approval: false,
  missing_resources: false,
};
const branchInput = { name: /Source control branch/ };

describe('CreateProjectEnvironment', { timeout: 30000 }, () => {
  it('should create the environment in the project and show it', async () => {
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
      expect(pageNavigate).toHaveBeenCalledWith(AwxRoute.ProjectEnvironmentDetails, {
        params: { id: '3' },
      })
    );
    expect(body).toEqual({
      name: 'Staging',
      description: '',
      scm_branch: 'develop',
      ...emptyResources,
    });
  });

  it('should not undo the version if the credentials failed the first time', async () => {
    let body: unknown;
    server.use(
      http.get(awxAPI`/credentials/`, () =>
        HttpResponse.json({
          count: 1,
          results: [
            {
              id: 11,
              name: 'Production SSH',
              kind: 'ssh',
              inputs: {},
              summary_fields: { credential_type: { id: 1, name: 'Machine' } },
            },
          ],
        })
      ),
      http.post(awxAPI`/projects/7/environments/`, () =>
        HttpResponse.json({ id: 3 }, { status: 201 })
      ),
      http.post(awxAPI`/project_environments/3/credentials/`, () =>
        HttpResponse.json({ detail: 'Not now.' }, { status: 400 })
      ),
      http.patch(awxAPI`/project_environments/3/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 3 });
      })
    );
    const user = userEvent.setup();
    renderCreate();
    await user.type(await screen.findByRole('textbox', { name: /Name/ }), 'Staging');
    await user.type(screen.getByRole('textbox', branchInput), 'develop');
    await user.click(screen.getByText('Select credentials'));
    await user.click(await screen.findByText('Production SSH | Machine'));
    const submit = screen.getByRole('button', { name: 'Create environment' });
    await user.click(submit);
    expect(await screen.findByText(/Not now/)).toBeInTheDocument();
    await user.click(submit);
    await waitFor(() => expect(body).toBeDefined());
    expect(body).toEqual({
      name: 'Staging',
      description: '',
      extra_vars: '',
      missing_resources: false,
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
      extra_vars: 'replicas: 5',
      missing_resources: false,
    });
  });

  it('should only let the admins change what a protected environment protects', async () => {
    server.use(getEnvironment(editor));
    server.use(
      http.get(awxAPI`/inventories/8/`, () => HttpResponse.json({ detail: 'No' }, { status: 403 }))
    );
    let body: unknown;
    server.use(
      http.patch(awxAPI`/project_environments/1/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 1 });
      })
    );
    const user = userEvent.setup();
    renderEdit();
    expect(await screen.findByText('This environment is protected.')).toBeVisible();
    expect(screen.getByRole('textbox', branchInput)).toHaveAttribute('readonly');
    expect(screen.getByRole('checkbox', { name: /Lock the inventory/ })).toBeDisabled();
    expect(document.getElementById('inventory')).toBeDisabled();
    expect(screen.getByText('Production servers')).toBeVisible();

    const description = screen.getByRole('textbox', { name: /Description/ });
    await user.clear(description);
    await user.type(description, 'New');
    await user.click(screen.getByRole('button', { name: 'Save environment' }));
    await waitFor(() => expect(pageNavigate).toHaveBeenCalled());
    // The values that were not changed are not sent, someone else could have changed them
    expect(body).toEqual({
      name: 'Production',
      description: 'New',
      extra_vars: 'replicas: 5',
      missing_resources: false,
    });
  });

  it('should let editors change the branch if it is not protected, but not lock it', async () => {
    server.use(getEnvironment(editor, false));
    renderEdit();
    expect(await screen.findByRole('textbox', branchInput)).not.toHaveAttribute('readonly');
    expect(document.getElementById('inventory')).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /Lock the inventory/ })).toBeDisabled();
    expect(screen.queryByText('This environment is protected.')).not.toBeInTheDocument();
  });

  it('should not let anybody edit the branch if its versions need approval', async () => {
    server.use(getEnvironment(admin, false, true));
    renderEdit();
    expect(await screen.findByRole('textbox', branchInput)).toHaveAttribute('readonly');
    expect(screen.getByText(/It needs approval. Use the actions/)).toBeVisible();
    expect(document.getElementById('inventory')).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /Require approval/ })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /Require approval/ })).toBeChecked();
  });

  it('should only do what is missing after an error', async () => {
    const requests: unknown[] = [];
    server.use(
      http.post(awxAPI`/project_environments/1/credentials/`, async ({ request }) => {
        requests.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
      http.patch(awxAPI`/project_environments/1/`, () => {
        requests.push('environment');
        return requests.length > 2
          ? HttpResponse.json({ id: 1 })
          : HttpResponse.json({ name: ['Not valid.'] }, { status: 400 });
      })
    );
    const user = userEvent.setup();
    renderEdit();
    await user.click(await screen.findByRole('button', { name: /Close Production SSH/ }));
    await user.click(screen.getByRole('button', { name: 'Save environment' }));
    expect(await screen.findByText('Not valid.')).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: /Name/ }), '2');
    await user.click(screen.getByRole('button', { name: 'Save environment' }));
    await waitFor(() => expect(pageNavigate).toHaveBeenCalled());
    expect(requests).toEqual([{ id: 11, disassociate: true }, 'environment', 'environment']);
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
