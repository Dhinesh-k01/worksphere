import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  alpha,
  Box,
  Button,
  Chip,
  IconButton,
  keyframes,
  Paper,
  Portal,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import NearMeRoundedIcon from '@mui/icons-material/NearMeRounded';
import { OnboardingTourStep } from '../../config/onboardingTourConfig';

interface GuidedTourOverlayProps {
  open: boolean;
  steps: OnboardingTourStep[];
  currentStepIndex: number;
  currentPathname: string;
  onNavigate: (route: string) => void;
  onExpandSidebarGroup: (groupId: string) => void;
  onEnsureMobileSidebar?: (open: boolean) => void;
  onStepChange: (nextIndex: number, stepId?: string) => void;
  onSkip: () => void;
  onFinish: (lastStepId?: string) => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const pulsePointer = keyframes`
  0%, 100% {
    transform: translate(0, 0) scale(1);
  }
  50% {
    transform: translate(-5px, -5px) scale(1.1);
  }
`;

const TOOLTIP_WIDTH = 360;
const SPOTLIGHT_PADDING = 6;

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({
  open,
  steps,
  currentStepIndex,
  currentPathname,
  onNavigate,
  onExpandSidebarGroup,
  onEnsureMobileSidebar,
  onStepChange,
  onSkip,
  onFinish,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [missingTarget, setMissingTarget] = useState(false);

  const safeIndex = Math.min(Math.max(0, currentStepIndex), Math.max(0, steps.length - 1));
  const step = steps[safeIndex];

  const measureTarget = useCallback(() => {
    if (!open || !step) {
      setTargetRect(null);
      return false;
    }
    const el = document.querySelector(step.targetSelector) as HTMLElement | null;
    if (!el) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return false;
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });

    const updated = el.getBoundingClientRect();
    setTargetRect({
      top: Math.max(4, updated.top - SPOTLIGHT_PADDING),
      left: Math.max(4, updated.left - SPOTLIGHT_PADDING),
      width: updated.width + SPOTLIGHT_PADDING * 2,
      height: updated.height + SPOTLIGHT_PADDING * 2,
    });
    setMissingTarget(false);
    return true;
  }, [open, step]);

  // Expand sidebar group, open mobile drawer if targeting a sidebar menu item, and navigate if needed.
  useEffect(() => {
    if (!open || !step) return;

    setMissingTarget(false);

    if (step.sidebarGroupId) {
      onExpandSidebarGroup(step.sidebarGroupId);
      if (isMobile && onEnsureMobileSidebar) {
        onEnsureMobileSidebar(true);
      }
    } else if (isMobile && onEnsureMobileSidebar) {
      onEnsureMobileSidebar(false);
    }

    if (step.route && !currentPathname.startsWith(step.route)) {
      onNavigate(step.route);
    }
  }, [
    open,
    step,
    currentPathname,
    isMobile,
    onExpandSidebarGroup,
    onEnsureMobileSidebar,
    onNavigate,
  ]);

  // Wait for target element to render (handles route changes & Collapse transitions)
  useEffect(() => {
    if (!open || !step) return;

    let attempts = 0;
    const maxAttempts = 20;
    let timerId: number | undefined;

    const tryMeasure = () => {
      if (measureTarget()) {
        return;
      }
      attempts += 1;
      if (attempts < maxAttempts) {
        timerId = window.setTimeout(tryMeasure, 100);
      } else {
        setTargetRect(null);
        setMissingTarget(true);
      }
    };

    tryMeasure();

    const handleResizeOrScroll = () => {
      measureTarget();
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);

    return () => {
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
    };
  }, [open, step, measureTarget]);

