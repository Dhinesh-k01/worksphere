import { useCallback, useEffect, useState } from 'react';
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
  LinearProgress,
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
import AddIcon from '@mui/icons-material/Add';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PowerSettingsNewOutlinedIcon from '@mui/icons-material/PowerSettingsNewOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { zodResolver } from '@hookform/resolvers/zod';
import { AxiosError } from 'axios';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { PhoneNumberField } from '../../components/common/PhoneNumberField';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  ClientAuditEntry,
  ClientCommunicationType,
  ClientItem,
  ClientProjectSummary,
  clientService,
  ClientStatus,
  ClientType,
} from '../../services/clientService';
import { EmployeeItem, employeeService } from '../../services/employeeService';

const CLIENT_TYPE_OPTIONS: Array<{ value: ClientType; label: string }> = [
  { value: 'enterprise', label: 'Enterprise' },
  { value: 'mid_market', label: 'Mid-Market' },
  { value: 'smb', label: 'SMB' },
  { value: 'startup', label: 'Startup' },
  { value: 'government', label: 'Government' },
  { value: 'individual', label: 'Individual' },
  { value: 'other', label: 'Other' },
];

const CLIENT_STATUS_OPTIONS: Array<{ value: ClientStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'archived', label: 'Archived' },
];

const clientFormSchema = z.object({
  clientId: z.string().trim().optional().or(z.literal('')),
  companyName: z.string().trim().min(2, 'Company name is required'),
  clientType: z.enum(['enterprise', 'mid_market', 'smb', 'startup', 'government', 'individual', 'other']),
  primaryContactPerson: z.string().trim().min(2, 'Primary contact person is required'),
  contactEmail: z.string().trim().email('Valid email address is required'),
  phoneCountryCode: z.string().trim().min(1),
  phoneNumber: z.string().trim().min(6, 'Valid phone number is required'),
  alternateName: z.string().trim().optional().or(z.literal('')),
  alternateEmail: z.union([z.string().trim().email('Invalid alternate email'), z.literal('')]).optional(),
  alternatePhoneCountryCode: z.string().trim().optional(),
  alternatePhoneNumber: z.string().trim().optional().or(z.literal('')),
  website: z.union([z.string().trim().url('Include https:// in website URL'), z.literal('')]).optional(),
  industry: z.string().trim().optional().or(z.literal('')),
  accountManagerId: z.string().optional().or(z.literal('')),
  status: z.enum(['active', 'inactive', 'onboarding', 'archived']),
  gstNumber: z.string().trim().optional().or(z.literal('')),
  panNumber: z.string().trim().optional().or(z.literal('')),
  taxId: z.string().trim().optional().or(z.literal('')),
  billingLine1: z.string().trim().optional().or(z.literal('')),
  billingCity: z.string().trim().optional().or(z.literal('')),
  billingState: z.string().trim().optional().or(z.literal('')),
  billingCountry: z.string().trim().optional().or(z.literal('')),
  billingPostalCode: z.string().trim().optional().or(z.literal('')),
  registeredLine1: z.string().trim().optional().or(z.literal('')),
  registeredCity: z.string().trim().optional().or(z.literal('')),
  registeredState: z.string().trim().optional().or(z.literal('')),
  registeredCountry: z.string().trim().optional().or(z.literal('')),
  registeredPostalCode: z.string().trim().optional().or(z.literal('')),
  notes: z.string().trim().optional().or(z.literal('')),
});

type ClientFormValues = z.infer<typeof clientFormSchema>;

const DEFAULT_VALUES: ClientFormValues = {
  clientId: '',
  companyName: '',
  clientType: 'enterprise',
  primaryContactPerson: '',
  contactEmail: '',
  phoneCountryCode: '+91',
  phoneNumber: '',
  alternateName: '',
  alternateEmail: '',
  alternatePhoneCountryCode: '+91',
  alternatePhoneNumber: '',
  website: '',
  industry: '',
  accountManagerId: '',
  status: 'active',
  gstNumber: '',
  panNumber: '',
  taxId: '',
  billingLine1: '',
  billingCity: '',
  billingState: '',
  billingCountry: 'India',
  billingPostalCode: '',
  registeredLine1: '',
  registeredCity: '',
  registeredState: '',
  registeredCountry: 'India',
  registeredPostalCode: '',
  notes: '',
};

