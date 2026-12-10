import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ProductCatalogResponse } from '@/types/api';
import { evaluateCartItemPricing, getProductStock } from '@/lib/utils';

export interface CartItem {
  product: ProductCatalogResponse;
  qty: number;
  selected: boolean;
}

export function isCartItemAvailable(
  item: Pick<CartItem, 'product'>
): boolean {
  return item.product.isActive !== false && getProductStock(item.product) > 0;
}

export function getSelectedCartItems(
  items: ReadonlyArray<CartItem>
): CartItem[] {
  return items.filter((item) => item.selected && isCartItemAvailable(item));
}

export type CartSignatureItemInput =
  | CartItem
  | { productId: string; quantity: number };

/**
 * Membangun fingerprint deterministik dari daftar item keranjang terpilih:
 * urutkan berdasarkan `productId` lalu gabungkan dalam format `productId:quantity`.
 */
export function buildCartSignature(
  items: ReadonlyArray<CartSignatureItemInput>
): string {
  if (!Array.isArray(items) || items.length === 0) return '';

  const qtyByProductId = new Map<string, number>();

  for (const entry of items) {
    let productId = '';
    let rawQty = 1;

    if ('product' in entry) {
      productId = (entry.product?.idProduk ?? '').trim();
      rawQty = entry.qty;
    } else {
      productId = (entry.productId ?? '').trim();
      rawQty = entry.quantity;
    }

    if (!productId) continue;

    const safeQty =
      typeof rawQty === 'number' && !Number.isNaN(rawQty) && rawQty >= 1
        ? Math.floor(rawQty)
        : 1;

    qtyByProductId.set(productId, (qtyByProductId.get(productId) ?? 0) + safeQty);
  }

  if (qtyByProductId.size === 0) return '';

  return Array.from(qtyByProductId.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([productId, quantity]) => `${productId}:${quantity}`)
    .join('|');
}

function normalizeCartItems(rawItems: unknown): CartItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .filter(
      (
        entry
      ): entry is Partial<CartItem> & { product: ProductCatalogResponse } =>
        Boolean(
          entry &&
            typeof entry === 'object' &&
            'product' in entry &&
            entry.product &&
            typeof entry.product === 'object' &&
            'idProduk' in entry.product
        )
    )
    .map((entry) => {
      const stock = getProductStock(entry.product);
      const available = entry.product.isActive !== false && stock > 0;
      const rawQty =
        typeof entry.qty === 'number' && !Number.isNaN(entry.qty)
          ? Math.floor(entry.qty)
          : 1;
      const clampedQty = available
        ? Math.max(1, Math.min(rawQty, stock))
        : Math.max(1, rawQty);
      const selected = available
        ? typeof entry.selected === 'boolean'
          ? entry.selected
          : true
        : false;

      return {
        product: entry.product,
        qty: clampedQty,
        selected,
      };
    });
}

