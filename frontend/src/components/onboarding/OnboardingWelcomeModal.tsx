import React from 'react';
import {
  alpha,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import ChecklistOutlinedIcon from '@mui/icons-material/ChecklistOutlined';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import RocketLaunchOutlinedIcon from '@mui/icons-material/RocketLaunchOutlined';
import { JOURNEY_LABELS } from '../../config/onboardingTourConfig';
import { OnboardingJourney } from '../../services/onboardingService';

interface OnboardingWelcomeModalProps {
  open: boolean;
  userName?: string;
  journey: OnboardingJourney;
  completionPercentage: number;
  saving?: boolean;
  onStartTour: () => void;
  onOpenChecklist: () => void;
  onExploreMyself: () => void;
  onSkip: () => void;
}

export const OnboardingWelcomeModal: React.FC<OnboardingWelcomeModalProps> = ({
  open,
  userName,
  journey,
  completionPercentage,
  saving = false,
  onStartTour,
  onOpenChecklist,
  onExploreMyself,
  onSkip,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <Dialog
      open={open}
      onClose={onSkip}
      maxWidth="sm"
      fullWidth
      fullScreen={isMobile}
      PaperProps={{
        sx: {
          borderRadius: isMobile ? 0 : 3,
          overflow: 'hidden',
          border: `1px solid ${alpha(theme.palette.primary.main, 0.16)}`,
        },
      }}
    >
      <Box
        sx={{
          px: { xs: 3, sm: 4 },
          pt: { xs: 3.5, sm: 4 },
          pb: 3,
          background: `linear-gradient(135deg, ${alpha(
            theme.palette.primary.main,
            0.12
          )} 0%, ${alpha(theme.palette.secondary?.main || theme.palette.primary.light, 0.08)} 100%)`,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: 2.5,
              display: 'grid',
              placeItems: 'center',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              boxShadow: `0 6px 16px ${alpha(theme.palette.primary.main, 0.35)}`,
            }}
          >
            <RocketLaunchOutlinedIcon />
          </Box>
          <Box>
            <Chip
              size="small"
              icon={<AutoAwesomeOutlinedIcon fontSize="small" />}
              label={JOURNEY_LABELS[journey]}
              color="primary"
              variant="outlined"
              sx={{ fontWeight: 600 }}
            />
          </Box>
        </Stack>

        <Typography variant="h5" fontWeight={700} gutterBottom>
          Welcome to WorkSphere{userName ? `, ${userName}` : ''}!
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Let&apos;s help you understand your workspace and get started with the important features
          tailored to your role.
        </Typography>
      </Box>

      <DialogContent sx={{ p: { xs: 3, sm: 4 } }}>
        <Stack spacing={2.5}>
          <Box
            sx={{
              p: 2,
              borderRadius: 2,
              bgcolor: alpha(theme.palette.primary.main, 0.04),
              border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
            }}
          >
            <Typography variant="subtitle2" fontWeight={700} gutterBottom>
              What&apos;s included in your onboarding
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {journey === 'super_admin_director'
                ? 'Follow a recommended setup order—from departments, roles, and employees to projects, tasks, and HR policies—so dependent modules work seamlessly.'
                : journey === 'client'
                  ? 'Take a quick tour of your Client Portal to monitor project progress, raise support tickets, and download shared deliverables.'
                  : 'Walk through the key modules you will use every day, plus a live Getting Started checklist you can revisit anytime from the Help button.'}
            </Typography>
            {completionPercentage > 0 && (
              <Typography variant="caption" color="primary.main" fontWeight={600} sx={{ mt: 1, display: 'block' }}>
                Current setup progress: {completionPercentage}% complete
              </Typography>
            )}
          </Box>

          <Stack spacing={1.25}>
            <Button
              variant="contained"
              size="large"
              startIcon={<PlayArrowRoundedIcon />}
              onClick={onStartTour}
              disabled={saving}
              fullWidth
              sx={{ py: 1.25, fontWeight: 700 }}
            >
              Start Guided Tour
            </Button>

            <Button
              variant="outlined"
              size="large"
              startIcon={<ChecklistOutlinedIcon />}
              onClick={onOpenChecklist}
              disabled={saving}
              fullWidth
            >
              View Getting Started Checklist
            </Button>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
              <Button
                variant="text"
                startIcon={<ExploreOutlinedIcon />}
                onClick={onExploreMyself}
                disabled={saving}
                fullWidth
              >
                Explore Application Myself
              </Button>
              <Button
                variant="text"
                color="inherit"
                onClick={onSkip}
                disabled={saving}
                fullWidth
              >
                Skip for Now
              </Button>
            </Stack>
          </Stack>

          <Typography variant="caption" color="text.secondary" textAlign="center">
            You can always restart the tour or open your checklist from the{' '}
            <strong>Help</strong> icon in the top navigation bar.
          </Typography>
        </Stack>
      </DialogContent>
    </Dialog>
  );
};
