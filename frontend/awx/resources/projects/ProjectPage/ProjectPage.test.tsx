import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AwxActiveUserProvider } from '../../../common/useAwxActiveUser';
import { ProjectPage } from './ProjectPage';

const mockProject = {
  id: 1,
  name: 'Test Project',
  summary_fields: { user_capabilities: {} },
};

const server = setupServer(
  http.get(
    ({ request }) => request.url.includes('/projects/') && request.url.includes('/1'),
    () => HttpResponse.json(mockProject)
  ),
  http.get(
    ({ request }) =>
      request.url.includes('/organizations/') &&
      request.url.includes('role_level=add_notificationtemplate'),
    () => HttpResponse.json({ count: 0, results: [], next: null, previous: null })
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/projects/1']}>
      <AwxActiveUserProvider disabled>
        <Routes>
          <Route path="/projects/:id" element={<ProjectPage />} />
        </Routes>
      </AwxActiveUserProvider>
    </MemoryRouter>
  );
}

describe('ProjectPage', () => {
  it('should display project name in page header', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('page-title')).toHaveTextContent('Test Project');
    });
  });

  it.each([
    ['git', true],
    ['archive', false],
  ])('should show the environments tab for %s projects: %s', async (scm_type, isShown) => {
    server.use(
      http.get(
        ({ request }) => new URL(request.url).pathname.endsWith('/projects/1/'),
        () => HttpResponse.json({ ...mockProject, scm_type })
      )
    );
    renderPage();
    expect(await screen.findByRole('tab', { name: 'Details' })).toBeInTheDocument();
    expect(screen.queryAllByRole('tab', { name: 'Environments' })).toHaveLength(isShown ? 1 : 0);
  });
});