interface CartState {
  items: CartItem[];
  addItem: (product: ProductCatalogResponse, qty?: number) => void;
  toggleSelectItem: (productId: string) => void;
  toggleSelectAll: (checked: boolean) => void;
  updateQuantity: (productId: string, qty: number) => void;
  updateQty: (idProduk: string, qty: number) => void;
  removeItem: (productId: string) => void;
  removeItems: (productIds: string[]) => void;
  clearCart: () => void;
  getTotalItems: () => number;
  getSubtotal: (tipeAkun?: string) => number;
  getOriginalSubtotal: () => number;
  getTotalSaved: (tipeAkun?: string) => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      addItem: (product, qty = 1) =>
        set((state) => {
          const maxStock = getProductStock(product);
          const safeAddQty =
            Number.isNaN(qty) || qty < 1 ? 1 : Math.floor(qty);
          if (product.isActive === false || maxStock <= 0) return state;

          const existingIndex = state.items.findIndex(
            (item) => item.product.idProduk === product.idProduk
          );

          if (existingIndex > -1) {
            const updatedItems = [...state.items];
            const prevItem = updatedItems[existingIndex];
            const prevQty = Number.isNaN(prevItem.qty) ? 0 : prevItem.qty;
            const newQty = Math.max(1, Math.min(prevQty + safeAddQty, maxStock));
            updatedItems[existingIndex] = {
              ...prevItem,
              product,
              qty: newQty,
              selected: true,
            };
            return { items: updatedItems };
          }

          return {
            items: [
              ...state.items,
              {
                product,
                qty: Math.max(1, Math.min(safeAddQty, maxStock)),
                selected: true,
              },
            ],
          };
        }),
      toggleSelectItem: (productId) =>
        set((state) => {
          const idx = state.items.findIndex(
            (item) => item.product.idProduk === productId
          );
          if (idx === -1) return state;

          const target = state.items[idx];
          const available = isCartItemAvailable(target);
          const nextSelected = available ? !target.selected : false;
          if (nextSelected === target.selected) return state;

          const updatedItems = [...state.items];
          updatedItems[idx] = { ...target, selected: nextSelected };
          return { items: updatedItems };
        }),
      toggleSelectAll: (checked) =>
        set((state) => {
          let changed = false;
          const updatedItems = state.items.map((item) => {
            const nextSelected = checked ? isCartItemAvailable(item) : false;
            if (nextSelected !== item.selected) {
              changed = true;
              return { ...item, selected: nextSelected };
            }
            return item;
          });
          return changed ? { items: updatedItems } : state;
        }),
      updateQuantity: (productId, qty) =>
        set((state) => {
          const idx = state.items.findIndex(
            (item) => item.product.idProduk === productId
          );
          if (idx === -1) return state;

          const target = state.items[idx];
          const maxStock = getProductStock(target.product);
          if (target.product.isActive === false || maxStock <= 0) {
            if (!target.selected) return state;
            const updatedItems = [...state.items];
            updatedItems[idx] = { ...target, selected: false };
            return { items: updatedItems };
          }

          const safeQty = Number.isNaN(qty) ? 1 : Math.floor(qty);
          const clampedQty = Math.max(1, Math.min(safeQty, maxStock));
          if (clampedQty === target.qty) return state;

          const updatedItems = [...state.items];
          updatedItems[idx] = { ...target, qty: clampedQty };
          return { items: updatedItems };
        }),
      updateQty: (idProduk, qty) =>
        set((state) => {
          const safeQty = Number.isNaN(qty) ? 1 : Math.floor(qty);
          if (safeQty <= 0) {
            const exists = state.items.some(
              (item) => item.product.idProduk === idProduk
            );
            if (!exists) return state;
            return {
              items: state.items.filter(
                (item) => item.product.idProduk !== idProduk
              ),
            };
          }
          let changed = false;
          const updatedItems = state.items.map((item) => {
            if (item.product.idProduk !== idProduk) return item;
            const maxStock = getProductStock(item.product);
            const clampedQty =
              maxStock > 0 ? Math.max(1, Math.min(safeQty, maxStock)) : item.qty;
            if (clampedQty === item.qty) return item;
            changed = true;
            return { ...item, qty: clampedQty };
          });
          return changed ? { items: updatedItems } : state;
        }),
      removeItem: (productId) =>
        set((state) => {
          const nextItems = state.items.filter(
            (item) => item.product.idProduk !== productId
          );
          if (nextItems.length === state.items.length) return state;
          return { items: nextItems };
        }),
      removeItems: (productIds) =>
        set((state) => {
          if (!Array.isArray(productIds) || productIds.length === 0) {
            return state;
          }
          const idSet = new Set(productIds);
          const nextItems = state.items.filter(
            (item) => !idSet.has(item.product.idProduk)
          );
          if (nextItems.length === state.items.length) return state;
          return { items: nextItems };
        }),
      clearCart: () =>
        set((state) => (state.items.length === 0 ? state : { items: [] })),
      getTotalItems: () =>
        get().items.reduce(
          (sum, item) => sum + (Number.isNaN(item.qty) ? 1 : item.qty),
          0
        ),
      getSubtotal: (tipeAkun) =>
        get().items.reduce((total, item) => {
          const evalPrice = evaluateCartItemPricing(
            item.product,
            item.qty,
            tipeAkun
          );
          return total + evalPrice.finalSubtotal;
        }, 0),
      getOriginalSubtotal: () =>
        get().items.reduce((total, item) => {
          const evalPrice = evaluateCartItemPricing(item.product, item.qty);
          return total + evalPrice.originalSubtotal;
        }, 0),
      getTotalSaved: (tipeAkun) =>
        get().items.reduce((total, item) => {
          const evalPrice = evaluateCartItemPricing(
            item.product,
            item.qty,
            tipeAkun
          );
          return total + evalPrice.savedAmount;
        }, 0),
    }),
    {
      name: 'lezzat-cart-storage',
      partialize: (state) => ({ items: state.items }),
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<CartState> | undefined;
        return {
          ...currentState,
          ...(persisted ?? {}),
          items: normalizeCartItems(persisted?.items),
        };
      },
    }
  )
);