import React from 'react';
import { Loader2 } from 'lucide-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AdminLayout } from '../layouts/AdminLayout';
import { ParentLayout } from '../layouts/ParentLayout';
import { AbsencePage } from '../pages/admin/AbsencePage';
import { AdminDashboard } from '../pages/admin/AdminDashboard';
import { AttendancePage as AdminAttendancePage } from '../pages/admin/AttendancePage';
import { AuditPage } from '../pages/admin/AuditPage';
import { BookingsPage as AdminBookingsPage } from '../pages/admin/BookingsPage';
import { ChildrenPage } from '../pages/admin/ChildrenPage';
import { ClassesPage } from '../pages/admin/ClassesPage';
import { ClassRosterPage } from '../pages/admin/ClassRosterPage';
import { ClassTypesPage } from '../pages/admin/ClassTypesPage';
import { CoursesPage } from '../pages/admin/CoursesPage';
import { CreditsPage as AdminCreditsPage } from '../pages/admin/CreditsPage';
import { HelpPage as AdminHelpPage } from '../pages/admin/HelpPage';
import { ParentAccountsPage } from '../pages/admin/ParentAccountsPage';
import { ParentDetailPage } from '../pages/admin/ParentDetailPage';
import { PaymentsPage } from '../pages/admin/PaymentsPage';
import { ReportsPage } from '../pages/admin/ReportsPage';
import { SettingsPage as AdminSettingsPage } from '../pages/admin/SettingsPage';
import { AccessDeniedPage } from '../pages/auth/AccessDeniedPage';
import { NotFoundPage } from '../pages/auth/AuthPages';
import { LoginPage } from '../pages/auth/LoginPage';
import { SuspendedPage } from '../pages/auth/SuspendedPage';
import { AttendancePage as ParentAttendancePage } from '../pages/parent/AttendancePage';
import { ClassBookingPage } from '../pages/parent/ClassBookingPage';
import { ClassListPage } from '../pages/parent/ClassListPage';
import { CreditsPage as ParentLiveCreditsPage } from '../pages/parent/CreditsPage';
import { HelpPage as ParentHelpPage } from '../pages/parent/HelpPage';
import { MyChildrenPage } from '../pages/parent/MyChildrenPage';
import { ParentBookingsPage } from '../pages/parent/ParentBookingsPage';
import { ParentDashboard } from '../pages/parent/ParentDashboard';
import { ProfilePage } from '../pages/parent/ProfilePage';
import { TransactionsPage } from '../pages/parent/TransactionsPage';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';

function RootRedirect() {
  const { accessState, role } = useAuth();

  if (accessState === 'initializing' || accessState === 'resolvingAccess') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#E9F2EE] p-4">
        <div className="clay-card flex flex-col items-center rounded-[28px] p-8 text-center">
          <Loader2 className="h-9 w-9 animate-spin text-[#428D78]" aria-hidden="true" />
          <p className="mt-3 font-display text-[17px] font-semibold text-[#243B35]">
            กำลังตรวจสอบสิทธิ์
          </p>
        </div>
      </div>
    );
  }

  if (accessState === 'authorized' && role === 'admin') {
    return <Navigate to="/admin" replace />;
  }
  if (accessState === 'authorized' && role === 'parent') {
    return <Navigate to="/parent" replace />;
  }
  if (accessState === 'suspended') {
    return <Navigate to="/account-suspended" replace />;
  }
  if (accessState === 'denied') {
    return <Navigate to="/403" replace />;
  }
  return <Navigate to="/login" replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/403" element={<AccessDeniedPage />} />
      <Route path="/account-suspended" element={<SuspendedPage />} />

      {/* Protected Parent Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<RoleRoute allowedRole="parent" />}>
          <Route path="/parent" element={<ParentLayout />}>
            <Route index element={<ParentDashboard />} />
            <Route path="classes" element={<ClassListPage />} />
            <Route path="classes/:classId" element={<ClassBookingPage />} />
            <Route path="children" element={<MyChildrenPage />} />
            <Route path="credits" element={<ParentLiveCreditsPage />} />
            <Route path="bookings" element={<ParentBookingsPage />} />
            <Route path="attendance" element={<ParentAttendancePage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="help" element={<ParentHelpPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Protected Admin Routes */}
        <Route element={<RoleRoute allowedRole="admin" />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboard />} />
            <Route path="classes" element={<ClassesPage />} />
            <Route path="class-types" element={<ClassTypesPage />} />
            <Route path="attendance" element={<AdminAttendancePage />} />
            <Route path="attendance/:classId" element={<ClassRosterPage />} />
            <Route path="parents" element={<ParentAccountsPage />} />
            <Route path="parents/:parentId" element={<ParentDetailPage />} />
            <Route path="children" element={<ChildrenPage />} />
            <Route path="courses" element={<CoursesPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="credits" element={<AdminCreditsPage />} />
            <Route path="bookings" element={<AdminBookingsPage />} />
            <Route path="absence" element={<AbsencePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="help" element={<AdminHelpPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
