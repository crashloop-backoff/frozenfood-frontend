import React from 'react';
import AdminWorkspaceShell from '@/components/admin/admin-workspace-shell';
import { AdminOrderMonitorProvider } from '@/components/admin/admin-order-monitor-provider';
import { AdminNewOrderBanner } from '@/components/admin/admin-order-alert';

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AdminOrderMonitorProvider>
      <AdminWorkspaceShell>
        <AdminNewOrderBanner />
        {children}
      </AdminWorkspaceShell>
    </AdminOrderMonitorProvider>
  );
}
