import { create } from 'zustand';
import type { CheckoutStepId } from '@/components/checkout/checkout-stepper';
import {
  buildCartSignature,
  type CartItem,
} from '@/store/cart-store';
import type {
  DeliveryEstimateResponse,
  DeliveryResponse,
  DeliverySlot,
  OrderResponse,
  PaymentResponse,
} from '@/types/api';

export const CHECKOUT_DRAFT_STORAGE_KEY = 'lezzat-checkout-draft-v1';
export const CHECKOUT_DRAFT_TTL_MS = 15 * 60 * 1000;

const LEGACY_CHECKOUT_STORAGE_KEYS = [
  CHECKOUT_DRAFT_STORAGE_KEY,
  'lezzat-checkout-draft',
  'lezzat-checkout-storage',
  'checkout-draft',
  'pendingOrderId',
] as const;

const TERMINAL_CHECKOUT_STATUSES = new Set([
  'PAID',
  'LUNAS',
  'DIBAYAR',
  'SETTLEMENT',
  'COMPLETED',
  'SUCCESS',
  'DIPROSES',
  'DIKIRIM',
  'SELESAI',
  'CANCELLED',
  'CANCELED',
  'DIBATALKAN',
  'FAILED',
  'GAGAL',
  'EXPIRED',
  'KEDALUWARSA',
  'DENY',
]);

export function isTerminalCheckoutOrderStatus(
  status?: string | null
): boolean {
  if (!status) return false;
  return TERMINAL_CHECKOUT_STATUSES.has(status.trim().toUpperCase());
}

export interface CheckoutDeliveryDraft {
  alamatTujuan: string;
  latitudeTujuan: number;
  longitudeTujuan: number;
  catatan: string;
  hasSelectedPoint: boolean;
  resolvedLocationRingkas: string | null;
  estimate: DeliveryEstimateResponse | null;
  slotMode: 'SECEPATNYA' | 'SLOT';
  selectedSlot: DeliverySlot | null;
  selectedSlotDate: string;
  delivery: DeliveryResponse | null;
}

export interface CheckoutPaymentDraft {
  metodePay: 'QRIS' | 'TRANSFER';
  payment: PaymentResponse | null;
}

export interface CheckoutRecoveryDraft {
  pendingOrderId: string;
  pendingOrder: OrderResponse;
  snapshotItems: CartItem[];
  lockedOrder: boolean;
  checkoutStep: CheckoutStepId;
  errorBanner: string | null;
  draftDelivery: CheckoutDeliveryDraft;
  draftPayment: CheckoutPaymentDraft;
  cartSignature: string;
  userId: string;
  createdAt: number;
}

export type CheckoutDraftValidationFailureReason =
  | 'missing'
  | 'invalid_structure'
  | 'user_mismatch'
  | 'cart_mismatch'
  | 'expired';

export type CheckoutDraftValidationResult =
  | { valid: true; draft: CheckoutRecoveryDraft }
  | { valid: false; reason: CheckoutDraftValidationFailureReason };

function isValidRecoveryDraftStructure(
  candidate: unknown
): candidate is CheckoutRecoveryDraft {
  if (!candidate || typeof candidate !== 'object') return false;
  const draft = candidate as Partial<CheckoutRecoveryDraft>;

  if (
    typeof draft.pendingOrderId !== 'string' ||
    draft.pendingOrderId.trim().length === 0
  ) {
    return false;
  }

  if (
    !draft.pendingOrder ||
    typeof draft.pendingOrder !== 'object' ||
    typeof draft.pendingOrder.idOrder !== 'string' ||
    draft.pendingOrder.idOrder !== draft.pendingOrderId
  ) {
    return false;
  }

  if (
    typeof draft.cartSignature !== 'string' ||
    draft.cartSignature.trim().length === 0
  ) {
    return false;
  }

  if (typeof draft.userId !== 'string' || draft.userId.trim().length === 0) {
    return false;
  }

  if (
    typeof draft.createdAt !== 'number' ||
    !Number.isFinite(draft.createdAt) ||
    draft.createdAt <= 0
  ) {
    return false;
  }

  if (!Array.isArray(draft.snapshotItems) || draft.snapshotItems.length === 0) {
    return false;
  }

  if (
    !draft.draftDelivery ||
    typeof draft.draftDelivery !== 'object' ||
    typeof draft.draftDelivery.alamatTujuan !== 'string'
  ) {
    return false;
  }

  if (
    !draft.draftPayment ||
    typeof draft.draftPayment !== 'object' ||
    (draft.draftPayment.metodePay !== 'QRIS' &&
      draft.draftPayment.metodePay !== 'TRANSFER')
  ) {
    return false;
  }

  return true;
}