export const ClientsPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = usePermission();
  const canCreate = hasPermission('client.create');
  const canUpdate = hasPermission('client.update');
  const canExport = hasPermission('client.export');

  const [clients, setClients] = useState<ClientItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [managers, setManagers] = useState<EmployeeItem[]>([]);

  // Create / Edit dialog state
  const [formOpen, setFormOpen] = useState(false);
  const [formTab, setFormTab] = useState(0);
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Status confirmation
  const [statusTarget, setStatusTarget] = useState<ClientItem | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Client Details dialog
  const [detailClient, setDetailClient] = useState<ClientItem | null>(null);
  const [detailTab, setDetailTab] = useState(0);
  const [detailProjects, setDetailProjects] = useState<ClientProjectSummary[]>([]);
  const [detailHistory, setDetailHistory] = useState<ClientAuditEntry[]>([]);
  const [loadingDetailExtras, setLoadingDetailExtras] = useState(false);

  // Add note form inside details
  const [noteType, setNoteType] = useState<ClientCommunicationType>('note');
  const [noteSummary, setNoteSummary] = useState('');
  const [noteDetails, setNoteDetails] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Add document form inside details
  const [docName, setDocName] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [addingDoc, setAddingDoc] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await clientService.list({
        page: page + 1,
        limit,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        clientType: typeFilter || undefined,
      });
      setClients(res.items);
      setTotal(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      setError(axiosErr.response?.data?.message || 'Failed to load clients');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, typeFilter]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

  useEffect(() => {
    if (!canCreate && !canUpdate) return;
    employeeService
      .list({ page: 1, limit: 100, employmentStatus: 'active' })
      .then((res) => setManagers(res.items))
      .catch(() => undefined);
  }, [canCreate, canUpdate]);

  const openCreate = () => {
    setEditingClient(null);
    setFormTab(0);
    setFormError(null);
    reset(DEFAULT_VALUES);
    setFormOpen(true);
  };

  const openEdit = (client: ClientItem) => {
    setEditingClient(client);
    setFormTab(0);
    setFormError(null);
    reset({
      clientId: client.clientId,
      companyName: client.companyName,
      clientType: client.clientType,
      primaryContactPerson: client.primaryContactPerson,
      contactEmail: client.contactEmail,
      phoneCountryCode: client.phoneCountryCode || '+91',
      phoneNumber: client.phoneNumber,
      alternateName: client.alternateContact?.name ?? '',
      alternateEmail: client.alternateContact?.email ?? '',
      alternatePhoneCountryCode: client.alternateContact?.phoneCountryCode || '+91',
      alternatePhoneNumber: client.alternateContact?.phoneNumber ?? '',
      website: client.website ?? '',
      industry: client.industry ?? '',
      accountManagerId: client.accountManagerId?._id ?? '',
      status: client.status,
      gstNumber: client.taxInfo?.gstNumber ?? '',
      panNumber: client.taxInfo?.panNumber ?? '',
      taxId: client.taxInfo?.taxId ?? '',
      billingLine1: client.billingAddress?.line1 ?? '',
      billingCity: client.billingAddress?.city ?? '',
      billingState: client.billingAddress?.state ?? '',
      billingCountry: client.billingAddress?.country ?? 'India',
      billingPostalCode: client.billingAddress?.postalCode ?? '',
      registeredLine1: client.registeredAddress?.line1 ?? '',
      registeredCity: client.registeredAddress?.city ?? '',
      registeredState: client.registeredAddress?.state ?? '',
      registeredCountry: client.registeredAddress?.country ?? 'India',
      registeredPostalCode: client.registeredAddress?.postalCode ?? '',
      notes: client.notes ?? '',
    });
    setFormOpen(true);
  };

  const onSubmitForm = async (values: ClientFormValues) => {
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        clientId: values.clientId?.trim() || undefined,
        companyName: values.companyName,
        clientType: values.clientType,
        primaryContactPerson: values.primaryContactPerson,
        contactEmail: values.contactEmail,
        phoneCountryCode: values.phoneCountryCode,
        phoneNumber: values.phoneNumber,
        alternateContact:
          values.alternateName || values.alternateEmail || values.alternatePhoneNumber
            ? {
                name: values.alternateName || undefined,
                email: values.alternateEmail || undefined,
                phoneCountryCode: values.alternatePhoneCountryCode || '+91',
                phoneNumber: values.alternatePhoneNumber || undefined,
              }
            : undefined,
        website: values.website || undefined,
        industry: values.industry || undefined,
        accountManagerId: values.accountManagerId ? values.accountManagerId : null,
        status: values.status,
        taxInfo: {
          gstNumber: values.gstNumber || undefined,
          panNumber: values.panNumber || undefined,
          taxId: values.taxId || undefined,
        },
        billingAddress: {
          line1: values.billingLine1 || undefined,
          city: values.billingCity || undefined,
          state: values.billingState || undefined,
          country: values.billingCountry || undefined,
          postalCode: values.billingPostalCode || undefined,
        },
        registeredAddress: {
          line1: values.registeredLine1 || undefined,
          city: values.registeredCity || undefined,
          state: values.registeredState || undefined,
          country: values.registeredCountry || undefined,
          postalCode: values.registeredPostalCode || undefined,
        },
        notes: values.notes || undefined,
      };

      if (editingClient) {
        await clientService.update(editingClient._id, payload);
        showSuccess('Client updated successfully');
      } else {
        await clientService.create(payload);
        showSuccess('Client created successfully');
      }
      setFormOpen(false);
      await loadClients();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Failed to save client';
      setFormError(msg);
      showError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    setTogglingStatus(true);
    const nextStatus: ClientStatus = statusTarget.isActive ? 'inactive' : 'active';
    try {
      await clientService.updateStatus(statusTarget._id, nextStatus);
      showSuccess(`Client marked as ${nextStatus}`);
      setStatusTarget(null);
      await loadClients();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to update client status');
    } finally {
      setTogglingStatus(false);
    }
  };

  const openDetails = async (client: ClientItem) => {
    setDetailClient(client);
    setDetailTab(0);
    setLoadingDetailExtras(true);
    try {
      const [fullClient, projects, history] = await Promise.all([
        clientService.getById(client._id),
        clientService.getProjects(client._id),
        clientService.getHistory(client._id),
      ]);
      setDetailClient(fullClient);
      setDetailProjects(projects);
      setDetailHistory(history);
    } catch {
      showError('Failed to load full client details');
    } finally {
      setLoadingDetailExtras(false);
    }
  };

  const handleAddNote = async () => {
    if (!detailClient || !noteSummary.trim()) return;
    setAddingNote(true);
    try {
      const updated = await clientService.addNote(detailClient._id, {
        type: noteType,
        summary: noteSummary.trim(),
        details: noteDetails.trim() || undefined,
      });
      setDetailClient(updated);
      setNoteSummary('');
      setNoteDetails('');
      showSuccess('Communication note added');
      const history = await clientService.getHistory(detailClient._id);
      setDetailHistory(history);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to add note');
    } finally {
      setAddingNote(false);
    }
  };

  const handleAddDocument = async () => {
    if (!detailClient || !docName.trim() || !docUrl.trim()) return;
    setAddingDoc(true);
    try {
      const updated = await clientService.addDocument(detailClient._id, {
        name: docName.trim(),
        url: docUrl.trim(),
      });
      setDetailClient(updated);
      setDocName('');
      setDocUrl('');
      showSuccess('Document linked to client');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to add document');
    } finally {
      setAddingDoc(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await clientService.exportCsv({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        clientType: typeFilter || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clients-export-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showSuccess('Clients exported');
    } catch {
      showError('Failed to export clients');
    } finally {
      setExporting(false);
    }
  };

  const hasFilters = Boolean(search || statusFilter || typeFilter);

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" fontWeight={700} gutterBottom>
            Client Master
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage client organizations, contacts, billing & tax profiles, and communication history.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.25}>
          {canExport && (
            <LoadingButton
              variant="outlined"
              startIcon={<DownloadOutlinedIcon />}
              loading={exporting}
              onClick={handleExport}
            >
              Export CSV
            </LoadingButton>
          )}
          {canCreate && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
              Add Client
            </Button>
          )}
        </Stack>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <DataTableToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(0);
          }}
          searchPlaceholder="Search client ID, company, contact, email, industry..."
          hasActiveFilters={Boolean(statusFilter || typeFilter)}
          onClearAll={() => {
            setSearch('');
            setStatusFilter('');
            setTypeFilter('');
            setPage(0);
          }}
        >
          <FilterSelect
            label="Status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(0);
            }}
            options={CLIENT_STATUS_OPTIONS}
          />
          <FilterSelect
            label="Client Type"
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val);
              setPage(0);
            }}
            options={CLIENT_TYPE_OPTIONS}
          />
        </DataTableToolbar>

        {loading ? (
          <Box sx={{ p: 2.5 }}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : clients.length === 0 ? (
          <EmptyState
            icon={<BusinessOutlinedIcon />}
            title={hasFilters ? 'No matching clients' : 'No clients added yet'}
            description={
              hasFilters
                ? 'Try adjusting your search or filter criteria.'
                : 'Create your first client organization to associate projects, tickets, and documents.'
            }
            actionLabel={canCreate && !hasFilters ? 'Add Client' : undefined}
            onAction={canCreate && !hasFilters ? openCreate : undefined}
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Client ID</TableCell>
                    <TableCell>Company Name</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Primary Contact</TableCell>
                    <TableCell>Email & Phone</TableCell>
                    <TableCell>Account Manager</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {clients.map((c) => (
                    <TableRow key={c._id} hover>
                      <TableCell>
                        <Chip size="small" label={c.clientId} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {c.companyName}
                        </Typography>
                        {c.industry && (
                          <Typography variant="caption" color="text.secondary">
                            {c.industry}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ textTransform: 'capitalize' }}>
                        {c.clientType.replace(/_/g, ' ')}
                      </TableCell>
                      <TableCell>{c.primaryContactPerson}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{c.contactEmail}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {c.phoneE164}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {c.accountManagerId
                          ? `${c.accountManagerId.firstName} ${c.accountManagerId.lastName}`
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <StatusChip status={c.status} />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="View Details">
                            <IconButton size="small" onClick={() => void openDetails(c)}>
                              <VisibilityOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {canUpdate && (
                            <>
                              <Tooltip title="Edit Client">
                                <IconButton size="small" onClick={() => openEdit(c)}>
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={c.isActive ? 'Deactivate Client' : 'Activate Client'}>
                                <IconButton
                                  size="small"
                                  color={c.isActive ? 'warning' : 'success'}
                                  onClick={() => setStatusTarget(c)}
                                >
                                  <PowerSettingsNewOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </>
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

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editingClient ? `Edit Client: ${editingClient.companyName}` : 'Add New Client'}</DialogTitle>
        <form onSubmit={handleSubmit(onSubmitForm)}>
          <DialogContent dividers>
            {formError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {formError}
              </Alert>
            )}
            <Tabs value={formTab} onChange={(_e, v) => setFormTab(v)} sx={{ mb: 2 }}>
              <Tab label="Basic & Contact" />
              <Tab label="Addresses & Tax" />
              <Tab label="Notes & Account" />
            </Tabs>

            {formTab === 0 && (
              <Stack spacing={2}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="clientId"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Client ID (Optional)"
                        placeholder="Auto-generated if blank (e.g. CLT-0001)"
                        fullWidth
                        size="small"
                        error={Boolean(errors.clientId)}
                        helperText={errors.clientId?.message}
                      />
                    )}
                  />
                  <Controller
                    name="companyName"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Company Name"
                        required
                        fullWidth
                        size="small"
                        error={Boolean(errors.companyName)}
                        helperText={errors.companyName?.message}
                      />
                    )}
                  />
                </Stack>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="clientType"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} select label="Client Type" fullWidth size="small">
                        {CLIENT_TYPE_OPTIONS.map((opt) => (
                          <MenuItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  />
                  <Controller
                    name="industry"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Industry" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="status"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} select label="Status" fullWidth size="small">
                        {CLIENT_STATUS_OPTIONS.map((opt) => (
                          <MenuItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  />
                </Stack>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="primaryContactPerson"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Primary Contact Person"
                        required
                        fullWidth
                        size="small"
                        error={Boolean(errors.primaryContactPerson)}
                        helperText={errors.primaryContactPerson?.message}
                      />
                    )}
                  />
                  <Controller
                    name="contactEmail"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Contact Email"
                        required
                        fullWidth
                        size="small"
                        error={Boolean(errors.contactEmail)}
                        helperText={errors.contactEmail?.message}
                      />
                    )}
                  />
                </Stack>

                <PhoneNumberField
                  control={control}
                  errors={errors}
                  countryCodeName="phoneCountryCode"
                  mobileNumberName="phoneNumber"
                  label="Primary Phone"
                  required
                />

                <Divider />
                <Typography variant="subtitle2" color="text.secondary">
                  Alternate Contact (Optional)
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="alternateName"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Alternate Contact Name" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="alternateEmail"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Alternate Email"
                        fullWidth
                        size="small"
                        error={Boolean(errors.alternateEmail)}
                        helperText={errors.alternateEmail?.message}
                      />
                    )}
                  />
                </Stack>
                <PhoneNumberField
                  control={control}
                  errors={errors}
                  countryCodeName="alternatePhoneCountryCode"
                  mobileNumberName="alternatePhoneNumber"
                  label="Alternate Phone"
                  required={false}
                />
              </Stack>
            )}

            {formTab === 1 && (
              <Stack spacing={2}>
                <Typography variant="subtitle2" fontWeight={600}>
                  Tax & Statutory Information
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="gstNumber"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="GST Number" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="panNumber"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="PAN Number" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="taxId"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Other Tax ID" fullWidth size="small" />
                    )}
                  />
                </Stack>

                <Divider />
                <Typography variant="subtitle2" fontWeight={600}>
                  Billing Address
                </Typography>
                <Controller
                  name="billingLine1"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Address Line 1" fullWidth size="small" />
                  )}
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="billingCity"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="City" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="billingState"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="State" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="billingPostalCode"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Postal Code" fullWidth size="small" />
                    )}
                  />
                </Stack>

                <Divider />
                <Typography variant="subtitle2" fontWeight={600}>
                  Registered Address
                </Typography>
                <Controller
                  name="registeredLine1"
                  control={control}
                  render={({ field }) => (
                    <TextField {...field} label="Address Line 1" fullWidth size="small" />
                  )}
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="registeredCity"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="City" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="registeredState"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="State" fullWidth size="small" />
                    )}
                  />
                  <Controller
                    name="registeredPostalCode"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} label="Postal Code" fullWidth size="small" />
                    )}
                  />
                </Stack>
              </Stack>
            )}

            {formTab === 2 && (
              <Stack spacing={2}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Controller
                    name="accountManagerId"
                    control={control}
                    render={({ field }) => (
                      <TextField {...field} select label="Account Manager" fullWidth size="small">
                        <MenuItem value="">Unassigned</MenuItem>
                        {managers.map((emp) => (
                          <MenuItem key={emp._id} value={emp._id}>
                            {emp.firstName} {emp.lastName} ({emp.employeeCode})
                          </MenuItem>
                        ))}
                      </TextField>
                    )}
                  />
                  <Controller
                    name="website"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Website"
                        placeholder="https://example.com"
                        fullWidth
                        size="small"
                        error={Boolean(errors.website)}
                        helperText={errors.website?.message}
                      />
                    )}
                  />
                </Stack>
                <Controller
                  name="notes"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Internal Notes"
                      multiline
                      minRows={4}
                      fullWidth
                      size="small"
                    />
                  )}
                />
              </Stack>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <LoadingButton type="submit" variant="contained" loading={saving}>
              {editingClient ? 'Save Changes' : 'Create Client'}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>

      {/* Client Details Dialog */}
      <Dialog
        open={Boolean(detailClient)}
        onClose={() => setDetailClient(null)}
        maxWidth="md"
        fullWidth
      >
        {detailClient && (
          <>
            <DialogTitle>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography variant="h6" fontWeight={700}>
                    {detailClient.companyName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {detailClient.clientId} • {detailClient.clientType.replace(/_/g, ' ')}
                  </Typography>
                </Box>
                <StatusChip status={detailClient.status} />
              </Stack>
            </DialogTitle>
            <DialogContent dividers>
              {loadingDetailExtras && <LinearProgress sx={{ mb: 2 }} />}
              <Tabs value={detailTab} onChange={(_e, v) => setDetailTab(v)} sx={{ mb: 2 }}>
                <Tab label="Overview" />
                <Tab label={`Projects (${detailProjects.length})`} />
                <Tab label={`Communication (${detailClient.communicationHistory.length})`} />
                <Tab label={`Documents (${detailClient.documents.length})`} />
                <Tab label="Activity History" />
              </Tabs>

              {detailTab === 0 && (
                <Stack spacing={2}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
                    <Box flex={1}>
                      <Typography variant="caption" color="text.secondary">
                        Primary Contact
                      </Typography>
                      <Typography variant="body2" fontWeight={600}>
                        {detailClient.primaryContactPerson}
                      </Typography>
                      <Typography variant="body2">{detailClient.contactEmail}</Typography>
                      <Typography variant="body2">{detailClient.phoneE164}</Typography>
                    </Box>
                    <Box flex={1}>
                      <Typography variant="caption" color="text.secondary">
                        Account Manager & Industry
                      </Typography>
                      <Typography variant="body2" fontWeight={600}>
                        {detailClient.accountManagerId
                          ? `${detailClient.accountManagerId.firstName} ${detailClient.accountManagerId.lastName}`
                          : 'Unassigned'}
                      </Typography>
                      <Typography variant="body2">
                        Industry: {detailClient.industry || '—'}
                      </Typography>
                      <Typography variant="body2">
                        Website: {detailClient.website || '—'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Divider />
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
                    <Box flex={1}>
                      <Typography variant="caption" color="text.secondary">
                        Tax Info
                      </Typography>
                      <Typography variant="body2">
                        GST: {detailClient.taxInfo?.gstNumber || '—'}
                      </Typography>
                      <Typography variant="body2">
                        PAN: {detailClient.taxInfo?.panNumber || '—'}
                      </Typography>
                    </Box>
                    <Box flex={1}>
                      <Typography variant="caption" color="text.secondary">
                        Billing Address
                      </Typography>
                      <Typography variant="body2">
                        {[
                          detailClient.billingAddress?.line1,
                          detailClient.billingAddress?.city,
                          detailClient.billingAddress?.state,
                          detailClient.billingAddress?.postalCode,
                        ]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </Typography>
                    </Box>
                  </Stack>
                  {detailClient.notes && (
                    <>
                      <Divider />
                      <Box>
                        <Typography variant="caption" color="text.secondary">
                          Notes
                        </Typography>
                        <Typography variant="body2">{detailClient.notes}</Typography>
                      </Box>
                    </>
                  )}
                </Stack>
              )}

              {detailTab === 1 && (
                <Box>
                  {detailProjects.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No projects associated with this client yet. Projects can be linked to clients in Project Master.
                    </Typography>
                  ) : (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Code</TableCell>
                          <TableCell>Project</TableCell>
                          <TableCell>Status</TableCell>
                          <TableCell>Progress</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detailProjects.map((p) => (
                          <TableRow key={p._id}>
                            <TableCell>{p.code}</TableCell>
                            <TableCell>{p.name}</TableCell>
                            <TableCell>
                              <StatusChip status={p.status} />
                            </TableCell>
                            <TableCell>{p.progress}%</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </Box>
              )}

              {detailTab === 2 && (
                <Stack spacing={2}>
                  {canUpdate && (
                    <Paper variant="outlined" sx={{ p: 2, bgcolor: '#F8FAFC' }}>
                      <Stack spacing={1.5}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                          <TextField
                            select
                            size="small"
                            label="Type"
                            value={noteType}
                            onChange={(e) => setNoteType(e.target.value as ClientCommunicationType)}
                            sx={{ minWidth: 140 }}
                          >
                            <MenuItem value="note">Note</MenuItem>
                            <MenuItem value="call">Call</MenuItem>
                            <MenuItem value="email">Email</MenuItem>
                            <MenuItem value="meeting">Meeting</MenuItem>
                          </TextField>
                          <TextField
                            size="small"
                            label="Summary"
                            fullWidth
                            value={noteSummary}
                            onChange={(e) => setNoteSummary(e.target.value)}
                          />
                        </Stack>
                        <TextField
                          size="small"
                          label="Details (Optional)"
                          multiline
                          minRows={2}
                          value={noteDetails}
                          onChange={(e) => setNoteDetails(e.target.value)}
                        />
                        <Box>
                          <LoadingButton
                            size="small"
                            variant="contained"
                            loading={addingNote}
                            disabled={noteSummary.trim().length < 2}
                            onClick={handleAddNote}
                          >
                            Add Communication Entry
                          </LoadingButton>
                        </Box>
                      </Stack>
                    </Paper>
                  )}
                  {detailClient.communicationHistory.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No communication entries recorded yet.
                    </Typography>
                  ) : (
                    detailClient.communicationHistory.map((entry, idx) => (
                      <Paper key={entry._id || idx} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Chip size="small" label={entry.type.toUpperCase()} />
                          <Typography variant="caption" color="text.secondary">
                            {new Date(entry.createdAt).toLocaleString()}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" fontWeight={600} sx={{ mt: 0.75 }}>
                          {entry.summary}
                        </Typography>
                        {entry.details && (
                          <Typography variant="body2" color="text.secondary">
                            {entry.details}
                          </Typography>
                        )}
                      </Paper>
                    ))
                  )}
                </Stack>
              )}

              {detailTab === 3 && (
                <Stack spacing={2}>
                  {canUpdate && (
                    <Paper variant="outlined" sx={{ p: 2, bgcolor: '#F8FAFC' }}>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="center">
                        <TextField
                          size="small"
                          label="Document Name"
                          value={docName}
                          onChange={(e) => setDocName(e.target.value)}
                          fullWidth
                        />
                        <TextField
                          size="small"
                          label="Document URL"
                          value={docUrl}
                          onChange={(e) => setDocUrl(e.target.value)}
                          fullWidth
                        />
                        <LoadingButton
                          size="small"
                          variant="contained"
                          loading={addingDoc}
                          disabled={!docName.trim() || !docUrl.trim()}
                          onClick={handleAddDocument}
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          Link Document
                        </LoadingButton>
                      </Stack>
                    </Paper>
                  )}
                  {detailClient.documents.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No client documents linked yet.
                    </Typography>
                  ) : (
                    detailClient.documents.map((doc, idx) => (
                      <Paper key={doc._id || idx} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              {doc.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Added {new Date(doc.uploadedAt).toLocaleDateString()}
                            </Typography>
                          </Box>
                          <Button size="small" href={doc.url} target="_blank" rel="noopener noreferrer">
                            Open
                          </Button>
                        </Stack>
                      </Paper>
                    ))
                  )}
                </Stack>
              )}

              {detailTab === 4 && (
                <Stack spacing={1}>
                  {detailHistory.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No activity history recorded yet.
                    </Typography>
                  ) : (
                    detailHistory.map((h) => (
                      <Paper key={h._id} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2" fontWeight={600}>
                            {h.action}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(h.createdAt).toLocaleString()}
                          </Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                          By:{' '}
                          {h.actorUserId
                            ? `${h.actorUserId.firstName} ${h.actorUserId.lastName} (${h.actorUserId.email})`
                            : 'System'}
                        </Typography>
                      </Paper>
                    ))
                  )}
                </Stack>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button onClick={() => setDetailClient(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.isActive ? 'Deactivate Client' : 'Activate Client'}
        message={`Are you sure you want to ${statusTarget?.isActive ? 'deactivate' : 'activate'} "${statusTarget?.companyName}"?`}
        confirmLabel={statusTarget?.isActive ? 'Deactivate' : 'Activate'}
        confirmColor={statusTarget?.isActive ? 'warning' : 'primary'}
        loading={togglingStatus}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => void handleToggleStatus()}
      />
    </Box>
  );
};
