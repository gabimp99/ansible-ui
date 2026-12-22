/* eslint-disable i18next/no-literal-string */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { FormProvider, useForm } from 'react-hook-form';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PageFormPlaybookSelect } from './PageFormPlaybookSelect';

const server = setupServer(
  http.get(
    ({ request }) => request.url.includes('/api/v2/projects/1/playbooks/'),
    () => HttpResponse.json(['hello_world.yml', 'test.yml'])
  ),
  http.get(
    ({ request }) => request.url.includes('/api/v2/project_environments/2/playbooks/'),
    () => HttpResponse.json(['only_in_release.yml'])
  ),
  http.get(
    ({ request }) => request.url.includes('/api/v2/project_environments/3/playbooks/'),
    () => HttpResponse.json([])
  )
);

function TestWrapper({ children, playbook }: { children: React.ReactNode; playbook?: string }) {
  const methods = useForm({
    defaultValues: { project: 1, playbook },
  });
  return <FormProvider {...methods}>{children}</FormProvider>;
}

describe('PageFormPlaybookSelect', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('should render Playbook label', async () => {
    render(
      <TestWrapper>
        <PageFormPlaybookSelect name="playbook" label="Playbook" watch="project" />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Playbook')).toBeInTheDocument();
    });
  });

  it('should render with custom label', async () => {
    render(
      <TestWrapper>
        <PageFormPlaybookSelect name="playbook" label="Select playbook" watch="project" />
      </TestWrapper>
    );

    await waitFor(() => {
      expect(screen.getByText('Select playbook')).toBeInTheDocument();
    });
  });

  it.each([
    { environmentId: null, playbook: 'test.yml', option: 'hello_world.yml', isMissing: false },
    { environmentId: 2, playbook: 'test.yml', option: 'only_in_release.yml', isMissing: true },
    // Without playbooks because its branch was not updated yet
    { environmentId: 3, playbook: 'test.yml', option: 'hello_world.yml', isMissing: false },
  ])(
    'should list the playbooks of environment $environmentId',
    async ({ environmentId, playbook, option, isMissing }) => {
      const user = userEvent.setup();
      render(
        <TestWrapper playbook={playbook}>
          <PageFormPlaybookSelect
            name="playbook"
            label="Playbook"
            watch="project"
            environmentId={environmentId}
          />
        </TestWrapper>
      );
      if (isMissing) await screen.findByText(/not in the branch of the project environment/);
      const toggle = await screen.findByRole('button', { name: /toggle/i });
      await waitFor(() => expect(toggle).toBeEnabled());
      await user.click(toggle);
      expect(await screen.findByRole('option', { name: option })).toBeInTheDocument();
      expect(screen.queryByText(/not in the branch/) !== null).toBe(isMissing);
    }
  );
});
