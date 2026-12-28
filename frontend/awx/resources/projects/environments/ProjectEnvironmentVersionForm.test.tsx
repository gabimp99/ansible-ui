import { PageDialogProvider } from '@ansible/ansible-ui-framework';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../common/api/awx-utils';
import { AwxRoute } from '../../../main/AwxRoutes';
import {
  ChangeProjectEnvironmentVersion,
  PromoteProjectEnvironment,
} from './ProjectEnvironmentVersionForm';

const pageNavigate = vi.fn();
const addAlert = vi.fn();
vi.mock('@ansible/ansible-ui-framework', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@ansible/ansible-ui-framework')>()),
  usePageNavigate: () => pageNavigate,
  usePageAlertToaster: () => ({ addAlert }),
}));

const newCommit = 'a'.repeat(40);
const oldCommit = 'b'.repeat(40);
const environment = (id: number, name: string, fields: object = {}, summary: object = {}) => ({
  id,
  name,
  project: 7,
  scm_branch: 'v1',
  requires_approval: false,
  ...fields,
  summary_fields: {
    project: { id: 7, name: 'Demo' },
    user_capabilities: { change_version: true },
    ...summary,
  },
});
const deployment = (id: number, name: string, scm_revision: string) => ({
  id,
  job: id + 90,
  scm_branch: 'develop',
  scm_revision,
  finished: '2026-01-01T10:00:00Z',
  summary_fields: { job_template: { id, name } },
});
const environments = [
  environment(1, 'Staging', { scm_branch: 'develop' }),
  environment(2, 'Production', { requires_approval: true }),
  environment(3, 'QA'),
  environment(4, 'Demo', {}, { user_capabilities: { change_version: false } }),
  environment(5, 'Training', { scm_branch: newCommit }),
  environment(6, 'Backup', {}, { pending_version: { id: 3 } }),
];

let body: unknown;
const saveVersion = (id: number, name: string, status: string) =>
  http.post(awxAPI`/project_environments/${id.toString()}/versions/`, async ({ request }) => {
    body = await request.json();
    return HttpResponse.json(
      {
        id: 30,
        status,
        scm_branch: 'develop',
        scm_revision: newCommit,
        summary_fields: { environment: { id, name } },
      },
      { status: 201 }
    );
  });