export function validateCheckoutRecoveryDraft(
  draft: unknown,
  params: {
    userId?: string | null;
    selectedItems: ReadonlyArray<CartItem>;
    now?: number;
  }
): CheckoutDraftValidationResult {
  if (!draft) {
    return { valid: false, reason: 'missing' };
  }

  if (!isValidRecoveryDraftStructure(draft)) {
    return { valid: false, reason: 'invalid_structure' };
  }

  if (!params.userId || draft.userId !== params.userId) {
    return { valid: false, reason: 'user_mismatch' };
  }

  const now = params.now ?? Date.now();
  const ageMs = now - draft.createdAt;
  if (ageMs < -60_000 || ageMs > CHECKOUT_DRAFT_TTL_MS) {
    return { valid: false, reason: 'expired' };
  }

  const activeCartSignature = buildCartSignature(params.selectedItems);
  if (!activeCartSignature || draft.cartSignature !== activeCartSignature) {
    return { valid: false, reason: 'cart_mismatch' };
  }

  return { valid: true, draft };
}

export function purgeCheckoutDraftStorage(): void {
  if (typeof window === 'undefined') return;

  const purge = (storage: Storage) => {
    try {
      for (const key of LEGACY_CHECKOUT_STORAGE_KEYS) {
        storage.removeItem(key);
      }
    } catch {
      // Abaikan error storage (mis. private mode / kuota diblokir)
    }
  };

  purge(window.sessionStorage);
  purge(window.localStorage);
}

export function writeStoredCheckoutDraft(draft: CheckoutRecoveryDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      CHECKOUT_DRAFT_STORAGE_KEY,
      JSON.stringify(draft)
    );
    window.localStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
  } catch {
    // Abaikan jika kuota sessionStorage penuh
  }
}

export function readStoredCheckoutDraft(): CheckoutRecoveryDraft | null {
  if (typeof window === 'undefined') return null;

  try {
    window.localStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
  } catch {
    // Abaikan
  }

  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidRecoveryDraftStructure(parsed)) {
      window.sessionStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      window.sessionStorage.removeItem(CHECKOUT_DRAFT_STORAGE_KEY);
    } catch {
      // Abaikan
    }
    return null;
  }
}

interface CheckoutDraftState {
  pendingOrderId: string | null;
  pendingOrder: OrderResponse | null;
  snapshotItems: CartItem[] | null;
  lockedOrder: boolean;
  checkoutStep: CheckoutStepId;
  errorBanner: string | null;
  draftDelivery: CheckoutDeliveryDraft | null;
  draftPayment: CheckoutPaymentDraft | null;
  cartSignature: string | null;
  userId: string | null;
  createdAt: number | null;
  sessionVersion: number;
  saveRecoveryDraft: (draft: CheckoutRecoveryDraft) => void;
  updateRecoveryError: (errorBanner: string | null) => void;
  updateRecoveryDelivery: (
    delivery: DeliveryResponse,
    syncedOrder?: OrderResponse
  ) => void;
  updateRecoveryPayment: (payment: PaymentResponse) => void;
  clearDraft: (options?: { resetSession?: boolean }) => void;
  bumpSessionVersion: () => void;
}

const INITIAL_DRAFT_FIELDS = {
  pendingOrderId: null,
  pendingOrder: null,
  snapshotItems: null,
  lockedOrder: false,
  checkoutStep: 1 as CheckoutStepId,
  errorBanner: null,
  draftDelivery: null,
  draftPayment: null,
  cartSignature: null,
  userId: null,
  createdAt: null,
};

