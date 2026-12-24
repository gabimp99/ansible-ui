import { PageNavigationItem } from '@ansible/ansible-ui-framework';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { awxAPI } from '../../common/api/awx-utils';
import { ResourceNotifications } from '../../resources/notifications/ResourceNotifications';
import { ProjectDetails } from '../../resources/projects/ProjectPage/ProjectDetails';
import { CreateProject, EditProject } from '../../resources/projects/ProjectPage/ProjectForm';
import { ProjectJobTemplates } from '../../resources/projects/ProjectPage/ProjectJobTemplates';
import { ProjectPage } from '../../resources/projects/ProjectPage/ProjectPage';
import { ProjectTeams } from '../../resources/projects/ProjectPage/ProjectTeams';
import { ProjectUsers } from '../../resources/projects/ProjectPage/ProjectUsers';
import { Projects } from '../../resources/projects/Projects';
import { AwxProjectAddUsers } from '../../resources/projects/components/AwxProjectAddUsers';
import { AwxProjectAssignTeams } from '../../resources/projects/components/AwxProjectAssignTeams';
import { AwxProjectManageUsers } from '../../resources/projects/components/AwxProjectManageUsers';
import {
  CreateProjectEnvironment,
  EditProjectEnvironment,
} from '../../resources/projects/environments/ProjectEnvironmentForm';
import { ProjectEnvironmentDeployments } from '../../resources/projects/environments/ProjectEnvironmentPage/ProjectEnvironmentDeployments';
import { ProjectEnvironmentDetails } from '../../resources/projects/environments/ProjectEnvironmentPage/ProjectEnvironmentDetails';
import { ProjectEnvironmentPage } from '../../resources/projects/environments/ProjectEnvironmentPage/ProjectEnvironmentPage';
import { ProjectEnvironmentTeamAccess } from '../../resources/projects/environments/ProjectEnvironmentPage/ProjectEnvironmentTeamAccess';
import { ProjectEnvironmentUserAccess } from '../../resources/projects/environments/ProjectEnvironmentPage/ProjectEnvironmentUserAccess';
import { ProjectEnvironmentVersions } from '../../resources/projects/environments/ProjectEnvironmentPage/ProjectEnvironmentVersions';
import {
  ChangeProjectEnvironmentVersion,
  PromoteProjectEnvironment,
} from '../../resources/projects/environments/ProjectEnvironmentVersionForm';
import { ProjectEnvironmentAddUsers } from '../../resources/projects/environments/components/ProjectEnvironmentAddUsers';
import { ProjectEnvironmentAssignTeams } from '../../resources/projects/environments/components/ProjectEnvironmentAssignTeams';
import { ProjectEnvironmentManageUsers } from '../../resources/projects/environments/components/ProjectEnvironmentManageUsers';
import { ProjectEnvironments } from '../../resources/projects/environments/ProjectEnvironments';
import { ScheduleDetails } from '../../views/schedules/SchedulePage/ScheduleDetails';
import { SchedulePage } from '../../views/schedules/SchedulePage/SchedulePage';
import { SchedulesList } from '../../views/schedules/SchedulesList';
import { ScheduleAddWizard } from '../../views/schedules/wizard/ScheduleAddWizard';
import { ScheduleEditWizard } from '../../views/schedules/wizard/ScheduleEditWizard';
import { AwxRoute } from '../AwxRoutes';

