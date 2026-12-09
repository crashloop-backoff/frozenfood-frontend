'use client';

import React, { Suspense, useMemo, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Package,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  AlertCircle,
  Snowflake,
  Info,
  X,
  Layers,
  Calendar,
  BellRing,
  Tag,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { formatRupiah, getErrorMessage, getProductStock } from '@/lib/utils';
import {
  formatMarginPersen,
  formatTanggalPendekTahun,
  getTodayWibYmd,
  shiftYmd,
} from '@/lib/dashboard-report';
import { resolveProductImageUrl } from '@/components/shop/product-card';
import ExpiryAlertPanel, {
  splitAndDeduplicateExpiryAlerts,
  type ExpiryAlertItem,
} from '@/components/admin/expiry-alert-panel';
import {
  ProductFormDrawer,
  formatWeightDisplay,
} from '@/components/admin/products/product-form-drawer';
import { BatchFormDrawer } from '@/components/admin/products/batch-form-drawer';
import { TieringDrawer } from '@/components/admin/products/tiering-drawer';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TablePagination } from '@/components/ui/table-pagination';
import { ToastStack, useToast } from '@/components/ui/toast-banner';
import type {
  AdminProductResponse,
  ProductCatalogResponse,
  ProductBatchResponse,
} from '@/types/api';

type ProductsTab = 'katalog' | 'batch' | 'kedaluwarsa';
type ProductStatusFilter =
  | 'ALL'
  | 'AVAILABLE'
  | 'PROMO'
  | 'OUT_OF_STOCK'
  | 'INACTIVE'
  | 'NO_MODAL';

const PRODUCTS_PAGE_SIZE = 10;
const BATCHES_PAGE_SIZE = 10;

const noopSubscribe = () => () => {};

function useTodayWibYmdClient(): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => getTodayWibYmd(),
    () => null
  );
}

function parseTabParam(raw: string | null): ProductsTab {
  if (raw === 'batch' || raw === 'kedaluwarsa') return raw;
  return 'katalog';
}

function parseProductFilterParam(raw: string | null): ProductStatusFilter {
  const normalized = (raw || '').trim().toLowerCase();
  if (normalized === 'no-modal' || normalized === 'no_modal') {
    return 'NO_MODAL';
  }
  if (normalized === 'available') return 'AVAILABLE';
  if (normalized === 'promo') return 'PROMO';
  if (normalized === 'out-of-stock' || normalized === 'out_of_stock') {
    return 'OUT_OF_STOCK';
  }
  if (normalized === 'inactive') return 'INACTIVE';
  return 'ALL';
}

function serializeProductFilterParam(val: ProductStatusFilter): string | null {
  if (val === 'NO_MODAL') return 'no-modal';
  if (val === 'AVAILABLE') return 'available';
  if (val === 'PROMO') return 'promo';
  if (val === 'OUT_OF_STOCK') return 'out-of-stock';
  if (val === 'INACTIVE') return 'inactive';
  return null;
}

function AdminProductsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toasts, pushToast, dismissToast } = useToast();

  const activeTab = parseTabParam(searchParams.get('tab'));
  const productStatusFilter = parseProductFilterParam(
    searchParams.get('filter')
  );

  const setActiveTab = (tab: ProductsTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === 'katalog') {
      params.delete('tab');
    } else {
      params.set('tab', tab);
      params.delete('filter');
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const todayWibYmd = useTodayWibYmdClient();
  const nowMs = useMemo(
    () => (todayWibYmd ? Date.parse(`${todayWibYmd}T00:00:00+07:00`) : null),
    [todayWibYmd]
  );
  const minExpDate = useMemo(
    () => (todayWibYmd ? shiftYmd(todayWibYmd, 1) : ''),
    [todayWibYmd]
  );

  // Filter & Paginasi Katalog Produk
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] =
    useState<string>('ALL');
  const [productPage, setProductPage] = useState<number>(1);

  const setProductStatusFilter = (nextFilter: ProductStatusFilter) => {
    const params = new URLSearchParams(searchParams.toString());
    const serialized = serializeProductFilterParam(nextFilter);
    if (serialized) {
      params.set('filter', serialized);
    } else {
      params.delete('filter');
    }
    setProductPage(1);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Filter & Paginasi Batch Stok
  const [batchSearchKeyword, setBatchSearchKeyword] = useState<string>('');
  const [batchStatusFilter, setBatchStatusFilter] = useState<
    'ALL' | 'NEAR_EXPIRY' | 'PROMO' | 'AVAILABLE' | 'EMPTY'
  >('ALL');
  const [selectedBatchFilterProduct, setSelectedBatchFilterProduct] =
    useState<string>('');
  const [batchPage, setBatchPage] = useState<number>(1);

  // State Drawers & ConfirmDialogs
  const [isProductDrawerOpen, setIsProductDrawerOpen] =
    useState<boolean>(false);
  const [editingProduct, setEditingProduct] =
    useState<AdminProductResponse | null>(null);
  const [deleteProductTarget, setDeleteProductTarget] =
    useState<AdminProductResponse | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState<boolean>(false);

  const [isBatchDrawerOpen, setIsBatchDrawerOpen] = useState<boolean>(false);
  const [editingBatch, setEditingBatch] = useState<ProductBatchResponse | null>(
    null
  );
  const [preselectedBatchProductId, setPreselectedBatchProductId] =
    useState<string>('');
  const [deleteBatchTarget, setDeleteBatchTarget] =
    useState<ProductBatchResponse | null>(null);
  const [isDeletingBatch, setIsDeletingBatch] = useState<boolean>(false);

  const [tieringTargetProduct, setTieringTargetProduct] =
    useState<ProductCatalogResponse | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);

  // 1. Katalog Produk Admin
  const {
    data: products = [],
    isLoading,
    isFetching: isFetchingProducts,
    isError,
    error,
    refetch,
  } = useQuery<AdminProductResponse[]>({
    queryKey: ['admin-products'],
    queryFn: async () => {
      const res = await api.get<AdminProductResponse[]>('/api/admin/products');
      return res.data;
    },
  });

  // 2. Batch Stok
  const {
    data: batches = [],
    isLoading: isLoadingBatches,
    isFetching: isFetchingBatches,
    isError: isErrorBatches,
    error: errorBatches,
    refetch: refetchBatches,
  } = useQuery<ProductBatchResponse[]>({
    queryKey: ['admin-batches', selectedBatchFilterProduct],
    queryFn: async () => {
      const params = selectedBatchFilterProduct
        ? { productId: selectedBatchFilterProduct }
        : undefined;
      const res = await api.get<ProductBatchResponse[]>(
        '/api/inventory/batches',
        { params }
      );
      return res.data;
    },
  });

  // 3. Jumlah Peringatan Aktif (berbagi cache key & logika deduplikasi dengan ExpiryAlertPanel)
  const { data: rawExpiryAlerts = [] } = useQuery<ExpiryAlertItem[]>({
    queryKey: ['admin-expiry-alerts'],
    queryFn: async () => {
      const res = await api.get<ExpiryAlertItem[]>('/api/inventory/alerts', {
        params: { unresolvedOnly: false },
      });
      return Array.isArray(res.data) ? res.data : [];
    },
    refetchInterval: 30000,
  });

  const activeAlertsCount = useMemo(
    () => splitAndDeduplicateExpiryAlerts(rawExpiryAlerts).activeAlerts.length,
    [rawExpiryAlerts]
  );
  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.kategori && p.kategori.trim()) {
        set.add(p.kategori.trim());
      }
    });
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();

    return products.filter((p) => {
      if (
        selectedCategoryFilter !== 'ALL' &&
        (p.kategori || '').toLowerCase() !==
          selectedCategoryFilter.toLowerCase()
      ) {
        return false;
      }

      const stock = getProductStock(p);
      const hasPromoOrTier =
        Boolean(p.isClearance) ||
        Boolean(p.tieringPrices && p.tieringPrices.length > 0);

      if (productStatusFilter === 'AVAILABLE' && stock <= 0) return false;
      if (productStatusFilter === 'PROMO' && !hasPromoOrTier) return false;
      if (productStatusFilter === 'OUT_OF_STOCK' && stock > 0) return false;
      if (productStatusFilter === 'INACTIVE' && p.isActive !== false)
        return false;
      if (
        productStatusFilter === 'NO_MODAL' &&
        p.hargaModal !== null &&
        p.hargaModal !== undefined
      ) {
        return false;
      }

      if (!kw) return true;

      return (
        p.namaProduk.toLowerCase().includes(kw) ||
        p.idProduk.toLowerCase().includes(kw) ||
        (p.kategori && p.kategori.toLowerCase().includes(kw)) ||
        (p.deskripsiProduk && p.deskripsiProduk.toLowerCase().includes(kw))
      );
    });
  }, [products, searchKeyword, selectedCategoryFilter, productStatusFilter]);

  const filteredBatches = useMemo(() => {
    const kw = batchSearchKeyword.trim().toLowerCase();

    return batches.filter((b) => {
      const expMs = Date.parse(b.tanggalExp);
      const diffDays =
        nowMs !== null && !Number.isNaN(expMs)
          ? Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24))
          : 999;

      const isExpired = nowMs !== null && diffDays < 0;
      const isNearExpiry = nowMs !== null && diffDays >= 0 && diffDays <= 30;
      const hasPromo =
        (b.diskon !== null && b.diskon !== undefined && Number(b.diskon) > 0) ||
        (b.hargaOverride !== null &&
          b.hargaOverride !== undefined &&
          Number(b.hargaOverride) > 0);

      if (batchStatusFilter === 'NEAR_EXPIRY' && !isNearExpiry) return false;
      if (batchStatusFilter === 'PROMO' && !hasPromo) return false;
      if (
        batchStatusFilter === 'AVAILABLE' &&
        (b.stokOnline <= 0 || isExpired)
      ) {
        return false;
      }
      if (batchStatusFilter === 'EMPTY' && b.stokOnline > 0 && !isExpired) {
        return false;
      }

      if (!kw) return true;

      return (
        String(b.idProdBatch || '')
          .toLowerCase()
          .includes(kw) ||
        String(b.namaProduk || '')
          .toLowerCase()
          .includes(kw) ||
        String(b.productId || '')
          .toLowerCase()
          .includes(kw) ||
        String(b.tanggalExp || '')
          .toLowerCase()
          .includes(kw) ||
        formatTanggalPendekTahun(b.tanggalExp).toLowerCase().includes(kw)
      );
    });
  }, [batches, batchSearchKeyword, batchStatusFilter, nowMs]);

  const totalProductPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / PRODUCTS_PAGE_SIZE)
  );
  const safeProductPage = Math.min(productPage, totalProductPages);
  const paginatedProducts = useMemo(() => {
    const start = (safeProductPage - 1) * PRODUCTS_PAGE_SIZE;
    return filteredProducts.slice(start, start + PRODUCTS_PAGE_SIZE);
  }, [filteredProducts, safeProductPage]);

  const totalBatchPages = Math.max(
    1,
    Math.ceil(filteredBatches.length / BATCHES_PAGE_SIZE)
  );
  const safeBatchPage = Math.min(batchPage, totalBatchPages);
  const paginatedBatches = useMemo(() => {
    const start = (safeBatchPage - 1) * BATCHES_PAGE_SIZE;
    return filteredBatches.slice(start, start + BATCHES_PAGE_SIZE);
  }, [filteredBatches, safeBatchPage]);

  const noModalProductsCount = useMemo(
    () =>
      products.filter(
        (p) => p.hargaModal === null || p.hargaModal === undefined
      ).length,
    [products]
  );

  const inactiveProductsCount = useMemo(
    () => products.filter((p) => p.isActive === false).length,
    [products]
  );

  const refreshAll = () => {
    refetch();
    refetchBatches();
    queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] });
  };

  const handleOpenCreateProduct = () => {
    setActionError(null);
    setIsBatchDrawerOpen(false);
    setTieringTargetProduct(null);
    setEditingProduct(null);
    setIsProductDrawerOpen(true);
  };

  const handleOpenEditProduct = (product: AdminProductResponse) => {
    setActionError(null);
    setIsBatchDrawerOpen(false);
    setTieringTargetProduct(null);
    setEditingProduct(product);
    setIsProductDrawerOpen(true);
  };

  const handleOpenCreateBatch = (preselectedProductId?: string) => {
    setActionError(null);
    setIsProductDrawerOpen(false);
    setTieringTargetProduct(null);
    setEditingBatch(null);
    setPreselectedBatchProductId(preselectedProductId || '');
    setIsBatchDrawerOpen(true);
  };

  const handleOpenEditBatch = (batch: ProductBatchResponse) => {
    setActionError(null);
    setIsProductDrawerOpen(false);
    setTieringTargetProduct(null);
    setEditingBatch(batch);
    setPreselectedBatchProductId(batch.productId);
    setIsBatchDrawerOpen(true);
  };

  const handleEditBatchFromAlert = (alertItem: ExpiryAlertItem) => {
    const matchedBatch = batches.find(
      (b) => b.idProdBatch === alertItem.idProdBatch
    );
    if (matchedBatch) {
      handleOpenEditBatch(matchedBatch);
    } else {
      handleOpenEditBatch({
        idProdBatch: alertItem.idProdBatch,
        productId: alertItem.idProduk,
        namaProduk: alertItem.namaProduk,
        stokAwal: alertItem.stokOnline,
        stokOnline: alertItem.stokOnline,
        tanggalExp: alertItem.tanggalExp,
        hargaOverride: alertItem.hargaOverride,
        diskon: alertItem.diskon,
      });
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteProductTarget) return;
    setActionError(null);
    setIsDeletingProduct(true);

    try {
      await api.delete(`/api/products/${deleteProductTarget.idProduk}`);
      pushToast(
        'success',
        `Produk "${deleteProductTarget.namaProduk}" berhasil dihapus.`,
        'Produk dihapus'
      );
      setDeleteProductTarget(null);
      await Promise.all([refetch(), refetchBatches()]);
    } catch (err) {
      const msg = getErrorMessage(
        err,
        'Gagal menghapus produk. Produk mungkin sudah terkait dengan pesanan atau batch stok.'
      );
      setActionError(msg);
      pushToast('error', msg, 'Gagal menghapus produk');
      setDeleteProductTarget(null);
    } finally {
      setIsDeletingProduct(false);
    }
  };

  const handleConfirmDeleteBatch = async () => {
    if (!deleteBatchTarget) return;
    setActionError(null);
    setIsDeletingBatch(true);

    try {
      await api.delete(
        `/api/inventory/batches/${deleteBatchTarget.idProdBatch}`
      );
      pushToast(
        'success',
        `Batch "${deleteBatchTarget.idProdBatch}" (${deleteBatchTarget.namaProduk}) berhasil dihapus.`,
        'Batch dihapus'
      );
      setDeleteBatchTarget(null);
      await Promise.all([
        refetch(),
        refetchBatches(),
        queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] }),
      ]);
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal menghapus batch stok.');
      setActionError(msg);
      pushToast('error', msg, 'Gagal menghapus batch');
      setDeleteBatchTarget(null);
    } finally {
      setIsDeletingBatch(false);
    }
  };

  const trimmedProductSearch = searchKeyword.trim();
  const hasActiveProductFilter =
    Boolean(trimmedProductSearch) ||
    selectedCategoryFilter !== 'ALL' ||
    productStatusFilter !== 'ALL';

  const trimmedBatchSearch = batchSearchKeyword.trim();
  const hasActiveBatchFilter =
    Boolean(trimmedBatchSearch) ||
    batchStatusFilter !== 'ALL' ||
    Boolean(selectedBatchFilterProduct);

  const isAnyFetching = isFetchingProducts || isFetchingBatches;

  const resetProductFilters = () => {
    setSearchKeyword('');
    setSelectedCategoryFilter('ALL');
    setProductStatusFilter('ALL');
    setProductPage(1);
  };

  const resetBatchFilters = () => {
    setBatchSearchKeyword('');
    setBatchStatusFilter('ALL');
    setSelectedBatchFilterProduct('');
    setBatchPage(1);
  };

  return (
    <>
      <div className="space-y-6">
        {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
            {BRAND_NAME} • KATALOG &amp; STOK
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
            Produk &amp; Batch Stok
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={refreshAll}
            disabled={isAnyFetching}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] text-xs font-bold transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#4737FF] ${
                isAnyFetching ? 'animate-spin' : ''
              }`}
            />
            <span>Muat Ulang</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenCreateBatch()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            <span>Tambah Batch Stok</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateProduct}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      {/* Info Banner Ringkas */}
      <div className="flex items-start gap-2.5 rounded-2xl bg-[#E7EFFF] border border-[#D1CDFF] p-3.5 text-xs text-[#171725] leading-relaxed">
        <Info className="w-4 h-4 text-[#4737FF] shrink-0 mt-0.5" />
        <span>
          <strong>Promo Otomatis Kedaluwarsa:</strong> Batch dengan masa simpan{' '}
          <strong>≤ 30 hari</strong> otomatis masuk{' '}
          <strong>Promo Hemat (-20%)</strong>, dan batch{' '}
          <strong>≤ 7 hari</strong> otomatis masuk{' '}
          <strong>Cuci Gudang (-50%)</strong>. Anda tetap bisa mengatur harga
          khusus batch maupun harga grosir bertingkat.
        </span>
      </div>

      {/* Navigasi 3 Tab Rapi */}
      <div
        role="tablist"
        aria-label="Bagian halaman produk dan stok"
        className="flex flex-wrap items-center gap-2 border-b border-[#E6E8F0] pb-3"
      >
        {(
          [
            {
              key: 'katalog',
              label: 'Katalog Produk',
              count: products.length,
              icon: Package,
              alertBadge: false,
            },
            {
              key: 'batch',
              label: 'Batch Stok',
              count: batches.length,
              icon: Layers,
              alertBadge: false,
            },
            {
              key: 'kedaluwarsa',
              label: 'Peringatan Kedaluwarsa',
              count: activeAlertsCount,
              icon: BellRing,
              alertBadge: activeAlertsCount > 0,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.key)}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer border ${
                isSelected
                  ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs shadow-[#4737FF]/20'
                  : 'bg-white border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF]/40 hover:text-[#171725]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-extrabold tabular-nums ${
                  isSelected
                    ? 'bg-white/20 text-white'
                    : tab.alertBadge
                      ? 'bg-[#C2410C] text-white'
                      : 'bg-[#F1F3F8] text-[#4B5068]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Alert Error Umum (mis. gagal hapus) */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-[#B91C1C]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="font-medium">{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Tutup pesan error"
            className="text-[#B91C1C] hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: KATALOG PRODUK */}
      {activeTab === 'katalog' && (
        <section className="ff-card p-4 sm:p-6 bg-white space-y-4">
          <div className="space-y-4 pb-4 border-b border-[#E6E8F0]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-extrabold text-[#171725]">
                    Daftar Katalog Produk
                  </h2>
                  <p className="text-xs text-[#4B5068] tabular-nums">
                    Menampilkan{' '}
                    <strong className="text-[#171725]">
                      {filteredProducts.length}
                    </strong>{' '}
                    dari {products.length} produk
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchKeyword}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      setProductPage(1);
                    }}
                    aria-label="Cari produk"
                    placeholder="Cari kode (NGT-001), nama, kategori..."
                    className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-9 py-2 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
                  />
                  {searchKeyword && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchKeyword('');
                        setProductPage(1);
                      }}
                      aria-label="Bersihkan pencarian produk"
                      className="w-6 h-6 rounded-full hover:bg-slate-200/70 text-[#4B5068] hover:text-[#171725] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={selectedCategoryFilter}
                  onChange={(e) => {
                    setSelectedCategoryFilter(e.target.value);
                    setProductPage(1);
                  }}
                  aria-label="Filter kategori produk"
                  className="h-10 rounded-xl border border-[#E6E8F0] px-3 py-2 text-base sm:text-sm text-[#171725] bg-[#F8FAFF] focus:bg-white focus:border-[#4737FF] focus:outline-none"
                >
                  <option value="ALL">Semua Kategori</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Filter Pil Status Produk */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'ALL', label: 'Semua Produk' },
                    { key: 'AVAILABLE', label: 'Stok Tersedia' },
                    { key: 'PROMO', label: 'Promo / Harga Grosir' },
                    { key: 'OUT_OF_STOCK', label: 'Stok Habis (0)' },
                    {
                      key: 'NO_MODAL',
                      label: `Belum Ada Modal (${noModalProductsCount})`,
                    },
                    {
                      key: 'INACTIVE',
                      label: `Nonaktif (${inactiveProductsCount})`,
                    },
                  ] as const
                ).map((item) => {
                  const isActive = productStatusFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setProductStatusFilter(item.key)}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer border tabular-nums ${
                        isActive
                          ? 'bg-[#4737FF] border-[#4737FF] text-white'
                          : 'bg-[#F8FAFF] border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF]/50 hover:text-[#171725]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {hasActiveProductFilter && (
                <button
                  type="button"
                  onClick={resetProductFilters}
                  className="text-xs font-bold text-[#4737FF] hover:underline cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {isLoading && (
            <div className="space-y-3 animate-pulse py-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 rounded-2xl bg-[#F1F3F8]" />
              ))}
            </div>
          )}

          {!isLoading && isError && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 p-8 text-center space-y-3"
            >
              <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#171725]">
                  Gagal Memuat Katalog Produk
                </p>
                <p className="text-sm text-[#4B5068]">
                  {getErrorMessage(error, 'Tidak dapat mengambil data produk.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => refetch()}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {!isLoading && !isError && (
            <>
              {/* Mobile Card-List Produk (< md) */}
              <div className="md:hidden">
                {filteredProducts.length === 0 ? (
                  <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 text-center space-y-3">
                    <Snowflake className="w-9 h-9 text-[#4737FF] mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#171725]">
                        {products.length === 0
                          ? 'Belum Ada Produk di Katalog'
                          : 'Produk Tidak Ditemukan'}
                      </p>
                      <p className="text-sm text-[#4B5068]">
                        {products.length === 0
                          ? 'Tambahkan produk pertama untuk mulai menjual di katalog toko.'
                          : trimmedProductSearch
                            ? `Tidak ada produk yang cocok dengan kata kunci "${trimmedProductSearch}".`
                            : 'Tidak ada produk yang sesuai dengan kategori atau status yang dipilih.'}
                      </p>
                    </div>
                    {products.length === 0 ? (
                      <button
                        type="button"
                        onClick={handleOpenCreateProduct}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Produk Pertama</span>
                      </button>
                    ) : (
                      hasActiveProductFilter && (
                        <button
                          type="button"
                          onClick={resetProductFilters}
                          className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-xs font-bold cursor-pointer"
                        >
                          Reset Filter
                        </button>
                      )
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {paginatedProducts.map((product) => {
                      const stock = getProductStock(product);
                      const isActive = product.isActive ?? true;
                      const imgSrc = resolveProductImageUrl(product.gambar);
                      const hasModal =
                        product.hargaModal !== null &&
                        product.hargaModal !== undefined;
                      const nilaiKeuntungan = hasModal
                        ? (product.hargaEceran || 0) -
                          (product.hargaModal as number)
                        : null;
                      const marginPct =
                        nilaiKeuntungan !== null &&
                        (product.hargaEceran || 0) > 0
                          ? (nilaiKeuntungan / (product.hargaEceran || 1)) * 100
                          : null;

                      return (
                        <article
                          key={product.idProduk}
                          className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF]/60 p-4 space-y-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-xl bg-[#E7EFFF] overflow-hidden shrink-0 flex items-center justify-center text-[#4737FF] border border-[#E6E8F0]">
                              {imgSrc ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={imgSrc}
                                  alt={product.namaProduk}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Snowflake className="w-5 h-5" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-white border border-[#E6E8F0] text-[#4B5068]">
                                  {product.idProduk}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-[#E7EFFF] text-[#4737FF] text-xs font-bold">
                                  {product.kategori}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                    isActive
                                      ? 'bg-[#ECFDF5] text-[#0F5132]'
                                      : 'bg-slate-200 text-[#4B5068]'
                                  }`}
                                >
                                  {isActive ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </div>
                              <h3 className="text-sm font-bold text-[#171725] mt-1 break-words">
                                {product.namaProduk}
                              </h3>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 text-xs bg-white rounded-xl border border-[#E6E8F0] p-3 tabular-nums">
                            <div>
                              <span className="text-[#5F6479] block">
                                Harga Eceran
                              </span>
                              <span className="text-sm font-extrabold text-[#4737FF]">
                                {formatRupiah(product.hargaEceran)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#5F6479] block">
                                Stok Online
                              </span>
                              <span
                                className={`text-sm font-extrabold ${
                                  stock > 0 ? 'text-[#0F5132]' : 'text-[#B91C1C]'
                                }`}
                              >
                                {stock} unit
                              </span>
                            </div>
                            <div>
                              <span className="text-[#5F6479] block">
                                Harga Modal
                              </span>
                              {hasModal ? (
                                <span className="font-bold text-[#171725]">
                                  {formatRupiah(product.hargaModal as number)}
                                </span>
                              ) : (
                                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#C2410C] font-semibold">
                                  Belum diisi
                                </span>
                              )}
                            </div>
                            <div>
                              <span className="text-[#5F6479] block">
                                Margin Perkiraan
                              </span>
                              {nilaiKeuntungan !== null ? (
                                <span
                                  className={`font-bold ${
                                    nilaiKeuntungan < 0
                                      ? 'text-[#B91C1C]'
                                      : marginPct !== null && marginPct < 10
                                        ? 'text-[#92400E]'
                                        : 'text-[#0F5132]'
                                  }`}
                                >
                                  {formatRupiah(nilaiKeuntungan)} (
                                  {formatMarginPersen(marginPct)})
                                </span>
                              ) : (
                                <span className="text-[#5F6479]">-</span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5068]">
                            <span>
                              {formatWeightDisplay(product.berat)}
                              {product.volume ? ` • ${product.volume} ml` : ''}
                            </span>
                            {product.tieringPrices &&
                              product.tieringPrices.length > 0 && (
                                <span className="font-bold text-[#0F5132] tabular-nums">
                                  {product.tieringPrices.length} Aturan Grosir
                                </span>
                              )}
                          </div>

                          <div className="pt-2 border-t border-[#E6E8F0] grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setTieringTargetProduct(product)}
                              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#4737FF]/30 bg-[#E7EFFF] hover:bg-[#D1CDFF] text-[#4737FF] text-xs font-bold cursor-pointer"
                            >
                              <Tag className="w-3.5 h-3.5" />
                              <span>Grosir</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenCreateBatch(product.idProduk)
                              }
                              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#F75C03]/35 bg-[#FFEDD5] hover:bg-[#FED7AA] text-[#C2410C] text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Batch</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditProduct(product)}
                              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6E8F0] bg-white hover:border-[#4737FF] text-[#171725] text-xs font-bold cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteProductTarget(product)}
                              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#B91C1C] text-xs font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Desktop Table Produk (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table
                  className="w-full min-w-[1080px] table-fixed text-left border-collapse"
                  style={{ tableLayout: 'fixed' }}
                >
                  <colgroup>
                    <col style={{ width: '19%' }} />
                    <col style={{ width: '8%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '8.5%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '6%' }} />
                    <col style={{ width: '6.5%' }} />
                    <col style={{ width: '24%' }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-[#E6E8F0] text-[#4B5068] uppercase tracking-wider text-xs">
                      <th className="py-3 px-2.5 font-bold text-left">Produk</th>
                      <th className="py-3 px-2.5 font-bold text-left">
                        Kategori
                      </th>
                      <th className="py-3 px-2.5 font-bold text-left">
                        Harga Eceran
                      </th>
                      <th className="py-3 px-2.5 font-bold text-left">
                        Harga Modal
                      </th>
                      <th className="py-3 px-2.5 font-bold text-left">Margin</th>
                      <th className="py-3 px-2.5 font-bold text-left">Berat</th>
                      <th className="py-3 px-2.5 font-bold text-left">Stok</th>
                      <th className="py-3 px-2.5 font-bold text-left">Status</th>
                      <th className="py-3 px-2.5 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E8F0] text-sm">
                    {paginatedProducts.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-10 px-6 text-center">
                          <div className="max-w-md mx-auto space-y-3">
                            <Snowflake className="w-9 h-9 text-[#4737FF] mx-auto" />
                            <div className="space-y-1">
                              <p className="text-sm font-bold text-[#171725]">
                                {products.length === 0
                                  ? 'Belum Ada Produk di Katalog'
                                  : 'Produk Tidak Ditemukan'}
                              </p>
                              <p className="text-sm text-[#4B5068]">
                                {products.length === 0
                                  ? 'Tambahkan produk pertama untuk mulai menjual di katalog toko.'
                                  : trimmedProductSearch
                                    ? `Tidak ada produk yang cocok dengan kata kunci "${trimmedProductSearch}".`
                                    : 'Tidak ada produk yang sesuai dengan kategori atau status yang dipilih.'}
                              </p>
                            </div>
                            {products.length === 0 ? (
                              <button
                                type="button"
                                onClick={handleOpenCreateProduct}
                                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                              >
                                <Plus className="w-4 h-4" />
                                <span>Tambah Produk Pertama</span>
                              </button>
                            ) : (
                              hasActiveProductFilter && (
                                <button
                                  type="button"
                                  onClick={resetProductFilters}
                                  className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-xs font-bold cursor-pointer"
                                >
                                  Reset Filter
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedProducts.map((product) => {
                        const stock = getProductStock(product);
                        const isActive = product.isActive ?? true;
                        const imgSrc = resolveProductImageUrl(product.gambar);
                        const hasModal =
                          product.hargaModal !== null &&
                          product.hargaModal !== undefined;
                        const nilaiKeuntungan = hasModal
                          ? (product.hargaEceran || 0) -
                            (product.hargaModal as number)
                          : null;
                        const marginPct =
                          nilaiKeuntungan !== null &&
                          (product.hargaEceran || 0) > 0
                            ? (nilaiKeuntungan / (product.hargaEceran || 1)) *
                              100
                            : null;

                        return (
                          <tr
                            key={product.idProduk}
                            className="hover:bg-[#F8FAFF] transition-colors"
                          >
                            <td className="py-3.5 px-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-11 h-11 rounded-xl bg-[#E7EFFF] overflow-hidden shrink-0 flex items-center justify-center text-[#4737FF] border border-[#E6E8F0]">
                                  {imgSrc ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={imgSrc}
                                      alt={product.namaProduk}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <Snowflake className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <span className="inline-block font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#F1F3F8] text-[#4B5068] whitespace-nowrap">
                                    {product.idProduk}
                                  </span>
                                  <p
                                    className="font-bold text-[#171725] leading-snug line-clamp-2 break-words mt-0.5"
                                    title={product.namaProduk}
                                  >
                                    {product.namaProduk}
                                  </p>
                                  {product.deskripsiProduk && (
                                    <p
                                      className="text-xs text-[#5F6479] truncate mt-0.5"
                                      title={product.deskripsiProduk}
                                    >
                                      {product.deskripsiProduk}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-2.5 whitespace-nowrap">
                              <span
                                className="inline-block max-w-full truncate whitespace-nowrap px-2 py-1 rounded-lg bg-[#E7EFFF] text-[#4737FF] text-xs font-bold align-middle"
                                title={product.kategori}
                              >
                                {product.kategori}
                              </span>
                            </td>

                            <td className="py-3.5 px-2.5 tabular-nums">
                              <div className="font-extrabold text-[#4737FF] whitespace-nowrap">
                                {formatRupiah(product.hargaEceran)}
                              </div>
                              {product.isClearance && product.hargaClearance && (
                                <div className="mt-1 inline-block max-w-full px-1.5 py-0.5 rounded bg-[#FFEDD5] text-[#C2410C] text-[11px] font-bold leading-tight break-words">
                                  Promo: {formatRupiah(product.hargaClearance)}{' '}
                                  (-{product.diskonPersen}%)
                                </div>
                              )}
                              {product.tieringPrices &&
                                product.tieringPrices.length > 0 && (
                                  <div className="mt-0.5 text-xs font-bold text-[#0F5132] leading-snug">
                                    {product.tieringPrices.length} Aturan Grosir
                                  </div>
                                )}
                            </td>

                            <td className="py-3.5 px-2.5 whitespace-nowrap font-semibold text-[#171725] tabular-nums">
                              {hasModal ? (
                                <span className="whitespace-nowrap">
                                  {formatRupiah(product.hargaModal as number)}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#C2410C] text-xs font-semibold whitespace-nowrap">
                                  Belum diisi
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-2.5 tabular-nums">
                              {nilaiKeuntungan !== null ? (
                                <div className="space-y-0.5">
                                  <div
                                    className={`whitespace-nowrap ${
                                      nilaiKeuntungan < 0
                                        ? 'text-[#B91C1C] font-bold'
                                        : marginPct !== null && marginPct < 10
                                          ? 'text-[#C2410C] font-bold'
                                          : 'text-[#0F5132] font-bold'
                                    }`}
                                  >
                                    {formatRupiah(nilaiKeuntungan)}
                                  </div>
                                  <div
                                    className={`text-xs font-semibold whitespace-nowrap ${
                                      marginPct !== null && marginPct < 0
                                        ? 'text-[#B91C1C]'
                                        : marginPct !== null && marginPct < 10
                                          ? 'text-[#C2410C]'
                                          : 'text-[#4B5068]'
                                    }`}
                                  >
                                    {formatMarginPersen(marginPct)}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[#5F6479] whitespace-nowrap">
                                  -
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-2.5 text-xs text-[#4B5068] font-medium tabular-nums">
                              <div className="whitespace-nowrap">
                                {formatWeightDisplay(product.berat)}
                              </div>
                              {product.volume ? (
                                <div className="text-[11px] text-[#5F6479] whitespace-nowrap mt-0.5">
                                  {product.volume} ml
                                </div>
                              ) : null}
                            </td>

                            <td className="py-3.5 px-2.5 whitespace-nowrap tabular-nums">
                              <span
                                className={`text-xs font-bold whitespace-nowrap ${
                                  stock > 0
                                    ? 'text-[#0F5132]'
                                    : 'text-[#B91C1C]'
                                }`}
                              >
                                {stock} unit
                              </span>
                            </td>

                            <td className="py-3.5 px-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
                                  isActive
                                    ? 'bg-[#ECFDF5] text-[#0F5132]'
                                    : 'bg-[#F1F3F8] text-[#4B5068]'
                                }`}
                              >
                                {isActive ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>

                            <td className="py-3.5 px-2.5 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setTieringTargetProduct(product)
                                  }
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#4737FF]/30 bg-[#E7EFFF] hover:bg-[#D1CDFF] text-[#4737FF] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Tag className="w-3 h-3 shrink-0" />
                                  <span>Grosir</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenCreateBatch(product.idProduk)
                                  }
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#F75C03]/35 bg-[#FFEDD5] hover:bg-[#FED7AA] text-[#C2410C] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3 shrink-0" />
                                  <span>Batch</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditProduct(product)}
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-[#E6E8F0] bg-white hover:border-[#4737FF] text-[#171725] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3 shrink-0" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteProductTarget(product)
                                  }
                                  className="min-h-[32px] inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#B91C1C] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3 shrink-0" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {filteredProducts.length > 0 && (
                <TablePagination
                  currentPage={safeProductPage}
                  totalItems={filteredProducts.length}
                  pageSize={PRODUCTS_PAGE_SIZE}
                  itemLabel="produk"
                  onPageChange={setProductPage}
                />
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 2: BATCH STOK */}
      {activeTab === 'batch' && (
        <section className="ff-card p-4 sm:p-6 bg-white space-y-4">
          <div className="space-y-4 pb-4 border-b border-[#E6E8F0]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFEDD5] text-[#C2410C] flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-extrabold text-[#171725]">
                    Daftar Batch Stok Gudang
                  </h2>
                  <p className="text-xs text-[#4B5068] tabular-nums">
                    Stok dengan tanggal kedaluwarsa terdekat selalu diprioritaskan
                    keluar lebih dulu •{' '}
                    <strong className="text-[#171725]">
                      {filteredBatches.length}
                    </strong>{' '}
                    dari {batches.length} batch
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={batchSearchKeyword}
                    onChange={(e) => {
                      setBatchSearchKeyword(e.target.value);
                      setBatchPage(1);
                    }}
                    aria-label="Cari batch stok"
                    placeholder="Cari kode batch, produk, tanggal..."
                    className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-9 py-2 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
                  />
                  {batchSearchKeyword && (
                    <button
                      type="button"
                      onClick={() => {
                        setBatchSearchKeyword('');
                        setBatchPage(1);
                      }}
                      aria-label="Bersihkan pencarian batch"
                      className="w-6 h-6 rounded-full hover:bg-slate-200/70 text-[#4B5068] hover:text-[#171725] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={selectedBatchFilterProduct}
                  onChange={(e) => {
                    setSelectedBatchFilterProduct(e.target.value);
                    setBatchPage(1);
                  }}
                  aria-label="Filter batch berdasarkan produk"
                  className="h-10 rounded-xl border border-[#E6E8F0] px-3 py-2 text-base sm:text-sm text-[#171725] bg-[#F8FAFF] focus:bg-white focus:border-[#4737FF] focus:outline-none"
                >
                  <option value="">Semua Produk ({batches.length} batch)</option>
                  {products.map((p) => (
                    <option key={p.idProduk} value={p.idProduk}>
                      [{p.idProduk}] {p.namaProduk}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Filter Pil Status Batch */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'ALL', label: 'Semua Batch' },
                    { key: 'NEAR_EXPIRY', label: 'Mendekati Exp (≤ 30 Hari)' },
                    { key: 'PROMO', label: 'Diskon / Harga Khusus' },
                    { key: 'AVAILABLE', label: 'Stok Aktif (> 0)' },
                    { key: 'EMPTY', label: 'Habis / Kedaluwarsa' },
                  ] as const
                ).map((tab) => {
                  const isActive = batchStatusFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setBatchStatusFilter(tab.key);
                        setBatchPage(1);
                      }}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer border ${
                        isActive
                          ? 'bg-[#C2410C] border-[#C2410C] text-white'
                          : 'bg-[#F8FAFF] border-[#E6E8F0] text-[#4B5068] hover:border-[#C2410C]/50 hover:text-[#171725]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {hasActiveBatchFilter && (
                <button
                  type="button"
                  onClick={resetBatchFilters}
                  className="text-xs font-bold text-[#C2410C] hover:underline cursor-pointer"
                >
                  Reset Filter Batch
                </button>
              )}
            </div>
          </div>

          {isLoadingBatches && (
            <div className="space-y-3 animate-pulse py-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 rounded-2xl bg-[#F1F3F8]" />
              ))}
            </div>
          )}

          {!isLoadingBatches && isErrorBatches && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center space-y-3"
            >
              <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#171725]">
                  Gagal Memuat Data Batch Stok
                </p>
                <p className="text-sm text-[#4B5068]">
                  {getErrorMessage(
                    errorBatches,
                    'Tidak dapat mengambil daftar batch dari server.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => refetchBatches()}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {!isLoadingBatches &&
            !isErrorBatches &&
            filteredBatches.length === 0 && (
              <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 text-center space-y-3">
                <Calendar className="w-8 h-8 text-[#4737FF] mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#171725]">
                    {batches.length === 0
                      ? 'Belum Ada Batch Stok'
                      : 'Batch Stok Tidak Ditemukan'}
                  </p>
                  <p className="text-sm text-[#4B5068]">
                    {batches.length === 0
                      ? 'Tambahkan batch stok baru agar produk memiliki stok online dan dapat dipesan pelanggan.'
                      : trimmedBatchSearch
                        ? `Tidak ada batch yang cocok dengan kata kunci "${trimmedBatchSearch}".`
                        : 'Tidak ada batch yang sesuai dengan filter status atau produk yang dipilih.'}
                  </p>
                </div>
                {batches.length === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenCreateBatch(
                        selectedBatchFilterProduct || undefined
                      )
                    }
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Batch Pertama</span>
                  </button>
                ) : (
                  hasActiveBatchFilter && (
                    <button
                      type="button"
                      onClick={resetBatchFilters}
                      className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                    >
                      Reset Filter Batch
                    </button>
                  )
                )}
              </div>
            )}

          {!isLoadingBatches &&
            !isErrorBatches &&
            filteredBatches.length > 0 && (
              <>
                {/* Mobile Card-List Batch (< md) */}
                <div className="space-y-3 md:hidden">
                  {paginatedBatches.map((b) => {
                    const expMs = Date.parse(b.tanggalExp);
                    const diffDays =
                      nowMs !== null && !Number.isNaN(expMs)
                        ? Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24))
                        : null;
                    const isExpired = diffDays !== null && diffDays < 0;
                    const isNearExpiry =
                      diffDays !== null && diffDays >= 0 && diffDays <= 30;
                    const expFormatted = formatTanggalPendekTahun(b.tanggalExp);

                    return (
                      <article
                        key={b.idProdBatch}
                        className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF]/60 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono text-xs font-bold text-[#171725] bg-white border border-[#E6E8F0] px-2 py-0.5 rounded">
                              {b.idProdBatch}
                            </span>
                            <h3 className="text-sm font-bold text-[#171725] mt-1 break-words">
                              {b.namaProduk}
                            </h3>
                            <p className="font-mono text-xs text-[#5F6479]">
                              {b.productId}
                            </p>
                          </div>

                          {diffDays !== null &&
                            (isExpired ? (
                              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[#B91C1C] text-xs font-bold">
                                Kedaluwarsa
                              </span>
                            ) : isNearExpiry ? (
                              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#C2410C] text-xs font-bold tabular-nums">
                                Sisa {diffDays} hr
                              </span>
                            ) : (
                              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] text-xs font-bold tabular-nums">
                                Aman ({diffDays} hr)
                              </span>
                            ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs bg-white rounded-xl border border-[#E6E8F0] p-3 tabular-nums">
                          <div>
                            <span className="text-[#5F6479] block">
                              Stok Online / Awal
                            </span>
                            <span
                              className={`text-sm font-extrabold ${
                                b.stokOnline > 0
                                  ? 'text-[#0F5132]'
                                  : 'text-[#B91C1C]'
                              }`}
                            >
                              {b.stokOnline}
                            </span>
                            <span className="text-[#5F6479]">
                              {' '}
                              / {b.stokAwal} unit
                            </span>
                          </div>
                          <div>
                            <span className="text-[#5F6479] block">
                              Kedaluwarsa
                            </span>
                            <span className="font-bold text-[#171725]">
                              {expFormatted}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#5F6479] block">
                              Harga / Diskon
                            </span>
                            <span className="font-bold text-[#171725]">
                              {b.hargaOverride
                                ? formatRupiah(b.hargaOverride)
                                : 'Harga Normal'}
                            </span>
                            {b.diskon ? (
                              <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-[#FFEDD5] text-[#C2410C] font-bold">
                                -{b.diskon}%
                              </span>
                            ) : null}
                          </div>
                          <div>
                            <span className="text-[#5F6479] block">
                              Modal Batch
                            </span>
                            <span className="font-bold text-[#171725]">
                              {b.hargaModal !== null &&
                              b.hargaModal !== undefined
                                ? formatRupiah(b.hargaModal)
                                : 'Ikut produk'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#E6E8F0] grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditBatch(b)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6E8F0] bg-white hover:border-[#4737FF] text-[#171725] text-xs font-bold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteBatchTarget(b)}
                            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#B91C1C] text-xs font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Desktop Table Batch (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E6E8F0] text-[#4B5068] uppercase tracking-wider text-xs">
                        <th className="py-3 px-3 font-bold">Kode Batch</th>
                        <th className="py-3 px-3 font-bold">Produk</th>
                        <th className="py-3 px-3 font-bold">Stok Awal</th>
                        <th className="py-3 px-3 font-bold">Sisa Stok</th>
                        <th className="py-3 px-3 font-bold">Kedaluwarsa</th>
                        <th className="py-3 px-3 font-bold">
                          Harga Khusus / Diskon
                        </th>
                        <th className="py-3 px-3 font-bold">Modal Batch</th>
                        <th className="py-3 px-3 font-bold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E8F0] text-sm">
                      {paginatedBatches.map((b) => {
                        const expMs = Date.parse(b.tanggalExp);
                        const diffDays =
                          nowMs !== null && !Number.isNaN(expMs)
                            ? Math.ceil((expMs - nowMs) / (1000 * 60 * 60 * 24))
                            : null;
                        const isExpired = diffDays !== null && diffDays < 0;
                        const isNearExpiry =
                          diffDays !== null && diffDays >= 0 && diffDays <= 30;
                        const expFormatted = formatTanggalPendekTahun(
                          b.tanggalExp
                        );

                        return (
                          <tr
                            key={b.idProdBatch}
                            className="hover:bg-[#F8FAFF] transition-colors"
                          >
                            <td className="py-3.5 px-3 font-mono text-xs font-bold text-[#171725] whitespace-nowrap">
                              {b.idProdBatch}
                            </td>
                            <td className="py-3.5 px-3">
                              <span className="font-bold text-[#171725]">
                                {b.namaProduk}
                              </span>
                              <span className="ml-1.5 font-mono text-xs text-[#5F6479]">
                                ({b.productId})
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-[#4B5068] whitespace-nowrap tabular-nums">
                              {b.stokAwal} unit
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap tabular-nums">
                              <span
                                className={`font-bold ${
                                  b.stokOnline > 0
                                    ? 'text-[#0F5132]'
                                    : 'text-[#B91C1C]'
                                }`}
                              >
                                {b.stokOnline} unit
                              </span>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap tabular-nums">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[#171725]">
                                  {expFormatted}
                                </span>
                                {diffDays !== null &&
                                  (isExpired ? (
                                    <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[#B91C1C] text-xs font-bold">
                                      Kedaluwarsa
                                    </span>
                                  ) : isNearExpiry ? (
                                    <span className="px-2 py-0.5 rounded-full bg-orange-50 border border-orange-200 text-[#C2410C] text-xs font-bold">
                                      Prioritas ({diffDays} hr)
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] text-xs font-bold">
                                      Aman ({diffDays} hr)
                                    </span>
                                  ))}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap tabular-nums">
                              {b.hargaOverride ? (
                                <span className="font-bold text-[#4737FF]">
                                  {formatRupiah(b.hargaOverride)}
                                </span>
                              ) : (
                                <span className="text-xs text-[#5F6479]">
                                  Harga Normal
                                </span>
                              )}
                              {b.diskon ? (
                                <span className="ml-2 px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-xs font-bold">
                                  Diskon {b.diskon}%
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap tabular-nums">
                              {b.hargaModal !== null &&
                              b.hargaModal !== undefined ? (
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-[#171725]">
                                    {formatRupiah(b.hargaModal)}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-[#E7EFFF] text-[#4737FF] text-xs font-bold">
                                    Khusus
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-[#5F6479]">
                                  Ikut produk
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditBatch(b)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[#E6E8F0] bg-white hover:border-[#4737FF] text-[#171725] text-xs font-bold cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteBatchTarget(b)}
                                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#B91C1C] text-xs font-bold cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <TablePagination
                  currentPage={safeBatchPage}
                  totalItems={filteredBatches.length}
                  pageSize={BATCHES_PAGE_SIZE}
                  itemLabel="batch"
                  onPageChange={setBatchPage}
                />
              </>
            )}
        </section>
      )}

      {/* TAB 3: PERINGATAN KEDALUWARSA (Komponen Tunggal Tanpa Duplikasi) */}
      {activeTab === 'kedaluwarsa' && (
        <ExpiryAlertPanel
          mode="card"
          onEditBatch={handleEditBatchFromAlert}
          onResolved={(alertItem) =>
            pushToast(
              'success',
              `Peringatan kedaluwarsa untuk batch "${alertItem.idProdBatch}" telah ditandai selesai.`,
              'Peringatan selesai'
            )
          }
        />
      )}
      </div>

      {/* Slide-over Drawers & Dialogs (dirender di luar container space-y-6 via React Portal) */}
      <ProductFormDrawer
        open={isProductDrawerOpen}
        editingProduct={editingProduct}
        onClose={() => {
          setIsProductDrawerOpen(false);
          setEditingProduct(null);
        }}
        onSaved={async (msg) => {
          setIsProductDrawerOpen(false);
          setEditingProduct(null);
          pushToast('success', msg, 'Produk tersimpan');
          await refetch();
        }}
      />

      <BatchFormDrawer
        open={isBatchDrawerOpen}
        editingBatch={editingBatch}
        preselectedProductId={preselectedBatchProductId}
        products={products}
        minExpDate={minExpDate}
        onClose={() => {
          setIsBatchDrawerOpen(false);
          setEditingBatch(null);
        }}
        onSaved={async (msg) => {
          setIsBatchDrawerOpen(false);
          setEditingBatch(null);
          pushToast('success', msg, 'Batch stok tersimpan');
          await Promise.all([
            refetch(),
            refetchBatches(),
            queryClient.invalidateQueries({ queryKey: ['admin-expiry-alerts'] }),
          ]);
        }}
      />

      <TieringDrawer
        product={tieringTargetProduct}
        onClose={() => setTieringTargetProduct(null)}
        onProductUpdated={async (updated) => {
          setTieringTargetProduct(updated);
          await refetch();
        }}
        onNotify={(variant, message, title) => pushToast(variant, message, title)}
      />

      {/* ConfirmDialog Hapus Produk */}
      <ConfirmDialog
        open={Boolean(deleteProductTarget)}
        title={
          deleteProductTarget
            ? `Hapus produk "${deleteProductTarget.namaProduk}"?`
            : 'Hapus produk?'
        }
        description="Produk ini akan dihapus secara permanen dari katalog toko dan tidak dapat dikembalikan."
        confirmLabel="Ya, Hapus Produk"
        cancelLabel="Batal"
        tone="danger"
        isPending={isDeletingProduct}
        pendingLabel="Menghapus..."
        onConfirm={handleConfirmDeleteProduct}
        onCancel={() => {
          if (!isDeletingProduct) setDeleteProductTarget(null);
        }}
      />

      {/* ConfirmDialog Hapus Batch */}
      <ConfirmDialog
        open={Boolean(deleteBatchTarget)}
        title={
          deleteBatchTarget
            ? `Hapus batch "${deleteBatchTarget.idProdBatch}"?`
            : 'Hapus batch?'
        }
        description={
          deleteBatchTarget
            ? `Produk: ${deleteBatchTarget.namaProduk} (sisa stok online: ${deleteBatchTarget.stokOnline} unit). Batch ini akan dihapus dari stok aktif gudang.`
            : ''
        }
        confirmLabel="Ya, Hapus Batch"
        cancelLabel="Batal"
        tone="danger"
        isPending={isDeletingBatch}
        pendingLabel="Menghapus..."
        onConfirm={handleConfirmDeleteBatch}
        onCancel={() => {
          if (!isDeletingBatch) setDeleteBatchTarget(null);
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 animate-pulse">
          <div className="h-9 w-60 rounded-xl bg-[#E6E8F0]" />
          <div className="h-12 w-full rounded-2xl bg-white border border-[#E6E8F0]" />
          <div className="h-72 w-full rounded-2xl bg-white border border-[#E6E8F0]" />
        </div>
      }
    >
      <AdminProductsContent />
    </Suspense>
  );
}