  // Keyboard shortcuts (Escape to skip, Left/Right arrows to step)
  useEffect(() => {
    if (!open || !step) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      } else if (e.key === 'ArrowRight') {
        if (safeIndex < steps.length - 1) {
          onStepChange(safeIndex + 1, step.id);
        } else {
          onFinish(step.id);
        }
      } else if (e.key === 'ArrowLeft' && safeIndex > 0) {
        onStepChange(safeIndex - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, step, safeIndex, steps.length, onSkip, onStepChange, onFinish]);

  const tooltipPosition = useMemo(() => {
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;
    const cardW = Math.min(TOOLTIP_WIDTH, viewportW - 24);

    if (isMobile || !targetRect || missingTarget || step?.placement === 'center') {
      return {
        top: Math.max(16, viewportH - 310),
        left: Math.max(12, (viewportW - cardW) / 2),
        width: cardW,
      };
    }

    const placement = step?.placement || 'right';
    let top = targetRect.top;
    let left = targetRect.left + targetRect.width + 16;

    if (placement === 'right') {
      left = targetRect.left + targetRect.width + 16;
      top = Math.min(Math.max(16, targetRect.top - 12), viewportH - 290);
      if (left + cardW > viewportW - 16) {
        left = Math.max(16, targetRect.left - cardW - 16);
      }
    } else if (placement === 'left') {
      left = Math.max(16, targetRect.left - cardW - 16);
      top = Math.min(Math.max(16, targetRect.top - 12), viewportH - 290);
    } else if (placement === 'bottom') {
      top = targetRect.top + targetRect.height + 16;
      left = Math.min(Math.max(16, targetRect.left + targetRect.width / 2 - cardW / 2), viewportW - cardW - 16);
      if (top + 270 > viewportH - 16) {
        top = Math.max(16, targetRect.top - 280);
      }
    } else if (placement === 'top') {
      top = Math.max(16, targetRect.top - 280);
      left = Math.min(Math.max(16, targetRect.left + targetRect.width / 2 - cardW / 2), viewportW - cardW - 16);
    }

    return { top, left, width: cardW };
  }, [isMobile, targetRect, missingTarget, step]);

  if (!open || !step || steps.length === 0) {
    return null;
  }

  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;

  return (
    <Portal>
      <Box
        role="dialog"
        aria-modal="true"
        aria-label={`Guided tour step ${safeIndex + 1} of ${steps.length}`}
        sx={{
          position: 'fixed',
          inset: 0,
          zIndex: theme.zIndex.modal + 20,
          pointerEvents: 'none',
        }}
      >
        {/* Dimmed backdrop when target is missing or centered */}
        {(!targetRect || missingTarget) && (
          <Box
            sx={{
              position: 'fixed',
              inset: 0,
              bgcolor: 'rgba(15, 23, 42, 0.58)',
              pointerEvents: 'auto',
            }}
          />
        )}

        {/* Spotlight cutout around target element */}
        {targetRect && !missingTarget && (
          <>
            <Box
              sx={{
                position: 'fixed',
                top: targetRect.top,
                left: targetRect.left,
                width: targetRect.width,
                height: targetRect.height,
                borderRadius: 2,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58)',
                border: `2px solid ${theme.palette.primary.main}`,
                outline: `4px solid ${alpha(theme.palette.primary.main, 0.28)}`,
                transition: 'all 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                pointerEvents: 'none',
              }}
            />

            {/* Animated pointer arrow */}
            <Box
              sx={{
                position: 'fixed',
                top: Math.max(8, targetRect.top - 22),
                left: Math.min(
                  window.innerWidth - 36,
                  targetRect.left + targetRect.width - 6
                ),
                color: theme.palette.warning.main,
                filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.35))',
                animation: `${pulsePointer} 1.3s ease-in-out infinite`,
                pointerEvents: 'none',
              }}
            >
              <NearMeRoundedIcon sx={{ fontSize: 28, transform: 'rotate(180deg)' }} />
            </Box>
          </>
        )}

        {/* Tooltip card */}
        <Paper
          elevation={12}
          sx={{
            position: 'fixed',
            top: tooltipPosition.top,
            left: tooltipPosition.left,
            width: tooltipPosition.width,
            p: 2.5,
            borderRadius: 3,
            pointerEvents: 'auto',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.25)}`,
            transition: 'top 200ms ease, left 200ms ease',
          }}
        >
          <Stack spacing={1.5}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip
                  size="small"
                  color="primary"
                  label={`Step ${safeIndex + 1} of ${steps.length}`}
                  sx={{ fontWeight: 700 }}
                />
                {step.optional && (
                  <Chip size="small" label="Optional" variant="outlined" />
                )}
              </Stack>
              <IconButton size="small" aria-label="Skip guided tour" onClick={onSkip}>
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Stack>

            <Typography variant="subtitle1" fontWeight={700}>
              {step.title}
            </Typography>

            <Typography variant="body2" color="text.secondary">
              {step.description}
            </Typography>

            <Box
              sx={{
                p: 1.25,
                borderRadius: 1.75,
                bgcolor: alpha(theme.palette.info.main, 0.08),
                display: 'flex',
                gap: 1,
                alignItems: 'flex-start',
              }}
            >
              <InfoOutlinedIcon
                fontSize="small"
                color="info"
                sx={{ mt: 0.15, flexShrink: 0 }}
              />
              <Typography variant="caption" color="text.secondary">
                <strong>Why this matters:</strong> {step.whyItMatters}
              </Typography>
            </Box>

            {missingTarget && (
              <Typography variant="caption" color="warning.main">
                This element is currently collapsed or unavailable in your current viewport—you can
                still continue to the next step.
              </Typography>
            )}

            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{ pt: 0.5 }}
            >
              <Button size="small" color="inherit" onClick={onSkip}>
                Skip
              </Button>

              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<ArrowBackRoundedIcon />}
                  disabled={isFirst}
                  onClick={() => onStepChange(safeIndex - 1)}
                >
                  Previous
                </Button>

                {isLast ? (
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    endIcon={<CheckCircleOutlineRoundedIcon />}
                    onClick={() => onFinish(step.id)}
                  >
                    Finish
                  </Button>
                ) : (
                  <Button
                    size="small"
                    variant="contained"
                    endIcon={<ArrowForwardRoundedIcon />}
                    onClick={() => onStepChange(safeIndex + 1, step.id)}
                  >
                    Next
                  </Button>
                )}
              </Stack>
            </Stack>
          </Stack>
        </Paper>
      </Box>
    </Portal>
  );
};
