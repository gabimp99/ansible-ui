import { useEffect, useRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { JobTemplate } from '../../../../interfaces/JobTemplate';
import type { WorkflowJobTemplate } from '../../../../interfaces/WorkflowJobTemplate';
import type { WizardFormValues } from '../../../templates/WorkflowVisualizer/types';
import {
  getInitialScmBranch,
  getJobTemplateLaunchConfig,
  replaceDefaultExtraVars,
} from '../projectEnvironmentUtils';

type Status = 'loaded' | 'loading' | 'error' | 'forbidden';

/**
 * Fills in a prompt form with the inventory, credentials, variables and branch that apply when
 * another environment is selected.
 *
 * What is in the form is sent as an override of the environment. If the values of the previous
 * environment were kept, a job could run the code of one environment on the hosts of another one.
 * For the same reason the form can not be submitted until the values are loaded. It can not be
 * submitted either if the user is not allowed to use the selected environment.
 */
export function useProjectEnvironmentDefaults(
  template: JobTemplate | WorkflowJobTemplate | undefined,
  selectedId: number | null | undefined
): Status {
  const { t } = useTranslation();
  const { clearErrors, getValues, register, setValue } = useFormContext<WizardFormValues>();
  const environmentId = selectedId ?? null;
  // The form starts with the values of the environment it starts with
  const loadedId = useRef(environmentId);
  const statusRef = useRef<Status>('loaded');
  const [status, setStatus] = useState<Status>('loaded');
  const templateId = template?.type === 'job_template' ? template.id : undefined;

  register('launch_config', {
    validate: () => {
      if (statusRef.current === 'forbidden') return t('You can not use this environment.');
      return statusRef.current === 'loaded' || t('The values of the environment are not loaded.');
    },
  });

  useEffect(() => {
    let isCurrent = true;
    const updateStatus = (newStatus: Status) => {
      statusRef.current = newStatus;
      setStatus(newStatus);
      if (newStatus === 'loaded') clearErrors('launch_config');
    };

    const loadValues = async (id: number) => {
      updateStatus('loading');
      try {
        const launchConfig = await getJobTemplateLaunchConfig(id, environmentId);
        if (!isCurrent) return;
        if (launchConfig.can_use_project_environment === false) {
          updateStatus('forbidden');
          return;
        }
        const { defaults } = launchConfig;
        const oldConfig = getValues('launch_config');
        setValue('launch_config', launchConfig);
        setValue('prompt.inventory', defaults.inventory?.id ? defaults.inventory : null);
        setValue('prompt.credentials', defaults.credentials ?? []);
        setValue(
          'prompt.extra_vars',
          replaceDefaultExtraVars(
            getValues('prompt.extra_vars'),
            oldConfig,
            launchConfig,
            environmentId
          )
        );
        setValue(
          'prompt.scm_branch',
          getInitialScmBranch(launchConfig, { project_environment: { id: environmentId } })
        );
        loadedId.current = environmentId;
        updateStatus('loaded');
      } catch {
        if (isCurrent) updateStatus('error');
      }
    };

    if (environmentId !== loadedId.current && templateId) {
      void loadValues(templateId);
    } else if (statusRef.current !== 'loaded') {
      updateStatus('loaded'); // the previous selection was restored before it finished loading
    }
    return () => {
      isCurrent = false;
    };
  }, [clearErrors, environmentId, getValues, setValue, templateId]);

  return status;
}
