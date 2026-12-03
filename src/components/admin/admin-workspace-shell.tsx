'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import AdminSidebar from '@/components/admin/admin-sidebar';
import { DeliveryResponse } from '@/types/api';

type QuickConfirmHandler = (delivery: DeliveryResponse) => void;

interface AdminQuickConfirmContextValue {
  register: (handler: QuickConfirmHandler) => () => void;
  invoke: (delivery: DeliveryResponse) => boolean;
}

const AdminQuickConfirmContext =
  createContext<AdminQuickConfirmContextValue | null>(null);

export function useAdminQuickConfirm() {
  return useContext(AdminQuickConfirmContext);
}

export function useRegisterAdminQuickConfirm(handler: QuickConfirmHandler) {
  const ctx = useContext(AdminQuickConfirmContext);
  const handlerRef = useRef<QuickConfirmHandler>(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!ctx) return;
    return ctx.register((delivery) => {
      handlerRef.current(delivery);
    });
  }, [ctx]);
}

export default function AdminWorkspaceShell({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const registeredHandlerRef = useRef<QuickConfirmHandler | null>(null);

  const contextValue = useMemo<AdminQuickConfirmContextValue>(
    () => ({
      register: (handler) => {
        registeredHandlerRef.current = handler;
        return () => {
          if (registeredHandlerRef.current === handler) {
            registeredHandlerRef.current = null;
          }
        };
      },
      invoke: (delivery) => {
        if (!registeredHandlerRef.current) return false;
        registeredHandlerRef.current(delivery);
        return true;
      },
    }),
    []
  );

  return (
    <AdminQuickConfirmContext.Provider value={contextValue}>
      <div className="lezzat-shell">
        <AdminSidebar />
        <main className="lezzat-main">{children}</main>
      </div>
    </AdminQuickConfirmContext.Provider>
  );
}
