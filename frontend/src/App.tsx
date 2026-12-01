import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Provider } from 'react-redux';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFnsV3';
import { store } from './store';
import { theme } from './theme/theme';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/common/ToastProvider';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PermissionRoute } from './components/PermissionRoute';
import { MainLayout } from './layouts/MainLayout';
import {
  DashboardLandingRedirect,
  EmployeeDashboardPage,
  HrDashboardPage,
  ManagementDashboardPage,
  ProjectManagerDashboardPage,
  TeamLeaderDashboardPage,
} from './pages/DashboardPage';
import { LoginPage } from './pages/auth/LoginPage';
import { AcceptInvitePage } from './pages/auth/AcceptInvitePage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { RolesPage } from './pages/admin/RolesPage';
import { AuditLogsPage } from './pages/admin/AuditLogsPage';
import { DepartmentsPage } from './pages/departments/DepartmentsPage';
import { ClientsPage } from './pages/clients/ClientsPage';
import { EmployeesPage } from './pages/employees/EmployeesPage';
import { ProjectsPage } from './pages/projects/ProjectsPage';
import { ProjectAssignmentsPage } from './pages/projects/ProjectAssignmentsPage';
import { TasksPage } from './pages/tasks/TasksPage';
import { TaskDetailsPage } from './pages/tasks/TaskDetailsPage';
import { TimeTrackingPage } from './pages/time/TimeTrackingPage';
import { TimesheetsPage } from './pages/time/TimesheetsPage';
import { TicketsPage } from './pages/tickets/TicketsPage';
import { ChatPage } from './pages/chat/ChatPage';
import { MeetingsPage } from './pages/communication/MeetingsPage';
import { EventsRecorderPage } from './pages/communication/EventsRecorderPage';
import { ProjectRepositoryPage } from './pages/documents/ProjectRepositoryPage';
import { ReimbursementsPage } from './pages/finance/ReimbursementsPage';
import { ClientPortalPage } from './pages/clients/ClientPortalPage';
import { EodReportsPage } from './pages/eod/EodReportsPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { AttendanceLeavePage } from './pages/attendance/AttendanceLeavePage';
import { AttendanceMasterPage } from './pages/attendance/AttendanceMasterPage';
import { HrConfigurationPage } from './pages/hr/HrConfigurationPage';
import { HolidayCalendarPage } from './pages/hr/HolidayCalendarPage';
import { CelebrationsPage } from './pages/hr/CelebrationsPage';
import { AnalyticsPage } from './pages/analytics/AnalyticsPage';
import { ProfileSettingsPage } from './pages/profile/ProfileSettingsPage';

export function App() {
  return (
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <CssBaseline />
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<Navigate to="/login" replace />} />
                  <Route path="/accept-invite" element={<AcceptInvitePage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />

                  <Route element={<ProtectedRoute />}>
                    <Route element={<MainLayout />}>
                      <Route path="/" element={<DashboardLandingRedirect />} />
                      <Route
                        element={<PermissionRoute requiredPermissions={['dashboard.management.view']} />}
                      >
                        <Route path="/dashboard/management" element={<ManagementDashboardPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['dashboard.hr.view']} />}
                      >
                        <Route path="/dashboard/hr" element={<HrDashboardPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['dashboard.project_manager.view']} />}
                      >
                        <Route path="/dashboard/project-manager" element={<ProjectManagerDashboardPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['dashboard.team_leader.view']} />}
                      >
                        <Route path="/dashboard/team-leader" element={<TeamLeaderDashboardPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['dashboard.employee.view']} />}
                      >
                        <Route path="/dashboard/employee" element={<EmployeeDashboardPage />} />
                      </Route>
                      <Route path="/profile" element={<ProfileSettingsPage />} />
                      <Route
                        element={<PermissionRoute requiredPermissions={['employee.read']} />}
                      >
                        <Route path="/employees" element={<EmployeesPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['department.read']} />}
                      >
                        <Route path="/departments" element={<DepartmentsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['client.read']} />}
                      >
                        <Route path="/clients" element={<ClientsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['project.read']} />}
                      >
                        <Route path="/projects" element={<ProjectsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['project.assignment.read']} />}
                      >
                        <Route path="/project-assignments" element={<ProjectAssignmentsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['task.read']} />}
                      >
                        <Route path="/tasks" element={<TasksPage />} />
                        <Route path="/tasks/:id" element={<TaskDetailsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['time_entry.read']} />}
                      >
                        <Route path="/time-tracking" element={<TimeTrackingPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['timesheet.read']} />}
                      >
                        <Route path="/timesheets" element={<TimesheetsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['ticket.read']} />}
                      >
                        <Route path="/tickets" element={<TicketsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredAny={['chat.project', 'chat.task']} />}
                      >
                        <Route path="/chat" element={<ChatPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['meeting.read']} />}
                      >
                        <Route path="/meetings" element={<MeetingsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['events.read']} />}
                      >
                        <Route path="/events-recorder" element={<EventsRecorderPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['document.read']} />}
                      >
                        <Route path="/project-repository" element={<ProjectRepositoryPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['reimbursement.read']} />}
                      >
                        <Route path="/reimbursements" element={<ReimbursementsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['client_portal.view']} />}
                      >
                        <Route path="/client-portal" element={<ClientPortalPage />} />
                      </Route>
                      <Route
                        element={
                          <PermissionRoute requiredAny={['eod.read', 'eod.read.team', 'eod.read.all']} />
                        }
                      >
                        <Route path="/eod-reports" element={<EodReportsPage />} />
                      </Route>
                      <Route path="/notifications" element={<NotificationsPage />} />
                      <Route
                        element={<PermissionRoute requiredPermissions={['attendance.read']} />}
                      >
                        <Route path="/attendance" element={<AttendanceLeavePage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['attendance.master.read']} />}
                      >
                        <Route path="/attendance-master" element={<AttendanceMasterPage />} />
                      </Route>
                      <Route
                        element={
                          <PermissionRoute
                            requiredAny={['attendance.read', 'holiday.manage', 'hr.config.read']}
                          />
                        }
                      >
                        <Route path="/holidays" element={<HolidayCalendarPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['hr.celebrations.read']} />}
                      >
                        <Route path="/celebrations" element={<CelebrationsPage />} />
                      </Route>
                      <Route
                        element={
                          <PermissionRoute
                            requiredAny={[
                              'hr.config.read',
                              'hr.config.manage',
                              'leave.policy.manage',
                              'holiday.manage',
                              'attendance.policy.manage',
                            ]}
                          />
                        }
                      >
                        <Route path="/hr-config" element={<HrConfigurationPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['reports.read']} />}
                      >
                        <Route path="/analytics" element={<AnalyticsPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['roles.manage']} />}
                      >
                        <Route path="/roles" element={<RolesPage />} />
                      </Route>
                      <Route
                        element={<PermissionRoute requiredPermissions={['audit.read']} />}
                      >
                        <Route path="/audit-logs" element={<AuditLogsPage />} />
                      </Route>
                    </Route>
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </LocalizationProvider>
      </ThemeProvider>
    </Provider>
  );
}

export default App;
