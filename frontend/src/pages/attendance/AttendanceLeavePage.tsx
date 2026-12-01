import { useCallback, useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import LoginIcon from '@mui/icons-material/Login';
import LogoutIcon from '@mui/icons-material/Logout';
import AddIcon from '@mui/icons-material/Add';
import { AxiosError } from 'axios';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Controller, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { AttendanceSettingsPanel } from '../../components/attendance/AttendanceSettingsPanel';
import { CheckoutDialog } from '../../components/attendance/CheckoutDialog';
import { ActiveFilter, ActiveFilterChips } from '../../components/common/ActiveFilterChips';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { LeaveBalanceCards } from '../../components/leave/LeaveBalanceCards';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  attendanceLeaveService,
  AttendanceRecord,
  AttendanceSettings,
  formatLeaveQuantity,
  LeaveBalanceItem,
  LeaveRequestItem,
} from '../../services/attendanceLeaveService';
import { useAppSelector } from '../../store/hooks';
import { leaveRequestFormSchema } from '../../validators/schemas';

type LeaveFormValues = z.infer<typeof leaveRequestFormSchema>;
const TODAY_ISO = new Date().toISOString().slice(0, 10);
const CURRENT_YEAR = new Date().getFullYear();

const TABS = ['attendance', 'leave', 'settings'] as const;
type TabKey = (typeof TABS)[number];

const LEAVE_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' },
];
const ATTENDANCE_STATUS_OPTIONS = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'half_day', label: 'Half Day' },
  { value: 'absent', label: 'Absent' },
  { value: 'missing_checkout', label: 'Missing Check-out' },
];
const YEAR_OPTIONS = [CURRENT_YEAR + 1, CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2].map((y) => ({
  value: String(y),
  label: String(y),
}));

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

const errMsg = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

