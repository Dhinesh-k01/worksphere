import { useCallback, useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Chip,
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
import { z } from 'zod';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  attendanceLeaveService,
  AttendanceRecord,
  LeaveBalanceItem,
  LeaveRequestItem,
} from '../../services/attendanceLeaveService';
import { useAppSelector } from '../../store/hooks';
import { leaveRequestFormSchema } from '../../validators/schemas';

type LeaveFormValues = z.infer<typeof leaveRequestFormSchema>;
const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const AttendanceLeavePage = () => {
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();
  const leaveTypes = useAppSelector((state) => state.meta.leaveTypes);

  const [tab, setTab] = useState(0);

  // Attendance state
  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRecord[]>([]);
  const [attTotal, setAttTotal] = useState(0);
  const [attPage, setAttPage] = useState(0);
  const [attLimit, setAttLimit] = useState(10);
  const [attSearch, setAttSearch] = useState('');
  const [attStatusFilter, setAttStatusFilter] = useState('');
  const [attDateFrom, setAttDateFrom] = useState('');
  const [attDateTo, setAttDateTo] = useState('');
  const [attLoading, setAttLoading] = useState(true);
  const [checkingInOut, setCheckingInOut] = useState(false);

  // Leave state
  const [balances, setBalances] = useState<LeaveBalanceItem[]>([]);
  const [leaveRows, setLeaveRows] = useState<LeaveRequestItem[]>([]);
  const [leaveTotal, setLeaveTotal] = useState(0);
  const [leavePage, setLeavePage] = useState(0);
  const [leaveLimit, setLeaveLimit] = useState(10);
  const [leaveSearch, setLeaveSearch] = useState('');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState('');
  const [leaveTypeFilter, setLeaveTypeFilter] = useState('');
  const [leaveDateFrom, setLeaveDateFrom] = useState('');
  const [leaveDateTo, setLeaveDateTo] = useState('');
  const [leaveLoading, setLeaveLoading] = useState(false);

  const [applyOpen, setApplyOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    item: LeaveRequestItem;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<LeaveRequestItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const {
    register,
    control,
    watch,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LeaveFormValues>({
    resolver: zodResolver(leaveRequestFormSchema),
    mode: 'onTouched',
    defaultValues: {
      leaveTypeId: '',
      startDate: TODAY_ISO,
      endDate: TODAY_ISO,
      reason: '',
    },
  });

  const watchStart = watch('startDate');
  const watchEnd = watch('endDate');

  const calculatedDays = useMemo(() => {
    if (!watchStart || !watchEnd) return 0;
    const diff = differenceInCalendarDays(parseISO(watchEnd), parseISO(watchStart)) + 1;
    return diff > 0 ? diff : 0;
  }, [watchStart, watchEnd]);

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
          dateFrom: attDateFrom || undefined,
          dateTo: attDateTo || undefined,
        }),
      ]);
      setTodayRecord(today);
      setAttendanceRows(list.items);
      setAttTotal(list.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load attendance');
    } finally {
      setAttLoading(false);
    }
  }, [attPage, attLimit, attSearch, attStatusFilter, attDateFrom, attDateTo, showError]);

  const loadLeave = useCallback(async () => {
    setLeaveLoading(true);
    try {
      const [bal, reqs] = await Promise.all([
        attendanceLeaveService.getLeaveBalances(),
        attendanceLeaveService.listLeaveRequests({
          page: leavePage + 1,
          limit: leaveLimit,
          search: leaveSearch || undefined,
          status: leaveStatusFilter || undefined,
          leaveTypeId: leaveTypeFilter || undefined,
          dateFrom: leaveDateFrom || undefined,
          dateTo: leaveDateTo || undefined,
        }),
      ]);
      setBalances(bal);
      setLeaveRows(reqs.items);
      setLeaveTotal(reqs.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load leave data');
    } finally {
      setLeaveLoading(false);
    }
  }, [
    leavePage,
    leaveLimit,
    leaveSearch,
    leaveStatusFilter,
    leaveTypeFilter,
    leaveDateFrom,
    leaveDateTo,
    showError,
  ]);

  useEffect(() => {
    if (tab === 0) void loadAttendance();
    if (tab === 1) void loadLeave();
  }, [tab, loadAttendance, loadLeave]);

  const handleCheckIn = async () => {
    setCheckingInOut(true);
    try {
      await attendanceLeaveService.checkIn();
      showSuccess('Checked in successfully');
      await loadAttendance();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Check-in failed');
    } finally {
      setCheckingInOut(false);
    }
  };

  const handleCheckOut = async () => {
    setCheckingInOut(true);
    try {
      await attendanceLeaveService.checkOut();
      showSuccess('Checked out successfully');
      await loadAttendance();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Check-out failed');
    } finally {
      setCheckingInOut(false);
    }
  };

  const onSubmitLeave = async (values: LeaveFormValues) => {
    try {
      await attendanceLeaveService.submitLeave({
        leaveTypeId: values.leaveTypeId,
        startDate: values.startDate,
        endDate: values.endDate,
        reason: values.reason.trim(),
      });
      showSuccess('Leave request submitted successfully');
      setApplyOpen(false);
      await loadLeave();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to submit leave request');
    }
  };

  const handleReviewLeave = async () => {
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      if (reviewTarget.decision === 'approved') {
        await attendanceLeaveService.approveLeave(
          reviewTarget.item._id,
          reviewComment || undefined
        );
        showSuccess('Leave request approved successfully');
      } else {
        await attendanceLeaveService.rejectLeave(
          reviewTarget.item._id,
          reviewComment || undefined
        );
        showSuccess('Leave request rejected');
      }
      setReviewTarget(null);
      setReviewComment('');
      await loadLeave();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Review action failed');
    } finally {
      setReviewing(false);
    }
  };

  const handleCancelLeave = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await attendanceLeaveService.cancelLeave(cancelTarget._id);
      showSuccess('Leave request cancelled');
      setCancelTarget(null);
      await loadLeave();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Unable to cancel leave');
    } finally {
      setCancelling(false);
    }
  };

  const attColumns: DataTableColumn<AttendanceRecord>[] = [
    { id: 'date', label: 'Date', render: (r) => r.dateKey },
    {
      id: 'employee',
      label: 'Employee',
      render: (r) =>
        r.employeeId
          ? `${r.employeeId.firstName} ${r.employeeId.lastName}`
          : 'Me',
    },
    {
      id: 'checkIn',
      label: 'Check In',
      render: (r) => new Date(r.checkInAt).toLocaleTimeString(),
    },
    {
      id: 'checkOut',
      label: 'Check Out',
      render: (r) => (r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : '—'),
    },
    {
      id: 'hours',
      label: 'Working Hours',
      render: (r) =>
        `${Math.floor(r.workingMinutes / 60)}h ${r.workingMinutes % 60}m`,
    },
    {
      id: 'status',
      label: 'Status',
      render: (r) => (
        <StatusChip
          status={r.status}
          labelOverride={r.isLate ? `Late (${r.lateMinutes}m)` : undefined}
        />
      ),
    },
  ];

  const leaveColumns: DataTableColumn<LeaveRequestItem>[] = [
    {
      id: 'employee',
      label: 'Employee',
      render: (r) =>
        r.employeeId
          ? `${r.employeeId.firstName} ${r.employeeId.lastName}`
          : 'Me',
    },
    {
      id: 'type',
      label: 'Leave Type',
      render: (r) => r.leaveTypeId?.name ?? '—',
    },
    {
      id: 'dates',
      label: 'Dates',
      render: (r) =>
        `${new Date(r.startDate).toLocaleDateString()} – ${new Date(
          r.endDate
        ).toLocaleDateString()} (${r.totalDays}d)`,
    },
    { id: 'reason', label: 'Reason', render: (r) => r.reason },
    {
      id: 'status',
      label: 'Status',
      render: (r) => <StatusChip status={r.status} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) =>
        r.status === 'pending' ? (
          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {hasPermission('leave.approve') && (
              <>
                <Button
                  size="small"
                  color="success"
                  onClick={() => setReviewTarget({ item: r, decision: 'approved' })}
                >
                  Approve
                </Button>
                <Button
                  size="small"
                  color="error"
                  onClick={() => setReviewTarget({ item: r, decision: 'rejected' })}
                >
                  Reject
                </Button>
              </>
            )}
            <Button size="small" onClick={() => setCancelTarget(r)}>
              Cancel
            </Button>
          </Stack>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {r.reviewComment || '—'}
          </Typography>
        ),
    },
  ];

  return (
    <Box sx={{ maxWidth: 1200 }}>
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
          onChange={(_e, next) => setTab(next)}
          sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab label="Attendance" />
          <Tab label="Leave Management" />
        </Tabs>

        {tab === 0 && (
          <Box sx={{ p: 2.5 }}>
            {hasPermission('attendance.checkin') && (
              <Paper
                variant="outlined"
                sx={{ p: 2, mb: 2.5, borderRadius: 2, bgcolor: '#F8FAFC' }}
              >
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
                        ? `Checked out · Worked ${Math.floor(
                            todayRecord.workingMinutes / 60
                          )}h ${todayRecord.workingMinutes % 60}m`
                        : `Checked in at ${new Date(
                            todayRecord.checkInAt
                          ).toLocaleTimeString()}`}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1.5}>
                    <LoadingButton
                      variant="contained"
                      startIcon={<LoginIcon />}
                      loading={checkingInOut && !todayRecord}
                      loadingText="Checking in..."
                      disabled={Boolean(todayRecord)}
                      onClick={handleCheckIn}
                    >
                      Check In
                    </LoadingButton>
                    <LoadingButton
                      variant="outlined"
                      startIcon={<LogoutIcon />}
                      loading={checkingInOut && Boolean(todayRecord)}
                      loadingText="Checking out..."
                      disabled={!todayRecord || Boolean(todayRecord.checkOutAt)}
                      onClick={handleCheckOut}
                    >
                      Check Out
                    </LoadingButton>
                  </Stack>
                </Stack>
              </Paper>
            )}

            <DataTableToolbar
              search={attSearch}
              onSearchChange={(val) => {
                setAttSearch(val);
                setAttPage(0);
              }}
              searchPlaceholder="Search employee name or code..."
              hasActiveFilters={Boolean(attStatusFilter || attDateFrom || attDateTo)}
              activeFilterCount={[attStatusFilter, attDateFrom, attDateTo].filter(Boolean).length}
              onClearFiltersOnly={() => {
                setAttStatusFilter('');
                setAttDateFrom('');
                setAttDateTo('');
                setAttPage(0);
              }}
              onClearAll={() => {
                setAttSearch('');
                setAttStatusFilter('');
                setAttDateFrom('');
                setAttDateTo('');
                setAttPage(0);
              }}
            >
              <TextField
                select
                size="small"
                label="Status"
                value={attStatusFilter}
                onChange={(e) => {
                  setAttStatusFilter(e.target.value);
                  setAttPage(0);
                }}
                sx={{ minWidth: 150 }}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="present">Present</MenuItem>
                <MenuItem value="late">Late</MenuItem>
                <MenuItem value="half_day">Half Day</MenuItem>
                <MenuItem value="absent">Absent</MenuItem>
              </TextField>
              <Box sx={{ width: 155 }}>
                <AppDatePicker
                  label="Date From"
                  value={attDateFrom}
                  onChange={(val) => {
                    setAttDateFrom(val);
                    setAttPage(0);
                  }}
                />
              </Box>
              <Box sx={{ width: 155 }}>
                <AppDatePicker
                  label="Date To"
                  minDate={attDateFrom || undefined}
                  value={attDateTo}
                  onChange={(val) => {
                    setAttDateTo(val);
                    setAttPage(0);
                  }}
                />
              </Box>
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

        {tab === 1 && (
          <Box sx={{ p: 2.5 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={2}
              sx={{ mb: 2.5 }}
            >
              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                {balances.map((b) => {
                  const avail = b.allocatedDays - b.usedDays - b.pendingDays;
                  return (
                    <Chip
                      key={b._id}
                      label={`${b.leaveTypeId.name}: ${avail} / ${b.allocatedDays} days`}
                      variant="outlined"
                    />
                  );
                })}
              </Stack>
              {hasPermission('leave.apply') && (
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={() => {
                    reset({
                      leaveTypeId: leaveTypes[0]?._id ?? '',
                      startDate: TODAY_ISO,
                      endDate: TODAY_ISO,
                      reason: '',
                    });
                    setApplyOpen(true);
                  }}
                >
                  Apply Leave
                </Button>
              )}
            </Stack>

            <DataTableToolbar
              search={leaveSearch}
              onSearchChange={(val) => {
                setLeaveSearch(val);
                setLeavePage(0);
              }}
              searchPlaceholder="Search employee or reason..."
              hasActiveFilters={Boolean(
                leaveStatusFilter || leaveTypeFilter || leaveDateFrom || leaveDateTo
              )}
              activeFilterCount={
                [leaveStatusFilter, leaveTypeFilter, leaveDateFrom, leaveDateTo].filter(
                  Boolean
                ).length
              }
              onClearFiltersOnly={() => {
                setLeaveStatusFilter('');
                setLeaveTypeFilter('');
                setLeaveDateFrom('');
                setLeaveDateTo('');
                setLeavePage(0);
              }}
              onClearAll={() => {
                setLeaveSearch('');
                setLeaveStatusFilter('');
                setLeaveTypeFilter('');
                setLeaveDateFrom('');
                setLeaveDateTo('');
                setLeavePage(0);
              }}
            >
              <TextField
                select
                size="small"
                label="Status"
                value={leaveStatusFilter}
                onChange={(e) => {
                  setLeaveStatusFilter(e.target.value);
                  setLeavePage(0);
                }}
                sx={{ minWidth: 145 }}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="pending">Pending</MenuItem>
                <MenuItem value="approved">Approved</MenuItem>
                <MenuItem value="rejected">Rejected</MenuItem>
                <MenuItem value="cancelled">Cancelled</MenuItem>
              </TextField>
              <TextField
                select
                size="small"
                label="Leave Type"
                value={leaveTypeFilter}
                onChange={(e) => {
                  setLeaveTypeFilter(e.target.value);
                  setLeavePage(0);
                }}
                sx={{ minWidth: 165 }}
              >
                <MenuItem value="">All Types</MenuItem>
                {leaveTypes.map((lt) => (
                  <MenuItem key={lt._id} value={lt._id}>
                    {lt.name}
                  </MenuItem>
                ))}
              </TextField>
              <Box sx={{ width: 155 }}>
                <AppDatePicker
                  label="From Date"
                  value={leaveDateFrom}
                  onChange={(val) => {
                    setLeaveDateFrom(val);
                    setLeavePage(0);
                  }}
                />
              </Box>
              <Box sx={{ width: 155 }}>
                <AppDatePicker
                  label="To Date"
                  minDate={leaveDateFrom || undefined}
                  value={leaveDateTo}
                  onChange={(val) => {
                    setLeaveDateTo(val);
                    setLeavePage(0);
                  }}
                />
              </Box>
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
      </Paper>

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
                        {lt.name} ({lt.defaultDaysPerYear} days/yr)
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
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

              {calculatedDays > 0 && (
                <Alert severity="info" sx={{ py: 0.5 }}>
                  Calculated duration: <strong>{calculatedDays} day(s)</strong>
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
            <LoadingButton
              type="submit"
              variant="contained"
              loading={isSubmitting}
              loadingText="Submitting..."
            >
              Submit Request
            </LoadingButton>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          {reviewTarget?.decision === 'approved' ? 'Approve Leave' : 'Reject Leave'}
        </DialogTitle>
        <DialogContent dividers>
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

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Leave Request"
        message="Are you sure you want to cancel this pending leave request?"
        confirmLabel="Cancel Leave"
        confirmColor="warning"
        loading={cancelling}
        onConfirm={handleCancelLeave}
        onClose={() => setCancelTarget(null)}
      />
    </Box>
  );
};
