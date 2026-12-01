import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  Link as MuiLink,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import { invitationService, InviteValidationResult } from '../../services/invitationService';

const acceptInviteSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .refine((v) => /[A-Z]/.test(v), 'Include at least one uppercase letter')
      .refine((v) => /[a-z]/.test(v), 'Include at least one lowercase letter')
      .refine((v) => /\d/.test(v), 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type AcceptInviteFormValues = z.infer<typeof acceptInviteSchema>;

export const AcceptInvitePage = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();

  const [validating, setValidating] = useState(true);
  const [inviteInfo, setInviteInfo] = useState<InviteValidationResult | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInviteFormValues>({
    resolver: zodResolver(acceptInviteSchema),
    mode: 'onTouched',
  });

  useEffect(() => {
    if (!token) {
      setTokenError('Invitation token is missing from the link.');
      setValidating(false);
      return;
    }

    setValidating(true);
    invitationService
      .validateToken(token)
      .then((data) => {
        setInviteInfo(data);
        setTokenError(null);
      })
      .catch((err) => {
        const axiosErr = err as AxiosError<{ message?: string }>;
        setTokenError(
          axiosErr.response?.data?.message ||
            'This invitation link is invalid, expired, or already used.'
        );
      })
      .finally(() => setValidating(false));
  }, [token]);

  const onSubmit = async (values: AcceptInviteFormValues) => {
    try {
      await invitationService.acceptInvite(token, values.password);
      showSuccess('Account activated! Please sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Unable to activate account.';
      setTokenError(msg);
      showError(msg);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        p: 2,
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 440,
          p: { xs: 3, sm: 4 },
          borderRadius: 3,
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)',
        }}
      >
        <Stack spacing={3}>
          <Box>
            <Typography variant="h5" fontWeight={700}>
              Accept WorkSphere Invitation
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Set your password to activate your enterprise account.
            </Typography>
          </Box>

          {validating ? (
            <Stack alignItems="center" spacing={1.5} sx={{ py: 3 }}>
              <CircularProgress size={28} />
              <Typography variant="body2" color="text.secondary">
                Verifying your invitation...
              </Typography>
            </Stack>
          ) : tokenError ? (
            <Stack spacing={2}>
              <Alert severity="error">{tokenError}</Alert>
              <Button component={Link} to="/login" variant="outlined" fullWidth>
                Return to Sign In
              </Button>
            </Stack>
          ) : (
            <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
              <Stack spacing={2}>
                {inviteInfo && (
                  <Alert severity="info">
                    Activating account for <strong>{inviteInfo.email}</strong>
                  </Alert>
                )}

                <TextField
                  label="New Password"
                  type={showPassword ? 'text' : 'password'}
                  fullWidth
                  required
                  {...register('password')}
                  error={Boolean(errors.password)}
                  helperText={
                    errors.password?.message ||
                    'Minimum 8 characters with uppercase, lowercase, and a number'
                  }
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          aria-label="Toggle password visibility"
                          onClick={() => setShowPassword((prev) => !prev)}
                          edge="end"
                          size="small"
                        >
                          {showPassword ? (
                            <VisibilityOff fontSize="small" />
                          ) : (
                            <Visibility fontSize="small" />
                          )}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                />

                <TextField
                  label="Confirm Password"
                  type={showPassword ? 'text' : 'password'}
                  fullWidth
                  required
                  {...register('confirmPassword')}
                  error={Boolean(errors.confirmPassword)}
                  helperText={errors.confirmPassword?.message}
                />

                <LoadingButton
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  loading={isSubmitting}
                  loadingText="Activating..."
                >
                  Activate Account
                </LoadingButton>

                <Typography variant="body2" color="text.secondary" textAlign="center">
                  Already activated?{' '}
                  <MuiLink component={Link} to="/login" underline="hover" fontWeight={600}>
                    Sign in
                  </MuiLink>
                </Typography>
              </Stack>
            </Box>
          )}
        </Stack>
      </Paper>
    </Box>
  );
};
