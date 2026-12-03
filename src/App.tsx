/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastHost } from './components/ToastHost';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { AdminAttendantsPage } from './pages/AdminAttendantsPage';
import { AdminReportsPage } from './pages/AdminReportsPage';
import { AdminSlotsPage } from './pages/AdminSlotsPage';
import { AttendantGatePage } from './pages/AttendantGatePage';
import { FlowchartPage } from './pages/FlowchartPage';
import { LoginPage } from './pages/LoginPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { ReservePage } from './pages/ReservePage';
import { SlotsPage } from './pages/SlotsPage';
import { useParkingStore } from './store/useParkingStore';
import type { UserRole } from './types/parking';

function defaultHomeForRole(role: UserRole): string {
  if (role === 'admin') return '/admin/reports';
  if (role === 'attendant') return '/gate';
  return '/slots';
}

function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: UserRole[];
}) {
  const user = useParkingStore((s) => s.user);
  const token = useParkingStore((s) => s.token);

  if (!user || !token) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={defaultHomeForRole(user.role)} replace />;
  }

  return <>{children}</>;
}

function PublicOnlyLogin() {
  const user = useParkingStore((s) => s.user);
  const token = useParkingStore((s) => s.token);

  if (user && token) {
    return <Navigate to={defaultHomeForRole(user.role)} replace />;
  }

  return <LoginPage />;
}

function FlowchartRoute() {
  const user = useParkingStore((s) => s.user);
  const token = useParkingStore((s) => s.token);

  if (user && token) {
    return (
      <Routes>
        <Route element={<WorkspaceLayout />}>
          <Route index element={<FlowchartPage />} />
        </Route>
      </Routes>
    );
  }

  return <FlowchartPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastHost />
      <Routes>
        <Route path="/login" element={<PublicOnlyLogin />} />
        <Route path="/flowchart" element={<FlowchartRoute />} />

        <Route
          element={
            <ProtectedRoute>
              <WorkspaceLayout />
            </ProtectedRoute>
          }
        >
          {/* Shared Live Status */}
          <Route path="/slots" element={<SlotsPage />} />

          {/* Driver Routes */}
          <Route
            path="/reserve"
            element={
              <ProtectedRoute allowedRoles={['driver', 'admin']}>
                <ReservePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reservations"
            element={
              <ProtectedRoute allowedRoles={['driver', 'admin']}>
                <ReservationsPage />
              </ProtectedRoute>
            }
          />

          {/* Parking Attendant Routes */}
          <Route
            path="/gate"
            element={
              <ProtectedRoute allowedRoles={['attendant', 'admin']}>
                <AttendantGatePage />
              </ProtectedRoute>
            }
          />

          {/* Parking Administrator Routes */}
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/slots"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminSlotsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/attendants"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminAttendantsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
