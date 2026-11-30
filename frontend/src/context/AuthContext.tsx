import { ReactNode, useCallback, useEffect } from 'react';
import { setSessionExpiredHandler } from '../services/api';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  bootstrapAuth,
  clearAuth,
  loginUser,
  logoutUser,
  registerUser,
} from '../store/slices/authSlice';
import { clearDashboard } from '../store/slices/dashboardSlice';
import { fetchSystemMeta } from '../store/slices/metaSlice';
import { LoginInput, RegisterInput } from '../types/auth.types';

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const metaLoaded = useAppSelector((state) => state.meta.loaded);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      dispatch(clearAuth());
      dispatch(clearDashboard());
    });

    void dispatch(bootstrapAuth());

    return () => {
      setSessionExpiredHandler(null);
    };
  }, [dispatch]);

  useEffect(() => {
    if (user && !metaLoaded) {
      void dispatch(fetchSystemMeta());
    }
  }, [user, metaLoaded, dispatch]);

  return <>{children}</>;
};

export const useAuth = () => {
  const dispatch = useAppDispatch();
  const { user, isLoading } = useAppSelector((state) => state.auth);

  const login = useCallback(
    async (input: LoginInput) => {
      await dispatch(loginUser(input)).unwrap();
    },
    [dispatch]
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      await dispatch(registerUser(input)).unwrap();
    },
    [dispatch]
  );

  const logout = useCallback(async () => {
    await dispatch(logoutUser());
    dispatch(clearDashboard());
  }, [dispatch]);

  return {
    user,
    isAuthenticated: Boolean(user),
    isLoading,
    login,
    register,
    logout,
  };
};
