import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  AttendancePolicySettings,
  HolidayItem,
  HolidayType,
  hrConfigService,
  LeaveAccrualMethod,
  LeavePolicyItem,
  LeaveUnit,
  LeaveYearSettings,
  WeekdayScheduleStatus,
  WorkingDayConfig,
} from '../../services/hrConfigService';

const errMsg = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const HOLIDAY_TYPES: Array<{ value: HolidayType; label: string }> = [
  { value: 'public', label: 'Public Holiday' },
  { value: 'national', label: 'National Holiday' },
  { value: 'festival', label: 'Festival Holiday' },
  { value: 'company', label: 'Company Holiday' },
  { value: 'optional', label: 'Optional Holiday' },
  { value: 'regional', label: 'Regional Holiday' },
];

export const HrConfigurationPage = () => {
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();
  const [tab, setTab] = useState(0);
  const [loading, setLoading] = useState(true);

  const [leavePolicies, setLeavePolicies] = useState<LeavePolicyItem[]>([]);
  const [leaveYear, setLeaveYear] = useState<LeaveYearSettings | null>(null);
  const [workingDays, setWorkingDays] = useState<WorkingDayConfig[]>([]);
  const [attendancePolicy, setAttendancePolicy] = useState<AttendancePolicySettings | null>(null);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [holidayYear, setHolidayYear] = useState(new Date().getUTCFullYear());
  const [holidayTypeFilter, setHolidayTypeFilter] = useState('');
  const [holidaySearch, setHolidaySearch] = useState('');

  // Leave policy dialog
  const [policyOpen, setPolicyOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<LeavePolicyItem | null>(null);
  const [policySaving, setPolicySaving] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    name: '',
    code: '',
    description: '',
    defaultDaysPerYear: 12,
    monthlyAllocation: 1,
    accrualMethod: 'monthly' as LeaveAccrualMethod,
    maxAccumulation: 0,
    carryForwardEnabled: false,
    carryForwardLimit: 0,
    minDuration: 0.5,
    maxConsecutiveDays: 0,
    halfDayAllowed: true,
    isPaid: true,
    unit: 'days' as LeaveUnit,
    allowNegativeBalance: false,
    isActive: true,
    reason: '',
  });
  const [previewData, setPreviewData] = useState<{
    leaveName: string;
    unit: string;
    accrualMethod: string;
    annualEntitlement: number;
    monthlyAllocation: number;
    schedule: Array<{ month: string; credited: number; cumulativeBalance: number }>;
  } | null>(null);

  // Accrual tab state
  const [accrualYear, setAccrualYear] = useState(new Date().getUTCFullYear());
  const [accrualMonth, setAccrualMonth] = useState(new Date().getUTCMonth() + 1);
  const [accrualLeaveTypeId, setAccrualLeaveTypeId] = useState('');
  const [accrualLoading, setAccrualLoading] = useState(false);
  const [accrualConfirmOpen, setAccrualConfirmOpen] = useState(false);
  const [accrualPreview, setAccrualPreview] = useState<Array<{
    employeeId: string;
    employeeName: string;
    leaveTypeName: string;
    amount: number;
    unit: string;
    status: string;
  }>>([]);
  const [transactions, setTransactions] = useState<Array<{
    _id: string;
    type: string;
    unit: string;
    amount: number;
    reason?: string;
    createdAt: string;
    employeeId?: { firstName: string; lastName: string; employeeCode: string };
    leaveTypeId?: { name: string; code: string };
  }>>([]);

  // Holiday dialog
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState<HolidayItem | null>(null);
  const [holidayForm, setHolidayForm] = useState({
    name: '',
    dateKey: new Date().toISOString().slice(0, 10),
    type: 'company' as HolidayType,
    description: '',
    isPaid: true,
    isOptional: false,
  });
  const [savingHoliday, setSavingHoliday] = useState(false);

  // History tab
  const [history, setHistory] = useState<Array<{
    _id: string;
    configType: string;
    action: string;
    reason?: string;
    effectiveDate?: string;
    createdAt: string;
    changedByUserId?: { firstName: string; lastName: string; email: string };
  }>>([]);
  const [historyTypeFilter, setHistoryTypeFilter] = useState('');
  const [savingSection, setSavingSection] = useState(false);

  const canManageLeave = hasPermission('leave.policy.manage');
  const canRunAccrual = hasPermission('leave.accrual.manage');
  const canManageHolidays = hasPermission('holiday.manage');
  const canManageAttendance = hasPermission('attendance.policy.manage');
  const canManageHr = hasPermission('hr.config.manage');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const ov = await hrConfigService.getOverview();
      setLeavePolicies(ov.leaveTypes);
      setLeaveYear(ov.leaveYear);
      setWorkingDays(ov.workingDays);
      setAttendancePolicy(ov.attendance);
      setHolidayYear(ov.leaveYear.currentYear);
    } catch (err) {
      showError(errMsg(err, 'Failed to load HR configuration'));
    } finally {
      setLoading(false);
    }
  }, [showError]);

  const loadHolidays = useCallback(async () => {
    try {
      setHolidays(
        await hrConfigService.listHolidays({
          year: holidayYear,
          type: holidayTypeFilter || undefined,
          search: holidaySearch || undefined,
        })
      );
    } catch {
      // ignore
    }
  }, [holidayYear, holidayTypeFilter, holidaySearch]);

  const loadTransactions = useCallback(async () => {
    try {
      const res = await hrConfigService.listBalanceTransactions({ year: accrualYear, limit: 30 });
      setTransactions(res.items);
    } catch {
      // ignore
    }
  }, [accrualYear]);

  const loadHistory = useCallback(async () => {
    try {
      const res = await hrConfigService.listConfigHistory({
        configType: historyTypeFilter || undefined,
        limit: 40,
      });
      setHistory(res.items);
    } catch {
      // ignore
    }
  }, [historyTypeFilter]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (tab === 1) void loadTransactions();
    if (tab === 2) void loadHolidays();
    if (tab === 6) void loadHistory();
  }, [tab, loadHolidays, loadTransactions, loadHistory]);

  const openPolicyModal = (item?: LeavePolicyItem) => {
    if (item) {
      setEditingPolicy(item);
      setPolicyForm({
        name: item.name,
        code: item.code,
        description: item.description ?? '',
        defaultDaysPerYear: item.defaultDaysPerYear,
        monthlyAllocation: item.monthlyAllocation ?? 0,
        accrualMethod: item.accrualMethod ?? 'annual',
        maxAccumulation: item.maxAccumulation ?? 0,
        carryForwardEnabled: Boolean(item.carryForwardEnabled),
        carryForwardLimit: item.carryForwardLimit ?? 0,
        minDuration: item.minDuration ?? 0.5,
        maxConsecutiveDays: item.maxConsecutiveDays ?? 0,
        halfDayAllowed: item.halfDayAllowed ?? true,
        isPaid: item.isPaid ?? true,
        unit: item.unit ?? 'days',
        allowNegativeBalance: Boolean(item.allowNegativeBalance),
        isActive: item.isActive,
        reason: '',
      });
    } else {
      setEditingPolicy(null);
      setPolicyForm({
        name: '',
        code: '',
        description: '',
        defaultDaysPerYear: 12,
        monthlyAllocation: 1,
        accrualMethod: 'monthly',
        maxAccumulation: 0,
        carryForwardEnabled: false,
        carryForwardLimit: 0,
        minDuration: 0.5,
        maxConsecutiveDays: 0,
        halfDayAllowed: true,
        isPaid: true,
        unit: 'days',
        allowNegativeBalance: false,
        isActive: true,
        reason: '',
      });
    }
    setPreviewData(null);
    setPolicyOpen(true);
  };

  const handlePreviewPolicy = async () => {
    try {
      const p = await hrConfigService.previewLeaveAllocation({
        name: policyForm.name || 'Leave Policy',
        defaultDaysPerYear: Number(policyForm.defaultDaysPerYear),
        monthlyAllocation: Number(policyForm.monthlyAllocation),
        accrualMethod: policyForm.accrualMethod,
        unit: policyForm.unit,
        maxAccumulation: Number(policyForm.maxAccumulation),
      });
      setPreviewData(p);
    } catch (err) {
      showError(errMsg(err, 'Unable to generate preview'));
    }
  };

  const handleSavePolicy = async () => {
    setPolicySaving(true);
    try {
      if (editingPolicy) {
        await hrConfigService.updateLeavePolicy(editingPolicy._id, policyForm);
        showSuccess('Leave policy updated');
      } else {
        await hrConfigService.createLeavePolicy(policyForm);
        showSuccess('Leave policy created');
      }
      setPolicyOpen(false);
      await loadOverview();
    } catch (err) {
      showError(errMsg(err, 'Failed to save leave policy'));
    } finally {
      setPolicySaving(false);
    }
  };

  const handleRunAccrual = async (dryRun: boolean) => {
    setAccrualLoading(true);
    try {
      const res = await hrConfigService.runAccrual({
        year: accrualYear,
        month: accrualMonth,
        leaveTypeId: accrualLeaveTypeId || undefined,
        dryRun,
      });
      if (dryRun) {
        setAccrualPreview(res.previewItems);
        showSuccess(`Preview ready: ${res.creditedCount} eligible, ${res.skippedCount} already processed`);
      } else {
        setAccrualConfirmOpen(false);
        setAccrualPreview([]);
        showSuccess(`Credited ${res.creditedCount} balance(s); skipped ${res.skippedCount}`);
        await loadTransactions();
      }
    } catch (err) {
      showError(errMsg(err, 'Failed to run leave accrual'));
    } finally {
      setAccrualLoading(false);
    }
  };

  const handleSaveHoliday = async () => {
    setSavingHoliday(true);
    try {
      if (editingHoliday) {
        await hrConfigService.updateHoliday(editingHoliday._id, holidayForm);
        showSuccess('Holiday updated');
      } else {
        await hrConfigService.createHoliday(holidayForm);
        showSuccess('Holiday added');
      }
      setHolidayOpen(false);
      await loadHolidays();
    } catch (err) {
      showError(errMsg(err, 'Failed to save holiday'));
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    try {
      await hrConfigService.deleteHoliday(id);
      showSuccess('Holiday deleted');
      await loadHolidays();
    } catch (err) {
      showError(errMsg(err, 'Failed to delete holiday'));
    }
  };

  const handleSaveWorkingDays = async () => {
    setSavingSection(true);
    try {
      setWorkingDays(await hrConfigService.updateWorkingDays(workingDays));
      showSuccess('Working days schedule saved');
    } catch (err) {
      showError(errMsg(err, 'Failed to save working days'));
    } finally {
      setSavingSection(false);
    }
  };

  const handleSaveAttendancePolicy = async () => {
    if (!attendancePolicy) return;
    setSavingSection(true);
    try {
      setAttendancePolicy(await hrConfigService.updateAttendancePolicy(attendancePolicy));
      showSuccess('Attendance configuration saved');
    } catch (err) {
      showError(errMsg(err, 'Failed to save attendance configuration'));
    } finally {
      setSavingSection(false);
    }
  };

  const handleSaveLeaveYear = async () => {
    if (!leaveYear) return;
    setSavingSection(true);
    try {
      setLeaveYear(await hrConfigService.updateLeaveYear(leaveYear));
      showSuccess('Leave year configuration saved');
    } catch (err) {
      showError(errMsg(err, 'Failed to save leave year configuration'));
    } finally {
      setSavingSection(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 1240 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          HR &amp; Attendance Configuration
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Configure leave policies, monthly accruals, company holidays, working days, and attendance rules.
        </Typography>
      </Box>

      {/* Summary Strip */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="caption" color="text.secondary">Active Leave Policies</Typography>
          <Typography variant="h5" fontWeight={700}>
            {leavePolicies.filter((l) => l.isActive).length} / {leavePolicies.length}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="caption" color="text.secondary">Current Leave Year</Typography>
          <Typography variant="h5" fontWeight={700}>{leaveYear?.currentYear ?? '—'}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="caption" color="text.secondary">Working Days / Week</Typography>
          <Typography variant="h5" fontWeight={700}>
            {workingDays.filter((d) => d.status !== 'weekly_off').length} days
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="caption" color="text.secondary">Attendance Timezone</Typography>
          <Typography variant="h6" fontWeight={700} noWrap>{attendancePolicy?.timezone ?? 'Asia/Kolkata'}</Typography>
        </Paper>
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Tabs
          value={tab}
          onChange={(_e, next: number) => setTab(next)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab label="Leave Policy" />
          <Tab label="Monthly Leave Allocation" />
          <Tab label="Holiday Calendar" />
          <Tab label="Attendance Configuration" />
          <Tab label="Working Days & Weekly Off" />
          <Tab label="Leave Year" />
          <Tab label="Configuration History" />
        </Tabs>

        {/* Tab 0: Leave Policies */}
        {tab === 0 && (
          <Box sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Typography variant="subtitle1" fontWeight={700}>
                Configured Leave Types &amp; Policies
              </Typography>
              {canManageLeave && (
                <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => openPolicyModal()}>
                  Add Leave Type
                </Button>
              )}
            </Stack>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Leave Type</TableCell>
                    <TableCell>Unit</TableCell>
                    <TableCell>Annual Entitlement</TableCell>
                    <TableCell>Accrual Method</TableCell>
                    <TableCell>Monthly Credit</TableCell>
                    <TableCell>Carry Forward</TableCell>
                    <TableCell>Status</TableCell>
                    {canManageLeave && <TableCell align="right">Actions</TableCell>}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {leavePolicies.map((lp) => (
                    <TableRow key={lp._id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>{lp.name} ({lp.code})</Typography>
                        {lp.description && (
                          <Typography variant="caption" color="text.secondary">{lp.description}</Typography>
                        )}
                      </TableCell>
                      <TableCell>{lp.unit}</TableCell>
                      <TableCell>{lp.defaultDaysPerYear} {lp.unit}</TableCell>
                      <TableCell>
                        <Chip size="small" label={lp.accrualMethod ?? 'annual'} variant="outlined" />
                      </TableCell>
                      <TableCell>{lp.accrualMethod === 'monthly' ? `${lp.monthlyAllocation} ${lp.unit}` : '—'}</TableCell>
                      <TableCell>{lp.carryForwardEnabled ? `Up to ${lp.carryForwardLimit}` : 'No'}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={lp.isActive ? 'Active' : 'Inactive'}
                          color={lp.isActive ? 'success' : 'default'}
                        />
                      </TableCell>
                      {canManageLeave && (
                        <TableCell align="right">
                          <IconButton size="small" onClick={() => openPolicyModal(lp)}>
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </Box>
        )}

        {/* Tab 1: Monthly Leave Allocation */}
        {tab === 1 && (
          <Box sx={{ p: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              Monthly Leave Accrual &amp; Allocation History
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ mb: 2.5 }}>
              <TextField
                select
                size="small"
                label="Month"
                value={accrualMonth}
                onChange={(e) => setAccrualMonth(Number(e.target.value))}
                sx={{ minWidth: 140 }}
              >
                {MONTHS.map((m, i) => (
                  <MenuItem key={m} value={i + 1}>{m}</MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                type="number"
                label="Year"
                value={accrualYear}
                onChange={(e) => setAccrualYear(Number(e.target.value))}
                sx={{ width: 110 }}
              />
              <TextField
                select
                size="small"
                label="Leave Type (Optional)"
                value={accrualLeaveTypeId}
                onChange={(e) => setAccrualLeaveTypeId(e.target.value)}
                sx={{ minWidth: 200 }}
              >
                <MenuItem value="">All Eligible Policies</MenuItem>
                {leavePolicies.filter((l) => l.isActive).map((lp) => (
                  <MenuItem key={lp._id} value={lp._id}>{lp.name} ({lp.accrualMethod})</MenuItem>
                ))}
              </TextField>
              {canRunAccrual && (
                <>
                  <LoadingButton
                    variant="outlined"
                    size="small"
                    loading={accrualLoading}
                    startIcon={<VisibilityOutlinedIcon />}
                    onClick={() => void handleRunAccrual(true)}
                  >
                    Preview
                  </LoadingButton>
                  <LoadingButton
                    variant="contained"
                    size="small"
                    loading={accrualLoading}
                    startIcon={<PlayArrowOutlinedIcon />}
                    onClick={() => setAccrualConfirmOpen(true)}
                  >
                    Run Accrual
                  </LoadingButton>
                </>
              )}
            </Stack>

            {accrualPreview.length > 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Preview: {accrualPreview.filter((i) => i.status === 'credited').length} employee balance(s) will be credited for {MONTHS[accrualMonth - 1]} {accrualYear}.
              </Alert>
            )}

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Recent Balance Transactions ({accrualYear})
            </Typography>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Employee</TableCell>
                    <TableCell>Leave Type</TableCell>
                    <TableCell>Transaction</TableCell>
                    <TableCell>Amount</TableCell>
                    <TableCell>Description</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {transactions.map((tx) => (
                    <TableRow key={tx._id}>
                      <TableCell>{new Date(tx.createdAt).toLocaleDateString()}</TableCell>
                      <TableCell>
                        {tx.employeeId ? `${tx.employeeId.firstName} ${tx.employeeId.lastName} (${tx.employeeId.employeeCode})` : '—'}
                      </TableCell>
                      <TableCell>{tx.leaveTypeId?.name ?? '—'}</TableCell>
                      <TableCell><Chip size="small" label={tx.type} variant="outlined" /></TableCell>
                      <TableCell>{tx.amount} {tx.unit}</TableCell>
                      <TableCell>{tx.reason || '—'}</TableCell>
                    </TableRow>
                  ))}
                  {transactions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                          No balance transactions recorded for {accrualYear}.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Box>
          </Box>
        )}

        {/* Tab 2: Holiday Calendar */}
        {tab === 2 && (
          <Box sx={{ p: 2.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1.5} sx={{ mb: 2 }}>
              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                <TextField
                  size="small"
                  type="number"
                  label="Year"
                  value={holidayYear}
                  onChange={(e) => setHolidayYear(Number(e.target.value))}
                  sx={{ width: 100 }}
                />
                <TextField
                  select
                  size="small"
                  label="Type"
                  value={holidayTypeFilter}
                  onChange={(e) => setHolidayTypeFilter(e.target.value)}
                  sx={{ minWidth: 160 }}
                >
                  <MenuItem value="">All Types</MenuItem>
                  {HOLIDAY_TYPES.map((t) => (
                    <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  placeholder="Search holidays..."
                  value={holidaySearch}
                  onChange={(e) => setHolidaySearch(e.target.value)}
                />
              </Stack>
              {canManageHolidays && (
                <Button
                  variant="contained"
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={() => {
                    setEditingHoliday(null);
                    setHolidayForm({
                      name: '',
                      dateKey: `${holidayYear}-01-01`,
                      type: 'company',
                      description: '',
                      isPaid: true,
                      isOptional: false,
                    });
                    setHolidayOpen(true);
                  }}
                >
                  Add Holiday
                </Button>
              )}
            </Stack>

            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Day</TableCell>
                    <TableCell>Holiday Name</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Classification</TableCell>
                    {canManageHolidays && <TableCell align="right">Actions</TableCell>}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {holidays.map((h) => (
                    <TableRow key={h._id}>
                      <TableCell>{h.dateKey}</TableCell>
                      <TableCell>
                        {new Date(`${h.dateKey}T00:00:00.000Z`).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>{h.name}</Typography>
                        {h.description && <Typography variant="caption" color="text.secondary">{h.description}</Typography>}
                      </TableCell>
                      <TableCell><Chip size="small" label={h.type} variant="outlined" /></TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          <Chip size="small" label={h.isPaid ? 'Paid' : 'Unpaid'} color={h.isPaid ? 'success' : 'default'} />
                          {h.isOptional && <Chip size="small" label="Optional" color="warning" variant="outlined" />}
                        </Stack>
                      </TableCell>
                      {canManageHolidays && (
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={() => {
                              setEditingHoliday(h);
                              setHolidayForm({
                                name: h.name,
                                dateKey: h.dateKey,
                                type: h.type,
                                description: h.description ?? '',
                                isPaid: h.isPaid,
                                isOptional: h.isOptional,
                              });
                              setHolidayOpen(true);
                            }}
                          >
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                          <IconButton size="small" color="error" onClick={() => void handleDeleteHoliday(h._id)}>
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                  {holidays.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                          No holidays configured for {holidayYear}.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Box>
          </Box>
        )}

        {/* Tab 3: Attendance Configuration */}
        {tab === 3 && attendancePolicy && (
          <Box sx={{ p: 2.5, maxWidth: 760 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              Attendance Rules &amp; Thresholds
            </Typography>
            <Stack spacing={2} sx={{ mt: 2 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Official Check-in Time (HH:mm)"
                  size="small"
                  fullWidth
                  value={attendancePolicy.officialCheckInTime}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, officialCheckInTime: e.target.value })}
                />
                <TextField
                  label="Official Check-out Time (HH:mm)"
                  size="small"
                  fullWidth
                  value={attendancePolicy.officialCheckOutTime}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, officialCheckOutTime: e.target.value })}
                />
                <TextField
                  label="Grace Period (minutes)"
                  type="number"
                  size="small"
                  fullWidth
                  value={attendancePolicy.gracePeriodMinutes}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, gracePeriodMinutes: Number(e.target.value) })}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Half-Day Threshold (minutes)"
                  type="number"
                  size="small"
                  fullWidth
                  value={attendancePolicy.halfDayThresholdMinutes}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, halfDayThresholdMinutes: Number(e.target.value) })}
                />
                <TextField
                  label="Minimum Working Hours"
                  type="number"
                  size="small"
                  fullWidth
                  value={attendancePolicy.minWorkingHours}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, minWorkingHours: Number(e.target.value) })}
                />
                <TextField
                  label="Overtime Threshold (minutes)"
                  type="number"
                  size="small"
                  fullWidth
                  value={attendancePolicy.overtimeThresholdMinutes}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, overtimeThresholdMinutes: Number(e.target.value) })}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Checkout Reminder Time (HH:mm)"
                  size="small"
                  fullWidth
                  value={attendancePolicy.checkoutReminderTime}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, checkoutReminderTime: e.target.value })}
                />
                <TextField
                  label="Timezone"
                  size="small"
                  fullWidth
                  value={attendancePolicy.timezone}
                  onChange={(e) => setAttendancePolicy({ ...attendancePolicy, timezone: e.target.value })}
                />
              </Stack>
              <Stack direction="row" spacing={2} flexWrap="wrap">
                <FormControlLabel
                  control={
                    <Switch
                      checked={attendancePolicy.checkoutReminderEnabled}
                      onChange={(e) => setAttendancePolicy({ ...attendancePolicy, checkoutReminderEnabled: e.target.checked })}
                    />
                  }
                  label="Checkout Reminder Enabled"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={attendancePolicy.eodRequiredOnCheckout}
                      onChange={(e) => setAttendancePolicy({ ...attendancePolicy, eodRequiredOnCheckout: e.target.checked })}
                    />
                  }
                  label="Require EOD on Checkout"
                />
              </Stack>
              {canManageAttendance && (
                <Box>
                  <LoadingButton variant="contained" loading={savingSection} onClick={handleSaveAttendancePolicy}>
                    Save Attendance Configuration
                  </LoadingButton>
                </Box>
              )}
            </Stack>
          </Box>
        )}

        {/* Tab 4: Working Days & Weekly Off */}
        {tab === 4 && (
          <Box sx={{ p: 2.5, maxWidth: 720 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              Weekly Working Days &amp; Off Schedule
            </Typography>
            <Table size="small" sx={{ mt: 1.5, mb: 2 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Day</TableCell>
                  <TableCell>Schedule Status</TableCell>
                  <TableCell>Working Hours</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {workingDays.map((d) => (
                  <TableRow key={d.weekday}>
                    <TableCell><strong>{d.label}</strong></TableCell>
                    <TableCell>
                      <TextField
                        select
                        size="small"
                        value={d.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as WeekdayScheduleStatus;
                          setWorkingDays((prev) =>
                            prev.map((x) =>
                              x.weekday === d.weekday
                                ? { ...x, status: nextStatus, workingHours: nextStatus === 'weekly_off' ? 0 : nextStatus === 'half_day' ? 4 : 8 }
                                : x
                            )
                          );
                        }}
                        sx={{ minWidth: 160 }}
                      >
                        <MenuItem value="working">Working Day</MenuItem>
                        <MenuItem value="half_day">Half Working Day</MenuItem>
                        <MenuItem value="weekly_off">Weekly Off</MenuItem>
                      </TextField>
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="number"
                        size="small"
                        disabled={d.status === 'weekly_off'}
                        value={d.workingHours}
                        onChange={(e) =>
                          setWorkingDays((prev) =>
                            prev.map((x) =>
                              x.weekday === d.weekday ? { ...x, workingHours: Number(e.target.value) } : x
                            )
                          )
                        }
                        sx={{ width: 100 }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {canManageAttendance && (
              <LoadingButton variant="contained" loading={savingSection} onClick={handleSaveWorkingDays}>
                Save Working Days Schedule
              </LoadingButton>
            )}
          </Box>
        )}

        {/* Tab 5: Leave Year */}
        {tab === 5 && leaveYear && (
          <Box sx={{ p: 2.5, maxWidth: 640 }}>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>
              Leave Year &amp; Accrual Rules
            </Typography>
            <Stack spacing={2} sx={{ mt: 2 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Current Leave Year"
                  type="number"
                  size="small"
                  fullWidth
                  value={leaveYear.currentYear}
                  onChange={(e) => setLeaveYear({ ...leaveYear, currentYear: Number(e.target.value) })}
                />
                <TextField
                  select
                  label="Start Month"
                  size="small"
                  fullWidth
                  value={leaveYear.startMonth}
                  onChange={(e) => setLeaveYear({ ...leaveYear, startMonth: Number(e.target.value) })}
                >
                  {MONTHS.map((m, i) => (
                    <MenuItem key={m} value={i + 1}>{m}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Monthly Accrual Day (1-28)"
                  type="number"
                  size="small"
                  fullWidth
                  value={leaveYear.accrualDayOfMonth}
                  onChange={(e) => setLeaveYear({ ...leaveYear, accrualDayOfMonth: Number(e.target.value) })}
                />
              </Stack>
              <FormControlLabel
                control={
                  <Switch
                    checked={leaveYear.prorationForNewJoiners}
                    onChange={(e) => setLeaveYear({ ...leaveYear, prorationForNewJoiners: e.target.checked })}
                  />
                }
                label="Prorate leave for new joiners"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={leaveYear.deductLeaveOnHoliday}
                    onChange={(e) => setLeaveYear({ ...leaveYear, deductLeaveOnHoliday: e.target.checked })}
                  />
                }
                label="Deduct leave balance on configured holidays"
              />
              {canManageHr && (
                <Box>
                  <LoadingButton variant="contained" loading={savingSection} onClick={handleSaveLeaveYear}>
                    Save Leave Year Settings
                  </LoadingButton>
                </Box>
              )}
            </Stack>
          </Box>
        )}

        {/* Tab 6: Configuration History */}
        {tab === 6 && (
          <Box sx={{ p: 2.5 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
              <Typography variant="subtitle1" fontWeight={700}>
                Configuration Audit History
              </Typography>
              <TextField
                select
                size="small"
                label="Category"
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value)}
                sx={{ minWidth: 200 }}
              >
                <MenuItem value="">All Categories</MenuItem>
                <MenuItem value="leave_policy">Leave Policy</MenuItem>
                <MenuItem value="monthly_accrual">Monthly Accrual</MenuItem>
                <MenuItem value="holiday_calendar">Holiday Calendar</MenuItem>
                <MenuItem value="working_days">Working Days</MenuItem>
                <MenuItem value="attendance_policy">Attendance Policy</MenuItem>
                <MenuItem value="leave_year">Leave Year</MenuItem>
              </TextField>
            </Stack>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Date &amp; Time</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Action</TableCell>
                  <TableCell>Changed By</TableCell>
                  <TableCell>Reason</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {history.map((h) => (
                  <TableRow key={h._id}>
                    <TableCell>{new Date(h.createdAt).toLocaleString()}</TableCell>
                    <TableCell><Chip size="small" label={h.configType} variant="outlined" /></TableCell>
                    <TableCell>{h.action}</TableCell>
                    <TableCell>
                      {h.changedByUserId ? `${h.changedByUserId.firstName} ${h.changedByUserId.lastName}` : 'System'}
                    </TableCell>
                    <TableCell>{h.reason || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      {/* Create / Edit Leave Policy Dialog */}
      <Dialog open={policyOpen} onClose={() => setPolicyOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editingPolicy ? `Edit Leave Policy: ${editingPolicy.name}` : 'Create Leave Policy'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Leave Name"
                size="small"
                fullWidth
                value={policyForm.name}
                onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })}
              />
              <TextField
                label="Leave Code"
                size="small"
                fullWidth
                disabled={Boolean(editingPolicy)}
                value={policyForm.code}
                onChange={(e) => setPolicyForm({ ...policyForm, code: e.target.value.toUpperCase() })}
              />
              <TextField
                select
                label="Unit"
                size="small"
                fullWidth
                value={policyForm.unit}
                onChange={(e) => setPolicyForm({ ...policyForm, unit: e.target.value as LeaveUnit })}
              >
                <MenuItem value="days">Days</MenuItem>
                <MenuItem value="hours">Hours</MenuItem>
              </TextField>
            </Stack>
            <TextField
              label="Description"
              size="small"
              fullWidth
              value={policyForm.description}
              onChange={(e) => setPolicyForm({ ...policyForm, description: e.target.value })}
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Annual Entitlement"
                type="number"
                size="small"
                fullWidth
                value={policyForm.defaultDaysPerYear}
                onChange={(e) => setPolicyForm({ ...policyForm, defaultDaysPerYear: Number(e.target.value) })}
              />
              <TextField
                select
                label="Accrual Method"
                size="small"
                fullWidth
                value={policyForm.accrualMethod}
                onChange={(e) => setPolicyForm({ ...policyForm, accrualMethod: e.target.value as LeaveAccrualMethod })}
              >
                <MenuItem value="annual">Annual (Beginning of Year)</MenuItem>
                <MenuItem value="monthly">Monthly Accrual</MenuItem>
                <MenuItem value="quarterly">Quarterly Allocation</MenuItem>
                <MenuItem value="manual">Manual Allocation</MenuItem>
              </TextField>
              <TextField
                label="Monthly Allocation"
                type="number"
                size="small"
                fullWidth
                disabled={policyForm.accrualMethod !== 'monthly'}
                value={policyForm.monthlyAllocation}
                onChange={(e) => setPolicyForm({ ...policyForm, monthlyAllocation: Number(e.target.value) })}
              />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Max Accumulation (0 = unlimited)"
                type="number"
                size="small"
                fullWidth
                value={policyForm.maxAccumulation}
                onChange={(e) => setPolicyForm({ ...policyForm, maxAccumulation: Number(e.target.value) })}
              />
              <TextField
                label="Max Carry Forward"
                type="number"
                size="small"
                fullWidth
                disabled={!policyForm.carryForwardEnabled}
                value={policyForm.carryForwardLimit}
                onChange={(e) => setPolicyForm({ ...policyForm, carryForwardLimit: Number(e.target.value) })}
              />
              <TextField
                label="Max Consecutive Days (0 = none)"
                type="number"
                size="small"
                fullWidth
                value={policyForm.maxConsecutiveDays}
                onChange={(e) => setPolicyForm({ ...policyForm, maxConsecutiveDays: Number(e.target.value) })}
              />
            </Stack>
            <Stack direction="row" spacing={2} flexWrap="wrap">
              <FormControlLabel
                control={<Checkbox checked={policyForm.carryForwardEnabled} onChange={(e) => setPolicyForm({ ...policyForm, carryForwardEnabled: e.target.checked })} />}
                label="Carry Forward Allowed"
              />
              <FormControlLabel
                control={<Checkbox checked={policyForm.halfDayAllowed} onChange={(e) => setPolicyForm({ ...policyForm, halfDayAllowed: e.target.checked })} />}
                label="Half-Day Allowed"
              />
              <FormControlLabel
                control={<Checkbox checked={policyForm.isPaid} onChange={(e) => setPolicyForm({ ...policyForm, isPaid: e.target.checked })} />}
                label="Paid Leave"
              />
              <FormControlLabel
                control={<Checkbox checked={policyForm.isActive} onChange={(e) => setPolicyForm({ ...policyForm, isActive: e.target.checked })} />}
                label="Active"
              />
            </Stack>
            <TextField
              label="Reason for Change (optional)"
              size="small"
              fullWidth
              value={policyForm.reason}
              onChange={(e) => setPolicyForm({ ...policyForm, reason: e.target.value })}
            />
            {previewData && (
              <Paper variant="outlined" sx={{ p: 1.5, bgcolor: '#F8FAFC' }}>
                <Typography variant="caption" fontWeight={700} display="block" sx={{ mb: 1 }}>
                  Allocation Preview ({previewData.accrualMethod} · {previewData.annualEntitlement} {previewData.unit}/year)
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {previewData.schedule.map((s) => (
                    <Chip
                      key={s.month}
                      size="small"
                      label={`${s.month}: +${s.credited} (${s.cumulativeBalance})`}
                      variant="outlined"
                    />
                  ))}
                </Stack>
              </Paper>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between', px: 2.5 }}>
          <Button onClick={() => void handlePreviewPolicy()}>Preview Schedule</Button>
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setPolicyOpen(false)}>Cancel</Button>
            <LoadingButton variant="contained" loading={policySaving} onClick={handleSavePolicy}>
              Save Policy
            </LoadingButton>
          </Stack>
        </DialogActions>
      </Dialog>

      {/* Add / Edit Holiday Dialog */}
      <Dialog open={holidayOpen} onClose={() => setHolidayOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editingHoliday ? 'Edit Holiday' : 'Add Holiday'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              label="Holiday Name"
              size="small"
              fullWidth
              value={holidayForm.name}
              onChange={(e) => setHolidayForm({ ...holidayForm, name: e.target.value })}
            />
            <TextField
              label="Date"
              type="date"
              size="small"
              fullWidth
              InputLabelProps={{ shrink: true }}
              value={holidayForm.dateKey}
              onChange={(e) => setHolidayForm({ ...holidayForm, dateKey: e.target.value })}
            />
            <TextField
              select
              label="Holiday Type"
              size="small"
              fullWidth
              value={holidayForm.type}
              onChange={(e) => setHolidayForm({ ...holidayForm, type: e.target.value as HolidayType })}
            >
              {HOLIDAY_TYPES.map((t) => (
                <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Description"
              size="small"
              fullWidth
              value={holidayForm.description}
              onChange={(e) => setHolidayForm({ ...holidayForm, description: e.target.value })}
            />
            <Stack direction="row" spacing={2}>
              <FormControlLabel
                control={<Checkbox checked={holidayForm.isPaid} onChange={(e) => setHolidayForm({ ...holidayForm, isPaid: e.target.checked })} />}
                label="Paid"
              />
              <FormControlLabel
                control={<Checkbox checked={holidayForm.isOptional} onChange={(e) => setHolidayForm({ ...holidayForm, isOptional: e.target.checked })} />}
                label="Optional"
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHolidayOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            loading={savingHoliday}
            disabled={!holidayForm.name.trim() || !holidayForm.dateKey}
            onClick={handleSaveHoliday}
          >
            Save Holiday
          </LoadingButton>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={accrualConfirmOpen}
        title="Confirm Leave Accrual Run"
        message={`Run leave accrual for ${MONTHS[accrualMonth - 1]} ${accrualYear}? Already credited employees will be skipped safely.`}
        confirmLabel="Run Accrual"
        loading={accrualLoading}
        onConfirm={() => void handleRunAccrual(false)}
        onClose={() => setAccrualConfirmOpen(false)}
      />
    </Box>
  );
};
