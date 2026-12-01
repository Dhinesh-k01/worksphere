import {
  Box,
  Chip,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import CakeOutlinedIcon from '@mui/icons-material/CakeOutlined';
import CelebrationOutlinedIcon from '@mui/icons-material/CelebrationOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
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
import { DashboardFilterParams, HrDashboardData } from '../../services/dashboardService';
import { buildDrilldownUrl } from '../../utils/dashboardDrilldown';
import { EmptyState } from '../common/EmptyState';
import { DashboardAlertsPanel } from './DashboardAlertsPanel';
import { HeadcountWaterfallChart } from './HeadcountWaterfallChart';
import { KpiMetricCard } from './KpiMetricCard';
import { WeekdayAttendanceHeatmap } from './WeekdayAttendanceHeatmap';

const HR_COLORS = ['#1E40AF', '#16A34A', '#D97706', '#DC2626', '#7C3AED', '#0D9488'];

export const HrDashboardView = ({
  data,
  activeFilters = {},
}: {
  data: HrDashboardData;
  activeFilters?: DashboardFilterParams;
}) => {
  const navigate = useNavigate();
  const s = data.summary;
  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <Stack spacing={3}>
      {/* Workforce & Attendance KPIs */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
        }}
      >
        <KpiMetricCard
          label="Total Workforce"
          value={s.totalEmployees}
          unit="employees"
          subtitle={`${s.activeEmployees} active · ${s.onLeaveEmployees} on leave · ${s.inactiveEmployees} inactive`}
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
          label="Joiners & Exits"
          value={`+${s.joinersCount}`}
          unit={`/ -${s.exitsCount}`}
          subtitle="New joiners vs exits in period"
          deltaPct={s.joinersDeltaPct}
          deltaLabel="joiners vs prev"
          accentColor="#0D9488"
          icon={<GroupAddOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/employees', {
                joiningDateFrom: data.period.startKey,
                joiningDateTo: data.period.endKey,
                departmentId: activeFilters.departmentId,
              })
            )
          }
        />
        <KpiMetricCard
          label="Today's Attendance"
          value={`${s.todayAttendancePct}%`}
          subtitle={`${s.todayAttendanceCount} present · ${s.todayAbsent} absent · ${s.onLeaveTodayCount} on leave`}
          targetPct={s.todayAttendancePct}
          targetLabel={`Late: ${s.todayLate} · Half-day: ${s.todayHalfDay} · Missing out: ${s.missingCheckoutsToday}`}
          accentColor="#16A34A"
          icon={<EventAvailableOutlinedIcon />}
          onClick={() =>
            navigate(
              buildDrilldownUrl('/attendance', {
                tab: 'records',
                dateKey: todayKey,
                status: s.missingCheckoutsToday > 0 ? 'missing_checkout' : undefined,
                departmentId: activeFilters.departmentId,
              })
            )
          }
        />
        <KpiMetricCard
          label="Leave Requests"
          value={s.pendingLeaveRequests}
          unit="pending"
          subtitle={`${s.approvedLeaveRequests} approved · ${s.rejectedLeaveRequests} rejected`}
          accentColor="#D97706"
          icon={<EventNoteOutlinedIcon />}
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

      {/* HR Alerts */}
      <DashboardAlertsPanel alerts={data.alerts} />

      {/* Headcount Waterfall + Department Headcount */}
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
          <Typography variant="h6">Department-wise Headcount</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a department bar to view employees in that department
          </Typography>
          {data.departmentDistribution.length === 0 ? (
            <EmptyState title="No departments" description="No department distribution available." />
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

      {/* Monthly Attendance Trend + Department Attendance Comparison */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Monthly Attendance Trend</Typography>
          <Typography variant="caption" color="text.secondary">
            Click a bar to inspect attendance records for that month
          </Typography>
          {data.monthlyAttendanceTrend.length === 0 ? (
            <EmptyState title="No attendance history" description="Attendance records will appear here." />
          ) : (
            <Box sx={{ width: '100%', height: 260, mt: 1.5 }}>
              <ResponsiveContainer>
                <BarChart data={data.monthlyAttendanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  {(
                    [
                      { key: 'present', name: 'Present', fill: '#16A34A', status: 'present' },
                      { key: 'late', name: 'Late', fill: '#D97706', status: 'late' },
                      { key: 'halfDay', name: 'Half-Day', fill: '#0284C7', status: 'half_day' },
                      { key: 'absent', name: 'Absent', fill: '#DC2626', status: 'absent' },
                    ] as const
                  ).map((series) => (
                    <Bar
                      key={series.key}
                      dataKey={series.key}
                      name={series.name}
                      stackId="att"
                      fill={series.fill}
                      style={{ cursor: 'pointer' }}
                      onClick={(entry) => {
                        const month = (entry as { month?: string })?.month;
                        navigate(
                          buildDrilldownUrl('/attendance', {
                            tab: 'records',
                            month,
                            status: series.status,
                            departmentId: activeFilters.departmentId,
                          })
                        );
                      }}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Department-wise Attendance Comparison</Typography>
          <Typography variant="caption" color="text.secondary">
            Click any status segment to inspect attendance records
          </Typography>
          {data.departmentAttendance.length === 0 ? (
            <EmptyState title="No attendance records" description="No attendance records in this period." />
          ) : (
            <Box sx={{ width: '100%', height: 260, mt: 1.5 }}>
              <ResponsiveContainer>
                <BarChart data={data.departmentAttendance}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  {(
                    [
                      { key: 'present', name: 'Present', fill: '#16A34A', status: 'present' },
                      { key: 'late', name: 'Late', fill: '#D97706', status: 'late' },
                      { key: 'halfDay', name: 'Half-Day', fill: '#0284C7', status: 'half_day' },
                      { key: 'absent', name: 'Absent', fill: '#DC2626', status: 'absent' },
                    ] as const
                  ).map((series) => (
                    <Bar
                      key={series.key}
                      dataKey={series.key}
                      name={series.name}
                      stackId="datt"
                      fill={series.fill}
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        navigate(
                          buildDrilldownUrl('/attendance', {
                            tab: 'records',
                            status: series.status,
                            dateFrom: data.period.startKey,
                            dateTo: data.period.endKey,
                          })
                        )
                      }
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Weekday Heatmap + Leave Status Donut + Leave Type Distribution */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1.2fr 0.9fr 0.9fr' },
          gap: 2.5,
        }}
      >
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

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6">Leave Requests by Status</Typography>
          {data.leaveBreakdown.length === 0 ? (
            <EmptyState title="No leave requests" description="No leave requests recorded." />
          ) : (
            <Box sx={{ width: '100%', height: 220, mt: 1 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data.leaveBreakdown}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                    onClick={(entry) => {
                      const status = (entry as { status?: string })?.status;
                      navigate(
                        buildDrilldownUrl('/attendance', {
                          tab: 'leaves',
                          status,
                        })
                      );
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {data.leaveBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={HR_COLORS[idx % HR_COLORS.length]} />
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
          <Typography variant="h6">Leave Usage by Type</Typography>
          {data.leaveByType.length === 0 ? (
            <EmptyState title="No leave usage" description="No leave usage in this period." />
          ) : (
            <Box sx={{ width: '100%', height: 220, mt: 1 }}>
              <ResponsiveContainer>
                <BarChart data={data.leaveByType}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="leaveType" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar
                    dataKey="days"
                    name="Days"
                    fill="#7C3AED"
                    radius={[4, 4, 0, 0]}
                    style={{ cursor: 'pointer' }}
                    onClick={() =>
                      navigate(
                        buildDrilldownUrl('/attendance', {
                          tab: 'leaves',
                        })
                      )
                    }
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {/* Upcoming Birthdays, Work Anniversaries & Holidays */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
          gap: 2.5,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
            <CakeOutlinedIcon color="primary" fontSize="small" />
            <Typography variant="h6">Upcoming Birthdays</Typography>
          </Stack>
          {data.upcomingBirthdays.length === 0 ? (
            <EmptyState title="No upcoming birthdays" description="No birthdays in the next 30 days." />
          ) : (
            <List disablePadding>
              {data.upcomingBirthdays.map((b) => (
                <ListItem
                  key={b.employeeId}
                  divider
                  sx={{ px: 0, cursor: 'pointer' }}
                  onClick={() => navigate('/employees')}
                >
                  <ListItemText
                    primary={`${b.firstName} ${b.lastName}`}
                    secondary={b.departmentName || b.designation}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                  <Chip
                    size="small"
                    color={b.daysUntil === 0 ? 'primary' : 'default'}
                    label={b.daysUntil === 0 ? 'Today' : `In ${b.daysUntil}d`}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
            <CelebrationOutlinedIcon color="secondary" fontSize="small" />
            <Typography variant="h6">Work Anniversaries</Typography>
          </Stack>
          {data.upcomingAnniversaries.length === 0 ? (
            <EmptyState title="No anniversaries" description="No work anniversaries in the next 30 days." />
          ) : (
            <List disablePadding>
              {data.upcomingAnniversaries.map((a) => (
                <ListItem
                  key={a.employeeId}
                  divider
                  sx={{ px: 0, cursor: 'pointer' }}
                  onClick={() => navigate('/employees')}
                >
                  <ListItemText
                    primary={`${a.firstName} ${a.lastName}`}
                    secondary={`${a.yearsOfService ?? 1} yr(s) · ${a.designation}`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                    secondaryTypographyProps={{ variant: 'caption' }}
                  />
                  <Chip
                    size="small"
                    color={a.daysUntil === 0 ? 'secondary' : 'default'}
                    label={a.daysUntil === 0 ? 'Today' : `In ${a.daysUntil}d`}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>

        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
          <Typography variant="h6" gutterBottom>
            Upcoming Holidays
          </Typography>
          {data.upcomingHolidays.length === 0 ? (
            <EmptyState title="No upcoming holidays" description="No active holidays scheduled." />
          ) : (
            <List disablePadding>
              {data.upcomingHolidays.map((h) => (
                <ListItem key={h._id} divider sx={{ px: 0, cursor: 'pointer' }} onClick={() => navigate('/holidays')}>
                  <ListItemText
                    primary={h.name}
                    secondary={`${h.dateKey} · ${h.type}${h.isOptional ? ' (Optional)' : ''}`}
                    primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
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
