import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useNavigate } from 'react-router-dom';
import { DashboardAlertItem } from '../../services/dashboardService';

export const DashboardAlertsPanel = ({ alerts }: { alerts: DashboardAlertItem[] }) => {
  const navigate = useNavigate();

  if (alerts.length === 0) {
    return (
      <Paper
        variant="outlined"
        sx={{
          p: 2.25,
          borderRadius: 2.5,
          bgcolor: 'rgba(22, 163, 74, 0.04)',
          borderColor: 'rgba(22, 163, 74, 0.25)',
        }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center">
          <CheckCircleOutlineIcon color="success" />
          <Box>
            <Typography variant="subtitle2" fontWeight={700}>
              No critical operational exceptions
            </Typography>
            <Typography variant="caption" color="text.secondary">
              All monitored projects, SLAs, and attendance checkpoints look healthy for this period.
            </Typography>
          </Box>
        </Stack>
      </Paper>
    );
  }

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.75 }}>
        <Box>
          <Typography variant="h6">Important Attention</Typography>
          <Typography variant="caption" color="text.secondary">
            Actionable exceptions requiring management review
          </Typography>
        </Box>
        <Chip size="small" color="warning" label={`${alerts.length} active alert(s)`} />
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
          gap: 1.5,
        }}
      >
        {alerts.map((alert) => {
          const isHigh = alert.priority === 'high';
          const isMed = alert.priority === 'medium';
          return (
            <Box
              key={alert.id}
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: '1px solid',
                borderColor: isHigh
                  ? 'rgba(220, 38, 38, 0.3)'
                  : isMed
                    ? 'rgba(217, 119, 6, 0.3)'
                    : 'divider',
                bgcolor: isHigh
                  ? 'rgba(220, 38, 38, 0.03)'
                  : isMed
                    ? 'rgba(217, 119, 6, 0.03)'
                    : 'background.default',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ minWidth: 0 }}>
                {isHigh ? (
                  <ErrorOutlineIcon color="error" fontSize="small" sx={{ mt: 0.25 }} />
                ) : isMed ? (
                  <WarningAmberOutlinedIcon color="warning" fontSize="small" sx={{ mt: 0.25 }} />
                ) : (
                  <InfoOutlinedIcon color="info" fontSize="small" sx={{ mt: 0.25 }} />
                )}
                <Box sx={{ minWidth: 0 }}>
                  <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="subtitle2" fontWeight={700}>
                      {alert.title}
                    </Typography>
                    <Chip size="small" label={alert.count} color={isHigh ? 'error' : isMed ? 'warning' : 'info'} sx={{ height: 20, fontSize: 11, fontWeight: 700 }} />
                    <Chip size="small" variant="outlined" label={alert.module} sx={{ height: 20, fontSize: 11 }} />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.3 }}>
                    {alert.description}
                  </Typography>
                </Box>
              </Stack>
              <Button
                size="small"
                endIcon={<ArrowForwardIcon fontSize="small" />}
                onClick={() => navigate(alert.actionPath)}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                Inspect
              </Button>
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
};
