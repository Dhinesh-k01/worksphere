import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { AxiosError } from 'axios';
import { useSearchParams } from 'react-router-dom';
import { ActiveFilter, ActiveFilterChips } from '../../components/common/ActiveFilterChips';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  EOD_ROLE_LABELS,
  EodReportDetail,
  EodReportListItem,
  eodService,
  EodTaskRef,
} from '../../services/eodService';
import { TASK_STATUS_LABELS, TaskStatus } from '../../services/taskService';

const STATUS_TONE: Record<string, 'success' | 'warning' | 'error' | 'info' | 'default'> = {
  delivered: 'success',
  partially_delivered: 'warning',
  failed: 'error',
  queued: 'info',
  processing: 'info',
};
const STATUS_LABEL: Record<string, string> = {
  delivered: 'Delivered',
  partially_delivered: 'Partially delivered',
  failed: 'Failed',
  queued: 'Queued',
  processing: 'Processing',
};
const DELIVERY_LABEL: Record<string, string> = {
  sent: 'Sent',
  failed: 'Failed',
  pending: 'Pending',
  not_configured: 'Email not configured',
  skipped: 'No email',
};

const fmtTime = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '—');
const fmtMinutes = (m = 0) => `${Math.floor(m / 60)}h ${m % 60}m`;

export const EodReportsPage = () => {
  const { hasPermission, hasAnyPermission } = usePermission();
  const { showError, showSuccess } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const canSeeTeam = hasAnyPermission(['eod.read.team', 'eod.read.all']);

  const [rows, setRows] = useState<EodReportListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<'' | 'mine' | 'team'>('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [detail, setDetail] = useState<EodReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await eodService.list({
        page: page + 1,
        limit,
        search: search || undefined,
        scope: scope || undefined,
        status: status || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setRows(res.items);
      setTotal(res.meta.totalItems);
    } catch (err) {
      showError((err as AxiosError<{ message?: string }>).response?.data?.message || 'Failed to load EOD reports');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, scope, status, dateFrom, dateTo, showError]);

  useEffect(() => {
    void load();
  }, [load]);

  const openId = searchParams.get('id');
  useEffect(() => {
    if (!openId) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    eodService
      .getById(openId)
      .then(setDetail)
      .catch(() => {
        showError('This EOD report does not exist or you cannot access it');
        setSearchParams({}, { replace: true });
      })
      .finally(() => setDetailLoading(false));
  }, [openId, setSearchParams, showError]);

  const retry = async () => {
    if (!detail) return;
    setRetrying(true);
    try {
      await eodService.retry(detail._id);
      showSuccess('Report re-queued for delivery');
      setSearchParams({});
      await load();
    } catch (err) {
      showError((err as AxiosError<{ message?: string }>).response?.data?.message || 'Retry failed');
    } finally {
      setRetrying(false);
    }
  };

  const activeFilters: ActiveFilter[] = [
    scope && { key: 'scope', label: scope === 'mine' ? 'My reports' : 'Received by me', onRemove: () => setScope('') },
    status && { key: 'status', label: `Status: ${STATUS_LABEL[status]}`, onRemove: () => setStatus('') },
    dateFrom && { key: 'from', label: `From ${dateFrom}`, onRemove: () => setDateFrom('') },
    dateTo && { key: 'to', label: `To ${dateTo}`, onRemove: () => setDateTo('') },
  ].filter(Boolean) as ActiveFilter[];

  const clearFilters = () => {
    setScope('');
    setStatus('');
    setDateFrom('');
    setDateTo('');
    setPage(0);
  };

  const columns: DataTableColumn<EodReportListItem>[] = [
    { id: 'date', label: 'Report Date', render: (r) => r.dateKey },
    {
      id: 'employee',
      label: 'Employee',
      render: (r) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {r.employeeSnapshot?.name ?? 'Generating…'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {r.employeeSnapshot?.employeeCode}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'project',
      label: 'Projects',
      render: (r) =>
        r.projects.length === 0 ? (
          '—'
        ) : (
          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
            {r.projects.slice(0, 2).map((p) => (
              <Chip key={p._id} size="small" label={p.code} variant="outlined" />
            ))}
            {r.projects.length > 2 && <Chip size="small" label={`+${r.projects.length - 2}`} />}
          </Stack>
        ),
    },
    {
      id: 'submitted',
      label: 'Submitted',
      render: (r) => (
        <Box>
          <Typography variant="body2">{fmtTime(r.submittedAt ?? r.createdAt)}</Typography>
          <Typography variant="caption" color="text.secondary">
            {r.source === 'checkout' ? 'At checkout' : 'Auto (no checkout)'}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'activity',
      label: 'Activity',
      render: (r) => `${r.counts.completedToday} done · ${r.counts.statusChanges} changes`,
    },
    {
      id: 'recipients',
      label: 'Recipients',
      render: (r) => `${r.recipients.length}`,
    },
    {
      id: 'status',
      label: 'Delivery',
      render: (r) => <Chip size="small" color={STATUS_TONE[r.status]} label={STATUS_LABEL[r.status]} />,
    },
  ];

  return (
    <Box sx={{ maxWidth: 1240 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          EOD Reports
        </Typography>
        <Typography variant="body2" color="text.secondary">
          End-of-day reports generated at checkout{canSeeTeam ? ', including reports delivered to you as a manager' : ''}.
        </Typography>
      </Box>

      <DataTableToolbar
        layout="grid"
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(0);
        }}
        searchPlaceholder="Search by employee name or code..."
        hasActiveFilters={activeFilters.length > 0}
        activeFilterCount={activeFilters.length}
        onClearFiltersOnly={clearFilters}
        onClearAll={() => {
          setSearch('');
          clearFilters();
        }}
        footer={<ActiveFilterChips filters={activeFilters} />}
      >
        {canSeeTeam && (
          <FilterSelect
            label="Reports"
            value={scope}
            allLabel="All visible"
            options={[
              { value: 'mine', label: 'My reports' },
              { value: 'team', label: 'Received by me' },
            ]}
            onChange={(v) => {
              setScope(v as '' | 'mine' | 'team');
              setPage(0);
            }}
          />
        )}
        <FilterSelect
          label="Delivery status"
          value={status}
          allLabel="All statuses"
          options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))}
          onChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
        />
        <AppDatePicker size="small" clearable label="From date" value={dateFrom} maxDate={dateTo || undefined} onChange={(v) => { setDateFrom(v); setPage(0); }} />
        <AppDatePicker size="small" clearable label="To date" value={dateTo} minDate={dateFrom || undefined} onChange={(v) => { setDateTo(v); setPage(0); }} />
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r._id}
          loading={loading}
          totalItems={total}
          page={page}
          rowsPerPage={limit}
          onPageChange={setPage}
          onRowsPerPageChange={(n) => {
            setLimit(n);
            setPage(0);
          }}
          onRowClick={(r) => setSearchParams({ id: r._id })}
          emptyTitle="No EOD reports"
          emptyDescription="Reports appear here after checkout."
        />
      </Paper>

      <Dialog open={Boolean(openId)} onClose={() => setSearchParams({})} maxWidth="md" fullWidth>
        <DialogTitle>
          EOD Report {detail ? `· ${detail.employeeSnapshot?.name ?? ''} · ${detail.dateKey}` : ''}
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading || !detail ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
              <CircularProgress size={26} />
            </Box>
          ) : (
            <EodReportDetailView report={detail} />
          )}
        </DialogContent>
        <DialogActions>
          {detail && hasPermission('eod.manage') && ['failed', 'partially_delivered'].includes(detail.status) && (
            <LoadingButton loading={retrying} onClick={retry} color="warning">
              Retry delivery
            </LoadingButton>
          )}
          <Button variant="contained" onClick={() => setSearchParams({})}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

