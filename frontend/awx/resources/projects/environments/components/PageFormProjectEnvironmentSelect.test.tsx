import { PageDialogProvider, PageForm } from '@ansible/ansible-ui-framework';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { awxAPI } from '../../../../common/api/awx-utils';
import { PageFormProjectEnvironmentSelect } from './PageFormProjectEnvironmentSelect';

const environment = (id: number, name: string, use: boolean) => ({
  id,
  name,
  description: `${name} machines`,
  summary_fields: { user_capabilities: { use } },
});

const server = setupServer(
  http.get(awxAPI`/project_environments/`, ({ request }) =>
    new URL(request.url).searchParams.get('project') === '7'
      ? HttpResponse.json({
          count: 3,
          results: [
            environment(1, 'Production', false),
            environment(2, 'QA', false),
            environment(3, 'Staging', true),
          ],
        })
      : HttpResponse.json({ count: 0, results: [] })
  )
);
beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterAll(() => server.close());

describe('PageFormProjectEnvironmentSelect', () => {
  it('should mark the environments that the user can not use', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <PageDialogProvider>
          <PageForm onSubmit={() => Promise.resolve()} defaultValue={{ environment: null }}>
            <PageFormProjectEnvironmentSelect name="environment" projectId={7} defaultId={2} />
          </PageForm>
        </PageDialogProvider>
      </MemoryRouter>
    );
    await user.click(await screen.findByText('Select project environment'));
    const text = async (name: RegExp) =>
      (await screen.findByRole('option', { name })).textContent ?? '';
    expect(await text(/^Production/)).toContain('You do not have use permission');
    // The default of the job template is delegated with it
    expect(await text(/^QA/)).toContain('QA machines');
    expect(await text(/^Staging/)).toContain('Staging machines');
  });
});
