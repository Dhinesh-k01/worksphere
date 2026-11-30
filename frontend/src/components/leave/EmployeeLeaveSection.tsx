import { useCallback, useEffect, useState } from 'react';
import { Box, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { AxiosError } from 'axios';
import { DataTable, DataTableColumn } from '../common/DataTable';
import { FilterSelect } from '../common/FilterSelect';
import { StatusChip } from '../common/StatusChip';
import { useToast } from '../common/ToastProvider';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  attendanceLeaveService,
  formatLeaveQuantity,
  LeaveBalanceItem,
  LeaveRequestItem,
} from '../../services/attendanceLeaveService';
import { useAppSelector } from '../../store/hooks';
import { LeaveBalanceCards } from './LeaveBalanceCards';

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR + 1, CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2];

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

interface EmployeeLeaveSectionProps {
  employeeId: string;
  canAdjust?: boolean;
  compact?: boolean;
}

/**
 * Leave balances + filterable, server-paginated leave history for one
 * employee. Refreshes automatically when the balance changes (socket event).
 */
export const EmployeeLeaveSection = ({ employeeId, canAdjust, compact }: EmployeeLeaveSectionProps) => {
  const { showError } = useToast();
  const leaveTypes = useAppSelector((s) => s.meta.leaveTypes);
  const [year, setYear] = useState(CURRENT_YEAR);
  const [balances, setBalances] = useState<LeaveBalanceItem[]>([]);
  const [balancesLoading, setBalancesLoading] = useState(true);
  const [history, setHistory] = useState<LeaveRequestItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(compact ? 5 : 10);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadBalances = useCallback(async () => {
    setBalancesLoading(true);
    try {
      setBalances(await attendanceLeaveService.getEmployeeBalances(employeeId, year));
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load leave balances');
    } finally {
      setBalancesLoading(false);
    }
  }, [employeeId, year, showError]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await attendanceLeaveService.getEmployeeLeaveHistory(employeeId, {
        page: page + 1,
        limit,
        year,
        leaveTypeId: typeFilter || undefined,
        status: statusFilter || undefined,
      });
      setHistory(res.items);
      setHistoryTotal(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load leave history');
    } finally {
      setHistoryLoading(false);
    }
  }, [employeeId, page, limit, year, typeFilter, statusFilter, showError]);

  useEffect(() => {
    void loadBalances();
  }, [loadBalances]);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useSocketEvent<{ employeeId: string }>('leave:balance_updated', (p) => {
    if (p.employeeId === employeeId) {
      void loadBalances();
      void loadHistory();
    }
  });

  const columns: DataTableColumn<LeaveRequestItem>[] = [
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
        <Typography variant="body2" sx={{ maxWidth: 220 }} noWrap title={r.reason}>
          {r.reason}
        </Typography>
      ),
    },
    { id: 'status', label: 'Status', render: (r) => <StatusChip status={r.status} /> },
    {
      id: 'approvedBy',
      label: 'Reviewed By',
      render: (r) => {
        const by = r.reviewedByUserId ?? r.reviewerId;
        return by ? `${by.firstName} ${by.lastName}` : '—';
      },
    },
    { id: 'applied', label: 'Applied', render: (r) => fmtDate(r.createdAt) },
  ];

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle1" fontWeight={600}>
          Leave Balance
        </Typography>
        <TextField
          select
          size="small"
          label="Leave year"
          value={year}
          onChange={(e) => {
            setYear(Number(e.target.value));
            setPage(0);
          }}
          sx={{ width: 130 }}
        >
          {YEAR_OPTIONS.map((y) => (
            <MenuItem key={y} value={y}>
              {y}
            </MenuItem>
          ))}
        </TextField>
      </Stack>

      <LeaveBalanceCards
        balances={balances}
        loading={balancesLoading}
        canAdjust={canAdjust}
        onAdjusted={() => void loadBalances()}
      />

      <Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', sm: 'center' }}
          spacing={1.5}
          sx={{ mb: 1.5 }}
        >
          <Typography variant="subtitle1" fontWeight={600}>
            Leave History
          </Typography>
          <Stack direction="row" spacing={1.5} sx={{ minWidth: { sm: 380 } }}>
            <FilterSelect
              label="Leave type"
              value={typeFilter}
              allLabel="All types"
              options={leaveTypes.map((lt) => ({ value: lt._id, label: lt.name }))}
              onChange={(v) => {
                setTypeFilter(v);
                setPage(0);
              }}
            />
            <FilterSelect
              label="Status"
              value={statusFilter}
              allLabel="All statuses"
              options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({
                value: s,
                label: s[0].toUpperCase() + s.slice(1),
              }))}
              onChange={(v) => {
                setStatusFilter(v);
                setPage(0);
              }}
            />
          </Stack>
        </Stack>
        <DataTable
          columns={columns}
          rows={history}
          rowKey={(r) => r._id}
          loading={historyLoading}
          totalItems={historyTotal}
          page={page}
          rowsPerPage={limit}
          onPageChange={setPage}
          onRowsPerPageChange={(n) => {
            setLimit(n);
            setPage(0);
          }}
          emptyTitle="No leave history"
          emptyDescription={`No leave requests found for ${year}.`}
        />
      </Box>
    </Stack>
  );
};
