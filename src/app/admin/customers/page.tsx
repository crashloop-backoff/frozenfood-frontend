'use client';

import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Search,
  Trash2,
  RefreshCw,
  AlertCircle,
  Building2,
  UserCheck,
  Mail,
  Phone,
  MapPin,
  X,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { getErrorMessage } from '@/lib/utils';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TablePagination } from '@/components/ui/table-pagination';
import { ToastStack, useToast } from '@/components/ui/toast-banner';

const CUSTOMERS_PAGE_SIZE = 10;

interface CustomerItem {
  idUser?: string;
  idCustomer?: string;
  id?: string;
  nama: string;
  email: string;
  noHp?: string;
  noTelp?: string;
  alamat?: string;
  tipeAkun?: 'B2C' | 'B2B' | string;
  role?: string;
  namaPerusahaan?: string;
  fotoProfil?: string | null;
  createdAt?: string;
}

function getCustomerId(c: CustomerItem): string {
  return String(c.idUser || c.idCustomer || c.id || '');
}

export default function AdminCustomersPage() {
  const queryClient = useQueryClient();
  const { toasts, pushToast, dismissToast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<'ALL' | 'B2C' | 'B2B'>(
    'ALL'
  );
  const [customerPage, setCustomerPage] = useState<number>(1);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerItem | null>(null);

  const {
    data: customers = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery<CustomerItem[]>({
    queryKey: ['admin-customers'],
    queryFn: async () => {
      const res = await api.get('/api/customers');
      const raw = res.data;
      if (Array.isArray(raw)) return raw;
      if (raw && Array.isArray(raw.content)) return raw.content;
      if (raw && Array.isArray(raw.data)) return raw.data;
      return [];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (customer: CustomerItem) => {
      const id = getCustomerId(customer);
      await api.delete(`/api/customers/${id}`);
      return customer;
    },
    onSuccess: (customer) => {
      setActionError(null);
      setDeleteTarget(null);
      pushToast(
        'success',
        `Pelanggan "${customer.nama}" (${customer.email}) berhasil dihapus.`,
        'Pelanggan dihapus'
      );
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    },
    onError: (err) => {
      const msg = getErrorMessage(err, 'Gagal menghapus data pelanggan.');
      setDeleteTarget(null);
      setActionError(msg);
      pushToast('error', msg, 'Gagal menghapus pelanggan');
    },
  });

  // Filter & Pencarian Pelanggan
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return customers.filter((c) => {
      const tipe = (c.tipeAkun || 'B2C').toUpperCase();
      if (accountFilter !== 'ALL' && tipe !== accountFilter) {
        return false;
      }

      if (!q) return true;

      const id = getCustomerId(c).toLowerCase();
      const nama = (c.nama || '').toLowerCase();
      const email = (c.email || '').toLowerCase();
      const phone = (c.noHp || c.noTelp || '').toLowerCase();
      const alamat = (c.alamat || '').toLowerCase();
      const company = (c.namaPerusahaan || '').toLowerCase();

      return (
        nama.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        alamat.includes(q) ||
        company.includes(q) ||
        id.includes(q)
      );
    });
  }, [customers, searchQuery, accountFilter]);

  const totalB2C = useMemo(
    () =>
      customers.filter((c) => (c.tipeAkun || 'B2C').toUpperCase() === 'B2C')
        .length,
    [customers]
  );
  const totalB2B = useMemo(
    () =>
      customers.filter((c) => (c.tipeAkun || '').toUpperCase() === 'B2B')
        .length,
    [customers]
  );

  const totalCustomerPages = Math.max(
    1,
    Math.ceil(filteredCustomers.length / CUSTOMERS_PAGE_SIZE)
  );
  const safeCustomerPage = Math.min(customerPage, totalCustomerPages);
  const paginatedCustomers = useMemo(() => {
    const start = (safeCustomerPage - 1) * CUSTOMERS_PAGE_SIZE;
    return filteredCustomers.slice(start, start + CUSTOMERS_PAGE_SIZE);
  }, [filteredCustomers, safeCustomerPage]);

  const trimmedSearch = searchQuery.trim();
  const hasActiveFilter = Boolean(trimmedSearch) || accountFilter !== 'ALL';
  const emptyStateTitle =
    customers.length === 0
      ? 'Belum Ada Pelanggan Terdaftar'
      : 'Data Pelanggan Tidak Ditemukan';
  const emptyStateDescription =
    customers.length === 0
      ? 'Akun pelanggan retail maupun mitra usaha yang mendaftar akan tampil di sini.'
      : trimmedSearch
        ? `Tidak ada pelanggan yang cocok dengan kata kunci "${trimmedSearch}".`
        : `Tidak ada pelanggan untuk kategori ${accountFilter === 'B2B' ? 'B2B Mitra' : 'B2C Retail'}.`;

  const resetFilters = () => {
    setSearchQuery('');
    setAccountFilter('ALL');
    setCustomerPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
            {BRAND_NAME} • DATA PELANGGAN
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
            Data Pelanggan B2C &amp; Mitra B2B
          </h1>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto shadow-2xs"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#4737FF] ${
              isFetching ? 'animate-spin' : ''
            }`}
          />
          <span>Muat Ulang Data</span>
        </button>
      </div>

      {/* Kartu Ringkasan Pelanggan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ff-card bg-white p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-medium text-[#4B5068] block">
              Total Pelanggan Terdaftar
            </span>
            <span className="font-heading text-xl font-extrabold text-[#171725] tabular-nums">
              {customers.length} akun
            </span>
          </div>
        </div>

        <div className="ff-card bg-white p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#0F5132] flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-medium text-[#4B5068] block">
              Pelanggan Retail (B2C)
            </span>
            <span className="font-heading text-xl font-extrabold text-[#171725] tabular-nums">
              {totalB2C} akun
            </span>
          </div>
        </div>

        <div className="ff-card bg-white p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#FFEDD5] text-[#C2410C] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-medium text-[#4B5068] block">
              Mitra Usaha / Grosir (B2B)
            </span>
            <span className="font-heading text-xl font-extrabold text-[#171725] tabular-nums">
              {totalB2B} mitra
            </span>
          </div>
        </div>
      </div>

      {/* Bar Pencarian & Filter Tipe Akun */}
      <section className="ff-card bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Input Search Pelanggan */}
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCustomerPage(1);
              }}
              aria-label="Cari pelanggan"
              placeholder="Cari nama pelanggan, email, no. HP, alamat, atau nama usaha..."
              className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-10 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCustomerPage(1);
                }}
                aria-label="Bersihkan pencarian"
                className="w-7 h-7 rounded-full hover:bg-slate-200/70 text-[#4B5068] hover:text-[#171725] flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter Tipe Akun (wrap-safe di 375px) */}
          <div
            role="group"
            aria-label="Filter tipe akun pelanggan"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(['ALL', 'B2C', 'B2B'] as const).map((tab) => {
              const isActive = accountFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setAccountFilter(tab);
                    setCustomerPage(1);
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer tabular-nums border ${
                    isActive
                      ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-2xs'
                      : 'bg-[#F8FAFF] border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF]/50 hover:text-[#171725]'
                  }`}
                >
                  {tab === 'ALL'
                    ? `Semua (${customers.length})`
                    : tab === 'B2C'
                      ? `B2C Retail (${totalB2C})`
                      : `B2B Mitra (${totalB2B})`}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B5068] pt-1 tabular-nums">
          <span>
            Menampilkan{' '}
            <strong className="text-[#171725]">
              {filteredCustomers.length}
            </strong>{' '}
            dari {customers.length} pelanggan
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-bold text-[#4737FF] hover:underline cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-[#B91C1C] font-medium flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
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

        {isLoading && (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-16 rounded-xl bg-slate-100" />
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50 border border-red-200 p-6 text-center space-y-3"
          >
            <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#171725]">
                Gagal Memuat Data Pelanggan
              </p>
              <p className="text-sm text-[#4B5068]">
                {getErrorMessage(error, 'Pastikan Anda masuk sebagai Admin.')}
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
            {/* Mobile Card-List (< md) */}
            <div className="md:hidden">
              {filteredCustomers.length === 0 ? (
                <div className="rounded-2xl bg-[#F8FAFF] border border-[#E6E8F0] p-8 text-center space-y-3">
                  <Users className="w-8 h-8 text-[#4737FF] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#171725]">
                      {emptyStateTitle}
                    </p>
                    <p className="text-sm text-[#4B5068]">
                      {emptyStateDescription}
                    </p>
                  </div>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {paginatedCustomers.map((c) => {
                    const id = getCustomerId(c);
                    const isB2B = (c.tipeAkun || '').toUpperCase() === 'B2B';
                    const phone = c.noHp || c.noTelp || '-';
                    const isDeletingThis =
                      deleteMutation.isPending &&
                      deleteTarget !== null &&
                      getCustomerId(deleteTarget) === id;

                    return (
                      <article
                        key={id || c.email}
                        className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF]/60 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#171725] break-words">
                              {c.nama}
                            </p>
                            {c.namaPerusahaan && (
                              <p className="text-xs font-semibold text-[#4737FF] mt-0.5 break-words">
                                {c.namaPerusahaan}
                              </p>
                            )}
                            {id && (
                              <p className="text-xs font-mono text-[#5F6479] mt-0.5 tabular-nums break-all">
                                ID: {id}
                              </p>
                            )}
                          </div>

                          <span
                            className={`inline-flex shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                              isB2B
                                ? 'bg-[#FFEDD5] text-[#C2410C]'
                                : 'bg-[#E7EFFF] text-[#4737FF]'
                            }`}
                          >
                            {isB2B ? 'B2B Mitra' : 'B2C Retail'}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-sm text-[#4B5068]">
                          <div className="flex items-center gap-2 min-w-0">
                            <Mail className="w-4 h-4 text-[#5F6479] shrink-0" />
                            <span className="truncate">{c.email}</span>
                          </div>
                          <div className="flex items-center gap-2 tabular-nums">
                            <Phone className="w-4 h-4 text-[#5F6479] shrink-0" />
                            <span>{phone}</span>
                          </div>
                          <div className="flex items-start gap-2">
                            <MapPin className="w-4 h-4 text-[#5F6479] shrink-0 mt-0.5" />
                            <span className="text-xs leading-relaxed">
                              {c.alamat || 'Belum dilengkapi'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#E6E8F0] flex justify-end">
                          <button
                            type="button"
                            disabled={!id || isDeletingThis}
                            onClick={() => setDeleteTarget(c)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-[#B91C1C] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {isDeletingThis ? 'Menghapus...' : 'Hapus'}
                            </span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="table-fixed w-full min-w-[880px] text-left border-collapse">
                <colgroup>
                  <col className="w-[28%]" />
                  <col className="w-[14%]" />
                  <col className="w-[25%]" />
                  <col className="w-[20%]" />
                  <col className="w-[13%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-[#E6E8F0] text-[#4B5068] uppercase tracking-wider text-xs">
                    <th className="py-3 px-3 font-bold text-left whitespace-nowrap">
                      Nama Pelanggan
                    </th>
                    <th className="py-3 px-3 font-bold text-left whitespace-nowrap">
                      Tipe Akun
                    </th>
                    <th className="py-3 px-3 font-bold text-left whitespace-nowrap">
                      Kontak
                    </th>
                    <th className="py-3 px-3 font-bold text-left whitespace-nowrap">
                      Alamat
                    </th>
                    <th className="py-3 px-3 font-bold text-right whitespace-nowrap">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E8F0] text-sm">
                  {paginatedCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 px-6 text-center">
                        <div className="max-w-md mx-auto space-y-3">
                          <Users className="w-8 h-8 text-[#4737FF] mx-auto" />
                          <div className="space-y-1">
                            <p className="text-sm font-bold text-[#171725]">
                              {emptyStateTitle}
                            </p>
                            <p className="text-sm text-[#4B5068]">
                              {emptyStateDescription}
                            </p>
                          </div>
                          {hasActiveFilter && (
                            <button
                              type="button"
                              onClick={resetFilters}
                              className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                            >
                              Reset Filter
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedCustomers.map((c) => {
                      const id = getCustomerId(c);
                      const isB2B = (c.tipeAkun || '').toUpperCase() === 'B2B';
                      const phone = c.noHp || c.noTelp || '-';
                      const addressText = c.alamat || 'Belum dilengkapi';
                      const isDeletingThis =
                        deleteMutation.isPending &&
                        deleteTarget !== null &&
                        getCustomerId(deleteTarget) === id;

                      return (
                        <tr
                          key={id || c.email}
                          className="hover:bg-[#F8FAFF] transition-colors"
                        >
                          <td className="py-3.5 px-3">
                            <p
                              className="font-bold text-[#171725] truncate"
                              title={c.nama}
                            >
                              {c.nama}
                            </p>
                            {c.namaPerusahaan && (
                              <p
                                className="text-xs text-[#4737FF] font-semibold mt-0.5 truncate"
                                title={c.namaPerusahaan}
                              >
                                {c.namaPerusahaan}
                              </p>
                            )}
                            {id && (
                              <p
                                className="text-xs font-mono text-[#5F6479] mt-0.5 tabular-nums truncate"
                                title={id}
                              >
                                ID: {id}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-3 text-left whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold whitespace-nowrap ${
                                isB2B
                                  ? 'bg-[#FFEDD5] text-[#C2410C]'
                                  : 'bg-[#E7EFFF] text-[#4737FF]'
                              }`}
                            >
                              {isB2B ? 'B2B Mitra' : 'B2C Retail'}
                            </span>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0 text-[#171725]">
                                <Mail className="w-3.5 h-3.5 text-[#5F6479] shrink-0" />
                                <span
                                  className="truncate min-w-0"
                                  title={c.email}
                                >
                                  {c.email}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 min-w-0 text-xs text-[#4B5068] tabular-nums">
                                <Phone className="w-3.5 h-3.5 text-[#5F6479] shrink-0" />
                                <span
                                  className="whitespace-nowrap truncate"
                                  title={phone}
                                >
                                  {phone}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex items-start gap-1.5 min-w-0 text-[#4B5068]">
                              <MapPin className="w-3.5 h-3.5 text-[#5F6479] shrink-0 mt-0.5" />
                              <span
                                className="line-clamp-2 break-words text-xs leading-relaxed min-w-0"
                                title={addressText}
                              >
                                {addressText}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-right whitespace-nowrap">
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={!id || isDeletingThis}
                                onClick={() => setDeleteTarget(c)}
                                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-[#B91C1C] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isDeletingThis ? 'Menghapus...' : 'Hapus'}
                                </span>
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

            {filteredCustomers.length > 0 && (
              <TablePagination
                currentPage={safeCustomerPage}
                totalItems={filteredCustomers.length}
                pageSize={CUSTOMERS_PAGE_SIZE}
                itemLabel="pelanggan"
                onPageChange={setCustomerPage}
              />
            )}
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Hapus pelanggan "${deleteTarget.nama}"?`
            : 'Hapus pelanggan?'
        }
        description={
          deleteTarget
            ? `Akun ${deleteTarget.email} akan dihapus secara permanen dari daftar pelanggan ${BRAND_NAME}.`
            : ''
        }
        note="Tindakan ini tidak dapat dibatalkan. Pastikan pelanggan tidak memiliki transaksi aktif yang sedang berjalan."
        confirmLabel="Ya, Hapus Pelanggan"
        cancelLabel="Batal"
        tone="danger"
        isPending={deleteMutation.isPending}
        pendingLabel="Menghapus..."
        onConfirm={() => {
          if (deleteTarget) {
            deleteMutation.mutate(deleteTarget);
          }
        }}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
