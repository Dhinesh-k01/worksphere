import { ReactNode, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import WorkOutlineIcon from '@mui/icons-material/WorkOutline';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AttendanceSummary } from '../attendance/AttendanceSummary';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EmployeeLeaveSection } from '../leave/EmployeeLeaveSection';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { EmptyState } from '../common/EmptyState';
import { LoadingButton } from '../common/LoadingButton';
import { StatusChip } from '../common/StatusChip';
import { useToast } from '../common/ToastProvider';
import {
  EmployeeDocumentItem,
  EmployeeItem,
  employeeService,
} from '../../services/employeeService';

const documentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Document name must be at least 2 characters')
    .max(120, 'Document name must be at most 120 characters'),
  url: z
    .string()
    .trim()
    .url('Please enter a valid URL starting with http:// or https://'),
});

type DocumentFormValues = z.infer<typeof documentSchema>;

interface EmployeeDetailsDialogProps {
  employee: EmployeeItem | null;
  canEdit: boolean;
  onClose: () => void;
  onUpdated: (updated: EmployeeItem) => void;
  onEditEmployee?: (emp: EmployeeItem) => void;
}

const InfoRow = ({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) => (
  <Stack direction="row" spacing={1.5} alignItems="flex-start">
    <Box
      sx={{
        p: 0.85,
        borderRadius: 1.5,
        bgcolor: '#F1F5F9',
        color: 'text.secondary',
        display: 'flex',
        mt: 0.25,
      }}
    >
      {icon}
    </Box>
    <Box sx={{ minWidth: 0 }}>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 600 }}
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        fontWeight={500}
        sx={{ wordBreak: 'break-word', mt: 0.25 }}
      >
        {value}
      </Typography>
    </Box>
  </Stack>
);

