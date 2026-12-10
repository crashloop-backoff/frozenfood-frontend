import type { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/auth-store';
import { useCartStore } from '@/store/cart-store';
import { clearCheckoutDraft } from '@/store/checkout-store';
import {
  useAdminChatFeedStore,
  useChatStore,
  useCustomerChatFeedStore,
} from '@/store/chat-store';
import type {
  DeliveryResponse,
  OrderResponse,
  PaymentResponse,
} from '@/types/api';

const CHAT_STORAGE_KEY = 'ff_live_chat_messages_v1';
const ORDER_CACHE_PREFIX = 'lezzat-order-';

let registeredQueryClient: QueryClient | null = null;

export function registerQueryClient(client: QueryClient): void {
  registeredQueryClient = client;
}

export function getRegisteredQueryClient(): QueryClient | null {
  return registeredQueryClient;
}

export interface CachedOrderSessionPayload {
  ownerUserId: string;
  order?: OrderResponse;
  delivery?: DeliveryResponse | null;
  payment?: PaymentResponse | null;
}

/**
 * Menghapus seluruh cache order (`lezzat-order-*`) di sessionStorage & localStorage
 * agar data pesanan / gatewayRef tidak bocor ke akun berikutnya di browser bersama.
 */
export function clearOrderSessionCaches(): void {
  if (typeof window === 'undefined') return;

  const purgeStorage = (storage: Storage) => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(ORDER_CACHE_PREFIX)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((key) => storage.removeItem(key));
    } catch {
      // Abaikan error storage (mis. private mode)
    }
  };

  purgeStorage(window.sessionStorage);
  purgeStorage(window.localStorage);
}

/**
 * Menyimpan pratinjau order di sessionStorage dengan ikatan `ownerUserId`
 * sehingga tidak pernah dapat dibaca oleh sesi akun lain.
 */
export function saveCachedOrderSession(
  idOrder: string,
  ownerUserId: string | undefined | null,
  payload: Omit<CachedOrderSessionPayload, 'ownerUserId'>
): void {
  if (typeof window === 'undefined' || !idOrder || !ownerUserId) return;
  try {
    const wrapped: CachedOrderSessionPayload = {
      ownerUserId,
      ...payload,
    };
    window.sessionStorage.setItem(
      `${ORDER_CACHE_PREFIX}${idOrder}`,
      JSON.stringify(wrapped)
    );
  } catch {
    // Abaikan jika kuota sessionStorage penuh
  }
}

/**
 * Membaca cache order di sessionStorage HANYA jika `ownerUserId` cocok
 * persis dengan pengguna yang sedang login.
 */
export function readCachedOrderSession(
  idOrder: string,
  currentUserId: string | undefined | null
): CachedOrderSessionPayload | null {
  if (typeof window === 'undefined' || !idOrder || !currentUserId) {
    return null;
  }

  const key = `${ORDER_CACHE_PREFIX}${idOrder}`;
  try {
    // Hapus jejak legacy localStorage jika masih ada dari versi lama
    window.localStorage.removeItem(key);
  } catch {
    // Abaikan
  }

  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedOrderSessionPayload>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.ownerUserId || parsed.ownerUserId !== currentUserId) {
      return null;
    }
    return parsed as CachedOrderSessionPayload;
  } catch {
    return null;
  }
}

/**
 * Pembersihan sesi menyeluruh (terpusat) untuk seluruh titik logout & 401 Unauthorized:
 * - Bersihkan cache TanStack Query
 * - Reset Zustand auth, cart, dan chat mode
 * - Hapus token, persist storage auth/cart, chat lokal, dan semua cache order
 */
export function performCleanLogout(queryClient?: QueryClient | null): void {
  const client = queryClient ?? registeredQueryClient;
  try {
    client?.clear();
  } catch {
    // Abaikan
  }

  try {
    useChatStore.getState().setMode('minimized');
    useAdminChatFeedStore.getState().reset();
    useCustomerChatFeedStore.getState().reset();
  } catch {
    // Abaikan
  }

  try {
    clearCheckoutDraft({ resetSession: true });
  } catch {
    // Abaikan
  }

  try {
    useCartStore.getState().clearCart();
  } catch {
    // Abaikan
  }

  try {
    useAuthStore.getState().logout();
  } catch {
    // Abaikan
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('token');
      window.localStorage.removeItem('lezzat-auth-storage');
      window.localStorage.removeItem('lezzat-cart-storage');
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // Abaikan
    }
    clearOrderSessionCaches();
  }
}
