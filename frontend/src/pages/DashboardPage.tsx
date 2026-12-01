import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { Navigate } from 'react-router-dom';
import { DirectorDashboardView } from '../components/dashboard/DirectorDashboardView';
import { HrDashboardView } from '../components/dashboard/HrDashboardView';
import {
  EmployeeDashboardView,
  ProjectManagerDashboardView,
  TeamLeaderDashboardView,
} from '../components/dashboard/RoleSecondaryViews';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import {
  DashboardDateRange,
  DashboardFilterParams,
  DashboardRoleView,
} from '../services/dashboardService';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchDashboardOverview } from '../store/slices/dashboardSlice';

const VIEW_LABELS: Record<DashboardRoleView, string> = {
  director: 'Management Dashboard',
  hr: 'HR Dashboard',
  project_manager: 'Project Manager Dashboard',
  team_leader: 'Team Leader Dashboard',
  employee: 'Employee Dashboard',
};

const DATE_RANGE_OPTIONS: Array<{ value: DashboardDateRange; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'prev_month', label: 'Previous Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export const DashboardLandingRedirect = () => {
  const { hasPermission } = usePermission();
  if (hasPermission('dashboard.management.view')) {
    return <Navigate to="/dashboard/management" replace />;
  }
  if (hasPermission('dashboard.hr.view')) {
    return <Navigate to="/dashboard/hr" replace />;
  }
  if (hasPermission('dashboard.project_manager.view')) {
    return <Navigate to="/dashboard/project-manager" replace />;
  }
  if (hasPermission('dashboard.team_leader.view')) {
    return <Navigate to="/dashboard/team-leader" replace />;
  }
  if (hasPermission('dashboard.employee.view')) {
    return <Navigate to="/dashboard/employee" replace />;
  }
  return <Navigate to="/profile" replace />;
};

