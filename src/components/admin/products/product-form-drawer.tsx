'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';
import { api } from '@/lib/axios';
import { formatRupiah, getErrorMessage } from '@/lib/utils';
import { formatMarginPersen } from '@/lib/dashboard-report';
import { useClientMounted } from '@/hooks/use-client-mounted';
import { useBodyScrollLock } from '@/hooks/use-body-scroll-lock';
import type { AdminProductResponse, ProductUpsertRequest } from '@/types/api';

const optionalNonNegativeMoney = z
  .string()
  .optional()
  .refine((val) => {
    if (!val || val.trim() === '') return true;
    const num = Number(val);
    return Number.isFinite(num) && num >= 0;
  }, 'Harga modal harus berupa angka minimal Rp 0');

const productFormSchema = z.object({
  namaProduk: z.string().trim().min(1, 'Nama produk wajib diisi'),
  kategori: z.string().trim().min(1, 'Kategori wajib diisi'),
  deskripsiProduk: z.string().optional(),
  hargaEceran: z.coerce
    .number({ invalid_type_error: 'Harga eceran harus berupa angka' })
    .gt(0, 'Harga eceran harus lebih dari Rp 0'),
  hargaModal: optionalNonNegativeMoney,
  berat: z.coerce
    .number({ invalid_type_error: 'Berat harus berupa angka' })
    .gt(0, 'Berat produk harus lebih dari 0 gram'),
  volume: z.coerce
    .number({ invalid_type_error: 'Volume harus berupa angka' })
    .min(0, 'Volume minimal 0')
    .optional(),
  gambar: z.string().optional(),
  isActive: z.boolean().default(true),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

export function parseOptionalNumber(raw?: string | null): number | null {
  if (!raw || raw.trim() === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export function toGramInput(rawBerat: number | undefined | null): number {
  const val = Number(rawBerat || 0);
  if (!Number.isFinite(val) || val <= 0) return 500;
  return Math.round(val);
}

export function formatWeightDisplay(
  rawBerat: number | undefined | null
): string {
  const grams = toGramInput(rawBerat);
  if (grams >= 1000) {
    const kg = grams / 1000;
    return `${kg.toLocaleString('id-ID', { maximumFractionDigits: 2 })} kg`;
  }
  return `${grams.toLocaleString('id-ID')} g`;
}

interface ProductFormDrawerProps {
  open: boolean;
  editingProduct: AdminProductResponse | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function ProductFormDrawer({
  open,
  editingProduct,
  onClose,
  onSaved,
}: ProductFormDrawerProps) {
  const sessionKey = open ? (editingProduct?.idProduk ?? '__create__') : '__closed__';
  const [submitErrorState, setSubmitErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const submitError =
    submitErrorState && submitErrorState.key === sessionKey
      ? submitErrorState.message
      : null;

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      namaProduk: '',
      kategori: 'Frozen Food',
      deskripsiProduk: '',
      hargaEceran: 25000,
      hargaModal: '',
      berat: 500,
      volume: 0,
      gambar: '',
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      reset({
        namaProduk: editingProduct.namaProduk,
        kategori: editingProduct.kategori || '',
        deskripsiProduk: editingProduct.deskripsiProduk || '',
        hargaEceran: editingProduct.hargaEceran,
        hargaModal:
          editingProduct.hargaModal !== null &&
          editingProduct.hargaModal !== undefined
            ? String(editingProduct.hargaModal)
            : '',
        berat: toGramInput(editingProduct.berat),
        volume: editingProduct.volume ?? 0,
        gambar: editingProduct.gambar || '',
        isActive: editingProduct.isActive ?? true,
      });
    } else {
      reset({
        namaProduk: '',
        kategori: 'Frozen Food',
        deskripsiProduk: '',
        hargaEceran: 25000,
        hargaModal: '',
        berat: 500,
        volume: 0,
        gambar: '',
        isActive: true,
      });
    }
  }, [open, editingProduct, reset]);

  const isClientMounted = useClientMounted();
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, isSubmitting, onClose]);

  const watchedHargaEceranRaw = useWatch({ control, name: 'hargaEceran' });
  const watchedHargaModalRaw = useWatch({ control, name: 'hargaModal' });
  const watchedHargaEceran = Number(watchedHargaEceranRaw) || 0;
  const watchedHargaModal = parseOptionalNumber(watchedHargaModalRaw);
  const labaPerUnitForm =
    watchedHargaModal !== null ? watchedHargaEceran - watchedHargaModal : null;
  const marginPerkiraanForm =
    labaPerUnitForm !== null && watchedHargaEceran > 0
      ? (labaPerUnitForm / watchedHargaEceran) * 100
      : null;

  const onSubmitForm = async (values: ProductFormValues) => {
    setSubmitErrorState(null);
    const parsedModal = parseOptionalNumber(values.hargaModal);

    const payload: ProductUpsertRequest = {
      namaProduk: values.namaProduk.trim(),
      kategori: values.kategori.trim(),
      deskripsiProduk: values.deskripsiProduk?.trim() || undefined,
      hargaEceran: Number(values.hargaEceran),
      hargaBeli: editingProduct?.hargaBeli ?? 0,
      hargaModal: parsedModal,
      berat: Number(values.berat),
      volume:
        values.volume !== undefined && !Number.isNaN(Number(values.volume))
          ? Number(values.volume)
          : 0,
      gambar: values.gambar?.trim() ? values.gambar.trim() : null,
      isActive: values.isActive,
    };

    try {
      if (editingProduct) {
        await api.put(
          `/api/admin/products/${editingProduct.idProduk}`,
          payload
        );
        onSaved(`Produk "${payload.namaProduk}" berhasil diperbarui.`);
      } else {
        await api.post('/api/admin/products', payload);
        onSaved(`Produk baru "${payload.namaProduk}" berhasil ditambahkan.`);
      }
    } catch (err) {
      setSubmitErrorState({
        key: sessionKey,
        message: getErrorMessage(err, 'Gagal menyimpan data produk ke server.'),
      });
    }
  };

  if (!isClientMounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal={open}
      aria-hidden={!open}
      inert={!open}
      aria-labelledby="product-drawer-title"
      className={`fixed inset-0 z-[999] !m-0 h-dvh w-screen overflow-hidden flex justify-end transition-[opacity,visibility] duration-300 ease-in-out ${
        open
          ? 'visible opacity-100 pointer-events-auto'
          : 'invisible opacity-0 pointer-events-none'
      }`}
    >
      {/* Backdrop penuh dari sudut atas hingga sudut bawah layar */}
      <div
        aria-hidden="true"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
        className={`fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-300 ease-in-out ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Panel Drawer Kanan */}
      <form
        onSubmit={handleSubmit(onSubmitForm)}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl overflow-hidden transform transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Sticky Header Drawer */}
        <div className="shrink-0 p-5 sm:p-6 border-b border-[#E6E8F0] bg-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="product-drawer-title"
              className="font-heading text-base sm:text-lg font-extrabold text-[#171725] break-words"
            >
              {editingProduct
                ? `Edit Produk: ${editingProduct.namaProduk}`
                : 'Tambah Produk Baru'}
            </h2>
            <p className="text-xs text-[#4B5068] mt-0.5">
              Lengkapi informasi, harga jual, dan harga modal produk untuk
              katalog toko.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup panel produk"
            className="w-10 h-10 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body Drawer */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col">
              <label
                htmlFor="prod-nama"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Nama Produk *
              </label>
              <input
                id="prod-nama"
                type="text"
                placeholder="Contoh: Nugget Ayam Crispy 500g"
                {...register('namaProduk')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:outline-none ${
                  errors.namaProduk
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.namaProduk && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.namaProduk.message}
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="prod-kategori"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Kategori *
              </label>
              <input
                id="prod-kategori"
                type="text"
                placeholder="Contoh: Olahan Ayam, Dimsum, Sosis..."
                {...register('kategori')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:outline-none ${
                  errors.kategori
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.kategori && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.kategori.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col">
              <label
                htmlFor="prod-harga-eceran"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Harga Eceran (Rp) *
              </label>
              <input
                id="prod-harga-eceran"
                type="number"
                step="any"
                min={1}
                {...register('hargaEceran')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                  errors.hargaEceran
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.hargaEceran ? (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.hargaEceran.message}
                </p>
              ) : (
                <p className="text-xs text-[#4B5068] mt-1.5 tabular-nums">
                  Tampil: {formatRupiah(watchedHargaEceran)} / unit
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="prod-harga-modal"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Harga Modal (Rp/unit, Opsional)
              </label>
              <input
                id="prod-harga-modal"
                type="number"
                min={0}
                step="any"
                placeholder="Contoh: 28000"
                {...register('hargaModal')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] tabular-nums focus:outline-none ${
                  errors.hargaModal
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.hargaModal ? (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.hargaModal.message}
                </p>
              ) : (
                <p className="text-xs text-[#4B5068] mt-1.5 leading-relaxed tabular-nums">
                  {watchedHargaModal !== null
                    ? `${formatRupiah(watchedHargaModal)} / unit — hanya terlihat oleh admin untuk laporan laba kotor.`
                    : 'Opsional. Kosongkan bila harga modal belum diketahui.'}
                </p>
              )}
            </div>
          </div>

          {/* Pratinjau Margin Perkiraan */}
          <div
            className={`rounded-xl border p-3.5 text-sm flex flex-wrap items-center justify-between gap-2 ${
              labaPerUnitForm === null
                ? 'bg-[#F8FAFF] border-[#E6E8F0] text-[#4B5068]'
                : marginPerkiraanForm !== null && marginPerkiraanForm < 0
                  ? 'bg-red-50 border-red-200 text-[#B91C1C]'
                  : marginPerkiraanForm !== null && marginPerkiraanForm < 10
                    ? 'bg-orange-50 border-orange-200 text-[#9A3412]'
                    : 'bg-[#ECFDF5] border-[#159A68]/30 text-[#0F5132]'
            }`}
          >
            <div>
              <p className="text-xs font-semibold">
                Margin perkiraan (harga eceran vs modal)
              </p>
              {labaPerUnitForm !== null ? (
                <p className="font-bold mt-0.5 tabular-nums">
                  {formatRupiah(labaPerUnitForm)} / unit (
                  {formatMarginPersen(marginPerkiraanForm)})
                </p>
              ) : (
                <p className="text-xs mt-0.5">
                  Isi harga modal untuk menghitung estimasi laba &amp; margin
                  produk.
                </p>
              )}
            </div>
            {marginPerkiraanForm !== null && marginPerkiraanForm < 10 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  {marginPerkiraanForm < 0
                    ? 'Rugi (di bawah modal)'
                    : 'Margin tipis (< 10%)'}
                </span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col">
              <label
                htmlFor="prod-berat"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Berat (gram) *
              </label>
              <input
                id="prod-berat"
                type="number"
                step="any"
                min={1}
                placeholder="Contoh: 500"
                {...register('berat')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                  errors.berat
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.berat && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.berat.message}
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="prod-volume"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Volume (ml / cm³, Opsional)
              </label>
              <input
                id="prod-volume"
                type="number"
                step="any"
                min={0}
                {...register('volume')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                  errors.volume
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.volume && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.volume.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col">
              <label
                htmlFor="prod-gambar"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                URL Gambar Produk (Opsional)
              </label>
              <input
                id="prod-gambar"
                type="url"
                placeholder="https://..."
                {...register('gambar')}
                className="h-11 w-full rounded-xl border border-[#E6E8F0] px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
              />
            </div>

            <div className="flex flex-col sm:pt-6">
              <label className="min-h-[44px] inline-flex items-center gap-2.5 text-xs font-bold text-[#171725] cursor-pointer">
                <input
                  type="checkbox"
                  {...register('isActive')}
                  className="w-4 h-4 rounded accent-[#4737FF]"
                />
                <span>Produk Aktif (Tampil di Katalog)</span>
              </label>
            </div>
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="prod-deskripsi"
              className="block text-xs font-bold text-[#171725] mb-1.5"
            >
              Deskripsi Produk (Opsional)
            </label>
            <textarea
              id="prod-deskripsi"
              rows={3}
              placeholder="Deskripsi singkat komposisi atau saran penyajian..."
              {...register('deskripsiProduk')}
              className="w-full rounded-xl border border-[#E6E8F0] px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
            />
          </div>
        </div>

        {/* Inline Error di Dalam Drawer (tepat di atas footer agar selalu terlihat) */}
        {submitError && (
          <div
            role="alert"
            className="mx-5 sm:mx-6 mb-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#B91C1C] font-medium flex items-start justify-between gap-2 shrink-0"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
            <button
              type="button"
              onClick={() => setSubmitErrorState(null)}
              aria-label="Tutup pesan error"
              className="text-[#B91C1C] hover:opacity-75 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Sticky Footer Drawer */}
        <div className="shrink-0 border-t border-[#E6E8F0] bg-white p-5 sm:p-6 flex justify-end gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border border-[#E6E8F0] bg-white text-[#4B5068] hover:bg-slate-100 hover:text-[#171725] transition-colors disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 cursor-pointer transition-all"
          >
            {isSubmitting
              ? 'Menyimpan...'
              : editingProduct
                ? 'Simpan Perubahan'
                : 'Tambah Produk'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
