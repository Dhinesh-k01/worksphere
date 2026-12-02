import React from 'react';
import {
  alpha,
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import ReplayRoundedIcon from '@mui/icons-material/ReplayRounded';
import { getPageHelpGuide, JOURNEY_LABELS } from '../../config/onboardingTourConfig';
import {
  OnboardingChecklistItem,
  OnboardingJourney,
  OnboardingProgressDto,
} from '../../services/onboardingService';

interface GettingStartedDrawerProps {
  open: boolean;
  pathname: string;
  progress: OnboardingProgressDto | null;
  checklist: OnboardingChecklistItem[];
  completionPercentage: number;
  recommendedNextStep: OnboardingChecklistItem | null;
  saving?: boolean;
  onClose: () => void;
  onNavigateToStep: (route: string) => void;
  onReplayTour: () => void;
  onResumeTour: () => void;
}

export const GettingStartedDrawer: React.FC<GettingStartedDrawerProps> = ({
  open,
  pathname,
  progress,
  checklist,
  completionPercentage,
  recommendedNextStep,
  saving = false,
  onClose,
  onNavigateToStep,
  onReplayTour,
  onResumeTour,
}) => {
  const theme = useTheme();
  const journey: OnboardingJourney = progress?.journey || 'employee';
  const pageHelp = getPageHelpGuide(pathname, journey);

  const canResumeTour = Boolean(
    progress?.tourStarted && !progress?.tourCompleted && !progress?.tourDismissed
  );

  const completedItems = checklist.filter((item) => item.completed);
  const pendingItems = checklist.filter((item) => !item.completed);

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 430 },
          p: 0,
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 3,
          py: 2.25,
          borderBottom: `1px solid ${theme.palette.divider}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          bgcolor: alpha(theme.palette.primary.main, 0.04),
        }}
      >
        <Box>
          <Typography variant="h6" fontWeight={700}>
            Help & Getting Started
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {JOURNEY_LABELS[journey]}
          </Typography>
        </Box>
        <IconButton onClick={onClose} aria-label="Close getting started drawer">
          <CloseRoundedIcon />
        </IconButton>
      </Box>

      <Box sx={{ p: 3, overflowY: 'auto', flex: 1 }}>
        <Stack spacing={3}>
          {/* Overall Completion Card */}
          <Paper
            variant="outlined"
            sx={{
              p: 2.25,
              borderRadius: 2.5,
              bgcolor: alpha(theme.palette.primary.main, 0.03),
            }}
          >
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" fontWeight={700}>
                Workspace Setup Progress
              </Typography>
              <Chip
                size="small"
                color={completionPercentage === 100 ? 'success' : 'primary'}
                label={`${completionPercentage}%`}
                sx={{ fontWeight: 700 }}
              />
            </Stack>
            <LinearProgress
              variant="determinate"
              value={completionPercentage}
              sx={{ height: 8, borderRadius: 4, mb: 1.5 }}
            />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
              {completedItems.length} of {checklist.length} steps completed (calculated from live
              workspace records).
            </Typography>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              {canResumeTour && (
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<PlayArrowRoundedIcon />}
                  onClick={() => {
                    onClose();
                    onResumeTour();
                  }}
                  disabled={saving}
                  fullWidth
                >
                  Resume Tour
                </Button>
              )}
              <Button
                size="small"
                variant={canResumeTour ? 'outlined' : 'contained'}
                startIcon={<ReplayRoundedIcon />}
                onClick={() => {
                  onClose();
                  onReplayTour();
                }}
                disabled={saving}
                fullWidth
              >
                {progress?.tourCompleted ? 'Replay Guided Tour' : 'Start Guided Tour'}
              </Button>
            </Stack>
          </Paper>

          {/* Recommended Next Step */}
          {recommendedNextStep && (
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 2.5,
                borderColor: alpha(theme.palette.warning.main, 0.45),
                bgcolor: alpha(theme.palette.warning.main, 0.05),
              }}
            >
              <Typography variant="overline" color="warning.dark" fontWeight={700}>
                Recommended Next Step
              </Typography>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 0.25 }}>
                {recommendedNextStep.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1.5 }}>
                {recommendedNextStep.whyItMatters}
              </Typography>
              <Button
                size="small"
                variant="contained"
                color="warning"
                endIcon={<ArrowForwardRoundedIcon />}
                onClick={() => {
                  onClose();
                  onNavigateToStep(recommendedNextStep.route);
                }}
              >
                Go to {recommendedNextStep.title}
              </Button>
            </Paper>
          )}

          {/* Contextual Current Page Help */}
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              <HelpOutlineRoundedIcon fontSize="small" color="primary" />
              <Typography variant="subtitle2" fontWeight={700}>
                Current Page Guide: {pageHelp.title}
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {pageHelp.summary}
            </Typography>
            {pageHelp.recommendedOrder && (
              <Typography
                variant="caption"
                color="primary.main"
                fontWeight={600}
                sx={{ display: 'block', mb: 1 }}
              >
                {pageHelp.recommendedOrder}
              </Typography>
            )}
            <Stack spacing={0.5}>
              {pageHelp.tips.map((tip) => (
                <Typography key={tip} variant="caption" color="text.secondary">
                  • {tip}
                </Typography>
              ))}
            </Stack>
          </Paper>

          <Divider />

          {/* Pending Steps */}
          {pendingItems.length > 0 && (
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                Pending Steps ({pendingItems.length})
              </Typography>
              <Stack spacing={1.25}>
                {pendingItems.map((item) => (
                  <Paper
                    key={item.id}
                    variant="outlined"
                    sx={{
                      p: 1.75,
                      borderRadius: 2,
                      '&:hover': {
                        borderColor: theme.palette.primary.main,
                      },
                    }}
                  >
                    <Stack direction="row" spacing={1.25} alignItems="flex-start">
                      <RadioButtonUncheckedRoundedIcon
                        fontSize="small"
                        color="action"
                        sx={{ mt: 0.25 }}
                      />
                      <Box sx={{ flex: 1 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Typography variant="subtitle2" fontWeight={700}>
                            {item.title}
                          </Typography>
                          {item.optional && (
                            <Chip size="small" label="Optional" variant="outlined" />
                          )}
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                          {item.description}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}
                        >
                          Why: {item.whyItMatters}
                        </Typography>
                        <Button
                          size="small"
                          sx={{ mt: 1, px: 0 }}
                          endIcon={<ArrowForwardRoundedIcon fontSize="small" />}
                          onClick={() => {
                            onClose();
                            onNavigateToStep(item.route);
                          }}
                        >
                          Open Module
                        </Button>
                      </Box>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}

          {/* Completed Steps */}
          {completedItems.length > 0 && (
            <Box>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1.5 }}>
                Completed ({completedItems.length})
              </Typography>
              <Stack spacing={1}>
                {completedItems.map((item) => (
                  <Paper
                    key={item.id}
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: alpha(theme.palette.success.main, 0.04),
                      borderColor: alpha(theme.palette.success.main, 0.25),
                    }}
                  >
                    <Stack direction="row" spacing={1.25} alignItems="center">
                      <CheckCircleRoundedIcon fontSize="small" color="success" />
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="body2" fontWeight={600}>
                          {item.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.description}
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        onClick={() => {
                          onClose();
                          onNavigateToStep(item.route);
                        }}
                      >
                        View
                      </Button>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      </Box>
    </Drawer>
  );
};