export const RoleDashboardPage = ({ fixedView }: { fixedView: DashboardRoleView }) => {
  const { user } = useAuth();
  const dispatch = useAppDispatch();
  const { data, loading, error } = useAppSelector((state) => state.dashboard);

  const [filters, setFilters] = useState<DashboardFilterParams>({
    view: fixedView,
    dateRange: 'this_month',
  });

  useEffect(() => {
    setFilters((prev) => ({
      view: fixedView,
      dateRange: prev.dateRange ?? 'this_month',
    }));
  }, [fixedView]);

  const loadDashboard = useCallback(
    (nextFilters: DashboardFilterParams = filters) => {
      if (
        nextFilters.dateRange === 'custom' &&
        (!nextFilters.startDate || !nextFilters.endDate)
      ) {
        return;
      }
      void dispatch(fetchDashboardOverview({ ...nextFilters, view: fixedView }));
    },
    [dispatch, filters, fixedView]
  );

  useEffect(() => {
    loadDashboard(filters);
  }, [loadDashboard, filters]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows: Array<[string, string | number]> = [
      ['Dashboard View', VIEW_LABELS[data.view]],
      ['Reporting Period', `${data.period.label} (${data.period.startKey} to ${data.period.endKey})`],
      ['Department Filter', filters.departmentId || 'All'],
      ['Project Filter', filters.projectId || 'All'],
      ['', ''],
      ['Metric', 'Value'],
    ];

    Object.entries(data.summary).forEach(([key, val]) => {
      rows.push([key, val === null ? 'N/A' : String(val)]);
    });

    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `worksphere-dashboard-${data.view}-${data.period.startKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters = Boolean(
    filters.departmentId ||
      filters.projectId ||
      filters.managerId ||
      filters.dateRange !== 'this_month'
  );

  return (
    <Box sx={{ width: '100%' }}>
      {/* Header */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'center' }}
        spacing={2}
        sx={{ mb: 2.5 }}
      >
        <Box>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="h4">Welcome back, {user?.firstName}</Typography>
            <Chip
              size="small"
              color="primary"
              variant="outlined"
              label={VIEW_LABELS[fixedView]}
              sx={{ fontWeight: 700 }}
            />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {data
              ? `Reporting Period: ${data.period.label} (${data.period.startKey} to ${data.period.endKey}) · ${data.period.workingDays} working day(s)`
              : 'Live operational intelligence from MongoDB'}
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button
            variant="outlined"
            size="small"
            startIcon={<DownloadOutlinedIcon />}
            onClick={handleExportCsv}
            disabled={!data || loading}
          >
            Export CSV
          </Button>
          <Button
            variant="outlined"
            size="small"
            startIcon={<PrintOutlinedIcon />}
            onClick={() => window.print()}
            disabled={!data || loading}
          >
            Print
          </Button>
          <Button
            variant="contained"
            size="small"
            startIcon={<RefreshIcon />}
            onClick={() => loadDashboard(filters)}
            disabled={loading}
          >
            Refresh
          </Button>
        </Stack>
      </Stack>

      {/* Global Filter Bar (hidden on personal employee view) */}
      {fixedView !== 'employee' && (
        <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 2.5, mb: 3 }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            alignItems={{ sm: 'center' }}
            flexWrap="wrap"
            useFlexGap
          >
            <TextField
              select
              size="small"
              label="Date Range"
              value={filters.dateRange ?? 'this_month'}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  dateRange: e.target.value as DashboardDateRange,
                }))
              }
              sx={{ minWidth: 160 }}
            >
              {DATE_RANGE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </TextField>

            {filters.dateRange === 'custom' && (
              <>
                <TextField
                  size="small"
                  type="date"
                  label="Start Date"
                  value={filters.startDate ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, startDate: e.target.value }))
                  }
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 155 }}
                />
                <TextField
                  size="small"
                  type="date"
                  label="End Date"
                  value={filters.endDate ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, endDate: e.target.value }))
                  }
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 155 }}
                />
              </>
            )}

            {(fixedView === 'director' || fixedView === 'hr') && (
              <TextField
                select
                size="small"
                label="Department"
                value={filters.departmentId ?? ''}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    departmentId: e.target.value || undefined,
                  }))
                }
                sx={{ minWidth: 175 }}
              >
                <MenuItem value="">All Departments</MenuItem>
                {(data?.filterOptions.departments ?? []).map((d) => (
                  <MenuItem key={d._id} value={d._id}>
                    {d.name}
                  </MenuItem>
                ))}
              </TextField>
            )}

            {(fixedView === 'director' || fixedView === 'project_manager') && (
              <TextField
                select
                size="small"
                label="Project"
                value={filters.projectId ?? ''}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    projectId: e.target.value || undefined,
                  }))
                }
                sx={{ minWidth: 185 }}
              >
                <MenuItem value="">All Projects</MenuItem>
                {(data?.filterOptions.projects ?? []).map((p) => (
                  <MenuItem key={p._id} value={p._id}>
                    {p.code} · {p.name}
                  </MenuItem>
                ))}
              </TextField>
            )}

            {fixedView === 'director' && (
              <TextField
                select
                size="small"
                label="Project Manager"
                value={filters.managerId ?? ''}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    managerId: e.target.value || undefined,
                  }))
                }
                sx={{ minWidth: 185 }}
              >
                <MenuItem value="">All Managers</MenuItem>
                {(data?.filterOptions.managers ?? []).map((m) => (
                  <MenuItem key={m._id} value={m._id}>
                    {m.name}
                  </MenuItem>
                ))}
              </TextField>
            )}

            {hasActiveFilters && (
              <Button
                size="small"
                color="inherit"
                startIcon={<FilterAltOffOutlinedIcon />}
                onClick={() =>
                  setFilters({
                    view: fixedView,
                    dateRange: 'this_month',
                  })
                }
              >
                Clear Filters
              </Button>
            )}
          </Stack>
        </Paper>
      )}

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
              <Skeleton key={i} variant="rounded" height={128} />
            ))}
          </Box>
          <Skeleton variant="rounded" height={300} />
        </Stack>
      )}

      {!loading && !error && data?.view === 'director' && fixedView === 'director' && (
        <DirectorDashboardView data={data} activeFilters={filters} />
      )}
      {!loading && !error && data?.view === 'hr' && fixedView === 'hr' && (
        <HrDashboardView data={data} activeFilters={filters} />
      )}
      {!loading && !error && data?.view === 'project_manager' && fixedView === 'project_manager' && (
        <ProjectManagerDashboardView data={data} />
      )}
      {!loading && !error && data?.view === 'team_leader' && fixedView === 'team_leader' && (
        <TeamLeaderDashboardView data={data} />
      )}
      {!loading && !error && data?.view === 'employee' && fixedView === 'employee' && (
        <EmployeeDashboardView data={data} />
      )}
    </Box>
  );
};

export const ManagementDashboardPage = () => <RoleDashboardPage fixedView="director" />;
export const HrDashboardPage = () => <RoleDashboardPage fixedView="hr" />;
export const ProjectManagerDashboardPage = () => <RoleDashboardPage fixedView="project_manager" />;
export const TeamLeaderDashboardPage = () => <RoleDashboardPage fixedView="team_leader" />;
export const EmployeeDashboardPage = () => <RoleDashboardPage fixedView="employee" />;
