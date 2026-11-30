import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Link as MuiLink,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AxiosError } from 'axios';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import { authService } from '../../services/authService';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

type ForgotFormValues = z.infer<typeof forgotSchema>;

export const ForgotPasswordPage = () => {
  const { showSuccess, showError } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    mode: 'onTouched',
  });

  const onSubmit = async (values: ForgotFormValues) => {
    setServerError(null);
    setSuccessMsg(null);
    setDevResetToken(null);
    try {
      const result = await authService.forgotPassword(values.email);
      setSuccessMsg(result.message);
      showSuccess('Reset instructions issued');
      if (result.resetToken) {
        setDevResetToken(result.resetToken);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Request failed. Please try again.';
      setServerError(msg);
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
          maxWidth: 430,
          p: { xs: 3, sm: 4 },
          borderRadius: 3,
          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)',
        }}
      >
        <Stack spacing={3}>
          <Box>
            <Typography variant="h5" fontWeight={700} gutterBottom>
              Reset your password
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Enter your work email and we will issue a password reset token.
            </Typography>
          </Box>

          {serverError && <Alert severity="error">{serverError}</Alert>}
          {successMsg && <Alert severity="success">{successMsg}</Alert>}
          {devResetToken && (
            <Alert severity="info">
              Development reset token: <code>{devResetToken}</code>{' '}
              <MuiLink
                component={Link}
                to={`/reset-password?token=${encodeURIComponent(devResetToken)}`}
                fontWeight={600}
              >
                Continue to Reset Password
              </MuiLink>
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit(onSubmit)} noValidate>
            <Stack spacing={2}>
              <TextField
                label="Work Email"
                type="email"
                fullWidth
                required
                {...register('email')}
                error={Boolean(errors.email)}
                helperText={errors.email?.message}
              />
              <LoadingButton
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                loading={isSubmitting}
                loadingText="Submitting..."
              >
                Send Reset Instructions
              </LoadingButton>
            </Stack>
          </Box>

          <Typography variant="body2" color="text.secondary" textAlign="center">
            Remember your password?{' '}
            <MuiLink component={Link} to="/login" underline="hover" fontWeight={600}>
              Back to Sign in
            </MuiLink>
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
};
