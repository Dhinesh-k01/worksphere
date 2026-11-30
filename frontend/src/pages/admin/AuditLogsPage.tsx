import { useCallback, useEffect, useState } from 'react';
import { Box, Chip, MenuItem, Paper, TextField, Typography } from '@mui/material';
import { AxiosError } from 'axios';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { useToast } from '../../components/common/ToastProvider';
import {
  AuditLogItem,
  auditLogService,
} from '../../services/notificationAuditService';

const ENTITY_TYPES = [
  'User',
  'Role',
  'Department',
  'Employee',
  'Project',
  'Task',
  'Attendance',
  'LeaveRequest',
];

export const AuditLogsPage = () => {
  const { showError } = useToast();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const dateRangeError =
    startDate && endDate && startDate > endDate
      ? 'Start date cannot be later than end date'
      : null;

  const loadLogs = useCallback(async () => {
    if (dateRangeError) return;
    setLoading(true);
    try {
      const res = await auditLogService.list({
        page: page + 1,
        limit: rowsPerPage,
        search: search || undefined,
        entityType: entityType || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setLogs(res.items);
      setTotalItems(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, search, entityType, startDate, endDate, dateRangeError, showError]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: DataTableColumn<AuditLogItem>[] = [
    {
      id: 'timestamp',
      label: 'Timestamp',
      render: (r) => new Date(r.createdAt).toLocaleString(),
    },
    {
      id: 'actor',
      label: 'Actor',
      render: (r) =>
        r.actorUserId
          ? `${r.actorUserId.firstName} ${r.actorUserId.lastName} (${r.actorUserId.email})`
          : 'System',
    },
    {
      id: 'action',
      label: 'Action',
      render: (r) => <Chip label={r.action} size="small" variant="outlined" />,
    },
    {
      id: 'entity',
      label: 'Entity',
      render: (r) => r.entityType,
    },
    {
      id: 'ip',
      label: 'IP Address',
      render: (r) => r.ipAddress || '—',
    },
  ];

  return (
    <Box sx={{ maxWidth: 1200 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          Audit Logs
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Immutable security and operational audit trail.
        </Typography>
      </Box>

      <DataTableToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search action or entity..."
        hasActiveFilters={Boolean(entityType || startDate || endDate)}
        activeFilterCount={[entityType, startDate, endDate].filter(Boolean).length}
        onClearFiltersOnly={() => {
          setEntityType('');
          setStartDate('');
          setEndDate('');
          setPage(0);
        }}
        onClearAll={() => {
          setSearch('');
          setEntityType('');
          setStartDate('');
          setEndDate('');
          setPage(0);
        }}
      >
        <TextField
          select
          size="small"
          label="Entity Type"
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All Entities</MenuItem>
          {ENTITY_TYPES.map((et) => (
            <MenuItem key={et} value={et}>
              {et}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ width: 160 }}>
          <AppDatePicker
            label="From Date"
            size="small"
            value={startDate}
            onChange={(val) => {
              setStartDate(val);
              setPage(0);
            }}
            error={Boolean(dateRangeError)}
          />
        </Box>
        <Box sx={{ width: 160 }}>
          <AppDatePicker
            label="To Date"
            size="small"
            minDate={startDate || undefined}
            value={endDate}
            onChange={(val) => {
              setEndDate(val);
              setPage(0);
            }}
            error={Boolean(dateRangeError)}
            helperText={dateRangeError ?? undefined}
          />
        </Box>
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <DataTable
          columns={columns}
          rows={logs}
          rowKey={(r) => r._id}
          loading={loading}
          totalItems={totalItems}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={(next) => {
            setRowsPerPage(next);
            setPage(0);
          }}
          emptyTitle="No audit logs found"
          emptyDescription="System and user actions will appear here."
        />
      </Paper>
    </Box>
  );
};
