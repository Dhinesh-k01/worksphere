import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Outlet, useNavigate } from 'react-router-dom';
import { usePermission } from '../hooks/usePermission';

interface PermissionRouteProps {
  requiredPermissions?: string[];
  requiredAny?: string[];
}

export const PermissionRoute = ({
  requiredPermissions,
  requiredAny,
}: PermissionRouteProps) => {
  const { hasPermission, hasAnyPermission } = usePermission();
  const navigate = useNavigate();

  const passesAll =
    !requiredPermissions || requiredPermissions.every((p) => hasPermission(p));
  const passesAny = !requiredAny || hasAnyPermission(requiredAny);

  if (!passesAll || !passesAny) {
    return (
      <Box sx={{ maxWidth: 520, mx: 'auto', mt: 6 }}>
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 2 }}>
          <Stack spacing={2} alignItems="center">
            <LockOutlinedIcon color="error" sx={{ fontSize: 40 }} />
            <Typography variant="h6">Access Restricted</Typography>
            <Typography variant="body2" color="text.secondary">
              You do not have the required permissions to view this module.
            </Typography>
            <Button variant="outlined" onClick={() => navigate('/')}>
              Return to Overview
            </Button>
          </Stack>
        </Paper>
      </Box>
    );
  }

  return <Outlet />;
};