export const AttendanceLeavePage = () => {
  const { hasPermission } = usePermission();
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const leaveTypes = useAppSelector((state) => state.meta.leaveTypes);
  const attendanceVersion = useAppSelector((state) => state.notifications.attendanceVersion);
  const [searchParams, setSearchParams] = useSearchParams();

  const canConfigure = hasPermission('attendance.reminder.configure');
  const rawTab = searchParams.get('tab');
  const normalizedTab = (
    rawTab === 'records' ? 'attendance' : rawTab === 'leaves' ? 'leave' : rawTab
  ) as TabKey | null;
  const tab: TabKey =
    normalizedTab && TABS.includes(normalizedTab) && (normalizedTab !== 'settings' || canConfigure)
      ? normalizedTab
      : 'attendance';
  const setTab = (next: TabKey) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'attendance') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  // Attendance state
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);
  const [attTotal, setAttTotal] = useState(0);
  const [attPage, setAttPage] = useState(0);
  const [attLimit, setAttLimit] = useState(10);
  const [attSearch, setAttSearch] = useState('');
  const [attStatusFilter, setAttStatusFilter] = useState(() =>
    tab === 'attendance' ? (searchParams.get('status') ?? '') : ''
  );
  const [attDateFrom, setAttDateFrom] = useState(() =>
    searchParams.get('dateFrom') ?? searchParams.get('dateKey') ?? ''
  );
  const [attDateTo, setAttDateTo] = useState(() =>
    searchParams.get('dateTo') ?? searchParams.get('dateKey') ?? ''
  );
  const [attDeptFilter] = useState(() => searchParams.get('departmentId') ?? '');
  const [attLoading, setAttLoading] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Leave state
  const [balances, setBalances] = useState<LeaveBalanceItem[]>([]);
  const [balancesLoading, setBalancesLoading] = useState(false);
  const [leaveRows, setLeaveRows] = useState<LeaveRequestItem[]>([]);
  const [leaveTotal, setLeaveTotal] = useState(0);
  const [leavePage, setLeavePage] = useState(0);
  const [leaveLimit, setLeaveLimit] = useState(10);
  const [leaveSearch, setLeaveSearch] = useState('');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState(() =>
    tab === 'leave' ? (searchParams.get('status') ?? '') : ''
  );
  const [leaveTypeFilter, setLeaveTypeFilter] = useState(() => searchParams.get('leaveTypeId') ?? '');
  const [leaveYearFilter, setLeaveYearFilter] = useState('');
  const [leaveDateFrom, setLeaveDateFrom] = useState(() =>
    tab === 'leave' ? (searchParams.get('dateFrom') ?? '') : ''
  );
  const [leaveDateTo, setLeaveDateTo] = useState(() =>
    tab === 'leave' ? (searchParams.get('dateTo') ?? '') : ''
  );
  const [leaveLoading, setLeaveLoading] = useState(false);

  const [applyOpen, setApplyOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    item: LeaveRequestItem;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<LeaveRequestItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const {
    register,
    control,
    watch,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveRequestFormSchema),
    mode: 'onTouched',
    defaultValues: {
      leaveTypeId: '',
      startDate: TODAY_ISO,
      endDate: TODAY_ISO,
      startTime: '',
      endTime: '',
      reason: '',
    },
  });

  const watchType = watch('leaveTypeId');
  const watchStart = watch('startDate');
  const watchEnd = watch('endDate');
  const watchStartTime = watch('startTime');
  const watchEndTime = watch('endTime');
  const selectedType = leaveTypes.find((lt) => lt._id === watchType);
  const isHourly = selectedType?.unit === 'hours';
  const selectedBalance = balances.find((b) => b.leaveTypeId._id === watchType);

  const requestedQuantity = useMemo(() => {
    if (isHourly) {
      if (!watchStartTime || !watchEndTime) return 0;
      const [sh, sm] = watchStartTime.split(':').map(Number);
      const [eh, em] = watchEndTime.split(':').map(Number);
      const mins = eh * 60 + em - (sh * 60 + sm);
      return mins > 0 ? Math.round((mins / 60) * 100) / 100 : 0;
    }
    if (!watchStart || !watchEnd) return 0;
    const diff = differenceInCalendarDays(parseISO(watchEnd), parseISO(watchStart)) + 1;
    return diff > 0 ? diff : 0;
  }, [isHourly, watchStart, watchEnd, watchStartTime, watchEndTime]);

  const loadAttendance = useCallback(async () => {
    setAttLoading(true);
    try {
      const [today, list] = await Promise.all([
        attendanceLeaveService.getTodayAttendance(),
        attendanceLeaveService.listAttendance({
          page: attPage + 1,
          limit: attLimit,
          search: attSearch || undefined,
          status: attStatusFilter || undefined,
          departmentId: attDeptFilter || undefined,
          dateFrom: attDateFrom || undefined,
          dateTo: attDateTo || undefined,
        }),
      ]);
      setTodayRecord(today);
      setAttendanceRows(list.items);
      setAttTotal(list.meta.totalItems);
    } catch (err) {
      showError(errMsg(err, 'Failed to load attendance'));
    } finally {
      setAttLoading(false);
    }
  }, [attPage, attLimit, attSearch, attStatusFilter, attDeptFilter, attDateFrom, attDateTo, showError]);

  const loadBalances = useCallback(async () => {
    setBalancesLoading(true);
    try {
      setBalances(await attendanceLeaveService.getLeaveBalances());
    } catch {
      setBalances([]);
    } finally {
      setBalancesLoading(false);
    }
  }, []);

  const loadLeave = useCallback(async () => {
    setLeaveLoading(true);
    try {
      const reqs = await attendanceLeaveService.listLeaveRequests({
        page: leavePage + 1,
        limit: leaveLimit,
        search: leaveSearch || undefined,
        status: leaveStatusFilter || undefined,
        leaveTypeId: leaveTypeFilter || undefined,
        year: leaveYearFilter ? Number(leaveYearFilter) : undefined,
        dateFrom: leaveDateFrom || undefined,
        dateTo: leaveDateTo || undefined,
      });
      setLeaveRows(reqs.items);
      setLeaveTotal(reqs.meta.totalItems);
    } catch (err) {
      showError(errMsg(err, 'Failed to load leave data'));
    } finally {
      setLeaveLoading(false);
    }
  }, [
    leavePage,
    leaveLimit,
    leaveSearch,
    leaveStatusFilter,
    leaveTypeFilter,
    leaveYearFilter,
    leaveDateFrom,
    leaveDateTo,
    showError,
  ]);

  useEffect(() => {
    attendanceLeaveService.getAttendanceSettings().then(setSettings).catch(() => setSettings(null));
  }, []);

  useEffect(() => {
    if (tab === 'attendance') void loadAttendance();
  }, [tab, loadAttendance, attendanceVersion]);

  useEffect(() => {
    if (tab === 'leave') void loadLeave();
  }, [tab, loadLeave]);

  useEffect(() => {
    if (tab === 'leave') void loadBalances();
  }, [tab, loadBalances]);

  useSocketEvent('leave:balance_updated', () => {
    if (tab === 'leave') void loadBalances();
  });
  useSocketEvent('leave:updated', () => {
    if (tab === 'leave') void loadLeave();
  });

  // Deep link from the checkout reminder: /attendance?checkout=1
  const wantsCheckout = searchParams.get('checkout') === '1';
  useEffect(() => {
    if (!wantsCheckout || attLoading) return;
    const params = new URLSearchParams(searchParams);
    params.delete('checkout');
    setSearchParams(params, { replace: true });
    if (todayRecord && !todayRecord.checkOutAt) setCheckoutOpen(true);
    else if (todayRecord?.checkOutAt) showSuccess('You have already checked out today.');
  }, [wantsCheckout, attLoading, todayRecord, searchParams, setSearchParams, showSuccess]);

  const handleCheckIn = async () => {
    setCheckingIn(true);
    try {
      await attendanceLeaveService.checkIn();
      showSuccess('Checked in successfully');
      await loadAttendance();
    } catch (err) {
      showError(errMsg(err, 'Check-in failed'));
    } finally {
      setCheckingIn(false);
    }
  };

  const onSubmitLeave = async (values: LeaveFormValues) => {
    if (isHourly && (!values.startTime || !values.endTime)) {
      setError('endTime', { message: 'Start and end time are required for permission' });
      return;
    }
    try {
      await attendanceLeaveService.submitLeave({
        leaveTypeId: values.leaveTypeId,
        startDate: values.startDate,
        endDate: isHourly ? undefined : values.endDate,
        startTime: isHourly ? values.startTime : undefined,
        endTime: isHourly ? values.endTime : undefined,
        reason: values.reason.trim(),
      });
      showSuccess('Leave request submitted. It will be deducted only after approval.');
      setApplyOpen(false);
      await Promise.all([loadLeave(), loadBalances()]);
    } catch (err) {
      showError(errMsg(err, 'Failed to submit leave request'));
    }
  };

  const handleReviewLeave = async () => {
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      if (reviewTarget.decision === 'approved') {
        await attendanceLeaveService.approveLeave(reviewTarget.item._id, reviewComment || undefined);
        showSuccess('Leave request approved and balance updated');
      } else {
        await attendanceLeaveService.rejectLeave(reviewTarget.item._id, reviewComment || undefined);
        showSuccess('Leave request rejected');
      }
      setReviewTarget(null);
      setReviewComment('');
      await Promise.all([loadLeave(), loadBalances()]);
    } catch (err) {
      showError(errMsg(err, 'Review action failed'));
    } finally {
      setReviewing(false);
    }
  };

  const handleCancelLeave = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await attendanceLeaveService.cancelLeave(cancelTarget._id, cancelReason.trim() || undefined);
      showSuccess(
        cancelTarget.status === 'approved'
          ? 'Leave cancelled and balance restored'
          : 'Leave request cancelled'
      );
      setCancelTarget(null);
      setCancelReason('');
      await Promise.all([loadLeave(), loadBalances()]);
    } catch (err) {
      showError(errMsg(err, 'Unable to cancel leave'));
    } finally {
      setCancelling(false);
    }
  };

  const isMine = (r: LeaveRequestItem) => Boolean(user?.employeeId && r.employeeId?._id === user.employeeId);
  const canCancel = (r: LeaveRequestItem) => {
    if (r.status === 'pending') return isMine(r);
    if (r.status === 'approved') {
      const notStarted = r.startDate.slice(0, 10) > TODAY_ISO;
      return notStarted && (isMine(r) || hasPermission('leave.approve'));
    }
    return false;
  };

  const attColumns: DataTableColumn<AttendanceRecord>[] = [
    { id: 'date', label: 'Date', render: (r) => r.dateKey },
    {
      id: 'employee',
      label: 'Employee',
      render: (r) => (r.employeeId ? `${r.employeeId.firstName} ${r.employeeId.lastName}` : 'Me'),
    },
    { id: 'checkIn', label: 'Check In', render: (r) => new Date(r.checkInAt).toLocaleTimeString() },
    {
      id: 'checkOut',
      label: 'Check Out',
      render: (r) => (r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : '—'),
    },
    {
      id: 'hours',
      label: 'Working Hours',
      render: (r) => `${Math.floor(r.workingMinutes / 60)}h ${r.workingMinutes % 60}m`,
    },
    {
      id: 'status',
      label: 'Status',
      render: (r) => (
        <StatusChip status={r.status} labelOverride={r.isLate ? `Late (${r.lateMinutes}m)` : undefined} />
      ),
    },
  ];

  const leaveColumns: DataTableColumn<LeaveRequestItem>[] = [
    {
      id: 'employee',
      label: 'Employee',
      render: (r) => (r.employeeId ? `${r.employeeId.firstName} ${r.employeeId.lastName}` : 'Me'),
    },
    { id: 'type', label: 'Leave Type', render: (r) => r.leaveTypeId?.name ?? '—' },
    {
      id: 'dates',
      label: 'Dates',
      render: (r) =>
        r.unit === 'hours'
          ? `${fmtDate(r.startDate)} · ${r.startTime}–${r.endTime}`
          : r.startDate === r.endDate
            ? fmtDate(r.startDate)
            : `${fmtDate(r.startDate)} – ${fmtDate(r.endDate)}`,
    },
    { id: 'qty', label: 'Duration', render: (r) => formatLeaveQuantity(r) },
    {
      id: 'reason',
      label: 'Reason',
      render: (r) => (
        <Typography variant="body2" sx={{ maxWidth: 240 }} noWrap title={r.reason}>
          {r.reason}
        </Typography>
      ),
    },
    { id: 'status', label: 'Status', render: (r) => <StatusChip status={r.status} /> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end" alignItems="center">
          {r.status === 'pending' && hasPermission('leave.approve') && !isMine(r) && (
            <>
              <Button size="small" color="success" onClick={() => setReviewTarget({ item: r, decision: 'approved' })}>
                Approve
              </Button>
              <Button size="small" color="error" onClick={() => setReviewTarget({ item: r, decision: 'rejected' })}>
                Reject
              </Button>
            </>
          )}
          {canCancel(r) && (
            <Button size="small" onClick={() => setCancelTarget(r)}>
              Cancel
            </Button>
          )}
          {r.status !== 'pending' && !canCancel(r) && (
            <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 160 }} title={r.reviewComment}>
              {r.reviewComment || '—'}
            </Typography>
          )}
        </Stack>
      ),
    },
  ];

  const leaveTypeName = (id: string) => leaveTypes.find((lt) => lt._id === id)?.name ?? 'Type';
  const leaveActiveFilters: ActiveFilter[] = [
    leaveStatusFilter && {
      key: 'status',
      label: `Status: ${LEAVE_STATUS_OPTIONS.find((o) => o.value === leaveStatusFilter)?.label}`,
      onRemove: () => {
        setLeaveStatusFilter('');
        setLeavePage(0);
      },
    },
    leaveTypeFilter && {
      key: 'type',
      label: `Type: ${leaveTypeName(leaveTypeFilter)}`,
      onRemove: () => {
        setLeaveTypeFilter('');
        setLeavePage(0);
      },
    },
    leaveYearFilter && {
      key: 'year',
      label: `Year: ${leaveYearFilter}`,
      onRemove: () => {
        setLeaveYearFilter('');
        setLeavePage(0);
      },
    },
    leaveDateFrom && {
      key: 'from',
      label: `From ${fmtDate(leaveDateFrom)}`,
      onRemove: () => {
        setLeaveDateFrom('');
        setLeavePage(0);
      },
    },
    leaveDateTo && {
      key: 'to',
      label: `To ${fmtDate(leaveDateTo)}`,
      onRemove: () => {
        setLeaveDateTo('');
        setLeavePage(0);
      },
    },
  ].filter(Boolean) as ActiveFilter[];

  const clearLeaveFilters = () => {
    setLeaveStatusFilter('');
    setLeaveTypeFilter('');
    setLeaveYearFilter('');
    setLeaveDateFrom('');
    setLeaveDateTo('');
    setLeavePage(0);
  };

  const attActiveFilters: ActiveFilter[] = [
    attStatusFilter && {
      key: 'status',
      label: `Status: ${ATTENDANCE_STATUS_OPTIONS.find((o) => o.value === attStatusFilter)?.label}`,
      onRemove: () => setAttStatusFilter(''),
    },
    attDateFrom && { key: 'from', label: `From ${fmtDate(attDateFrom)}`, onRemove: () => setAttDateFrom('') },
    attDateTo && { key: 'to', label: `To ${fmtDate(attDateTo)}`, onRemove: () => setAttDateTo('') },
  ].filter(Boolean) as ActiveFilter[];

  const clearAttFilters = () => {
    setAttStatusFilter('');
    setAttDateFrom('');
    setAttDateTo('');
    setAttPage(0);
  };

  return (
    <Box sx={{ width: '100%' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          Attendance &amp; Leave
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Track daily check-ins, working hours, leave balances, and approvals.
        </Typography>
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Tabs
          value={tab}
          onChange={(_e, next: TabKey) => setTab(next)}
          sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab value="attendance" label="Attendance" />
          <Tab value="leave" label="Leave Management" />
          {canConfigure && <Tab value="settings" label="Reminder & EOD Settings" />}
        </Tabs>

        {tab === 'attendance' && (
          <Box sx={{ p: 2.5 }}>
            {hasPermission('attendance.checkin') && (
              <Paper variant="outlined" sx={{ p: 2, mb: 2.5, borderRadius: 2, bgcolor: '#F8FAFC' }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ xs: 'flex-start', sm: 'center' }}
                  spacing={2}
                >
                  <Box>
                    <Typography variant="subtitle1" fontWeight={600}>
                      Today&apos;s Attendance
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {!todayRecord
                        ? 'You have not checked in yet today.'
                        : todayRecord.checkOutAt
                          ? `Checked out · Worked ${Math.floor(todayRecord.workingMinutes / 60)}h ${todayRecord.workingMinutes % 60}m`
                          : `Checked in at ${new Date(todayRecord.checkInAt).toLocaleTimeString()}`}
                    </Typography>
                    {settings?.checkoutReminderEnabled && todayRecord && !todayRecord.checkOutAt && (
                      <Typography variant="caption" color="text.secondary">
                        A checkout reminder is sent at {settings.checkoutReminderTime} ({settings.timezone}) if you
                        are still checked in.
                      </Typography>
                    )}
                  </Box>
                  <Stack direction="row" spacing={1.5}>
                    <LoadingButton
                      variant="contained"
                      startIcon={<LoginIcon />}
                      loading={checkingIn}
                      loadingText="Checking in..."
                      disabled={Boolean(todayRecord)}
                      onClick={handleCheckIn}
                    >
                      Check In
                    </LoadingButton>
                    <Button
                      variant="outlined"
                      startIcon={<LogoutIcon />}
                      disabled={!todayRecord || Boolean(todayRecord.checkOutAt)}
                      onClick={() => setCheckoutOpen(true)}
                    >
                      Check Out
                    </Button>
                  </Stack>
                </Stack>
              </Paper>
            )}

            <DataTableToolbar
              layout="grid"
              search={attSearch}
              onSearchChange={(val) => {
                setAttSearch(val);
                setAttPage(0);
              }}
              searchPlaceholder="Search employee name or code..."
              hasActiveFilters={attActiveFilters.length > 0}
              activeFilterCount={attActiveFilters.length}
              onClearFiltersOnly={clearAttFilters}
              onClearAll={() => {
                setAttSearch('');
                clearAttFilters();
              }}
              footer={<ActiveFilterChips filters={attActiveFilters} />}
            >
              <FilterSelect
                label="Status"
                value={attStatusFilter}
                allLabel="All statuses"
                options={ATTENDANCE_STATUS_OPTIONS}
                onChange={(v) => {
                  setAttStatusFilter(v);
                  setAttPage(0);
                }}
              />
              <AppDatePicker
                size="small"
                clearable
                label="Date from"
                value={attDateFrom}
                maxDate={attDateTo || undefined}
                onChange={(val) => {
                  setAttDateFrom(val);
                  setAttPage(0);
                }}
              />
              <AppDatePicker
                size="small"
                clearable
                label="Date to"
                minDate={attDateFrom || undefined}
                value={attDateTo}
                onChange={(val) => {
                  setAttDateTo(val);
                  setAttPage(0);
                }}
              />
            </DataTableToolbar>

            <DataTable
              columns={attColumns}
              rows={attendanceRows}
              rowKey={(r) => r._id}
              loading={attLoading}
              totalItems={attTotal}
              page={attPage}
              rowsPerPage={attLimit}
              onPageChange={setAttPage}
              onRowsPerPageChange={(next) => {
                setAttLimit(next);
                setAttPage(0);
              }}
              emptyTitle="No attendance records"
              emptyDescription="Check-in records will appear here."
            />
          </Box>
        )}

        {tab === 'leave' && (
          <Box sx={{ p: 2.5 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
              sx={{ mb: 2 }}
            >
              <Box>
                <Typography variant="subtitle1" fontWeight={600}>
                  My Leave Balance ({CURRENT_YEAR})
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Available = Allocated + Carry forward − Used. Pending requests are shown separately and are only
                  deducted when approved.
                </Typography>
              </Box>
              {hasPermission('leave.apply') && (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => {
                    reset({
                      leaveTypeId: leaveTypes[0]?._id ?? '',
                      startDate: TODAY_ISO,
                      endDate: TODAY_ISO,
                      startTime: '',
                      endTime: '',
                      reason: '',
                    });
                    setApplyOpen(true);
                  }}
                >
                  Apply Leave
                </Button>
              )}
            </Stack>

            <Box sx={{ mb: 3 }}>
              <LeaveBalanceCards balances={balances} loading={balancesLoading} />
            </Box>

            <DataTableToolbar
              layout="grid"
              search={leaveSearch}
              onSearchChange={(val) => {
                setLeaveSearch(val);
                setLeavePage(0);
              }}
              searchPlaceholder={
                hasPermission('leave.approve') ? 'Search employee name, code or reason...' : 'Search reason...'
              }
              hasActiveFilters={leaveActiveFilters.length > 0}
              activeFilterCount={leaveActiveFilters.length}
              onClearFiltersOnly={clearLeaveFilters}
              onClearAll={() => {
                setLeaveSearch('');
                clearLeaveFilters();
              }}
              footer={<ActiveFilterChips filters={leaveActiveFilters} />}
            >
              <FilterSelect
                label="Leave type"
                value={leaveTypeFilter}
                allLabel="All types"
                options={leaveTypes.map((lt) => ({ value: lt._id, label: lt.name }))}
                onChange={(v) => {
                  setLeaveTypeFilter(v);
                  setLeavePage(0);
                }}
              />
              <FilterSelect
                label="Status"
                value={leaveStatusFilter}
                allLabel="All statuses"
                options={LEAVE_STATUS_OPTIONS}
                onChange={(v) => {
                  setLeaveStatusFilter(v);
                  setLeavePage(0);
                }}
              />
              <FilterSelect
                label="Year"
                value={leaveYearFilter}
                allLabel="All years"
                options={YEAR_OPTIONS}
                onChange={(v) => {
                  setLeaveYearFilter(v);
                  setLeavePage(0);
                }}
              />
              <AppDatePicker
                size="small"
                clearable
                label="From date"
                value={leaveDateFrom}
                maxDate={leaveDateTo || undefined}
                onChange={(val) => {
                  setLeaveDateFrom(val);
                  setLeavePage(0);
                }}
              />
              <AppDatePicker
                size="small"
                clearable
                label="To date"
                minDate={leaveDateFrom || undefined}
                value={leaveDateTo}
                onChange={(val) => {
                  setLeaveDateTo(val);
                  setLeavePage(0);
                }}
              />
            </DataTableToolbar>

            <DataTable
              columns={leaveColumns}
              rows={leaveRows}
              rowKey={(r) => r._id}
              loading={leaveLoading}
              totalItems={leaveTotal}
              page={leavePage}
              rowsPerPage={leaveLimit}
              onPageChange={setLeavePage}
              onRowsPerPageChange={(next) => {
                setLeaveLimit(next);
                setLeavePage(0);
              }}
              emptyTitle="No leave requests"
              emptyDescription="Submitted leave requests will appear here."
            />
          </Box>
        )}

        {tab === 'settings' && canConfigure && (
          <Box sx={{ p: 2.5 }}>
            <AttendanceSettingsPanel />
          </Box>
        )}
      </Paper>

      <CheckoutDialog
        open={checkoutOpen}
        todayRecord={todayRecord}
        settings={settings}
        onClose={() => setCheckoutOpen(false)}
        onCheckedOut={() => {
          setCheckoutOpen(false);
          void loadAttendance();
        }}
        onAlreadyCheckedOut={() => {
          setCheckoutOpen(false);
          void loadAttendance();
        }}
      />

      <Dialog open={applyOpen} onClose={() => setApplyOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Apply for Leave</DialogTitle>
        <Box component="form" onSubmit={handleSubmit(onSubmitLeave)} noValidate>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <Controller
                name="leaveTypeId"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Leave Type"
                    fullWidth
                    required
                    value={field.value}
                    onChange={field.onChange}
                    error={Boolean(errors.leaveTypeId)}
                    helperText={errors.leaveTypeId?.message}
                  >
                    {leaveTypes.map((lt) => (
                      <MenuItem key={lt._id} value={lt._id}>
                        {lt.name} ({lt.defaultDaysPerYear} {lt.unit === 'hours' ? 'hours' : 'days'}/yr)
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              {isHourly ? (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="startDate"
                    control={control}
                    render={({ field }) => (
                      <AppDatePicker
                        label="Date"
                        required
                        minDate={TODAY_ISO}
                        value={field.value}
                        onChange={(v) => field.onChange(v)}
                        error={Boolean(errors.startDate)}
                        helperText={errors.startDate?.message}
                      />
                    )}
                  />
                  <TextField
                    type="time"
                    label="From"
                    required
                    InputLabelProps={{ shrink: true }}
                    {...register('startTime')}
                    sx={{ minWidth: 140 }}
                  />
                  <TextField
                    type="time"
                    label="To"
                    required
                    InputLabelProps={{ shrink: true }}
                    {...register('endTime')}
                    error={Boolean(errors.endTime)}
                    helperText={errors.endTime?.message}
                    sx={{ minWidth: 140 }}
                  />
                </Stack>
              ) : (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="startDate"
                    control={control}
                    render={({ field }) => (
                      <AppDatePicker
                        label="Start Date"
                        required
                        minDate={TODAY_ISO}
                        value={field.value}
                        onChange={field.onChange}
                        error={Boolean(errors.startDate)}
                        helperText={errors.startDate?.message}
                      />
                    )}
                  />
                  <Controller
                    name="endDate"
                    control={control}
                    render={({ field }) => (
                      <AppDatePicker
                        label="End Date"
                        required
                        minDate={watchStart || TODAY_ISO}
                        value={field.value}
                        onChange={field.onChange}
                        error={Boolean(errors.endDate)}
                        helperText={errors.endDate?.message}
                      />
                    )}
                  />
                </Stack>
              )}

              {requestedQuantity > 0 && (
                <Alert
                  severity={
                    selectedBalance && requestedQuantity > selectedBalance.bookable ? 'warning' : 'info'
                  }
                  sx={{ py: 0.5 }}
                >
                  Requesting <strong>{requestedQuantity} {isHourly ? 'hour(s)' : 'day(s)'}</strong>
                  {selectedBalance &&
                    ` · ${selectedBalance.bookable} ${isHourly ? 'hour(s)' : 'day(s)'} can still be requested`}
                  {selectedBalance && requestedQuantity > selectedBalance.bookable && ' — this exceeds your balance'}
                </Alert>
              )}

              <TextField
                label="Reason"
                fullWidth
                required
                multiline
                rows={3}
                placeholder="Briefly describe the reason for your leave..."
                {...register('reason')}
                error={Boolean(errors.reason)}
                helperText={errors.reason?.message}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setApplyOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <LoadingButton type="submit" variant="contained" loading={isSubmitting} loadingText="Submitting...">
              Submit Request
            </LoadingButton>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{reviewTarget?.decision === 'approved' ? 'Approve Leave' : 'Reject Leave'}</DialogTitle>
        <DialogContent dividers>
          {reviewTarget && (
            <Typography variant="body2" sx={{ mb: 2 }}>
              {reviewTarget.item.employeeId?.firstName} {reviewTarget.item.employeeId?.lastName} ·{' '}
              {reviewTarget.item.leaveTypeId?.name} · {formatLeaveQuantity(reviewTarget.item)}
              {reviewTarget.decision === 'approved' && ' — the balance is deducted on approval.'}
            </Typography>
          )}
          <TextField
            label="Comment (optional)"
            fullWidth
            multiline
            rows={2}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReviewTarget(null)} disabled={reviewing}>
            Cancel
          </Button>
          <LoadingButton
            variant="contained"
            color={reviewTarget?.decision === 'approved' ? 'success' : 'error'}
            loading={reviewing}
            loadingText="Processing..."
            onClick={handleReviewLeave}
          >
            Confirm
          </LoadingButton>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Cancel Leave Request</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 2 }}>
            {cancelTarget?.status === 'approved'
              ? 'This leave is already approved. Cancelling it will restore the balance.'
              : 'Are you sure you want to cancel this pending leave request?'}
          </Typography>
          <TextField
            label="Reason (optional)"
            fullWidth
            multiline
            rows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelTarget(null)} disabled={cancelling}>
            Keep
          </Button>
          <LoadingButton variant="contained" color="warning" loading={cancelling} onClick={handleCancelLeave}>
            Cancel Leave
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
