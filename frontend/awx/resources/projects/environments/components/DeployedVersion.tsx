import { DateTimeCell, useGetPageUrl } from '@ansible/ansible-ui-framework';
import { Label, LabelGroup } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ProjectEnvironment } from '../../../../interfaces/ProjectEnvironment';
import { AwxRoute } from '../../../../main/AwxRoutes';
import { formatVersion } from '../projectEnvironmentUtils';

/** The version that was deployed in an environment and when, with a link to the job. */
export function DeployedVersion(props: {
  readonly deployment: NonNullable<ProjectEnvironment['summary_fields']['last_deployment']>;
  readonly disableLinks?: boolean;
}) {
  const { deployment, disableLinks } = props;
  const getPageUrl = useGetPageUrl();
  const version = formatVersion(deployment);
  return (
    <LabelGroup>
      {deployment.job && !disableLinks ? (
        <Link
          title={deployment.scm_revision}
          to={getPageUrl(AwxRoute.JobOutput, {
            params: { id: deployment.job, job_type: 'playbook' },
          })}
        >
          {version}
        </Link>
      ) : (
        <span title={deployment.scm_revision}>{version}</span>
      )}
      <DateTimeCell value={deployment.finished} />
      {deployment.is_current === false && <OutdatedLabel />}
    </LabelGroup>
  );
}

export function OutdatedLabel() {
  const { t } = useTranslation();
  return (
    <Label
      status="warning"
      title={t('It is not the version that the environment has now. Launch a job to deploy it.')}
    >
      {t('Outdated')}
    </Label>
  );
}
