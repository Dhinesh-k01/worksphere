import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Avatar,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import BlockOutlinedIcon from '@mui/icons-material/BlockOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { Controller, useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { PhoneNumberField } from '../../components/common/PhoneNumberField';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { EmployeeDetailsDialog } from '../../components/employees/EmployeeDetailsDialog';
import { usePermission } from '../../hooks/usePermission';
import { DepartmentItem, departmentService } from '../../services/departmentService';
import {
  EmployeeItem,
  employeeService,
  EmploymentStatus,
} from '../../services/employeeService';
import { invitationService } from '../../services/invitationService';
import { employeeFormSchema } from '../../validators/schemas';

const getEmployeeInviteStatus = (row: EmployeeItem): 'invited' | 'active' | 'expired' | 'disabled' => {
  const u = row.userId;
  if (!u) return 'disabled';
  if (u.status === 'disabled' || (!u.isActive && u.status !== 'invited')) return 'disabled';
  if (u.status === 'active' || (u.isActive && !u.status)) return 'active';
  if (u.status === 'invited') {
    if (u.inviteExpiresAt && new Date(u.inviteExpiresAt).getTime() <= Date.now()) {
      return 'expired';
    }
    return 'invited';
  }
  return 'disabled';
};

type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const EmployeesPage = () => {
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [deptFilter, setDeptFilter] = useState(() => searchParams.get('departmentId') ?? '');
  const [designationFilter, setDesignationFilter] = useState(() => searchParams.get('designation') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('employmentStatus') ?? '');
  const [managerFilter, setManagerFilter] = useState(() => searchParams.get('reportingManagerId') ?? '');
  const [joiningDateFrom, setJoiningDateFrom] = useState(() => searchParams.get('joiningDateFrom') ?? '');
  const [joiningDateTo, setJoiningDateTo] = useState(() => searchParams.get('joiningDateTo') ?? '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (deptFilter) next.set('departmentId', deptFilter);
    if (designationFilter) next.set('designation', designationFilter);
    if (statusFilter) next.set('employmentStatus', statusFilter);
    if (managerFilter) next.set('reportingManagerId', managerFilter);
    if (joiningDateFrom) next.set('joiningDateFrom', joiningDateFrom);
    if (joiningDateTo) next.set('joiningDateTo', joiningDateTo);
    setSearchParams(next, { replace: true });
  }, [
    search,
    deptFilter,
    designationFilter,
    statusFilter,
    managerFilter,
    joiningDateFrom,
    joiningDateTo,
    setSearchParams,
  ]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeItem | null>(null);

  const [profileEmp, setProfileEmp] = useState<EmployeeItem | null>(null);

  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeItem | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    mode: 'onTouched',
    defaultValues: {
      employeeCode: '',
      firstName: '',
      lastName: '',
      email: '',
      countryCode: '+91',
      mobileNumber: '',
      departmentId: '',
      designation: '',
      joiningDate: TODAY_ISO,
      employmentStatus: 'active',
      reportingManagerId: '',
      profilePhotoUrl: '',
    },
  });

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await employeeService.list({
        page: page + 1,
        limit: rowsPerPage,
        search: search || undefined,
        departmentId: deptFilter || undefined,
        designation: designationFilter || undefined,
        employmentStatus: statusFilter || undefined,
        reportingManagerId: managerFilter || undefined,
        joiningDateFrom: joiningDateFrom || undefined,
        joiningDateTo: joiningDateTo || undefined,
      });
      setEmployees(res.items);
      setTotalItems(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [
    page,
    rowsPerPage,
    search,
    deptFilter,
    designationFilter,
    statusFilter,
    managerFilter,
    joiningDateFrom,
    joiningDateTo,
    showError,
  ]);

  const loadDepartments = useCallback(async () => {
    try {
      const res = await departmentService.list({
        page: 1,
        limit: 100,
        isActive: 'true',
      });
      setDepartments(res.items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const openCreate = () => {
    setEditingEmp(null);
    reset({
      employeeCode: '',
      firstName: '',
      lastName: '',
      email: '',
      countryCode: '+91',
      mobileNumber: '',
      departmentId: departments[0]?._id ?? '',
      designation: '',
      joiningDate: TODAY_ISO,
      employmentStatus: 'active',
      reportingManagerId: '',
      profilePhotoUrl: '',
    });
    setFormOpen(true);
  };

  const openEdit = (emp: EmployeeItem) => {
    setEditingEmp(emp);
    const fallbackDigits = (emp.phone || '').replace(/\D/g, '');
    const derivedMobile =
      emp.mobileNumber ||
      (fallbackDigits.length > 10 && fallbackDigits.startsWith('91')
        ? fallbackDigits.slice(2)
        : fallbackDigits);
    reset({
      employeeCode: emp.employeeCode,
      firstName: emp.firstName,
      lastName: emp.lastName,
      email: emp.email,
      countryCode: emp.countryCode || '+91',
      mobileNumber: derivedMobile,
      departmentId: emp.departmentId?._id ?? '',
      designation: emp.designation,
      joiningDate: emp.joiningDate.slice(0, 10),
      employmentStatus: emp.employmentStatus,
      reportingManagerId: emp.reportingManagerId?._id ?? '',
      profilePhotoUrl: emp.profilePhotoUrl ?? '',
    });
    setFormOpen(true);
  };

  const onSave = async (values: EmployeeFormValues) => {
    try {
      if (editingEmp) {
        await employeeService.update(editingEmp._id, {
          firstName: values.firstName.trim(),
          lastName: (values.lastName ?? '').trim(),
          email: values.email.trim().toLowerCase(),
          countryCode: values.countryCode,
          mobileNumber: values.mobileNumber.trim(),
          departmentId: values.departmentId,
          designation: values.designation.trim(),
          joiningDate: values.joiningDate,
          employmentStatus: values.employmentStatus,
          reportingManagerId: values.reportingManagerId || null,
          profilePhotoUrl: values.profilePhotoUrl?.trim() || undefined,
        });
        showSuccess('Employee updated successfully');
      } else {
        await employeeService.create({
          employeeCode: values.employeeCode.trim().toUpperCase(),
          firstName: values.firstName.trim(),
          lastName: (values.lastName ?? '').trim(),
          email: values.email.trim().toLowerCase(),
          countryCode: values.countryCode,
          mobileNumber: values.mobileNumber.trim(),
          departmentId: values.departmentId,
          designation: values.designation.trim(),
          joiningDate: values.joiningDate,
          employmentStatus: values.employmentStatus,
          reportingManagerId: values.reportingManagerId || null,
          profilePhotoUrl: values.profilePhotoUrl?.trim() || undefined,
        });
        showSuccess('Employee created successfully');
      }
      setFormOpen(false);
      await loadEmployees();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Failed to save employee';
      if (axiosErr.response?.status === 409) {
        const lower = msg.toLowerCase();
        if (lower.includes('email')) {
          setError('email', { type: 'server', message: msg });
        } else if (lower.includes('mobile') || lower.includes('phone')) {
          setError('mobileNumber', { type: 'server', message: msg });
        }
      }
      showError(msg);
    }
  };

  const openProfile = async (id: string) => {
    try {
      const detail = await employeeService.getById(id);
      setProfileEmp(detail);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load profile');
    }
  };

  const activeFilterCount = [
    deptFilter,
    designationFilter,
    statusFilter,
    managerFilter,
    joiningDateFrom,
    joiningDateTo,
  ].filter(Boolean).length;

  const clearFiltersOnly = () => {
    setDeptFilter('');
    setDesignationFilter('');
    setStatusFilter('');
    setManagerFilter('');
    setJoiningDateFrom('');
    setJoiningDateTo('');
    setPage(0);
  };

  const clearAllFilters = () => {
    setSearch('');
    clearFiltersOnly();
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await employeeService.deactivate(deactivateTarget._id);
      showSuccess('Employee deactivated successfully');
      setDeactivateTarget(null);
      await loadEmployees();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to deactivate employee');
    } finally {
      setDeactivating(false);
    }
  };

  const handleInviteAction = async (row: EmployeeItem, action: 'send' | 'resend' | 'revoke') => {
    try {
      if (action === 'send') {
        await invitationService.inviteEmployee({ employeeId: row._id });
        showSuccess(`Invitation sent to ${row.email}`);
      } else if (action === 'resend' && row.userId?._id) {
        await invitationService.resendInvite(row.userId._id);
        showSuccess(`New invitation sent to ${row.email}`);
      } else if (action === 'revoke' && row.userId?._id) {
        await invitationService.revokeInvite(row.userId._id, 'Revoked by HR/Admin');
        showSuccess(`Invitation/access revoked for ${row.email}`);
      }
      await loadEmployees();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Invitation action failed');
    }
  };

  const columns: DataTableColumn<EmployeeItem>[] = [
    {
      id: 'employee',
      label: 'Employee',
      render: (row) => (
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Avatar src={row.profilePhotoUrl} sx={{ width: 34, height: 34, fontSize: 13 }}>
            {row.firstName[0]}
            {row.lastName?.[0] ?? ''}
          </Avatar>
          <Box>
            <Typography variant="body2" fontWeight={600}>
              {row.firstName} {row.lastName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {row.employeeCode} · {row.email}
            </Typography>
          </Box>
        </Stack>
      ),
    },
    {
      id: 'department',
      label: 'Department',
      render: (row) => row.departmentId?.name ?? '—',
    },
    {
      id: 'designation',
      label: 'Designation',
      render: (row) => row.designation,
    },
    {
      id: 'status',
      label: 'Status',
      render: (row) => <StatusChip status={row.employmentStatus} />,
    },
    {
      id: 'inviteStatus',
      label: 'Login / Invite',
      render: (row) => <StatusChip status={getEmployeeInviteStatus(row)} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => {
        const inviteStatus = getEmployeeInviteStatus(row);
        const canInvite = hasPermission('employee.create') || hasPermission('employee.update');
        return (
          <Stack direction="row" spacing={0.5} justifyContent="flex-end">
            <Tooltip title="View Profile">
              <IconButton size="small" onClick={() => openProfile(row._id)}>
                <VisibilityOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            {canInvite &&
              row.employmentStatus !== 'inactive' &&
              (inviteStatus === 'invited' || inviteStatus === 'expired') &&
              row.userId?._id && (
                <>
                  <Tooltip title="Resend Invitation">
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={() => void handleInviteAction(row, 'resend')}
                    >
                      <SendOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Revoke Invitation">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => void handleInviteAction(row, 'revoke')}
                    >
                      <CancelOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </>
              )}
            {canInvite && row.employmentStatus !== 'inactive' && !row.userId?._id && (
              <Tooltip title="Send Invitation">
                <IconButton
                  size="small"
                  color="primary"
                  onClick={() => void handleInviteAction(row, 'send')}
                >
                  <SendOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {hasPermission('employee.update') && (
              <Tooltip title="Edit Employee">
                <IconButton size="small" onClick={() => openEdit(row)}>
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {hasPermission('employee.delete') && row.employmentStatus !== 'inactive' && (
              <Tooltip title="Deactivate Employee">
                <IconButton
                  size="small"
                  color="warning"
                  onClick={() => setDeactivateTarget(row)}
                >
                  <BlockOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        );
      },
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
            Employees
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage employee directory, reporting lines, and employment records.
          </Typography>
        </Box>
        {hasPermission('employee.create') && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Add Employee
          </Button>
        )}
      </Stack>

      <DataTableToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search name, ID, email, phone, designation..."
        hasActiveFilters={activeFilterCount > 0}
        activeFilterCount={activeFilterCount}
        onClearFiltersOnly={clearFiltersOnly}
        onClearAll={clearAllFilters}
      >
        <TextField
          select
          size="small"
          label="Department"
          value={deptFilter}
          onChange={(e) => {
            setDeptFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 165 }}
        >
          <MenuItem value="">All Departments</MenuItem>
          {departments.map((d) => (
            <MenuItem key={d._id} value={d._id}>
              {d.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="Designation"
          placeholder="Filter designation"
          value={designationFilter}
          onChange={(e) => {
            setDesignationFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 165 }}
        />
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
          <MenuItem value="">All Statuses</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="inactive">Inactive</MenuItem>
          <MenuItem value="on_leave">On Leave</MenuItem>
          <MenuItem value="terminated">Terminated</MenuItem>
        </TextField>
        <TextField
          select
          size="small"
          label="Reporting Manager"
          value={managerFilter}
          onChange={(e) => {
            setManagerFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 175 }}
        >
          <MenuItem value="">All Managers</MenuItem>
          {employees.map((e) => (
            <MenuItem key={e._id} value={e._id}>
              {e.firstName} {e.lastName}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ width: 155 }}>
          <AppDatePicker
            label="Joined From"
            value={joiningDateFrom}
            onChange={(val) => {
              setJoiningDateFrom(val);
              setPage(0);
            }}
          />
        </Box>
        <Box sx={{ width: 155 }}>
          <AppDatePicker
            label="Joined To"
            minDate={joiningDateFrom || undefined}
            value={joiningDateTo}
            onChange={(val) => {
              setJoiningDateTo(val);
              setPage(0);
            }}
          />
        </Box>
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>

        <DataTable
          columns={columns}
          rows={employees}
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
          emptyTitle="No employees found"
          emptyDescription="Add an employee or adjust your search filters."
        />
      </Paper>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editingEmp ? 'Edit Employee' : 'Add Employee'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmit(onSave)} noValidate>
          <DialogContent dividers>
            <Stack spacing={2.5} sx={{ mt: 0.5 }}>
              <Typography variant="subtitle2" color="text.secondary">
                Identity &amp; Contact
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Employee ID"
                  fullWidth
                  required
                  disabled={Boolean(editingEmp)}
                  placeholder="EMP-001"
                  {...register('employeeCode')}
                  error={Boolean(errors.employeeCode)}
                  helperText={errors.employeeCode?.message}
                />
                <Controller
                  name="joiningDate"
                  control={control}
                  render={({ field }) => (
                    <AppDatePicker
                      label="Joining Date"
                      required
                      maxDate={TODAY_ISO}
                      value={field.value}
                      onChange={field.onChange}
                      error={Boolean(errors.joiningDate)}
                      helperText={errors.joiningDate?.message}
                    />
                  )}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="First Name"
                  fullWidth
                  required
                  {...register('firstName')}
                  error={Boolean(errors.firstName)}
                  helperText={errors.firstName?.message}
                />
                <TextField
                  label="Last Name (Optional)"
                  fullWidth
                  {...register('lastName')}
                  error={Boolean(errors.lastName)}
                  helperText={errors.lastName?.message}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Work Email"
                  type="email"
                  fullWidth
                  required
                  {...register('email')}
                  error={Boolean(errors.email)}
                  helperText={errors.email?.message}
                />
                <Box sx={{ width: '100%' }}>
                  <PhoneNumberField control={control} errors={errors} />
                </Box>
              </Stack>

              <Divider />
              <Typography variant="subtitle2" color="text.secondary">
                Organization &amp; Role
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="departmentId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Department"
                      fullWidth
                      required
                      value={field.value}
                      onChange={field.onChange}
                      error={Boolean(errors.departmentId)}
                      helperText={errors.departmentId?.message}
                    >
                      {departments.map((d) => (
                        <MenuItem key={d._id} value={d._id}>
                          {d.name} ({d.code})
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <TextField
                  label="Designation"
                  fullWidth
                  required
                  {...register('designation')}
                  error={Boolean(errors.designation)}
                  helperText={errors.designation?.message}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="reportingManagerId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Reporting Manager"
                      fullWidth
                      value={field.value ?? ''}
                      onChange={field.onChange}
                    >
                      <MenuItem value="">None</MenuItem>
                      {employees
                        .filter((e) => e._id !== editingEmp?._id)
                        .map((e) => (
                          <MenuItem key={e._id} value={e._id}>
                            {e.firstName} {e.lastName} ({e.employeeCode})
                          </MenuItem>
                        ))}
                    </TextField>
                  )}
                />
                <Controller
                  name="employmentStatus"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Employment Status"
                      fullWidth
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value as EmploymentStatus)}
                    >
                      <MenuItem value="active">Active</MenuItem>
                      <MenuItem value="inactive">Inactive</MenuItem>
                      <MenuItem value="on_leave">On Leave</MenuItem>
                      <MenuItem value="terminated">Terminated</MenuItem>
                    </TextField>
                  )}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
                <TextField
                  label="Profile Photo URL (optional)"
                  fullWidth
                  placeholder="https://..."
                  {...register('profilePhotoUrl')}
                  error={Boolean(errors.profilePhotoUrl)}
                  helperText={errors.profilePhotoUrl?.message}
                />
                <Button
                  component="label"
                  variant="outlined"
                  sx={{ whiteSpace: 'nowrap', flexShrink: 0, height: 40 }}
                >
                  Upload Photo
                  <input
                    type="file"
                    hidden
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const { uploadFileToStorage } = await import('../../utils/uploadHelper');
                        const { fileUrl } = await uploadFileToStorage(file, 'employees');
                        setValue('profilePhotoUrl', fileUrl, { shouldValidate: true, shouldDirty: true });
                        showSuccess('Photo uploaded');
                      } catch {
                        showError('Failed to upload photo');
                      } finally {
                        e.target.value = '';
                      }
                    }}
                  />
                </Button>
              </Stack>
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <LoadingButton
              type="submit"
              variant="contained"
              loading={isSubmitting}
              loadingText="Saving..."
            >
              Save Employee
            </LoadingButton>
          </DialogActions>
        </Box>
      </Dialog>

      <EmployeeDetailsDialog
        employee={profileEmp}
        canEdit={hasPermission('employee.update')}
        onClose={() => setProfileEmp(null)}
        onUpdated={(updated) => {
          setProfileEmp(updated);
          void loadEmployees();
        }}
        onEditEmployee={(emp) => {
          setProfileEmp(null);
          openEdit(emp);
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate Employee"
        message={`Are you sure you want to deactivate ${deactivateTarget?.firstName} ${deactivateTarget?.lastName}? This will mark their employment status as inactive.`}
        confirmLabel="Deactivate"
        confirmColor="warning"
        loading={deactivating}
        onConfirm={handleDeactivate}
        onClose={() => setDeactivateTarget(null)}
      />
    </Box>
  );
};
