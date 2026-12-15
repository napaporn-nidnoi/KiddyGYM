import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import type { AuthRole } from '../types/auth';

export function RoleRoute({ allowedRole }: { allowedRole: AuthRole }) {
  const { role, profile, accessState } = useAuth();

  if (accessState !== 'authorized' || !profile || profile.status !== 'active') {
    return <Navigate to="/403" replace />;
  }

  if (role !== allowedRole) {
    return <Navigate to="/403" replace />;
  }

  return <Outlet />;
}