const EodReportDetailView = ({ report }: { report: EodReportDetail }) => {
  const a = report.taskActivity;
  const w = report.workUpdate;
  const att = report.attendanceSnapshot;
  const hasUpdate = w && Object.values(w).some((v) => v && String(v).trim());

  return (
    <Stack spacing={2.5}>
      {report.status === 'failed' && report.lastError && <Alert severity="error">{report.lastError}</Alert>}
      {report.source === 'scheduled' && (
        <Alert severity="warning">
          Generated automatically because the employee did not check out.
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
        <Field label="Employee" value={`${report.employeeSnapshot?.name ?? '—'} (${report.employeeSnapshot?.employeeCode ?? ''})`} />
        <Field label="Department" value={report.employeeSnapshot?.department ?? '—'} />
        <Field label="Designation" value={report.employeeSnapshot?.designation ?? '—'} />
        <Field label="Reporting manager" value={report.employeeSnapshot?.reportingManager ?? '—'} />
        <Field label="Date" value={report.dateKey} />
        <Field label="Check-in" value={fmtTime(att?.checkInAt)} />
        <Field label="Check-out" value={att?.checkedOut ? fmtTime(att?.checkOutAt) : 'Not checked out'} />
        <Field label="Working hours" value={fmtMinutes(att?.workingMinutes)} />
      </Box>

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
          <Typography variant="subtitle2" fontWeight={700}>
            Employee-submitted update
          </Typography>
          <Chip size="small" label="Written by employee" color="primary" variant="outlined" />
        </Stack>
        {hasUpdate ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
            <Field label="Work completed" value={w?.workCompleted || '—'} multiline />
            <Field label="Current progress" value={w?.currentProgress || '—'} multiline />
            <Field label="Pending work" value={w?.pendingWork || '—'} multiline />
            <Field label="Blockers / issues" value={w?.blockers || '—'} multiline />
            <Field label="Additional comments" value={w?.additionalComments || '—'} multiline />
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            The employee did not submit a written update.
          </Typography>
        )}
      </Paper>

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
          <Typography variant="subtitle2" fontWeight={700}>
            System-tracked task activity
          </Typography>
          <Chip size="small" label="Automatic" variant="outlined" />
        </Stack>
        {!a ? (
          <Typography variant="body2" color="text.secondary">
            Activity is still being generated.
          </Typography>
        ) : (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip size="small" label={`Assigned: ${a.totalAssigned}`} />
              <Chip size="small" color="success" label={`Completed today: ${a.completedToday.length}`} />
              <Chip size="small" color="info" label={`In progress: ${a.inProgress.length}`} />
              <Chip size="small" color="warning" label={`Moved to review: ${a.movedToReview.length}`} />
              <Chip size="small" label={`Pending: ${a.pending.length}`} />
              <Chip size="small" color="error" label={`Overdue: ${a.overdue.length}`} />
            </Stack>
            <TaskRefList title="Completed today" items={a.completedToday} />
            <TaskRefList title="In progress" items={a.inProgress} />
            <TaskRefList title="Overdue" items={a.overdue} />
            <Box>
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                STATUS CHANGES & REASONS
              </Typography>
              {a.statusChanges.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  None recorded.
                </Typography>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Time</TableCell>
                      <TableCell>Task</TableCell>
                      <TableCell>Change</TableCell>
                      <TableCell>Reason</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {a.statusChanges.map((c, i) => (
                      <TableRow key={`${c.taskId}-${i}`}>
                        <TableCell>{fmtTime(c.changedAt)}</TableCell>
                        <TableCell>{c.taskTitle}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {c.previousStatus ? TASK_STATUS_LABELS[c.previousStatus as TaskStatus] : '—'} →{' '}
                          {TASK_STATUS_LABELS[c.newStatus as TaskStatus] ?? c.newStatus}
                        </TableCell>
                        <TableCell>{c.reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Box>
            {report.projectSummaries.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={600}>
                  BY PROJECT
                </Typography>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Project</TableCell>
                      <TableCell align="right">Assigned</TableCell>
                      <TableCell align="right">Done today</TableCell>
                      <TableCell align="right">In progress</TableCell>
                      <TableCell align="right">In review</TableCell>
                      <TableCell align="right">Overdue</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.projectSummaries.map((p) => (
                      <TableRow key={p.projectId}>
                        <TableCell>
                          {p.projectName} {p.projectCode ? `(${p.projectCode})` : ''}
                        </TableCell>
                        <TableCell align="right">{p.assigned}</TableCell>
                        <TableCell align="right">{p.completedToday}</TableCell>
                        <TableCell align="right">{p.inProgress}</TableCell>
                        <TableCell align="right">{p.inReview}</TableCell>
                        <TableCell align="right">{p.overdue}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </Stack>
        )}
      </Paper>

      <Box>
        <Typography variant="subtitle2" fontWeight={700} gutterBottom>
          Recipients
        </Typography>
        <Divider sx={{ mb: 1 }} />
        {report.recipients.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No recipients were resolved. Assign a project manager, team leader or reporting manager.
          </Typography>
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Role(s)</TableCell>
                <TableCell>In-app</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Delivered</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {report.recipients.map((r, i) => (
                <TableRow key={`${r.userId ?? i}`}>
                  <TableCell>{r.name}</TableCell>
                  <TableCell>{r.roles.map((x) => EOD_ROLE_LABELS[x] ?? x).join(', ')}</TableCell>
                  <TableCell>{DELIVERY_LABEL[r.inAppStatus] ?? r.inAppStatus}</TableCell>
                  <TableCell>{DELIVERY_LABEL[r.emailStatus] ?? r.emailStatus}</TableCell>
                  <TableCell>{r.deliveredAt ? new Date(r.deliveredAt).toLocaleString() : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
    </Stack>
  );
};

const Field = ({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" display="block">
      {label}
    </Typography>
    <Typography variant="body2" fontWeight={multiline ? 400 : 600} sx={{ whiteSpace: multiline ? 'pre-wrap' : undefined }}>
      {value}
    </Typography>
  </Box>
);

const TaskRefList = ({ title, items }: { title: string; items: EodTaskRef[] }) =>
  items.length === 0 ? null : (
    <Box>
      <Typography variant="caption" color="text.secondary" fontWeight={600}>
        {title.toUpperCase()}
      </Typography>
      <Stack spacing={0.25} sx={{ mt: 0.5 }}>
        {items.map((t) => (
          <Typography key={t.taskId} variant="body2">
            • {t.title}{' '}
            <Typography component="span" variant="caption" color="text.secondary">
              {t.projectName ? `(${t.projectName})` : ''}
              {t.dueDate ? ` · due ${new Date(t.dueDate).toLocaleDateString()}` : ''}
            </Typography>
          </Typography>
        ))}
      </Stack>
    </Box>
  );