function buildDraftFromState(
  state: CheckoutDraftState
): CheckoutRecoveryDraft | null {
  if (
    !state.pendingOrderId ||
    !state.pendingOrder ||
    !state.snapshotItems ||
    !state.draftDelivery ||
    !state.draftPayment ||
    !state.cartSignature ||
    !state.userId ||
    !state.createdAt
  ) {
    return null;
  }

  const candidate: CheckoutRecoveryDraft = {
    pendingOrderId: state.pendingOrderId,
    pendingOrder: state.pendingOrder,
    snapshotItems: state.snapshotItems,
    lockedOrder: state.lockedOrder,
    checkoutStep: state.checkoutStep,
    errorBanner: state.errorBanner,
    draftDelivery: state.draftDelivery,
    draftPayment: state.draftPayment,
    cartSignature: state.cartSignature,
    userId: state.userId,
    createdAt: state.createdAt,
  };

  return isValidRecoveryDraftStructure(candidate) ? candidate : null;
}

export const useCheckoutStore = create<CheckoutDraftState>()((set, get) => ({
  ...INITIAL_DRAFT_FIELDS,
  sessionVersion: 0,
  saveRecoveryDraft: (draft) => {
    writeStoredCheckoutDraft(draft);
    set({
      pendingOrderId: draft.pendingOrderId,
      pendingOrder: draft.pendingOrder,
      snapshotItems: draft.snapshotItems,
      lockedOrder: draft.lockedOrder,
      checkoutStep: draft.checkoutStep,
      errorBanner: draft.errorBanner,
      draftDelivery: draft.draftDelivery,
      draftPayment: draft.draftPayment,
      cartSignature: draft.cartSignature,
      userId: draft.userId,
      createdAt: draft.createdAt,
    });
  },
  updateRecoveryError: (errorBanner) => {
    const current = buildDraftFromState(get());
    if (!current) {
      set({ errorBanner });
      return;
    }
    const nextDraft: CheckoutRecoveryDraft = { ...current, errorBanner };
    writeStoredCheckoutDraft(nextDraft);
    set({ errorBanner });
  },
  updateRecoveryDelivery: (delivery, syncedOrder) => {
    const current = buildDraftFromState(get());
    if (!current) return;
    const nextOrder = syncedOrder ?? current.pendingOrder;
    const nextDeliveryDraft: CheckoutDeliveryDraft = {
      ...current.draftDelivery,
      delivery,
    };
    const nextDraft: CheckoutRecoveryDraft = {
      ...current,
      pendingOrder: nextOrder,
      draftDelivery: nextDeliveryDraft,
    };
    writeStoredCheckoutDraft(nextDraft);
    set({
      pendingOrder: nextOrder,
      draftDelivery: nextDeliveryDraft,
    });
  },
  updateRecoveryPayment: (payment) => {
    const current = buildDraftFromState(get());
    if (!current) return;
    const nextPaymentDraft: CheckoutPaymentDraft = {
      ...current.draftPayment,
      payment,
    };
    const nextDraft: CheckoutRecoveryDraft = {
      ...current,
      draftPayment: nextPaymentDraft,
    };
    writeStoredCheckoutDraft(nextDraft);
    set({
      draftPayment: nextPaymentDraft,
    });
  },
  clearDraft: (options) =>
    set((state) => ({
      ...INITIAL_DRAFT_FIELDS,
      sessionVersion: options?.resetSession
        ? state.sessionVersion + 1
        : state.sessionVersion,
    })),
  bumpSessionVersion: () =>
    set((state) => ({
      sessionVersion: state.sessionVersion + 1,
    })),
}));

/**
 * Mengambil draft recovery aktif dari store in-memory atau sessionStorage.
 */
export function getActiveCheckoutRecoveryDraft(): CheckoutRecoveryDraft | null {
  const inMemory = buildDraftFromState(useCheckoutStore.getState());
  if (inMemory) return inMemory;
  return readStoredCheckoutDraft();
}

/**
 * Membersihkan seluruh state recovery/draft checkout dari store maupun
 * sessionStorage/localStorage agar sesi checkout berikutnya selalu dimulai segar.
 */
export function clearCheckoutDraft(options?: { resetSession?: boolean }): void {
  purgeCheckoutDraftStorage();
  useCheckoutStore.getState().clearDraft(options);
}
