import { ReactNode } from 'react';
import { Box, Chip, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';

interface KpiMetricCardProps {
  label: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  deltaPct?: number | null;
  deltaLabel?: string;
  targetPct?: number;
  targetLabel?: string;
  accentColor?: string;
  icon?: ReactNode;
  onClick?: () => void;
}

export const KpiMetricCard = ({
  label,
  value,
  unit,
  subtitle,
  deltaPct,
  deltaLabel = 'vs prev period',
  targetPct,
  targetLabel,
  accentColor = '#1E40AF',
  icon,
  onClick,
}: KpiMetricCardProps) => {
  const showDelta = typeof deltaPct === 'number';
  const deltaPositive = (deltaPct ?? 0) > 0;
  const deltaZero = (deltaPct ?? 0) === 0;

  return (
    <Paper
      variant="outlined"
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      sx={{
        p: 2.25,
        borderRadius: 2.5,
        borderTop: `3px solid ${accentColor}`,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'box-shadow 150ms ease, transform 150ms ease',
        '&:hover': onClick
          ? {
              boxShadow: '0 6px 20px rgba(15, 23, 42, 0.08)',
              transform: 'translateY(-1px)',
            }
          : undefined,
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="caption"
            fontWeight={700}
            color="text.secondary"
            sx={{ textTransform: 'uppercase', letterSpacing: 0.4 }}
          >
            {label}
          </Typography>
          <Stack direction="row" alignItems="baseline" spacing={0.75} sx={{ mt: 0.75 }}>
            <Typography variant="h4" fontWeight={700} sx={{ lineHeight: 1.1 }}>
              {value}
            </Typography>
            {unit && (
              <Typography variant="body2" fontWeight={600} color="text.secondary">
                {unit}
              </Typography>
            )}
          </Stack>
        </Box>
        {icon && (
          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: 2,
              bgcolor: 'rgba(30, 64, 175, 0.08)',
              color: accentColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </Box>
        )}
      </Stack>

      {(subtitle || showDelta) && (
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{ mt: 1.25 }}
        >
          {subtitle && (
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          )}
          {showDelta && (
            <Chip
              size="small"
              icon={
                deltaZero ? (
                  <TrendingFlatIcon fontSize="inherit" />
                ) : deltaPositive ? (
                  <TrendingUpIcon fontSize="inherit" />
                ) : (
                  <TrendingDownIcon fontSize="inherit" />
                )
              }
              label={`${deltaPositive ? '+' : ''}${deltaPct}% ${deltaLabel}`}
              sx={{
                height: 22,
                fontSize: 11,
                fontWeight: 600,
                bgcolor: deltaZero
                  ? 'rgba(148,163,184,0.14)'
                  : deltaPositive
                    ? 'rgba(22,163,74,0.12)'
                    : 'rgba(220,38,38,0.1)',
                color: deltaZero ? 'text.secondary' : deltaPositive ? '#15803D' : '#B91C1C',
                '& .MuiChip-icon': { color: 'inherit', ml: 0.5 },
              }}
            />
          )}
        </Stack>
      )}

      {typeof targetPct === 'number' && (
        <Box sx={{ mt: 1.5 }}>
          <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">
              {targetLabel ?? 'Progress'}
            </Typography>
            <Typography variant="caption" fontWeight={700}>
              {Math.min(100, Math.max(0, Math.round(targetPct)))}%
            </Typography>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={Math.min(100, Math.max(0, targetPct))}
            sx={{ height: 6, borderRadius: 99, bgcolor: 'rgba(148, 163, 184, 0.2)' }}
          />
        </Box>
      )}
    </Paper>
  );
};
