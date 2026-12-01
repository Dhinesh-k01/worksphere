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
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DashboardFilterParams,
  DirectorDashboardData,
} from '../../services/dashboardService';
import { buildDrilldownUrl } from '../../utils/dashboardDrilldown';
import { EmptyState } from '../common/EmptyState';
import { StatusChip } from '../common/StatusChip';
import { DashboardAlertsPanel } from './DashboardAlertsPanel';
import { HeadcountWaterfallChart } from './HeadcountWaterfallChart';
import { KpiMetricCard } from './KpiMetricCard';
import { WeekdayAttendanceHeatmap } from './WeekdayAttendanceHeatmap';

const CHART_COLORS = ['#1E40AF', '#0D9488', '#D97706', '#DC2626', '#7C3AED', '#475569'];

export const DirectorDashboardView = ({
  data,
  activeFilters = {},
}: {
  data: DirectorDashboardData;
  activeFilters?: DashboardFilterParams;
}) => {
  const navigate = useNavigate();
  const s = data.summary;

  return (
    <Stack spacing={3}>
      {/* High-Priority Executive KPIs */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiMetricCard
          label="Workforce Strength"
          value={s.totalEmployees}
          unit="employees"
          subtitle={`${s.activeEmployees} active · ${s.inactiveEmployees} inactive · +${s.joinersCount} / -${s.exitsCount}`}
          deltaPct={s.joinersDeltaPct}
          deltaLabel="joiners vs prev"
          accentColor="#1E40AF"
          icon={<PeopleOutlineIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/employees', {
                departmentId: activeFilters.departmentId,
              })
            )
          }
        />
        <KpiMetricCard
          label="Project Portfolio"
          value={s.activeProjects}
          unit="active"
          subtitle={`${s.completedProjects} completed · ${s.onHoldProjects} on hold · ${s.delayedProjects} delayed`}
          targetPct={s.avgProjectCompletion}
          targetLabel="Avg Completion (Central Formula)"
          accentColor="#0D9488"
          icon={<FolderOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/projects', {
                status: 'active',
                managerId: activeFilters.managerId,
              })
            )
          }
        />
        <KpiMetricCard
          label="Resource Utilization"
          value={`${s.utilizationPct}%`}
          subtitle={`${s.actualTrackedHours}h tracked / ${s.availableHours}h avail · ${s.allocatedHours}h alloc`}
          deltaPct={s.trackedHoursDeltaPct}
          deltaLabel="hours vs prev"
          targetPct={s.utilizationPct}
          targetLabel="Tracked vs Available Capacity"
          accentColor="#7C3AED"
          icon={<AccessTimeOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/time-tracking', {
                projectId: activeFilters.projectId,
                dateFrom: data.period.startKey,
                dateTo: data.period.endKey,
              })
            )
          }
        />
        <KpiMetricCard
          label="Pending Approvals & SLA"
          value={s.totalPendingApprovals}
          unit="pending"
          subtitle={`${s.openTickets} open tickets (${s.overdueTickets} overdue)`}
          accentColor={s.overdueTickets > 0 ? '#DC2626' : '#D97706'}
          icon={<AssignmentTurnedInOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/attendance', {
                tab: 'leaves',
                status: 'pending',
              })
            )
          }
        />
      </Box>

      {/* Secondary Operational KPI Strip */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiMetricCard
          label="Attendance Rate"
          value={`${s.attendanceRate}%`}
          subtitle={`${s.missingCheckouts} missing check-outs in period`}
          accentColor="#16A34A"
          onClick={() =>
            navigate(
              buildDrilldownUrl('/attendance', {
                tab: 'records',
                status: s.missingCheckouts > 0 ? 'missing_checkout' : undefined,
                dateFrom: data.period.startKey,
                dateTo: data.period.endKey,
                departmentId: activeFilters.departmentId,
              })
            )
          }
        />
        <KpiMetricCard
          label="Task Execution"
          value={s.completedTasks}
          unit={`/ ${s.totalTasks}`}
          subtitle={`${s.inProgressTasks} in progress · ${s.inReviewTasks} review · ${s.overdueTasks} overdue`}
          accentColor="#2563EB"
          onClick={() =>
            navigate(
              buildDrilldownUrl('/tasks', {
                projectId: activeFilters.projectId,
                overdue: s.overdueTasks > 0 ? 'true' : undefined,
              })
            )
          }
        />
        <KpiMetricCard
          label="Open Support Tickets"
          value={s.openTickets}
          subtitle={`${s.overdueTickets} exceeding SLA / due date`}
          accentColor="#EA580C"
          icon={<ConfirmationNumberOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/tickets', {
                view: s.overdueTickets > 0 ? 'overdue' : 'all',
                projectId: activeFilters.projectId,
              })
            )
          }
        />
        <KpiMetricCard
          label="Reimbursements"
          value={`₹${s.reimbursementPendingAmount.toLocaleString()}`}
          unit="pending"
          subtitle={`₹${s.reimbursementPaidAmount.toLocaleString()} paid`}
          accentColor="#0284C7"
          icon={<ReceiptLongOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/reimbursements', {
                status: 'submitted',
              })
            )
          }
        />
      </Box>

      {/* Critical Alerts + Pending Approvals Breakdown */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' },
          gap: 2.5,
        }}
      >
        <DashboardAlertsPanel alerts={data.alerts} />
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Pending Approvals Breakdown
          </Typography>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1.5 }}>
            Click any module row to review pending items
          </Typography>
          <List disablePadding>
            {data.pendingApprovalsBreakdown.map((item) => {
              const targetUrl =
                item.module === 'Leave Requests'
                  ? buildDrilldownUrl('/attendance', { tab: 'leaves', status: 'pending' })
                  : item.module === 'Timesheets'
                    ? buildDrilldownUrl('/timesheets', { status: 'submitted' })
                    : item.module === 'Reimbursements'
                      ? buildDrilldownUrl('/reimbursements', { status: 'submitted' })
                      : buildDrilldownUrl('/time-tracking', { approvalStatus: 'pending' });
              return (
                <ListItem
                  key={item.module}
                  divider
                  sx={{ px: 0.75, cursor: 'pointer', '&:hover': { bgcolor: 'action.hover', borderRadius: 1 } }}
                  onClick={() => navigate(targetUrl)}
                >
                  <ListItemText primary={item.module} primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }} />
                  <Chip
                    size="small"
                    color={item.count > 0 ? 'warning' : 'default'}
                    label={item.count}
                    sx={{ fontWeight: 700 }}
                  />
                </ListItem>
              );
            })}
          </List>
        </Paper>
      </Box>

      {/* Main Performance Charts: Project Status Donut + Task Status Donut + Billable Donut */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Projects by Status</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a segment to filter projects by status
          </Typography>
          {data.projectStatusDistribution.length === 0 ? (
            <EmptyState title="No projects" description="No projects match the active filters." />
          ) : (
            <Box sx={{ width: '100%', height: 240, mt: 1 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data.projectStatusDistribution}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                    onClick={(entry) => {
                      const status = (entry as { status?: string })?.status;
                      if (status) {
                        navigate(
                          buildDrilldownUrl('/projects', {
                            status,
                            managerId: activeFilters.managerId,
                          })
                        );
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {data.projectStatusDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Tasks by Status</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a segment to view filtered tasks ({s.overdueTasks} overdue)
          </Typography>
          {data.taskStatusDistribution.every((t) => t.count === 0) ? (
            <EmptyState title="No tasks" description="No tasks match the active filters." />
          ) : (
            <Box sx={{ width: '100%', height: 240, mt: 1 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data.taskStatusDistribution}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                    onClick={(entry) => {
                      const status = (entry as { status?: string })?.status;
                      if (status) {
                        navigate(
                          buildDrilldownUrl('/tasks', {
                            status,
                            projectId: activeFilters.projectId,
                          })
                        );
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {data.taskStatusDistribution.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Billable vs Non-Billable Hours</Typography>
          <Typography variant="caption" color="text.secondary">
            {s.billableHours}h billable · {s.nonBillableHours}h non-billable
          </Typography>
          {s.actualTrackedHours === 0 ? (
            <EmptyState title="No tracked hours" description="No time entries logged in this period." />
          ) : (
            <Box sx={{ width: '100%', height: 240, mt: 1 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data.billableBreakdown}
                    dataKey="hours"
                    nameKey="type"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                    onClick={(entry) => {
                      const type = (entry as { type?: string })?.type;
                      navigate(
                        buildDrilldownUrl('/time-tracking', {
                          billable: type === 'Billable' ? 'true' : 'false',
                          projectId: activeFilters.projectId,
                          dateFrom: data.period.startKey,
                          dateTo: data.period.endKey,
                        })
                      );
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <Cell fill="#0D9488" />
                    <Cell fill="#94A3B8" />
                  </Pie>
                  <Tooltip formatter={(val) => `${val} hrs`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Project Hours Comparison & Task Status by Project */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Estimated vs Actual Hours by Project</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a project bar to open its time tracking logs
          </Typography>
          {data.estimatedVsActualProjects.length === 0 ? (
            <EmptyState title="No project data" description="No projects found." />
          ) : (
            <Box sx={{ width: '100%', height: 270, mt: 1.5 }}>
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
                    radius={[4, 4, 0, 0]}
                    style={{ cursor: 'pointer' }}
                    onClick={(entry) => {
                      const projectId = (entry as { projectId?: string })?.projectId;
                      if (projectId) {
                        navigate(buildDrilldownUrl('/tasks', { projectId }));
                      }
                    }}
                  />
                  <Bar
                    dataKey="actualHours"
                    name="Actual Tracked (h)"
                    fill="#1E40AF"
                    radius={[4, 4, 0, 0]}
                    style={{ cursor: 'pointer' }}
                    onClick={(entry) => {
                      const projectId = (entry as { projectId?: string })?.projectId;
                      if (projectId) {
                        navigate(
                          buildDrilldownUrl('/time-tracking', {
                            projectId,
                            dateFrom: data.period.startKey,
                            dateTo: data.period.endKey,
                          })
                        );
                      }
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Task Status Breakdown by Project</Typography>
          <Typography variant="caption" color="text.secondary">
            Click any status bar segment to filter that project&apos;s tasks
          </Typography>
          {data.taskStatusByProject.length === 0 ? (
            <EmptyState title="No tasks" description="No project tasks found." />
          ) : (
            <Box sx={{ width: '100%', height: 270, mt: 1.5 }}>
              <ResponsiveContainer>
                <BarChart data={data.taskStatusByProject}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  {(
                    [
                      { key: 'completed', name: 'Completed', fill: '#16A34A' },
                      { key: 'in_review', name: 'In Review', fill: '#7C3AED' },
                      { key: 'in_progress', name: 'In Progress', fill: '#2563EB' },
                      { key: 'todo', name: 'To Do', fill: '#CBD5E1' },
                    ] as const
                  ).map((series) => (
                    <Bar
                      key={series.key}
                      dataKey={series.key}
                      name={series.name}
                      stackId="t"
                      fill={series.fill}
                      style={{ cursor: 'pointer' }}
                      onClick={(entry) => {
                        const projectId = (entry as { projectId?: string })?.projectId;
                        if (projectId) {
                          navigate(
                            buildDrilldownUrl('/tasks', {
                              projectId,
                              status: series.key,
                            })
                          );
                        }
                      }}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Workforce Waterfall + Department Distribution */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <HeadcountWaterfallChart
          data={data.headcountWaterfall}
          onStepClick={(step) => {
            if (step.step === 'New Joiners') {
              navigate(
                buildDrilldownUrl('/employees', {
                  joiningDateFrom: data.period.startKey,
                  joiningDateTo: data.period.endKey,
                  departmentId: activeFilters.departmentId,
                })
              );
            } else if (step.step === 'Exits') {
              navigate(
                buildDrilldownUrl('/employees', {
                  employmentStatus: 'inactive',
                  departmentId: activeFilters.departmentId,
                })
              );
            }
          }}
        />

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Active Employees by Department</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a department bar to view employees in that department
          </Typography>
          {data.departmentDistribution.length === 0 ? (
            <EmptyState title="No departments" description="No active employee department data." />
          ) : (
            <Box sx={{ width: '100%', height: 240, mt: 1.5 }}>
              <ResponsiveContainer>
                <BarChart data={data.departmentDistribution} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                  <YAxis type="category" dataKey="department" width={120} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Employees"
                    fill="#1E40AF"
                    radius={[0, 6, 6, 0]}
                    onClick={(entry) => {
                      const deptId = (entry as { departmentId?: string })?.departmentId;
                      navigate(
                        buildDrilldownUrl('/employees', {
                          employmentStatus: 'active',
                          departmentId: deptId,
                        })
                      );
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Tracked Hours Trend + Ticket Trend */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Daily Tracked Hours Trend (28 Days)</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a point to inspect time entries for that day
          </Typography>
          {data.weeklyHoursTrend.length === 0 ? (
            <EmptyState title="No time entries" description="No tracked hours in the last 28 days." />
          ) : (
            <Box sx={{ width: '100%', height: 240, mt: 1.5 }}>
              <ResponsiveContainer>
                <AreaChart
                  data={data.weeklyHoursTrend}
                  onClick={(state) => {
                    const date = (state as { activeLabel?: string })?.activeLabel;
                    if (date) {
                      navigate(
                        buildDrilldownUrl('/time-tracking', {
                          dateFrom: date,
                          dateTo: date,
                          projectId: activeFilters.projectId,
                        })
                      );
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="hours" name="Total (h)" stroke="#1E40AF" fill="rgba(30,64,175,0.16)" />
                  <Area type="monotone" dataKey="billableHours" name="Billable (h)" stroke="#0D9488" fill="rgba(13,148,136,0.16)" />
                </AreaChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Ticket Creation vs Resolution (30 Days)</Typography>
          <Typography variant="caption" color="text.secondary">
            Click chart to open Ticketing System
          </Typography>
          {data.ticketTrend.length === 0 ? (
            <EmptyState title="No tickets" description="No tickets created in the last 30 days." />
          ) : (
            <Box sx={{ width: '100%', height: 240, mt: 1.5 }}>
              <ResponsiveContainer>
                <LineChart
                  data={data.ticketTrend}
                  onClick={() =>
                    navigate(
                      buildDrilldownUrl('/tickets', {
                        view: 'all',
                        projectId: activeFilters.projectId,
                      })
                    )
                  }
                  style={{ cursor: 'pointer' }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="created" name="Created" stroke="#DC2626" strokeWidth={2} />
                  <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#16A34A" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Reimbursements + Weekday Attendance Heatmap */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Reimbursements by Category</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a category bar to view expense claims in that category
          </Typography>
          {data.reimbursementsByCategory.length === 0 ? (
            <EmptyState title="No reimbursements" description="No expense claims in this period." />
          ) : (
            <Box sx={{ width: '100%', height: 230, mt: 1.5 }}>
              <ResponsiveContainer>
                <BarChart data={data.reimbursementsByCategory}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(val) => `₹${val}`} />
                  <Bar
                    dataKey="amount"
                    name="Amount (₹)"
                    fill="#0284C7"
                    radius={[6, 6, 0, 0]}
                    onClick={(entry) => {
                      const category = (entry as { category?: string })?.category;
                      navigate(buildDrilldownUrl('/reimbursements', { category }));
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <WeekdayAttendanceHeatmap
          rows={data.weekdayHeatmap}
          onCellClick={(status) =>
            navigate(
              buildDrilldownUrl('/attendance', {
                tab: 'records',
                status,
                dateFrom: data.period.startKey,
                dateTo: data.period.endKey,
                departmentId: activeFilters.departmentId,
              })
            )
          }
        />
      </Box>

      {/* Overdue Exception Ranking + Milestones/Meetings + Recent Activity */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Projects with Most Overdue Tasks
          </Typography>
          {data.overdueTasksByProject.length === 0 ? (
            <EmptyState title="All on track" description="No overdue tasks across projects." />
          ) : (
            <Stack spacing={1.25}>
              {data.overdueTasksByProject.map((item) => (
                <Box
                  key={item.projectId}
                  onClick={() =>
                    navigate(
                      buildDrilldownUrl('/tasks', {
                        projectId: item.projectId,
                        overdue: 'true',
                      })
                    )
                  }
                  sx={{ cursor: 'pointer', '&:hover': { opacity: 0.85 } }}
                >
                  <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                    <Typography variant="body2" fontWeight={600} noWrap>
                      {item.code} · {item.name}
                    </Typography>
                    <Chip size="small" color="error" label={item.overdueCount} sx={{ height: 20, fontSize: 11 }} />
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    color="error"
                    value={Math.min(100, item.overdueCount * 15)}
                    sx={{ height: 6, borderRadius: 99 }}
                  />
                </Box>
              ))}
            </Stack>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Upcoming Meetings &amp; Milestones
          </Typography>
          {data.upcomingMeetings.length === 0 && data.upcomingMilestones.length === 0 ? (
            <EmptyState title="No upcoming schedule" description="No upcoming meetings or milestones." />
          ) : (
            <List disablePadding>
              {data.upcomingMeetings.slice(0, 3).map((m) => (
                <ListItem key={m._id} divider sx={{ px: 0, cursor: 'pointer' }} onClick={() => navigate('/meetings')}>
                  <ListItemText
                    primary={m.title}
                    secondary={`Meeting · ${new Date(m.startTime).toLocaleString()}`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                </ListItem>
              ))}
              {data.upcomingMilestones.slice(0, 3).map((ms) => (
                <ListItem
                  key={ms._id}
                  divider
                  sx={{ px: 0, cursor: 'pointer' }}
                  onClick={() =>
                    navigate(
                      buildDrilldownUrl('/projects', {
                        status: ms.status === 'delayed' ? 'delayed' : undefined,
                      })
                    )
                  }
                >
                  <ListItemText
                    primary={ms.title}
                    secondary={`Milestone (${ms.projectId?.code ?? 'PRJ'}) · Due ${new Date(ms.dueDate).toLocaleDateString()}`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                  <StatusChip status={ms.status} />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Recent Organizational Activities
          </Typography>
          {data.recentActivities.length === 0 ? (
            <EmptyState title="No recent activities" description="System audit events will appear here." />
          ) : (
            <List disablePadding>
              {data.recentActivities.slice(0, 6).map((act) => (
                <ListItem key={act._id} divider sx={{ px: 0 }}>
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Chip size="small" label={act.action} variant="outlined" sx={{ height: 20, fontSize: 11 }} />
                        <Typography variant="caption" color="text.secondary">
                          {act.entityType}
                        </Typography>
                      </Stack>
                    }
                    secondary={`${act.actor?.firstName ?? 'System'} ${act.actor?.lastName ?? ''} · ${new Date(act.createdAt).toLocaleString()}`}
                    secondaryTypographyProps={{ variant: 'caption' }}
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
