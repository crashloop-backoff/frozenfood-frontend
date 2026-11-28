'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { DeliveryResponse } from '@/types/api';

type QuickConfirmHandler = (delivery: DeliveryResponse) => void;

interface AdminOrderAlertContextValue {
  quickConfirmHandler: QuickConfirmHandler | null;
  registerQuickConfirm: (handler: QuickConfirmHandler | null) => void;
}

const AdminOrderAlertContext = createContext<AdminOrderAlertContextValue>({
  quickConfirmHandler: null,
  registerQuickConfirm: () => {},
});

export function AdminOrderAlertProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [quickConfirmHandler, setQuickConfirmHandler] =
    useState<QuickConfirmHandler | null>(null);

  const registerQuickConfirm = useCallback(
    (handler: QuickConfirmHandler | null) => {
      setQuickConfirmHandler(() => handler);
    },
    []
  );

  return (
    <AdminOrderAlertContext.Provider
      value={{ quickConfirmHandler, registerQuickConfirm }}
    >
      {children}
    </AdminOrderAlertContext.Provider>
  );
}

export function useAdminOrderAlertContext() {
  return useContext(AdminOrderAlertContext);
}

export function useRegisterQuickConfirm(handler: QuickConfirmHandler) {
  const { registerQuickConfirm } = useAdminOrderAlertContext();
  const handlerRef = useRef<QuickConfirmHandler>(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    registerQuickConfirm((delivery) => handlerRef.current(delivery));
    return () => registerQuickConfirm(null);
  }, [registerQuickConfirm]);
}
