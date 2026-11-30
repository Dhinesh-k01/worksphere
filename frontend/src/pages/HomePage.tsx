import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import { ApiEnvelope, fetchHealthStatus, HealthData } from '../services/healthService';

export const HomePage = () => {
  const [health, setHealth] = useState<ApiEnvelope<HealthData> | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchHealthStatus();
      setHealth(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach backend API';
      setError(message);
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  return (
    <Box sx={{ maxWidth: 960 }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" gutterBottom>
          System Overview
        </Typography>
        <Typography variant="body1" color="text.secondary">
          WorkSphere Enterprise Operations Management Platform — Phase 1 Environment & API Connectivity
        </Typography>
      </Box>

      <Paper
        variant="outlined"
        sx={{
          p: 3,
          borderRadius: 2,
          borderColor: 'divider',
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
          sx={{ mb: 2.5 }}
        >
          <Box>
            <Typography variant="h6">Backend API Health Check</Typography>
            <Typography variant="body2" color="text.secondary">
              Live status from <code>GET /api/v1/health</code>
            </Typography>
          </Box>
          <Button
            variant="outlined"
            size="small"
            startIcon={<RefreshIcon />}
            onClick={loadHealth}
            disabled={loading}
          >
            Refresh Status
          </Button>
        </Stack>

        {loading && (
          <Stack spacing={1.5}>
            <Skeleton variant="rounded" height={32} width={180} />
            <Skeleton variant="rounded" height={24} width="60%" />
            <Skeleton variant="rounded" height={24} width="45%" />
          </Stack>
        )}

        {!loading && error && (
          <Alert severity="error" icon={<ErrorOutlineIcon />}>
            Backend connection failed: {error}
          </Alert>
        )}

        {!loading && !error && health && (
          <Stack spacing={2}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Chip
                icon={<CheckCircleOutlineIcon />}
                label={`Status: ${health.data.status}`}
                color="success"
                variant="outlined"
                size="small"
              />
              <Typography variant="body2" color="text.secondary">
                {health.message}
              </Typography>
            </Box>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' },
                gap: 2,
                pt: 1,
              }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Service
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {health.data.service}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Environment
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {health.data.environment}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Database
                </Typography>
                <Typography variant="body2" fontWeight={600} sx={{ textTransform: 'capitalize' }}>
                  {health.data.database?.status ?? 'unknown'}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Uptime
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {health.data.uptimeSeconds}s
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Version
                </Typography>
                <Typography variant="body2" fontWeight={600}>
                  {health.data.version}
                </Typography>
              </Box>
            </Box>
          </Stack>
        )}
      </Paper>
    </Box>
  );
};
