import { useCallback, useEffect } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatCard } from '../components/common/StatCard';
import { EmptyState } from '../components/common/EmptyState';
import { StatusChip } from '../components/common/StatusChip';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchDashboardOverview } from '../store/slices/dashboardSlice';

export const DashboardPage = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { data, loading, error } = useAppSelector((state) => state.dashboard);

  const loadDashboard = useCallback(() => {
    void dispatch(fetchDashboardOverview());
  }, [dispatch]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <Box sx={{ maxWidth: 1200 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Welcome back, {user?.firstName}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Live operational metrics from MongoDB Atlas
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {hasPermission('employee.read') && (
            <Button size="small" variant="outlined" onClick={() => navigate('/employees')}>
              Employees
            </Button>
          )}
          {hasPermission('project.read') && (
            <Button size="small" variant="outlined" onClick={() => navigate('/projects')}>
              Projects
            </Button>
          )}
          {hasPermission('attendance.read') && (
            <Button size="small" variant="outlined" onClick={() => navigate('/attendance')}>
              Attendance &amp; Leave
            </Button>
          )}
          <Button
            variant="contained"
            size="small"
            startIcon={<RefreshIcon />}
            onClick={loadDashboard}
            disabled={loading}
          >
            Refresh
          </Button>
        </Stack>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {loading && (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} variant="rounded" height={116} />
            ))}
          </Box>
          <Skeleton variant="rounded" height={280} />
        </Stack>
      )}

      {!loading && !error && data?.view === 'super_admin' && (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            <StatCard
              label="Total Employees"
              value={data.summary.totalEmployees}
              subtitle={`${data.summary.activeEmployees} active · ${data.summary.inactiveEmployees} inactive`}
              icon={<PeopleOutlineIcon />}
            />
            <StatCard
              label="Active Departments"
              value={data.summary.totalDepartments}
              icon={<ApartmentOutlinedIcon />}
            />
            <StatCard
              label="Active Projects"
              value={data.summary.activeProjects}
              subtitle={`${data.summary.completedProjects} completed`}
              icon={<FolderOutlinedIcon />}
            />
            <StatCard
              label="Pending Tasks & Leaves"
              value={data.summary.pendingTasks}
              subtitle={`${data.summary.pendingLeaveRequests} pending leave requests`}
              icon={<TaskAltOutlinedIcon />}
            />
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1.4fr 1fr' },
              gap: 2.5,
            }}
          >
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
              <Typography variant="h6" gutterBottom>
                Project Progress Analytics
              </Typography>
              {data.projectProgress.length === 0 ? (
                <EmptyState
                  title="No projects yet"
                  description="Project completion metrics will appear here once projects are created."
                />
              ) : (
                <Box sx={{ width: '100%', height: 260, mt: 1 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.projectProgress}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="progress" fill="#1E40AF" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
              <Typography variant="h6" gutterBottom>
                Recent Activities
              </Typography>
              {data.recentActivities.length === 0 ? (
                <EmptyState
                  title="No recent activity"
                  description="Audit events will appear here as users interact with the platform."
                />
              ) : (
                <List dense disablePadding>
                  {data.recentActivities.map((act) => (
                    <ListItem key={act._id} divider disableGutters>
                      <ListItemText
                        primary={
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Chip label={act.action} size="small" variant="outlined" />
                            <Typography variant="body2" color="text.secondary">
                              {act.entityType}
                            </Typography>
                          </Stack>
                        }
                        secondary={
                          act.actor?.email
                            ? `${act.actor.firstName ?? ''} ${act.actor.lastName ?? ''} · ${new Date(act.createdAt).toLocaleString()}`
                            : new Date(act.createdAt).toLocaleString()
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </Paper>
          </Box>
        </Stack>
      )}

      {!loading && !error && data?.view === 'hr' && (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            <StatCard
              label="Total Employees"
              value={data.summary.totalEmployees}
              subtitle={`${data.summary.activeEmployees} active`}
              icon={<PeopleOutlineIcon />}
            />
            <StatCard
              label="Today's Attendance"
              value={data.summary.todayAttendanceCount}
              subtitle={`${data.summary.attendancePercentage}% attendance rate`}
              icon={<AccessTimeOutlinedIcon />}
            />
            <StatCard
              label="Pending Leave Requests"
              value={data.summary.pendingLeaveRequests}
              icon={<EventNoteOutlinedIcon />}
            />
            <StatCard
              label="Departments"
              value={data.departmentDistribution.length}
              icon={<ApartmentOutlinedIcon />}
            />
          </Box>

          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
            <Typography variant="h6" gutterBottom>
              Department-wise Employee Distribution
            </Typography>
            {data.departmentDistribution.length === 0 ? (
              <EmptyState
                title="No department distribution yet"
                description="Add departments and employees to view headcount distribution."
              />
            ) : (
              <Box sx={{ width: '100%', height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="department" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1E40AF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Paper>
        </Stack>
      )}

      {!loading && !error && data?.view === 'project_manager' && (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            <StatCard
              label="Assigned Projects"
              value={data.summary.assignedProjectsCount}
              icon={<FolderOutlinedIcon />}
            />
            <StatCard
              label="Avg Completion"
              value={`${data.summary.avgCompletionPercentage}%`}
              icon={<TaskAltOutlinedIcon />}
            />
            <StatCard
              label="Pending Tasks"
              value={data.summary.pendingTasks}
              icon={<TaskAltOutlinedIcon />}
            />
            <StatCard
              label="Overdue Tasks"
              value={data.summary.overdueTasks}
              icon={<AccessTimeOutlinedIcon />}
            />
          </Box>

          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
            <Typography variant="h6" gutterBottom>
              Assigned Projects
            </Typography>
            {data.projects.length === 0 ? (
              <EmptyState
                title="No assigned projects"
                description="Projects assigned to you will appear here."
              />
            ) : (
              <Stack spacing={2}>
                {data.projects.map((p) => (
                  <Box key={p._id}>
                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                      <Typography variant="body2" fontWeight={600}>
                        {p.name} ({p.code})
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {p.progress}%
                      </Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={p.progress} />
                  </Box>
                ))}
              </Stack>
            )}
          </Paper>
        </Stack>
      )}

      {!loading && !error && data?.view === 'employee' && (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            <StatCard
              label="Assigned Tasks"
              value={data.summary.assignedTasksCount}
              icon={<TaskAltOutlinedIcon />}
            />
            <StatCard
              label="Upcoming Deadlines"
              value={data.summary.upcomingDeadlinesCount}
              icon={<AccessTimeOutlinedIcon />}
            />
            <StatCard
              label="Today's Attendance"
              value={data.summary.todayStatus.replace('_', ' ')}
              icon={<EventNoteOutlinedIcon />}
            />
            <StatCard
              label="Unread Notifications"
              value={data.summary.unreadNotificationsCount}
              icon={<PeopleOutlineIcon />}
            />
          </Box>

          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
            <Typography variant="h6" gutterBottom>
              My Assigned Tasks
            </Typography>
            {data.assignedTasks.length === 0 ? (
              <EmptyState
                title="No tasks assigned"
                description="Tasks assigned to you will appear here."
              />
            ) : (
              <List dense disablePadding>
                {data.assignedTasks.map((t) => (
                  <ListItem key={t._id} divider disableGutters>
                    <ListItemText
                      primary={t.title}
                      secondary={`${t.projectId?.name ?? 'Project'} · Priority: ${t.priority}`}
                    />
                    <Chip label={t.priority} size="small" variant="outlined" sx={{ mr: 1 }} />
                    <StatusChip status={t.status} />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>
        </Stack>
      )}
    </Box>
  );
};
