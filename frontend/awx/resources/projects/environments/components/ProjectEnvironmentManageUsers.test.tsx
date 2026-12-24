import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../../common/api/awx-utils';
import { ProjectEnvironmentManageUsers } from './ProjectEnvironmentManageUsers';

vi.mock('@ansible/common-ui/access/components/ManageResourceRoles', () => ({
  ManageResourceRoles: (props: { resource: { name: string }; user: { username: string } }) =>
    `${props.user.username} in ${props.resource.name}`,
}));

const server = setupServer(
  http.get(awxAPI`/project_environments/1/`, () =>
    HttpResponse.json({
      id: 1,
      name: 'Production',
      summary_fields: { project: { id: 7, name: 'Demo' } },
    })
  ),
  http.get('*/api/gateway/v1/users/*', () =>
    HttpResponse.json({ results: [{ id: 3, username: 'alice' }] })
  )
);
beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterAll(() => server.close());

describe('ProjectEnvironmentManageUsers', () => {
  it('should manage the roles of the user in the environment', async () => {
    render(
      <MemoryRouter
        initialEntries={['/projects/environments/1/user-access/awx.projectenvironment/3/manage']}
      >
        <Routes>
          <Route
            path="/projects/environments/:resource_id/user-access/:resource_type/:user_id/manage"
            element={<ProjectEnvironmentManageUsers />}
          />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('alice in Production')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: 'Manage roles directly assigned to alice for Production',
      })
    ).toBeInTheDocument();
  });
});
