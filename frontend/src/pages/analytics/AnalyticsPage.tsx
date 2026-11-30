import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AxiosError } from 'axios';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import {
  AnalyticsOverview,
  ReportExportType,
  reportService,
} from '../../services/reportService';

const CURRENT_YEAR = new Date().getFullYear();

export const AnalyticsPage = () => {
  const { showError, showSuccess } = useToast();
  const [year, setYear] = useState<string>(String(CURRENT_YEAR));
  const [month, setMonth] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [exportingType, setExportingType] = useState<ReportExportType | null>(null);
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const dateRangeError =
    startDate && endDate && startDate > endDate
      ? 'Start date cannot be later than end date'
      : null;

  const loadReports = useCallback(async () => {
    if (dateRangeError) return;
    setLoading(true);
    try {
      const result = await reportService.getOverview({
        year: !startDate && !endDate && year ? Number(year) : undefined,
        month: !startDate && !endDate && month ? Number(month) : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setData(result);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  }, [year, month, startDate, endDate, dateRangeError, showError]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExport = async (type: ReportExportType) => {
    if (dateRangeError) {
      showError(dateRangeError);
      return;
    }
    setExportingType(type);
    try {
      await reportService.downloadCsv(type, {
        year: !startDate && !endDate && year ? Number(year) : undefined,
        month: !startDate && !endDate && month ? Number(month) : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      showSuccess(`Exported ${type} report successfully`);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'CSV export failed');
    } finally {
      setExportingType(null);
    }
  };

  return (
    <Box sx={{ maxWidth: 1240 }}>
      <Stack
        direction={{ xs: 'column', lg: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', lg: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Analytics &amp; Reports
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Real-time operational reports powered by MongoDB aggregation pipelines.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
          <TextField
            select
            size="small"
            label="Year"
            value={year}
            disabled={Boolean(startDate || endDate)}
            onChange={(e) => setYear(e.target.value)}
            sx={{ minWidth: 100 }}
          >
            {[CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2].map((y) => (
              <MenuItem key={y} value={String(y)}>
                {y}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Month"
            value={month}
            disabled={Boolean(startDate || endDate)}
            onChange={(e) => setMonth(e.target.value)}
            sx={{ minWidth: 120 }}
          >
            <MenuItem value="">All Months</MenuItem>
            {Array.from({ length: 12 }).map((_, i) => (
              <MenuItem key={i + 1} value={String(i + 1)}>
                {new Date(2026, i, 1).toLocaleString('en-US', { month: 'short' })}
              </MenuItem>
            ))}
          </TextField>
          <Box sx={{ width: 170 }}>
            <AppDatePicker
              label="From Date"
              size="small"
              value={startDate}
              onChange={setStartDate}
              error={Boolean(dateRangeError)}
            />
          </Box>
          <Box sx={{ width: 170 }}>
            <AppDatePicker
              label="To Date"
              size="small"
              minDate={startDate || undefined}
              value={endDate}
              onChange={setEndDate}
              error={Boolean(dateRangeError)}
              helperText={dateRangeError ?? undefined}
            />
          </Box>
        </Stack>
      </Stack>

      {loading && (
        <Stack spacing={2.5}>
          <Skeleton variant="rounded" height={280} />
          <Skeleton variant="rounded" height={280} />
        </Stack>
      )}

      {!loading && data && (
        <Stack spacing={3}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
              gap: 2.5,
            }}
          >
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 2 }}
              >
                <Typography variant="h6">Department Headcount</Typography>
                <LoadingButton
                  size="small"
                  loading={exportingType === 'departments'}
                  startIcon={<DownloadOutlinedIcon fontSize="small" />}
                  onClick={() => handleExport('departments')}
                >
                  CSV
                </LoadingButton>
              </Stack>
              {data.departmentStats.length === 0 ? (
                <EmptyState title="No department data" />
              ) : (
                <Box sx={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.departmentStats}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="headcount" name="Total" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="activeHeadcount" name="Active" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 2 }}
              >
                <Typography variant="h6">Attendance Trends</Typography>
                <LoadingButton
                  size="small"
                  loading={exportingType === 'attendance'}
                  startIcon={<DownloadOutlinedIcon fontSize="small" />}
                  onClick={() => handleExport('attendance')}
                >
                  CSV
                </LoadingButton>
              </Stack>
              {data.attendanceTrends.length === 0 ? (
                <EmptyState title="No attendance records for selected period" />
              ) : (
                <Box sx={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.attendanceTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="present" name="On Time" fill="#15803D" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="late" name="Late" fill="#B45309" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              )}
            </Paper>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
              gap: 2.5,
            }}
          >
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 1.5 }}
              >
                <Typography variant="h6">Project Summary</Typography>
                <LoadingButton
                  size="small"
                  loading={exportingType === 'projects'}
                  startIcon={<DownloadOutlinedIcon fontSize="small" />}
                  onClick={() => handleExport('projects')}
                >
                  CSV
                </LoadingButton>
              </Stack>
              {data.projectStats.length === 0 ? (
                <EmptyState title="No project metrics" />
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Projects</TableCell>
                      <TableCell align="right">Avg Progress</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.projectStats.map((p) => (
                      <TableRow key={p.status}>
                        <TableCell sx={{ textTransform: 'capitalize' }}>
                          {p.status.replace('_', ' ')}
                        </TableCell>
                        <TableCell align="right">{p.count}</TableCell>
                        <TableCell align="right">{p.avgProgress}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 1.5 }}
              >
                <Typography variant="h6">Leave &amp; Task Summary</Typography>
                <Stack direction="row" spacing={1}>
                  <LoadingButton
                    size="small"
                    loading={exportingType === 'leave'}
                    startIcon={<DownloadOutlinedIcon fontSize="small" />}
                    onClick={() => handleExport('leave')}
                  >
                    Leave CSV
                  </LoadingButton>
                  <LoadingButton
                    size="small"
                    loading={exportingType === 'tasks'}
                    startIcon={<DownloadOutlinedIcon fontSize="small" />}
                    onClick={() => handleExport('tasks')}
                  >
                    Tasks CSV
                  </LoadingButton>
                </Stack>
              </Stack>
              {data.taskStats.length === 0 && data.leaveTrends.length === 0 ? (
                <EmptyState title="No task or leave data for selected period" />
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Metric</TableCell>
                      <TableCell align="right">Count</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.taskStats.map((t) => (
                      <TableRow key={`task-${t.status}`}>
                        <TableCell sx={{ textTransform: 'capitalize' }}>
                          Task · {t.status.replace('_', ' ')}
                        </TableCell>
                        <TableCell align="right">{t.count}</TableCell>
                      </TableRow>
                    ))}
                    {data.leaveTrends.map((l, idx) => (
                      <TableRow key={`leave-${idx}`}>
                        <TableCell sx={{ textTransform: 'capitalize' }}>
                          Leave · {l.leaveType} ({l.status})
                        </TableCell>
                        <TableCell align="right">
                          {l.requests} ({l.totalDays}d)
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Paper>
          </Box>
        </Stack>
      )}
    </Box>
  );
};
