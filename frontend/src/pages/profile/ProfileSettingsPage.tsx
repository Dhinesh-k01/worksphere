import { ChangeEvent, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AttendanceSummary } from '../../components/attendance/AttendanceSummary';
import { LoadingButton } from '../../components/common/LoadingButton';
import { EmployeeLeaveSection } from '../../components/leave/EmployeeLeaveSection';
import { usePermission } from '../../hooks/usePermission';
import { isSoundUnlocked, playNotificationSound } from '../../utils/notificationSound';
import { uploadFileToStorage } from '../../utils/uploadHelper';
import { useToast } from '../../components/common/ToastProvider';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { updateProfileUser } from '../../store/slices/authSlice';
import { setSoundEnabled } from '../../store/slices/notificationSlice';
import {
  changePasswordFormSchema,
  profileFormSchema,
} from '../../validators/schemas';

type ProfileValues = z.infer<typeof profileFormSchema>;
type PasswordValues = z.infer<typeof changePasswordFormSchema>;

export const ProfileSettingsPage = () => {
  const { user } = useAuth();
  const dispatch = useAppDispatch();
  const { showSuccess, showError, showInfo } = useToast();
  const { hasPermission } = usePermission();
  const soundEnabled = useAppSelector((s) => s.notifications.soundEnabled);
  const [photoUrl, setPhotoUrl] = useState(user?.profilePhotoUrl ?? '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileFormSchema),
    mode: 'onTouched',
    defaultValues: {
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
    },
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(changePasswordFormSchema),
    mode: 'onTouched',
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      showError('Please select a JPG, PNG, WebP, or GIF image');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError('Profile photo must be 5 MB or smaller');
      e.target.value = '';
      return;
    }
    setUploadingPhoto(true);
    try {
      const { fileUrl } = await uploadFileToStorage(file, 'profiles');
      setPhotoUrl(fileUrl);
      await dispatch(
        updateProfileUser({
          firstName: user?.firstName ?? '',
          lastName: user?.lastName ?? '',
          profilePhotoUrl: fileUrl,
        })
      ).unwrap();
      showSuccess('Profile photo updated');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Unable to upload photo');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const onSaveProfile = async (values: ProfileValues) => {
    try {
      await dispatch(
        updateProfileUser({
          ...values,
          profilePhotoUrl: photoUrl.trim(),
        })
      ).unwrap();
      showSuccess('Profile updated successfully');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Unable to update profile');
    }
  };

  const onChangePassword = async (values: PasswordValues) => {
    try {
      await authService.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      passwordForm.reset();
      showSuccess('Password changed successfully');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Unable to change password');
    }
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : 'WS';

  return (
    <Box sx={{ width: '100%' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          Profile &amp; Settings
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Manage your personal details, leave balance, attendance, notifications and account security.
        </Typography>
      </Box>

      <Stack spacing={3}>
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2.5}
            alignItems={{ xs: 'flex-start', sm: 'center' }}
            sx={{ mb: 3 }}
          >
            <Avatar
              src={photoUrl || user?.profilePhotoUrl || undefined}
              sx={{
                width: 64,
                height: 64,
                bgcolor: 'primary.main',
                fontSize: 22,
                fontWeight: 700,
              }}
            >
              {initials}
            </Avatar>
            <Box>
              <Typography variant="h6">
                {user?.firstName} {user?.lastName}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {user?.email}
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                {user?.roles.map((r) => (
                  <Chip
                    key={r}
                    label={r.replace('_', ' ')}
                    size="small"
                    color="primary"
                    variant="outlined"
                    sx={{ textTransform: 'capitalize' }}
                  />
                ))}
                <Button
                  component="label"
                  size="small"
                  variant="outlined"
                  startIcon={<PhotoCameraOutlinedIcon fontSize="small" />}
                  disabled={uploadingPhoto}
                >
                  {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                  <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} />
                </Button>
                {(photoUrl || user?.profilePhotoUrl) && (
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => {
                      setPhotoUrl('');
                      void dispatch(
                        updateProfileUser({
                          firstName: user?.firstName ?? '',
                          lastName: user?.lastName ?? '',
                          profilePhotoUrl: '',
                        })
                      );
                    }}
                  >
                    Use Initials
                  </Button>
                )}
              </Stack>
            </Box>
          </Stack>

          <Divider sx={{ mb: 3 }} />

          <Box component="form" onSubmit={profileForm.handleSubmit(onSaveProfile)} noValidate>
            <Typography variant="subtitle1" gutterBottom>
              Personal Information
            </Typography>
            <Stack spacing={2} sx={{ mt: 1.5, maxWidth: 560 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="First Name"
                  fullWidth
                  required
                  {...profileForm.register('firstName')}
                  error={Boolean(profileForm.formState.errors.firstName)}
                  helperText={profileForm.formState.errors.firstName?.message}
                />
                <TextField
                  label="Last Name (Optional)"
                  fullWidth
                  {...profileForm.register('lastName')}
                  error={Boolean(profileForm.formState.errors.lastName)}
                  helperText={profileForm.formState.errors.lastName?.message}
                />
              </Stack>
              <TextField
                label="Profile Photo URL (Optional)"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://... (leave blank to display your initials)"
                fullWidth
              />
              <TextField
                label="Email Address"
                value={user?.email ?? ''}
                disabled
                fullWidth
                helperText="Contact your administrator to change your work email."
              />
              <Box>
                <LoadingButton
                  type="submit"
                  variant="contained"
                  loading={profileForm.formState.isSubmitting}
                  loadingText="Saving..."
                >
                  Save Profile
                </LoadingButton>
              </Box>
            </Stack>
          </Box>
        </Paper>

        {user?.employeeId && hasPermission('leave.read') && (
          <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
            <EmployeeLeaveSection
              employeeId={user.employeeId}
              canAdjust={hasPermission('leave.balance.manage')}
              compact
            />
          </Paper>
        )}

        {user?.employeeId && hasPermission('attendance.read') && (
          <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
            <AttendanceSummary employeeId={user.employeeId} />
          </Paper>
        )}

        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
          <Typography variant="subtitle1" gutterBottom>
            Notification Preferences
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            A short, quiet chime plays for new task assignments and checkout reminders while WorkSphere is open.
            Browsers only allow sound after you have interacted with the page, and nothing can play when the
            browser is closed — those notifications wait for you in the notification center.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <FormControlLabel
              control={
                <Switch
                  checked={soundEnabled}
                  onChange={(e) => dispatch(setSoundEnabled(e.target.checked))}
                />
              }
              label={soundEnabled ? 'Notification sound on' : 'Muted'}
            />
            <Button
              size="small"
              variant="outlined"
              startIcon={<VolumeUpOutlinedIcon />}
              disabled={!soundEnabled}
              onClick={() => {
                if (!isSoundUnlocked()) {
                  showInfo('Sound is enabled after your first click on the page. Try again.');
                }
                playNotificationSound({ enabled: soundEnabled, key: `test-${Date.now()}` });
              }}
            >
              Test sound
            </Button>
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
          <Box
            component="form"
            onSubmit={passwordForm.handleSubmit(onChangePassword)}
            noValidate
          >
            <Typography variant="subtitle1" gutterBottom>
              Change Password
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Use at least 8 characters with uppercase, lowercase, and a number.
            </Typography>
            <Stack spacing={2} sx={{ maxWidth: 460 }}>
              <TextField
                label="Current Password"
                type="password"
                fullWidth
                required
                {...passwordForm.register('currentPassword')}
                error={Boolean(passwordForm.formState.errors.currentPassword)}
                helperText={passwordForm.formState.errors.currentPassword?.message}
              />
              <TextField
                label="New Password"
                type="password"
                fullWidth
                required
                {...passwordForm.register('newPassword')}
                error={Boolean(passwordForm.formState.errors.newPassword)}
                helperText={passwordForm.formState.errors.newPassword?.message}
              />
              <TextField
                label="Confirm New Password"
                type="password"
                fullWidth
                required
                {...passwordForm.register('confirmPassword')}
                error={Boolean(passwordForm.formState.errors.confirmPassword)}
                helperText={passwordForm.formState.errors.confirmPassword?.message}
              />
              <Box>
                <LoadingButton
                  type="submit"
                  variant="contained"
                  loading={passwordForm.formState.isSubmitting}
                  loadingText="Updating password..."
                >
                  Update Password
                </LoadingButton>
              </Box>
            </Stack>
          </Box>
        </Paper>
      </Stack>
    </Box>
  );
};
