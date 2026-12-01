import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  DepartmentDetail,
  DepartmentItem,
  departmentService,
} from '../../services/departmentService';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import { departmentFormSchema } from '../../validators/schemas';

type DeptFormValues = z.infer<typeof departmentFormSchema>;

export const DepartmentsPage = () => {
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();

  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  const [employeesList, setEmployeesList] = useState<EmployeeItem[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentItem | null>(null);
  const [detailDept, setDetailDept] = useState<DepartmentDetail | null>(null);
  const [toggleTarget, setToggleTarget] = useState<DepartmentItem | null>(null);
  const [toggling, setToggling] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeptFormValues>({
    resolver: zodResolver(departmentFormSchema),
    mode: 'onTouched',
    defaultValues: { name: '', code: '', description: '', managerId: '' },
  });

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await departmentService.list({
        page: page + 1,
        limit: rowsPerPage,
        search: search || undefined,
        isActive:
          statusFilter === 'active'
            ? 'true'
            : statusFilter === 'inactive'
            ? 'false'
            : undefined,
      });
      setDepartments(res.items);
      setTotalItems(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, search, statusFilter, showError]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const loadEmployeesForDropdown = useCallback(async () => {
    if (!hasPermission('employee.read')) return;
    try {
      const res = await employeeService.list({
        page: 1,
        limit: 100,
        employmentStatus: 'active',
      });
      setEmployeesList(res.items);
    } catch {
      // ignore if user lacks employee.read
    }
  }, [hasPermission]);

  const openCreate = () => {
    setEditingDept(null);
    reset({ name: '', code: '', description: '', managerId: '' });
    void loadEmployeesForDropdown();
    setDialogOpen(true);
  };

  const openEdit = (dept: DepartmentItem) => {
    setEditingDept(dept);
    reset({
      name: dept.name,
      code: dept.code,
      description: dept.description ?? '',
      managerId: dept.managerId?._id ?? '',
    });
    void loadEmployeesForDropdown();
    setDialogOpen(true);
  };

  const onSave = async (values: DeptFormValues) => {
    try {
      const payload = {
        name: values.name.trim(),
        code: values.code.trim().toUpperCase(),
        description: values.description?.trim() ?? '',
        managerId: values.managerId || null,
      };
      if (editingDept) {
        await departmentService.update(editingDept._id, payload);
        showSuccess('Department updated successfully');
      } else {
        await departmentService.create(payload);
        showSuccess('Department created successfully');
      }
      setDialogOpen(false);
      await loadDepartments();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to save department');
    }
  };

  const openDetails = async (id: string) => {
    try {
      const detail = await departmentService.getById(id);
      setDetailDept(detail);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load department details');
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await departmentService.update(toggleTarget._id, {
        isActive: !toggleTarget.isActive,
      });
      showSuccess(
        `Department ${toggleTarget.isActive ? 'deactivated' : 'activated'} successfully`
      );
      setToggleTarget(null);
      await loadDepartments();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to update status');
    } finally {
      setToggling(false);
    }
  };

  const columns: DataTableColumn<DepartmentItem>[] = [
    {
      id: 'name',
      label: 'Department',
      render: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {row.name}
          </Typography>
          {row.description && (
            <Typography variant="caption" color="text.secondary">
              {row.description}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'code',
      label: 'Code',
      render: (row) => <code>{row.code}</code>,
    },
    {
      id: 'manager',
      label: 'Manager',
      render: (row) =>
        row.managerId
          ? `${row.managerId.firstName} ${row.managerId.lastName} (${row.managerId.employeeCode})`
          : 'Unassigned',
    },
    {
      id: 'status',
      label: 'Status',
      render: (row) => <StatusChip status={row.isActive ? 'active' : 'inactive'} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
          <Tooltip title="View Details">
            <IconButton size="small" onClick={() => openDetails(row._id)}>
              <VisibilityOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {hasPermission('department.update') && (
            <>
              <Tooltip title="Edit Department">
                <IconButton size="small" onClick={() => openEdit(row)}>
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={row.isActive ? 'Deactivate' : 'Activate'}>
                <IconButton
                  size="small"
                  color={row.isActive ? 'warning' : 'success'}
                  onClick={() => setToggleTarget(row)}
                >
                  {row.isActive ? (
                    <BlockOutlinedIcon fontSize="small" />
                  ) : (
                    <CheckCircleOutlineIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>
            </>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <Box sx={{ width: '100%' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Departments
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage organizational departments, managers, and team rosters.
          </Typography>
        </Box>
        {hasPermission('department.create') && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Add Department
          </Button>
        )}
      </Stack>

      <DataTableToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search by department name or code..."
        hasActiveFilters={statusFilter !== 'all'}
        activeFilterCount={statusFilter !== 'all' ? 1 : 0}
        onClearFiltersOnly={() => {
          setStatusFilter('all');
          setPage(0);
        }}
        onClearAll={() => {
          setSearch('');
          setStatusFilter('all');
          setPage(0);
        }}
      >
        <TextField
          select
          size="small"
          label="Status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="all">All</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="inactive">Inactive</MenuItem>
        </TextField>
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>

        <DataTable
          columns={columns}
          rows={departments}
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
          emptyTitle="No departments found"
          emptyDescription="Create a department to begin organizing your workforce."
        />
      </Paper>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingDept ? 'Edit Department' : 'Create Department'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmit(onSave)} noValidate>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Department Name"
                  fullWidth
                  required
                  placeholder="e.g. Engineering"
                  {...register('name')}
                  error={Boolean(errors.name)}
                  helperText={errors.name?.message}
                />
                <TextField
                  label="Department Code"
                  fullWidth
                  required
                  placeholder="ENG"
                  {...register('code')}
                  error={Boolean(errors.code)}
                  helperText={errors.code?.message || 'Unique uppercase code'}
                />
              </Stack>
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={2}
                {...register('description')}
                error={Boolean(errors.description)}
                helperText={errors.description?.message}
              />
              <Controller
                name="managerId"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Department Manager"
                    fullWidth
                    value={field.value ?? ''}
                    onChange={field.onChange}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {employeesList.map((emp) => (
                      <MenuItem key={emp._id} value={emp._id}>
                        {emp.firstName} {emp.lastName} ({emp.employeeCode})
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDialogOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <LoadingButton
              type="submit"
              variant="contained"
              loading={isSubmitting}
              loadingText="Saving..."
            >
              Save Department
            </LoadingButton>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(detailDept)}
        onClose={() => setDetailDept(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {detailDept?.name} ({detailDept?.code})
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {detailDept?.description || 'No description provided.'}
          </Typography>
          <Typography variant="subtitle2" gutterBottom>
            Department Employees ({detailDept?.employees.length ?? 0})
          </Typography>
          {detailDept && detailDept.employees.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No employees assigned to this department yet.
            </Typography>
          ) : (
            <List dense disablePadding>
              {detailDept?.employees.map((emp) => (
                <ListItem key={emp._id} divider disableGutters>
                  <ListItemText
                    primary={`${emp.firstName} ${emp.lastName} (${emp.employeeCode})`}
                    secondary={`${emp.designation} · ${emp.email}`}
                  />
                  <StatusChip status={emp.employmentStatus} />
                </ListItem>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailDept(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.isActive ? 'Deactivate Department' : 'Activate Department'}
        message={`Are you sure you want to ${
          toggleTarget?.isActive ? 'deactivate' : 'activate'
        } "${toggleTarget?.name}"?`}
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        confirmColor={toggleTarget?.isActive ? 'warning' : 'primary'}
        loading={toggling}
        onConfirm={handleToggleActive}
        onClose={() => setToggleTarget(null)}
      />
    </Box>
  );
};
