import { useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';

export const usePermission = () => {
  const { user } = useAuth();

  const permissionSet = useMemo(
    () => new Set(user?.permissions ?? []),
    [user?.permissions]
  );

  const menuKeySet = useMemo(
    () => new Set(user?.menuKeys ?? []),
    [user?.menuKeys]
  );

  const hasPermission = useCallback(
    (key: string) => permissionSet.has(key),
    [permissionSet]
  );

  const hasAnyPermission = useCallback(
    (keys: string[]) => keys.some((k) => permissionSet.has(k)),
    [permissionSet]
  );

  const hasMenuKey = useCallback(
    (key: string) => menuKeySet.has(key),
    [menuKeySet]
  );

  return { hasPermission, hasAnyPermission, hasMenuKey };
};