export function useAwxProjectRoutes() {
  const { t } = useTranslation();
  const projectRoutes = useMemo<PageNavigationItem>(
    () => ({
      id: AwxRoute.Projects,
      label: t('Projects'),
      path: 'projects',
      children: [
        {
          id: AwxRoute.CreateProject,
          path: 'create',
          element: <CreateProject />,
        },
        {
          id: AwxRoute.EditProject,
          path: ':id/edit',
          element: <EditProject />,
        },
        {
          id: AwxRoute.CreateProjectEnvironment,
          path: ':id/environments/create',
          element: <CreateProjectEnvironment />,
        },
        {
          id: AwxRoute.EditProjectEnvironment,
          path: ':id/environments/:environment_id/edit',
          element: <EditProjectEnvironment />,
        },
        // These only have the ID of the environment, because it is all that a role assignment has
        {
          id: AwxRoute.ProjectEnvironmentPage,
          path: 'environments/:id',
          element: <ProjectEnvironmentPage />,
          children: [
            {
              id: AwxRoute.ProjectEnvironmentDetails,
              path: 'details',
              element: <ProjectEnvironmentDetails />,
            },
            {
              id: AwxRoute.ProjectEnvironmentDeployments,
              path: 'deployments',
              element: <ProjectEnvironmentDeployments />,
            },
            {
              id: AwxRoute.ProjectEnvironmentVersions,
              path: 'versions',
              element: <ProjectEnvironmentVersions />,
            },
            {
              id: AwxRoute.ProjectEnvironmentTeamAccess,
              path: 'team-access',
              element: <ProjectEnvironmentTeamAccess />,
            },
            {
              id: AwxRoute.ProjectEnvironmentUserAccess,
              path: 'user-access',
              element: <ProjectEnvironmentUserAccess />,
            },
            {
              path: '',
              element: <Navigate to="details" replace />,
            },
          ],
        },
        {
          id: AwxRoute.PromoteProjectEnvironment,
          path: 'environments/:id/promote',
          element: <PromoteProjectEnvironment />,
        },
        {
          id: AwxRoute.ChangeProjectEnvironmentVersion,
          path: 'environments/:id/change-version',
          element: <ChangeProjectEnvironmentVersion />,
        },
        {
          id: AwxRoute.ProjectEnvironmentAddUsers,
          path: 'environments/:id/user-access/add-users',
          element: <ProjectEnvironmentAddUsers />,
        },
        {
          id: AwxRoute.ProjectEnvironmentManageUsers,
          path: 'environments/:resource_id/user-access/:resource_type/:user_id/manage',
          element: <ProjectEnvironmentManageUsers />,
        },
        {
          id: AwxRoute.ProjectEnvironmentAssignTeams,
          path: 'environments/:id/team-access/assign-teams',
          element: <ProjectEnvironmentAssignTeams />,
        },
        {
          id: AwxRoute.ProjectScheduleCreate,
          path: ':id/schedules/create',
          element: <ScheduleAddWizard resourceEndPoint={awxAPI`/projects/`} />,
        },
        {
          id: AwxRoute.ProjectScheduleEdit,
          path: ':id/schedules/:schedule_id/edit',
          element: <ScheduleEditWizard resourceEndPoint={awxAPI`/projects/`} />,
        },
        {
          id: AwxRoute.ProjectSchedulePage,
          path: ':id/schedules/:schedule_id',
          element: (
            <SchedulePage
              resourceEndPoint={awxAPI`/projects/`}
              initialBreadCrumbs={[
                { label: t('Projects'), to: AwxRoute.Projects },
                { id: 'data', to: AwxRoute.ProjectPage },
                { label: t('Schedules'), id: 'schedules', to: AwxRoute.ProjectSchedules },
              ]}
              backTab={{
                label: t('Back to Schedules'),
                page: AwxRoute.ProjectSchedules,
                persistentFilterKey: 'project-schedules',
              }}
              tabs={[
                {
                  label: t('Details'),
                  page: AwxRoute.ProjectScheduleDetails,
                },
              ]}
            />
          ),
          children: [
            {
              id: AwxRoute.ProjectScheduleDetails,
              path: 'details',
              element: <ScheduleDetails />,
            },
          ],
        },

        {
          id: AwxRoute.ProjectPage,
          path: ':id',
          element: <ProjectPage />,
          children: [
            { id: AwxRoute.ProjectDetails, path: 'details', element: <ProjectDetails /> },
            {
              id: AwxRoute.ProjectEnvironments,
              path: 'environments',
              element: <ProjectEnvironments />,
            },
            {
              id: AwxRoute.ProjectJobTemplates,
              path: 'job-templates',
              element: <ProjectJobTemplates />,
            },
            {
              id: AwxRoute.ProjectNotifications,
              path: 'notifications',
              element: <ResourceNotifications resourceType="projects" />,
            },
            {
              id: AwxRoute.ProjectSchedules,
              path: 'schedules',
              element: (
                <SchedulesList
                  createSchedulePageId={AwxRoute.ProjectScheduleCreate}
                  resourceType="projects"
                  sublistEndpoint={awxAPI`/projects`}
                />
              ),
            },
            {
              id: AwxRoute.ProjectUsers,
              path: 'user-access',
              element: <ProjectUsers />,
            },
            {
              id: AwxRoute.ProjectTeams,
              path: 'team-access',
              element: <ProjectTeams />,
            },
            {
              path: '',
              element: <Navigate to="details" replace />,
            },
          ],
        },
        {
          id: AwxRoute.ProjectAddUsers,
          path: ':id/user-access/add-users',
          element: <AwxProjectAddUsers />,
        },
        {
          id: AwxRoute.ProjectManageUsers,
          path: ':resource_id/user-access/:resource_type/:user_id/manage',
          element: <AwxProjectManageUsers />,
        },
        {
          id: AwxRoute.ProjectAssignTeams,
          path: ':id/team-access/assign-teams',
          element: <AwxProjectAssignTeams />,
        },
        {
          path: '',
          element: <Projects />,
        },
      ],
    }),
    [t]
  );
  return projectRoutes;
}
