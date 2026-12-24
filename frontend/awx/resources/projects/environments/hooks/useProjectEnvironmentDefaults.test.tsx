import { act, renderHook, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ReactNode } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { awxAPI } from '../../../../common/api/awx-utils';
import type { JobTemplate } from '../../../../interfaces/JobTemplate';
import type { WizardFormValues } from '../../../templates/WorkflowVisualizer/types';
import { useProjectEnvironmentDefaults } from './useProjectEnvironmentDefaults';

const template = { id: 1, type: 'job_template' } as JobTemplate;
const ssh = { id: 10, name: 'ssh', credential_type: 1, passwords_needed: [] };
const prodSsh = { id: 11, name: 'prod-ssh', credential_type: 1, passwords_needed: [] };
const configs: Record<string, object> = {
  '': {
    inventory: { id: 7, name: 'staging' },
    credentials: [ssh],
    extra_vars: 'replicas: 1',
    scm_branch: 'main',
  },
  2: {
    inventory: { id: 8, name: 'prod' },
    credentials: [prodSsh],
    extra_vars: '{"replicas": 5}',
    scm_branch: 'main',
  },
};

function getConfig(id: string) {
  return { ask_project_environment_on_launch: true, defaults: configs[id] };
}

const server = setupServer(
  http.get(awxAPI`/job_templates/1/launch/`, async ({ request }) => {
    const id = new URL(request.url).searchParams.get('project_environment') ?? '';
    await delay(20);
    return configs[id]
      ? HttpResponse.json(getConfig(id))
      : HttpResponse.json({ project_environment: ['Invalid'] }, { status: 400 });
  })
);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function Wrapper({ children }: { readonly children: ReactNode }) {
  const form = useForm<WizardFormValues>({
    defaultValues: {
      launch_config: getConfig(''),
      prompt: { ...configs[''], inventory: { id: 9 }, extra_vars: 'replicas: 1\ndebug: true' },
    } as unknown as WizardFormValues,
  });
  return <FormProvider {...form}>{children}</FormProvider>;
}

function renderDefaults() {
  const { result } = renderHook(
    () => {
      const form = useFormContext<WizardFormValues>();
      const id = useWatch<WizardFormValues, 'prompt.project_environment.id'>({
        name: 'prompt.project_environment.id',
      });
      return { form, status: useProjectEnvironmentDefaults(template, id) };
    },
    { wrapper: Wrapper }
  );
  const select = (id: number | null) =>
    act(() => result.current.form.setValue('prompt.project_environment.id', id));
  const submit = async () => {
    const onSubmit = vi.fn();
    await act(() => result.current.form.handleSubmit(onSubmit)());
    return onSubmit.mock.calls.length > 0;
  };
  return { result, select, submit };
}

describe('useProjectEnvironmentDefaults', () => {
  it('should keep the initial values until another environment is selected', async () => {
    const { result, submit } = renderDefaults();
    expect(result.current.status).toBe('loaded');
    expect(result.current.form.getValues('prompt.inventory.id')).toBe(9);
    expect(await submit()).toBe(true);
  });

  it('should load the values of the environment, and block the form meanwhile', async () => {
    const { result, select, submit } = renderDefaults();
    select(2);
    expect(result.current.status).toBe('loading');
    expect(await submit()).toBe(false);

    await waitFor(() => expect(result.current.status).toBe('loaded'));
    const { launch_config, prompt } = result.current.form.getValues();
    expect(prompt).toMatchObject({
      inventory: { id: 8 },
      credentials: [prodSsh],
      extra_vars: 'replicas: 5\ndebug: true\n',
      scm_branch: '',
    });
    expect(launch_config).toEqual(getConfig('2'));
    expect(await submit()).toBe(true);

    select(null);
    await waitFor(() =>
      expect(result.current.form.getValues('prompt')).toMatchObject({
        inventory: { id: 7 },
        credentials: [ssh],
        scm_branch: 'main',
      })
    );
  });

  it('should ignore an environment that is no longer selected', async () => {
    const { result, select, submit } = renderDefaults();
    select(2);
    select(null);
    expect(result.current.status).toBe('loaded');
    await act(() => delay(50));
    expect(result.current.form.getValues('prompt.inventory.id')).toBe(9);
    expect(await submit()).toBe(true);
  });

  it('should block the form if the user can not use the environment', async () => {
    server.use(
      http.get(awxAPI`/job_templates/1/launch/`, () =>
        HttpResponse.json({ ...getConfig('2'), can_use_project_environment: false })
      )
    );
    const { result, select, submit } = renderDefaults();
    select(2);
    await waitFor(() => expect(result.current.status).toBe('forbidden'));
    expect(result.current.form.getValues('prompt.inventory.id')).toBe(9);
    expect(await submit()).toBe(false);

    select(null);
    expect(result.current.status).toBe('loaded');
    expect(await submit()).toBe(true);
  });

  it('should block the form if the values can not be loaded', async () => {
    const { result, select, submit } = renderDefaults();
    select(3);
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(await submit()).toBe(false);
  });
});
