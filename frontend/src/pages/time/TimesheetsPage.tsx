import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import LockOpenOutlinedIcon from '@mui/icons-material/LockOpenOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { formatMinutes, TimeEntryItem } from '../../services/timeTrackingService';
import {
  TimesheetItem,
  TimesheetPeriodType,
  timesheetService,
} from '../../services/timesheetService';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const TimesheetsPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission, hasAnyPermission } = usePermission();
  const [searchParams, setSearchParams] = useSearchParams();
  const canSubmit = hasPermission('timesheet.submit');
  const canApprove = hasPermission('timesheet.approve');
  const canViewTeam = hasAnyPermission(['timesheet.read.team', 'timesheet.approve']);

  const [tab, setTab] = useState(() =>
    (searchParams.get('status') === 'submitted' || searchParams.get('scope') === 'team') && canViewTeam
      ? 1
      : 0
  );
  const [items, setItems] = useState<TimesheetItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [periodFilter, setPeriodFilter] = useState(() => searchParams.get('periodType') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const next = new URLSearchParams();
    if (tab === 1 && canViewTeam) next.set('scope', 'team');
    if (periodFilter) next.set('periodType', periodFilter);
    if (statusFilter) next.set('status', statusFilter);
    setSearchParams(next, { replace: true });
  }, [tab, canViewTeam, periodFilter, statusFilter, setSearchParams]);

  // Generator state
  const [genPeriodType, setGenPeriodType] = useState<TimesheetPeriodType>('weekly');
  const [genDate, setGenDate] = useState(TODAY_ISO);
  const [generating, setGenerating] = useState(false);

  // Detail / Submit dialog
  const [detailTs, setDetailTs] = useState<TimesheetItem | null>(null);
  const [submitNotes, setSubmitNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Reject / Reopen dialog
  const [actionTarget, setActionTarget] = useState<{
    item: TimesheetItem;
    mode: 'reject' | 'reopen';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');

  const scope: 'mine' | 'team' = tab === 1 && canViewTeam ? 'team' : 'mine';

  const loadTimesheets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await timesheetService.list({
        page: page + 1,
        limit,
        scope,
        periodType: periodFilter || undefined,
        status: statusFilter || undefined,
      });
      setItems(res.items);
      setTotal(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load timesheets');
    } finally {
      setLoading(false);
    }
  }, [page, limit, scope, periodFilter, statusFilter, showError]);

  useEffect(() => {
    void loadTimesheets();
  }, [loadTimesheets]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const ts = await timesheetService.generate({
        periodType: genPeriodType,
        anchorDateKey: genDate || TODAY_ISO,
      });
      showSuccess('Timesheet draft generated/refreshed');
      setDetailTs(ts);
      setSubmitNotes(ts.notes ?? '');
      await loadTimesheets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to generate timesheet');
    } finally {
      setGenerating(false);
    }
  };

  const openDetail = async (item: TimesheetItem) => {
    try {
      const full = await timesheetService.getById(item._id);
      setDetailTs(full);
      setSubmitNotes(full.notes ?? '');
    } catch {
      showError('Failed to load timesheet details');
    }
  };

  const handleSubmit = async () => {
    if (!detailTs) return;
    setSubmitting(true);
    try {
      const updated = await timesheetService.submit(detailTs._id, submitNotes.trim() || undefined);
      setDetailTs(updated);
      showSuccess('Timesheet submitted for approval');
      await loadTimesheets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to submit timesheet');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (item: TimesheetItem) => {
    try {
      await timesheetService.review(item._id, { status: 'approved' });
      showSuccess('Timesheet approved');
      await loadTimesheets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to approve timesheet');
    }
  };

  const handleReasonSubmit = async () => {
    if (!actionTarget || actionReason.trim().length < 2) return;
    try {
      if (actionTarget.mode === 'reject') {
        await timesheetService.review(actionTarget.item._id, {
          status: 'rejected',
          comment: actionReason.trim(),
        });
        showSuccess('Timesheet rejected');
      } else {
        await timesheetService.reopen(actionTarget.item._id, actionReason.trim());
        showSuccess('Approved timesheet reopened for adjustment');
      }
      setActionTarget(null);
      setActionReason('');
      await loadTimesheets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Action failed');
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" fontWeight={700} gutterBottom>
          Timesheets
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Group tracked time into daily, weekly, or monthly timesheets for manager review and approval.
        </Typography>
      </Box>

      {canSubmit && (
        <Paper variant="outlined" sx={{ p: 2, mb: 3, borderRadius: 2, bgcolor: '#F8FAFC' }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
            <TextField
              select
              size="small"
              label="Period Type"
              value={genPeriodType}
              onChange={(e) => setGenPeriodType(e.target.value as TimesheetPeriodType)}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="daily">Daily</MenuItem>
              <MenuItem value="weekly">Weekly (Mon–Sun)</MenuItem>
              <MenuItem value="monthly">Monthly</MenuItem>
            </TextField>
            <Box sx={{ minWidth: 180 }}>
              <AppDatePicker label="Period Date" value={genDate} onChange={setGenDate} />
            </Box>
            <LoadingButton
              variant="contained"
              loading={generating}
              onClick={() => void handleGenerate()}
              sx={{ whiteSpace: 'nowrap' }}
            >
              Generate / Refresh Timesheet
            </LoadingButton>
          </Stack>
        </Paper>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <Tabs
          value={tab}
          onChange={(_e, v) => {
            setTab(v);
            setPage(0);
          }}
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="My Timesheets" />
          {canViewTeam && <Tab label="Team Approvals" />}
        </Tabs>

        <Stack direction="row" spacing={2} sx={{ p: 2 }}>
          <FilterSelect
            label="Period"
            value={periodFilter}
            onChange={(val) => {
              setPeriodFilter(val);
              setPage(0);
            }}
            options={[
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
              { value: 'monthly', label: 'Monthly' },
            ]}
          />
          <FilterSelect
            label="Status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(0);
            }}
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'submitted', label: 'Submitted' },
              { value: 'resubmitted', label: 'Resubmitted' },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
            ]}
          />
        </Stack>

        {loading ? (
          <Box sx={{ p: 2.5 }}>
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FactCheckOutlinedIcon />}
            title="No timesheets found"
            description="Generate a timesheet above from your tracked time entries."
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {tab === 1 && <TableCell>Employee</TableCell>}
                    <TableCell>Period</TableCell>
                    <TableCell>Date Range</TableCell>
                    <TableCell>Total Hours</TableCell>
                    <TableCell>Billable</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((ts) => (
                    <TableRow key={ts._id} hover>
                      {tab === 1 && (
                        <TableCell>
                          {ts.employeeId?.firstName} {ts.employeeId?.lastName}
                        </TableCell>
                      )}
                      <TableCell sx={{ textTransform: 'capitalize' }}>{ts.periodType}</TableCell>
                      <TableCell>
                        {ts.periodStart} → {ts.periodEnd}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {formatMinutes(ts.totalMinutes)}
                        </Typography>
                      </TableCell>
                      <TableCell>{formatMinutes(ts.billableMinutes)}</TableCell>
                      <TableCell>
                        <StatusChip status={ts.status} />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="View & Submit">
                            <IconButton size="small" onClick={() => void openDetail(ts)}>
                              <VisibilityOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {tab === 1 &&
                            canApprove &&
                            (ts.status === 'submitted' || ts.status === 'resubmitted') && (
                              <>
                                <Tooltip title="Approve">
                                  <IconButton
                                    size="small"
                                    color="success"
                                    onClick={() => void handleApprove(ts)}
                                  >
                                    <CheckIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Reject">
                                  <IconButton
                                    size="small"
                                    color="error"
                                    onClick={() =>
                                      setActionTarget({ item: ts, mode: 'reject' })
                                    }
                                  >
                                    <CloseIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </>
                            )}
                          {tab === 1 && canApprove && ts.status === 'approved' && (
                            <Tooltip title="Reopen for Adjustment">
                              <IconButton
                                size="small"
                                color="warning"
                                onClick={() =>
                                  setActionTarget({ item: ts, mode: 'reopen' })
                                }
                              >
                                <LockOpenOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component="div"
              count={total}
              page={page}
              onPageChange={(_e, next) => setPage(next)}
              rowsPerPage={limit}
              onRowsPerPageChange={(e) => {
                setLimit(parseInt(e.target.value, 10));
                setPage(0);
              }}
            />
          </>
        )}
      </Paper>

      {/* Timesheet Details & Submission Dialog */}
      <Dialog open={Boolean(detailTs)} onClose={() => setDetailTs(null)} maxWidth="md" fullWidth>
        {detailTs && (
          <>
            <DialogTitle>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography variant="h6" fontWeight={700} sx={{ textTransform: 'capitalize' }}>
                    {detailTs.periodType} Timesheet ({detailTs.periodStart} → {detailTs.periodEnd})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total: {formatMinutes(detailTs.totalMinutes)} · Billable:{' '}
                    {formatMinutes(detailTs.billableMinutes)}
                  </Typography>
                </Box>
                <StatusChip status={detailTs.status} />
              </Stack>
            </DialogTitle>
            <DialogContent dividers>
              <Stack spacing={2.5}>
                {detailTs.rejectionReason && (
                  <Alert severity="error">
                    <strong>Rejection / Adjustment Reason:</strong> {detailTs.rejectionReason}
                  </Alert>
                )}

                <Box>
                  <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                    Project Breakdown
                  </Typography>
                  {detailTs.projectBreakdown.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No time entries found for this period.
                    </Typography>
                  ) : (
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      {detailTs.projectBreakdown.map((pb) => (
                        <Chip
                          key={pb.projectId}
                          label={`${pb.projectName} (${pb.projectCode}): ${formatMinutes(pb.minutes)}`}
                          variant="outlined"
                        />
                      ))}
                    </Stack>
                  )}
                </Box>

                <Divider />
                <Box>
                  <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                    Included Time Entries ({detailTs.timeEntryIds.length})
                  </Typography>
                  {Array.isArray(detailTs.timeEntryIds) &&
                  detailTs.timeEntryIds.length > 0 &&
                  typeof detailTs.timeEntryIds[0] === 'object' ? (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Date</TableCell>
                          <TableCell>Project</TableCell>
                          <TableCell>Description</TableCell>
                          <TableCell>Duration</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {(detailTs.timeEntryIds as TimeEntryItem[]).map((te) => (
                          <TableRow key={te._id}>
                            <TableCell>{te.dateKey}</TableCell>
                            <TableCell>{te.projectId?.name}</TableCell>
                            <TableCell>{te.description}</TableCell>
                            <TableCell>{formatMinutes(te.durationMinutes)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : null}
                </Box>

                {(detailTs.status === 'draft' || detailTs.status === 'rejected') && canSubmit && (
                  <TextField
                    label="Submission Notes (Optional)"
                    multiline
                    minRows={2}
                    fullWidth
                    size="small"
                    value={submitNotes}
                    onChange={(e) => setSubmitNotes(e.target.value)}
                  />
                )}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetailTs(null)}>Close</Button>
              {(detailTs.status === 'draft' || detailTs.status === 'rejected') &&
                canSubmit &&
                detailTs.totalMinutes > 0 && (
                  <LoadingButton
                    variant="contained"
                    loading={submitting}
                    onClick={() => void handleSubmit()}
                  >
                    {detailTs.status === 'rejected' ? 'Resubmit Timesheet' : 'Submit Timesheet'}
                  </LoadingButton>
                )}
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Reject / Reopen Reason Dialog */}
      <Dialog open={Boolean(actionTarget)} onClose={() => setActionTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          {actionTarget?.mode === 'reject' ? 'Reject Timesheet' : 'Reopen Approved Timesheet'}
        </DialogTitle>
        <DialogContent>
          <TextField
            label="Reason"
            required
            fullWidth
            multiline
            minRows={2}
            sx={{ mt: 1 }}
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActionTarget(null)}>Cancel</Button>
          <Button
            variant="contained"
            color={actionTarget?.mode === 'reject' ? 'error' : 'warning'}
            disabled={actionReason.trim().length < 2}
            onClick={() => void handleReasonSubmit()}
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