const server = setupServer(
  http.get(awxAPI`/project_environments/`, () =>
    HttpResponse.json({ count: environments.length, results: environments })
  ),
  http.get(awxAPI`/project_environments/1/`, () => HttpResponse.json(environments[0])),
  http.get(awxAPI`/project_environments/2/`, () => HttpResponse.json(environments[1])),
  http.get(awxAPI`/project_environments/1/deployments/`, () =>
    HttpResponse.json({
      count: 3,
      results: [
        deployment(1, 'Web', newCommit),
        deployment(2, 'Cache', newCommit),
        deployment(3, 'Database', oldCommit),
      ],
    })
  )
);
beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
beforeEach(() => {
  body = undefined;
  pageNavigate.mockClear();
  addAlert.mockClear();
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderForm(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <PageDialogProvider>
        <Routes>
          <Route path="/environments/:id/promote" element={<PromoteProjectEnvironment />} />
          <Route
            path="/environments/:id/change-version"
            element={<ChangeProjectEnvironmentVersion />}
          />
        </Routes>
      </PageDialogProvider>
    </MemoryRouter>
  );
}

describe('PromoteProjectEnvironment', { timeout: 30000 }, () => {
  it('should request the deployed version in an environment that needs approval', async () => {
    server.use(saveVersion(2, 'Production', 'pending'));
    const user = userEvent.setup();
    renderForm('/environments/1/promote');
    // The most recent one is selected, and it is the same for two job templates
    expect(await screen.findByRole('button', { name: /develop \(aaaaaaaa\)/ })).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Select environment/ }));
    expect(await screen.findByRole('option', { name: /Production/ })).toHaveTextContent(
      'Now uses v1'
    );
    expect(screen.queryByRole('option', { name: /Staging/ })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Demo/ })).toHaveTextContent('permission');
    expect(screen.getByRole('option', { name: /Training/ })).toHaveTextContent('already uses');
    expect(screen.getByRole('option', { name: /Backup/ })).toHaveTextContent('waits for approval');
    await user.click(screen.getByRole('option', { name: /Production/ }));
    expect(await screen.findByText('Production requires approval.')).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'Sprint 12');
    await user.click(screen.getByRole('button', { name: 'Promote' }));

    await waitFor(() =>
      expect(pageNavigate).toHaveBeenCalledWith(AwxRoute.ProjectEnvironmentVersions, {
        params: { id: 2 },
      })
    );
    expect(body).toEqual({
      source_environment: 1,
      scm_revision: newCommit,
      description: 'Sprint 12',
    });
    expect(addAlert).toHaveBeenCalledWith(expect.objectContaining({ variant: 'info' }));
  });

  it.each([
    [['Environment Production already has a version.'], /already has a version/],
    [{ source_environment: ['It already uses this version.'] }, /already uses this version/],
  ])('should show the errors that are not about an input: %j', async (error, text) => {
    server.use(
      http.post(awxAPI`/project_environments/2/versions/`, () =>
        HttpResponse.json(error, { status: 400 })
      )
    );
    const user = userEvent.setup();
    renderForm('/environments/1/promote');
    await user.click(await screen.findByRole('button', { name: /Select environment/ }));
    await user.click(await screen.findByRole('option', { name: /Production/ }));
    await user.click(screen.getByRole('button', { name: 'Promote' }));
    expect(await screen.findByText(text)).toBeVisible();
    expect(pageNavigate).not.toHaveBeenCalled();
  });

  it('should promote what another job template deployed', async () => {
    server.use(saveVersion(3, 'QA', 'applied'));
    const user = userEvent.setup();
    renderForm('/environments/1/promote');
    await user.click(await screen.findByRole('button', { name: /develop \(aaaaaaaa\)/ }));
    expect(await screen.findByRole('option', { name: /aaaaaaaa/ })).toHaveTextContent('Web, Cache');
    await user.click(screen.getByRole('option', { name: /bbbbbbbb/ }));
    await user.click(screen.getByRole('button', { name: /Select environment/ }));
    await user.click(await screen.findByRole('option', { name: /QA/ }));
    expect(await screen.findByText('The version of QA changes now.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Promote' }));
    await waitFor(() => expect(addAlert).toHaveBeenCalled());
    expect(body).toMatchObject({ scm_revision: oldCommit });
    expect(addAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'success',
        children: 'Launch your job templates to deploy it.',
      })
    );
  });

  it('should tell that nothing is deployed', async () => {
    server.use(
      http.get(awxAPI`/project_environments/1/deployments/`, () =>
        HttpResponse.json({ count: 0, results: [] })
      )
    );
    renderForm('/environments/1/promote');
    expect(await screen.findByText('Nothing is deployed in this environment yet')).toBeVisible();
  });

  it('should show the error of the API', async () => {
    server.use(
      http.post(awxAPI`/project_environments/3/versions/`, () =>
        HttpResponse.json({ scm_revision: ['It is not deployed anymore.'] }, { status: 400 })
      )
    );
    const user = userEvent.setup();
    renderForm('/environments/1/promote');
    await user.click(await screen.findByRole('button', { name: /Select environment/ }));
    await user.click(await screen.findByRole('option', { name: /QA/ }));
    await user.click(screen.getByRole('button', { name: 'Promote' }));
    expect(await screen.findByText('It is not deployed anymore.')).toBeVisible();
    expect(pageNavigate).not.toHaveBeenCalled();
  });
});

describe('ChangeProjectEnvironmentVersion', { timeout: 30000 }, () => {
  it('should request another branch, and need one', async () => {
    server.use(saveVersion(2, 'Production', 'pending'));
    const user = userEvent.setup();
    renderForm('/environments/2/change-version');
    const submit = await screen.findByRole('button', { name: 'Request version' });
    await user.click(submit);
    expect(body).toBeUndefined();
    await user.type(screen.getByRole('textbox', { name: /Source control branch/ }), 'v2');
    await user.click(submit);
    await waitFor(() => expect(pageNavigate).toHaveBeenCalled());
    expect(body).toEqual({ scm_branch: 'v2', description: '' });
  });
});
