import {
  Box,
  Chip,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EmployeeDashboardData,
  ProjectManagerDashboardData,
  TeamLeaderDashboardData,
} from '../../services/dashboardService';
import { buildDrilldownUrl } from '../../utils/dashboardDrilldown';
import { EmptyState } from '../common/EmptyState';
import { StatusChip } from '../common/StatusChip';
import { KpiMetricCard } from './KpiMetricCard';

const COLORS = ['#1E40AF', '#2563EB', '#7C3AED', '#16A34A', '#D97706'];

export const ProjectManagerDashboardView = ({ data }: { data: ProjectManagerDashboardData }) => {
  const navigate = useNavigate();
  const s = data.summary;

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiMetricCard
          label="Managed Projects"
          value={s.assignedProjectsCount}
          subtitle={`${s.activeProjects} active · ${s.delayedProjects} delayed`}
          targetPct={s.avgCompletionPercentage}
          targetLabel="Average Completion"
          accentColor="#1E40AF"
          icon={<FolderOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/projects', {
                delayed: s.delayedProjects > 0 ? 'true' : undefined,
              })
            )
          }
        />
        <KpiMetricCard
          label="Task Execution"
          value={s.completedTasks}
          unit="completed"
          subtitle={`${s.inProgressTasks} active · ${s.overdueTasks} overdue`}
          accentColor="#16A34A"
          icon={<TaskAltOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/tasks', {
                overdue: s.overdueTasks > 0 ? 'true' : undefined,
              })
            )
          }
        />
        <KpiMetricCard
          label="Pending Timesheets"
          value={s.pendingTimesheets}
          subtitle="Awaiting manager review"
          accentColor="#D97706"
          icon={<AccessTimeOutlinedIcon />}
          onClick={() =>
            navigate(buildDrilldownUrl('/timesheets', { status: 'submitted' }))
          }
        />
        <KpiMetricCard
          label="Open Project Tickets"
          value={s.openTickets}
          subtitle="Active client or internal issues"
          accentColor="#DC2626"
          icon={<ConfirmationNumberOutlinedIcon />}
          onClick={() =>
            navigate(buildDrilldownUrl('/tickets', { view: 'all' }))
          }
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Estimated vs Actual Hours</Typography>
          <Box sx={{ width: '100%', height: 250, mt: 1.5 }}>
            <ResponsiveContainer>
              <BarChart data={data.estimatedVsActualProjects}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="estimatedHours"
                  name="Estimated (h)"
                  fill="#93C5FD"
                  style={{ cursor: 'pointer' }}
                  onClick={(entry) => {
                    const projectId = (entry as { projectId?: string })?.projectId;
                    if (projectId) navigate(buildDrilldownUrl('/tasks', { projectId }));
                  }}
                />
                <Bar
                  dataKey="actualHours"
                  name="Actual (h)"
                  fill="#1E40AF"
                  style={{ cursor: 'pointer' }}
                  onClick={(entry) => {
                    const projectId = (entry as { projectId?: string })?.projectId;
                    if (projectId) navigate(buildDrilldownUrl('/time-tracking', { projectId }));
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Team Workload (Open Tasks)</Typography>
          {data.teamWorkload.length === 0 ? (
            <EmptyState title="No open tasks" description="All assigned tasks are completed." />
          ) : (
            <Box sx={{ width: '100%', height: 250, mt: 1.5 }}>
              <ResponsiveContainer>
                <BarChart data={data.teamWorkload}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="openTasks"
                    name="Open Tasks"
                    fill="#0D9488"
                    radius={[6, 6, 0, 0]}
                    style={{ cursor: 'pointer' }}
                    onClick={() => navigate('/project-assignments')}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Project Progress
          </Typography>
          <Stack spacing={1.5}>
            {data.projects.map((p) => (
              <Box key={p._id} onClick={() => navigate(`/projects/${p._id}`)} sx={{ cursor: 'pointer' }}>
                <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                  <Typography variant="body2" fontWeight={600}>
                    {p.code} · {p.name}
                  </Typography>
                  <Typography variant="caption" fontWeight={700}>
                    {p.progress}%
                  </Typography>
                </Stack>
                <LinearProgress variant="determinate" value={p.progress} sx={{ height: 7, borderRadius: 99 }} />
              </Box>
            ))}
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Upcoming Milestones & Meetings
          </Typography>
          {data.upcomingMilestones.length === 0 && data.upcomingMeetings.length === 0 ? (
            <EmptyState title="No upcoming items" description="No upcoming milestones or meetings." />
          ) : (
            <List disablePadding>
              {data.upcomingMilestones.map((ms) => (
                <ListItem key={ms._id} divider sx={{ px: 0 }}>
                  <ListItemText
                    primary={ms.title}
                    secondary={`${ms.projectId?.code ?? 'PRJ'} · Due ${new Date(ms.dueDate).toLocaleDateString()}`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                  />
                  <StatusChip status={ms.status} />
                </ListItem>
              ))}
              {data.upcomingMeetings.map((m) => (
                <ListItem key={m._id} divider sx={{ px: 0 }}>
                  <ListItemText
                    primary={m.title}
                    secondary={`Meeting · ${new Date(m.startTime).toLocaleString()}`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>
      </Box>
    </Stack>
  );
};

export const TeamLeaderDashboardView = ({ data }: { data: TeamLeaderDashboardData }) => {
  const navigate = useNavigate();
  const s = data.summary;

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiMetricCard
          label="Team Strength"
          value={s.teamStrength}
          subtitle={`${s.todayPresent} present today · ${s.missingCheckouts} missing check-outs`}
          accentColor="#1E40AF"
          icon={<PeopleOutlineIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/attendance', {
                tab: 'records',
                status: s.missingCheckouts > 0 ? 'missing_checkout' : undefined,
              })
            )
          }
        />
        <KpiMetricCard
          label="Team Tasks"
          value={s.activeTasks}
          unit="active"
          subtitle={`${s.completedTasks} completed · ${s.overdueTasks} overdue`}
          accentColor="#16A34A"
          icon={<TaskAltOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/tasks', {
                overdue: s.overdueTasks > 0 ? 'true' : undefined,
              })
            )
          }
        />
        <KpiMetricCard
          label="Tracked Hours"
          value={`${s.trackedHours}h`}
          subtitle={`${s.pendingTimesheets} pending timesheets`}
          accentColor="#7C3AED"
          icon={<AccessTimeOutlinedIcon />}
          onClick={() =>
            navigate(buildDrilldownUrl('/timesheets', { status: 'submitted' }))
          }
        />
        <KpiMetricCard
          label="Open Tickets"
          value={s.openTickets}
          subtitle="Assigned to team members"
          accentColor="#EA580C"
          icon={<ConfirmationNumberOutlinedIcon />}
          onClick={() =>
            navigate(buildDrilldownUrl('/tickets', { view: 'assigned' }))
          }
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Team Task Distribution</Typography>
          <Box sx={{ width: '100%', height: 240, mt: 1 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={data.taskStatusDistribution}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={50}
                  outerRadius={80}
                  style={{ cursor: 'pointer' }}
                  onClick={(entry) => {
                    const status = (entry as { status?: string })?.status;
                    if (status) navigate(buildDrilldownUrl('/tasks', { status }));
                  }}
                >
                  {data.taskStatusDistribution.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </Box>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Upcoming Team Deadlines
          </Typography>
          {data.upcomingDeadlines.length === 0 ? (
            <EmptyState title="No upcoming deadlines" description="No open tasks with due dates." />
          ) : (
            <List disablePadding>
              {data.upcomingDeadlines.map((t) => (
                <ListItem key={t._id} divider sx={{ px: 0 }}>
                  <ListItemText
                    primary={t.title}
                    secondary={`${t.projectId?.code ?? 'PRJ'} · ${t.assigneeId?.firstName ?? ''} · Due ${
                      t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'
                    }`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                  />
                  <StatusChip status={t.status} />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>
      </Box>
    </Stack>
  );
};

export const EmployeeDashboardView = ({ data }: { data: EmployeeDashboardData }) => {
  const navigate = useNavigate();
  const s = data.summary;

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiMetricCard
          label="Assigned Tasks"
          value={s.assignedTasksCount}
          subtitle={`${s.upcomingDeadlinesCount} with due dates · ${s.assignedProjectsCount} active projects`}
          accentColor="#1E40AF"
          icon={<TaskAltOutlinedIcon />}
          onClick={() => navigate('/tasks')}
        />
        <KpiMetricCard
          label="Today's Attendance"
          value={s.todayStatus.replace('_', ' ')}
          subtitle={`Timesheet: ${s.timesheetStatus}`}
          accentColor="#16A34A"
          icon={<EventNoteOutlinedIcon />}
          onClick={() => navigate('/attendance')}
        />
        <KpiMetricCard
          label="Tracked Hours"
          value={`${s.periodTrackedHours}h`}
          subtitle={`${s.todayTrackedHours}h today · ${data.activeTimer ? 'Timer running' : 'No active timer'}`}
          accentColor="#7C3AED"
          icon={<AccessTimeOutlinedIcon />}
          onClick={() => navigate('/time-tracking')}
        />
        <KpiMetricCard
          label="Unread Alerts"
          value={s.unreadNotificationsCount}
          subtitle={`${data.upcomingMeetings.length} upcoming meetings · ${data.upcomingReminders.length} reminders`}
          accentColor="#0284C7"
          onClick={() => navigate('/notifications')}
        />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.3fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            My Assigned Tasks
          </Typography>
          {data.assignedTasks.length === 0 ? (
            <EmptyState title="No tasks assigned" description="Assigned tasks will appear here." />
          ) : (
            <List disablePadding>
              {data.assignedTasks.map((t) => (
                <ListItem key={t._id} divider sx={{ px: 0, cursor: 'pointer' }} onClick={() => navigate('/tasks')}>
                  <ListItemText
                    primary={t.title}
                    secondary={`${t.projectId?.name ?? 'Project'} · Due ${
                      t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'
                    }`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                  />
                  <StatusChip status={t.status} />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Leave Balances & Schedule
          </Typography>
          <Stack spacing={1.25} sx={{ mb: 2 }}>
            {data.leaveBalances.map((lb) => {
              const available = Math.max(0, lb.allocatedDays - lb.usedDays - lb.pendingDays);
              return (
                <Stack key={lb._id} direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" fontWeight={600}>
                    {lb.leaveTypeId?.name ?? 'Leave'}
                  </Typography>
                  <Chip size="small" color="primary" variant="outlined" label={`${available} / ${lb.allocatedDays} days`} />
                </Stack>
              );
            })}
          </Stack>
          {data.upcomingMeetings.length > 0 && (
            <>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 2, mb: 1 }}>
                Upcoming Meetings
              </Typography>
              <List disablePadding>
                {data.upcomingMeetings.map((m) => (
                  <ListItem key={m._id} divider sx={{ px: 0 }}>
                    <ListItemText
                      primary={m.title}
                      secondary={new Date(m.startTime).toLocaleString()}
                      primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                      secondaryTypographyProps={{ variant: 'caption' }}
                    />
                  </ListItem>
                ))}
              </List>
            </>
          )}
        </Paper>
      </Box>
    </Stack>
  );
};
