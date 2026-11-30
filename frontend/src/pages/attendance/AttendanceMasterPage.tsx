import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import { AxiosError } from 'axios';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { DepartmentItem, departmentService } from '../../services/departmentService';
import {
  DailyAttendanceDetail,
  hrConfigService,
  MonthlyEmployeeSummary,
} from '../../services/hrConfigService';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const formatDuration = (mins: number) => {
  if (!mins || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
};

const statusColor = (status: string): 'success' | 'warning' | 'error' | 'info' | 'default' => {
  if (status === 'Present') return 'success';
  if (status === 'Late' || status === 'Half Day') return 'warning';
  if (status === 'Missing Check-out' || status === 'Absent') return 'error';
  if (status === 'Approved Leave' || status === 'Holiday') return 'info';
  return 'default';
};

export const AttendanceMasterPage = () => {
  const { hasPermission } = usePermission();
  const { showError } = useToast();

  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const [search, setSearch] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [designation, setDesignation] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [rows, setRows] = useState<MonthlyEmployeeSummary[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [metaCounts, setMetaCounts] = useState({ workingDays: 0, weeklyOffDays: 0, holidayDays: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<{
    employee: { employeeCode: string; name: string; department: string; designation: string };
    days: DailyAttendanceDetail[];
  } | null>(null);

  const canExport = hasPermission('attendance.master.export');

  useEffect(() => {
    departmentService.list({ limit: 100 }).then((r) => setDepartments(r.items)).catch(() => undefined);
  }, []);

  const loadMaster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrConfigService.getAttendanceMaster({
        year,
        month,
        search: search || undefined,
        employeeCode: employeeCode || undefined,
        departmentId: departmentId || undefined,
        designation: designation || undefined,
        status: statusFilter || undefined,
        page: page + 1,
        limit: rowsPerPage,
      });
      setRows(res.items);
      setTotalItems(res.meta.totalItems);
      setMetaCounts({
        workingDays: res.expectedWorkingDays,
        weeklyOffDays: res.weeklyOffDays,
        holidayDays: res.holidayDays,
      });
    } catch (err) {
      showError(
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
          'Failed to load Attendance Master'
      );
    } finally {
      setLoading(false);
    }
  }, [year, month, search, employeeCode, departmentId, designation, statusFilter, page, rowsPerPage, showError]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth() + 1);
    setPage(0);
  };

  const openDailyDetails = async (emp: MonthlyEmployeeSummary) => {
    setDetailOpen(true);
    setDetailLoading(true);
    try {
      const data = await hrConfigService.getEmployeeDailyAttendance(emp.employeeId, year, month);
      setDetailData(data);
    } catch (err) {
      showError(
        (err as AxiosError<{ message?: string }>).response?.data?.message ||
          'Failed to load daily attendance'
      );
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await hrConfigService.exportAttendanceMasterCsv({
        year,
        month,
        search: search || undefined,
        employeeCode: employeeCode || undefined,
        departmentId: departmentId || undefined,
        designation: designation || undefined,
        status: statusFilter || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance-master-${year}-${String(month).padStart(2, '0')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      showError('Failed to export Attendance Master');
    } finally {
      setExporting(false);
    }
  };

  const columns: DataTableColumn<MonthlyEmployeeSummary>[] = [
    {
      id: 'employee',
      label: 'Employee',
      render: (r) => (
        <Box sx={{ cursor: 'pointer' }} onClick={() => void openDailyDetails(r)}>
          <Typography variant="body2" fontWeight={600} color="primary.main" sx={{ '&:hover': { textDecoration: 'underline' } }}>
            {r.employeeName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {r.employeeCode} · {r.department}
          </Typography>
        </Box>
      ),
    },
    { id: 'workingDays', label: 'Working Days', render: (r) => r.workingDays },
    { id: 'presentDays', label: 'Present', render: (r) => r.presentDays },
    {
      id: 'complete',
      label: 'Complete Check-in/out',
      render: (r) => <Chip size="small" color="success" variant="outlined" label={r.completeCheckInOutDays} />,
    },
    {
      id: 'missing',
      label: 'Missing Check-out',
      render: (r) =>
        r.missingCheckOutDays > 0 ? (
          <Chip size="small" color="error" label={r.missingCheckOutDays} />
        ) : (
          0
        ),
    },
    { id: 'late', label: 'Late', render: (r) => r.lateDays },
    { id: 'halfDay', label: 'Half Day', render: (r) => r.halfDays },
    { id: 'absent', label: 'Absent', render: (r) => r.absentDays },
    { id: 'leave', label: 'Leave', render: (r) => r.leaveDays },
    {
      id: 'pct',
      label: 'Attendance %',
      render: (r) => (
        <Box sx={{ minWidth: 100 }}>
          <Typography variant="caption" fontWeight={700}>
            {r.attendancePercentage}%
          </Typography>
          <LinearProgress
            variant="determinate"
            value={r.attendancePercentage}
            color={r.attendancePercentage >= 90 ? 'success' : r.attendancePercentage >= 75 ? 'primary' : 'warning'}
            sx={{ height: 6, borderRadius: 3 }}
          />
        </Box>
      ),
    },
  ];

  return (
    <Box sx={{ maxWidth: 1320 }}>
      <Stack
        direction={{ xs: 'column', lg: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', lg: 'center' }}
        spacing={2}
        sx={{ mb: 2.5 }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4" gutterBottom>
            Attendance Master
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Monthly employee-wise check-in/out summary · {MONTHS[month - 1]} {year} ({metaCounts.workingDays} working days · {metaCounts.holidayDays} holidays · {metaCounts.weeklyOffDays} weekly offs)
          </Typography>
        </Box>

        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          flexWrap={{ xs: 'wrap', sm: 'nowrap' }}
          useFlexGap
          sx={{
            flexShrink: 0,
            '& .MuiInputBase-root': { height: 40 },
          }}
        >
          <Tooltip title="Previous month">
            <IconButton
              size="small"
              onClick={() => shiftMonth(-1)}
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, width: 36, height: 40 }}
            >
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <TextField
            select
            size="small"
            value={month}
            onChange={(e) => {
              setMonth(Number(e.target.value));
              setPage(0);
            }}
            sx={{ minWidth: 130 }}
          >
            {MONTHS.map((m, i) => (
              <MenuItem key={m} value={i + 1}>{m}</MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            type="number"
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setPage(0);
            }}
            sx={{ width: 92 }}
          />
          <Tooltip title="Next month">
            <IconButton
              size="small"
              onClick={() => shiftMonth(1)}
              sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, width: 36, height: 40 }}
            >
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button
            size="small"
            variant="outlined"
            startIcon={<TodayOutlinedIcon fontSize="small" />}
            sx={{ height: 40, px: 1.5, whiteSpace: 'nowrap' }}
            onClick={() => {
              const t = new Date();
              setYear(t.getUTCFullYear());
              setMonth(t.getUTCMonth() + 1);
              setPage(0);
            }}
          >
            Current
          </Button>
          {canExport && (
            <Button
              size="small"
              variant="contained"
              startIcon={<DownloadOutlinedIcon fontSize="small" />}
              disabled={exporting}
              sx={{ height: 40, px: 1.75, whiteSpace: 'nowrap' }}
              onClick={() => void handleExport()}
            >
              Export CSV
            </Button>
          )}
        </Stack>
      </Stack>

      <DataTableToolbar
        layout="grid"
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search employee name, ID, or email..."
        hasActiveFilters={Boolean(employeeCode || departmentId || designation || statusFilter)}
        activeFilterCount={[employeeCode, departmentId, designation, statusFilter].filter(Boolean).length}
        onClearFiltersOnly={() => {
          setEmployeeCode('');
          setDepartmentId('');
          setDesignation('');
          setStatusFilter('');
          setPage(0);
        }}
        onClearAll={() => {
          setSearch('');
          setEmployeeCode('');
          setDepartmentId('');
          setDesignation('');
          setStatusFilter('');
          setPage(0);
        }}
      >
        <TextField
          size="small"
          fullWidth
          label="Employee ID"
          value={employeeCode}
          onChange={(e) => {
            setEmployeeCode(e.target.value);
            setPage(0);
          }}
        />
        <TextField
          select
          size="small"
          fullWidth
          label="Department"
          value={departmentId}
          onChange={(e) => {
            setDepartmentId(e.target.value);
            setPage(0);
          }}
        >
          <MenuItem value="">All Departments</MenuItem>
          {departments.map((d) => (
            <MenuItem key={d._id} value={d._id}>{d.name}</MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          fullWidth
          label="Designation"
          value={designation}
          onChange={(e) => {
            setDesignation(e.target.value);
            setPage(0);
          }}
        />
        <TextField
          select
          size="small"
          fullWidth
          label="Attention Filter"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
        >
          <MenuItem value="">All Employees</MenuItem>
          <MenuItem value="missing_checkout">Has Missing Check-out</MenuItem>
          <MenuItem value="late">Has Late Arrivals</MenuItem>
          <MenuItem value="absent">Has Absences</MenuItem>
        </TextField>
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.employeeId}
          loading={loading}
          totalItems={totalItems}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={(next) => {
            setRowsPerPage(next);
            setPage(0);
          }}
          emptyTitle="No attendance records found"
          emptyDescription="Adjust filters or select another month."
        />
      </Paper>

      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          {detailData
            ? `${detailData.employee.name} (${detailData.employee.employeeCode}) — ${MONTHS[month - 1]} ${year}`
            : 'Daily Attendance Details'}
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          {detailLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
              <CircularProgress size={28} />
            </Box>
          ) : detailData ? (
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Day</TableCell>
                    <TableCell>Check-in</TableCell>
                    <TableCell>Check-out</TableCell>
                    <TableCell>Working Hours</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Details</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {detailData.days.map((d) => (
                    <TableRow key={d.dateKey}>
                      <TableCell>{d.dateKey}</TableCell>
                      <TableCell>{d.dayName}</TableCell>
                      <TableCell>
                        {d.checkInAt ? new Date(d.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </TableCell>
                      <TableCell>
                        {d.checkOutAt ? new Date(d.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </TableCell>
                      <TableCell>{formatDuration(d.workingMinutes)}</TableCell>
                      <TableCell>
                        <Chip size="small" label={d.status} color={statusColor(d.status)} variant={d.status === 'Upcoming' ? 'outlined' : 'filled'} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {d.holidayName || d.leaveTypeName || (d.lateMinutes > 0 ? `Late by ${d.lateMinutes}m` : d.notes || '—')}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