export const EmployeeDetailsDialog = ({
  employee,
  canEdit,
  onClose,
  onUpdated,
  onEditEmployee,
}: EmployeeDetailsDialogProps) => {
  const { showSuccess, showError } = useToast();
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const isSelf = Boolean(employee && user?.employeeId === employee._id);
  const canViewLeave = isSelf || hasPermission('leave.balance.read');
  const canViewAttendance = isSelf || hasPermission('attendance.manage');
  const [deleteDocTarget, setDeleteDocTarget] = useState<EmployeeDocumentItem | null>(
    null
  );
  const [removingDoc, setRemovingDoc] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DocumentFormValues>({
    resolver: zodResolver(documentSchema),
    mode: 'onTouched',
    defaultValues: { name: '', url: '' },
  });

  const onAttachDocument = async (values: DocumentFormValues) => {
    if (!employee) return;
    try {
      const updated = await employeeService.addDocument(employee._id, {
        name: values.name.trim(),
        url: values.url.trim(),
        mimeType: 'application/pdf',
      });
      onUpdated(updated);
      reset({ name: '', url: '' });
      showSuccess('Document attached successfully');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to attach document');
    }
  };

  const handleConfirmRemoveDoc = async () => {
    if (!employee || !deleteDocTarget?._id) return;
    setRemovingDoc(true);
    try {
      const updated = await employeeService.removeDocument(
        employee._id,
        deleteDocTarget._id
      );
      onUpdated(updated);
      setDeleteDocTarget(null);
      showSuccess('Document removed');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to remove document');
    } finally {
      setRemovingDoc(false);
    }
  };

  const formattedPhone = employee
    ? employee.countryCode && employee.mobileNumber
      ? `${employee.countryCode} ${employee.mobileNumber}`
      : employee.phone
    : '—';

  const initials = employee
    ? `${employee.firstName?.[0] ?? ''}${employee.lastName?.[0] ?? ''}`.toUpperCase()
    : '';

  return (
    <>
      <Dialog
        open={Boolean(employee)}
        onClose={onClose}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            maxHeight: '90vh',
            borderRadius: 3,
            m: { xs: 1.5, sm: 3 },
            width: { xs: 'calc(100% - 24px)', sm: '100%' },
          },
        }}
      >
        <DialogTitle sx={{ px: { xs: 2.5, sm: 3.5 }, py: 2.25 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
            <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0 }}>
              <Avatar
                src={employee?.profilePhotoUrl}
                sx={{
                  width: 48,
                  height: 48,
                  bgcolor: 'primary.main',
                  fontSize: 17,
                  fontWeight: 700,
                }}
              >
                {initials}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="h6" fontWeight={700} noWrap>
                    {employee?.firstName} {employee?.lastName}
                  </Typography>
                  {employee && <StatusChip status={employee.employmentStatus} />}
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {employee?.employeeCode} · {employee?.designation}
                </Typography>
              </Box>
            </Stack>
            <IconButton onClick={onClose} aria-label="Close employee details" size="small">
              <CloseIcon />
            </IconButton>
          </Stack>
        </DialogTitle>

        <DialogContent dividers sx={{ px: { xs: 2.5, sm: 3.5 }, py: 3 }}>
          {employee && (
            <Stack spacing={3}>
              {/* Employee Information */}
              <Box>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>
                  Employee Information
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 2.5,
                  }}
                >
                  <InfoRow
                    icon={<WorkOutlineIcon fontSize="small" />}
                    label="Designation"
                    value={employee.designation}
                  />
                  <InfoRow
                    icon={<ApartmentOutlinedIcon fontSize="small" />}
                    label="Department"
                    value={
                      employee.departmentId
                        ? `${employee.departmentId.name} (${employee.departmentId.code})`
                        : '—'
                    }
                  />
                  <InfoRow
                    icon={<EmailOutlinedIcon fontSize="small" />}
                    label="Work Email"
                    value={employee.email}
                  />
                  <InfoRow
                    icon={<PhoneOutlinedIcon fontSize="small" />}
                    label="Mobile Number"
                    value={formattedPhone}
                  />
                  <InfoRow
                    icon={<SupervisorAccountOutlinedIcon fontSize="small" />}
                    label="Reporting Manager"
                    value={
                      employee.reportingManagerId
                        ? `${employee.reportingManagerId.firstName} ${employee.reportingManagerId.lastName} (${employee.reportingManagerId.employeeCode})`
                        : 'None'
                    }
                  />
                  <InfoRow
                    icon={<CalendarTodayOutlinedIcon fontSize="small" />}
                    label="Joining Date"
                    value={new Date(employee.joiningDate).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  />
                </Box>
              </Box>

              <Divider />

              {canViewLeave && (
                <>
                  <EmployeeLeaveSection
                    employeeId={employee._id}
                    canAdjust={hasPermission('leave.balance.manage')}
                    compact
                  />
                  <Divider />
                </>
              )}

              {canViewAttendance && (
                <>
                  <AttendanceSummary employeeId={employee._id} />
                  <Divider />
                </>
              )}

              {/* Documents Section */}
              <Box>
                <Stack
                  direction="row"
                  alignItems="center"
                  spacing={1}
                  sx={{ mb: 2 }}
                >
                  <DescriptionOutlinedIcon fontSize="small" color="action" />
                  <Typography variant="subtitle1" fontWeight={600}>
                    Documents
                  </Typography>
                  <Chip
                    label={employee.documents?.length ?? 0}
                    size="small"
                    variant="outlined"
                  />
                </Stack>

                {!employee.documents || employee.documents.length === 0 ? (
                  <Paper
                    variant="outlined"
                    sx={{ bgcolor: '#F8FAFC', borderStyle: 'dashed', borderRadius: 2 }}
                  >
                    <EmptyState
                      icon={<AttachFileIcon fontSize="inherit" />}
                      title="No documents uploaded"
                      description="Attach offer letters, ID proofs, or compliance documents below."
                    />
                  </Paper>
                ) : (
                  <Stack spacing={1.25}>
                    {employee.documents.map((doc, idx) => (
                      <Paper
                        key={doc._id ?? idx}
                        variant="outlined"
                        sx={{
                          px: 2,
                          py: 1.25,
                          borderRadius: 2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 2,
                        }}
                      >
                        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                          <DescriptionOutlinedIcon color="primary" fontSize="small" />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" fontWeight={600} noWrap>
                              {doc.name}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', wordBreak: 'break-all' }}
                            >
                              {doc.url}
                            </Typography>
                          </Box>
                        </Stack>

                        <Stack direction="row" spacing={0.5} flexShrink={0}>
                          <Tooltip title="Open document">
                            <IconButton
                              size="small"
                              component="a"
                              href={doc.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <OpenInNewIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Download">
                            <IconButton
                              size="small"
                              component="a"
                              href={doc.url}
                              download={doc.name}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <DownloadOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {canEdit && doc._id && (
                            <Tooltip title="Remove document">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => setDeleteDocTarget(doc)}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                )}
              </Box>

              {/* Add Document Section */}
              {canEdit && (
                <Paper
                  variant="outlined"
                  sx={{ p: 2.25, borderRadius: 2, bgcolor: '#F8FAFC' }}
                >
                  <Typography variant="subtitle2" gutterBottom>
                    Attach New Document
                  </Typography>
                  <Box
                    component="form"
                    onSubmit={handleSubmit(onAttachDocument)}
                    noValidate
                    sx={{ mt: 1.5 }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.5}
                      alignItems={{ xs: 'stretch', sm: 'flex-start' }}
                    >
                      <TextField
                        label="Document Name"
                        size="small"
                        placeholder="e.g. Offer Letter"
                        sx={{ flex: 1, minWidth: { sm: 180 } }}
                        {...register('name')}
                        error={Boolean(errors.name)}
                        helperText={errors.name?.message}
                      />
                      <TextField
                        label="Document URL"
                        size="small"
                        placeholder="https://example.com/offer-letter.pdf"
                        sx={{ flex: 1.6, minWidth: { sm: 240 } }}
                        {...register('url')}
                        error={Boolean(errors.url)}
                        helperText={errors.url?.message}
                      />
                      <LoadingButton
                        type="submit"
                        variant="contained"
                        loading={isSubmitting}
                        loadingText="Attaching..."
                        sx={{ height: 40, minWidth: 110, flexShrink: 0 }}
                      >
                        Attach
                      </LoadingButton>
                    </Stack>
                  </Box>
                </Paper>
              )}
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ px: { xs: 2.5, sm: 3.5 }, py: 2 }}>
          {canEdit && employee && onEditEmployee && (
            <Button
              variant="outlined"
              onClick={() => {
                onClose();
                onEditEmployee(employee);
              }}
            >
              Edit Employee
            </Button>
          )}
          <Button variant="contained" onClick={onClose}>
            Close
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteDocTarget)}
        title="Remove Document"
        message={`Are you sure you want to remove "${deleteDocTarget?.name}"?`}
        confirmLabel="Remove"
        confirmColor="error"
        loading={removingDoc}
        onConfirm={handleConfirmRemoveDoc}
        onClose={() => setDeleteDocTarget(null)}
      />
    </>
  );
};
