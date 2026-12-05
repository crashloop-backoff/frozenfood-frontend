'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, X } from 'lucide-react';
import { api } from '@/lib/axios';
import { formatRupiah, getErrorMessage } from '@/lib/utils';
import { useClientMounted } from '@/hooks/use-client-mounted';
import { useBodyScrollLock } from '@/hooks/use-body-scroll-lock';
import { parseOptionalNumber } from './product-form-drawer';
import type {
  AdminProductResponse,
  ProductBatchRequest,
  ProductBatchResponse,
  ProductBatchUpdateRequest,
} from '@/types/api';

const optionalPositiveMoney = z
  .string()
  .optional()
  .refine((val) => {
    if (!val || val.trim() === '') return true;
    const num = Number(val);
    return Number.isFinite(num) && num > 0;
  }, 'Harga khusus harus lebih dari Rp 0');

const optionalDiscountPercent = z
  .string()
  .optional()
  .refine((val) => {
    if (!val || val.trim() === '') return true;
    const num = Number(val);
    return Number.isFinite(num) && num >= 0 && num <= 100;
  }, 'Diskon harus antara 0% sampai 100%');

const optionalNonNegativeMoney = z
  .string()
  .optional()
  .refine((val) => {
    if (!val || val.trim() === '') return true;
    const num = Number(val);
    return Number.isFinite(num) && num >= 0;
  }, 'Harga modal minimal Rp 0');

const batchFormSchema = z.object({
  productId: z.string().min(1, 'Produk wajib dipilih'),
  stokAwal: z.coerce
    .number({ invalid_type_error: 'Stok awal harus berupa angka' })
    .int('Stok awal harus bilangan bulat')
    .min(0, 'Stok awal minimal 0 unit'),
  stokOnline: z.coerce
    .number({ invalid_type_error: 'Stok online harus berupa angka' })
    .int('Stok online harus bilangan bulat')
    .min(0, 'Stok online minimal 0 unit')
    .optional(),
  tanggalExp: z.string().min(1, 'Tanggal kedaluwarsa wajib diisi'),
  hargaOverride: optionalPositiveMoney,
  diskon: optionalDiscountPercent,
  hargaModal: optionalNonNegativeMoney,
}).refine(
  (data) => data.stokOnline === undefined || data.stokOnline <= data.stokAwal,
  {
    message: 'Stok online tidak boleh melebihi stok awal',
    path: ['stokOnline'],
  }
);

type BatchFormValues = z.infer<typeof batchFormSchema>;

interface BatchFormDrawerProps {
  open: boolean;
  editingBatch: ProductBatchResponse | null;
  preselectedProductId?: string;
  products: AdminProductResponse[];
  minExpDate: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function BatchFormDrawer({
  open,
  editingBatch,
  preselectedProductId,
  products,
  minExpDate,
  onClose,
  onSaved,
}: BatchFormDrawerProps) {
  const sessionKey = open
    ? (editingBatch?.idProdBatch ?? `__create__${preselectedProductId ?? ''}`)
    : '__closed__';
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
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      productId: '',
      stokAwal: 50,
      stokOnline: 50,
      tanggalExp: '',
      hargaOverride: '',
      diskon: '',
      hargaModal: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (editingBatch) {
      reset({
        productId: editingBatch.productId,
        stokAwal: editingBatch.stokAwal,
        stokOnline: editingBatch.stokOnline,
        tanggalExp: editingBatch.tanggalExp,
        hargaOverride:
          editingBatch.hargaOverride !== null &&
          editingBatch.hargaOverride !== undefined
            ? String(editingBatch.hargaOverride)
            : '',
        diskon:
          editingBatch.diskon !== null && editingBatch.diskon !== undefined
            ? String(editingBatch.diskon)
            : '',
        hargaModal:
          editingBatch.hargaModal !== null &&
          editingBatch.hargaModal !== undefined
            ? String(editingBatch.hargaModal)
            : '',
      });
    } else {
      reset({
        productId: preselectedProductId || products[0]?.idProduk || '',
        stokAwal: 50,
        stokOnline: 50,
        tanggalExp: '',
        hargaOverride: '',
        diskon: '',
        hargaModal: '',
      });
    }
  }, [open, editingBatch, preselectedProductId, products, reset]);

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

  const watchedProductId = useWatch({ control, name: 'productId' });
  const watchedBatchModalRaw = useWatch({ control, name: 'hargaModal' });
  const watchedBatchModal = parseOptionalNumber(watchedBatchModalRaw);
  const selectedProduct = useMemo(
    () => products.find((p) => p.idProduk === watchedProductId) ?? null,
    [products, watchedProductId]
  );

  const onSubmitBatchForm = async (values: BatchFormValues) => {
    setSubmitErrorState(null);

    if (!editingBatch && Number(values.stokAwal) < 1) {
      setError('stokAwal', {
        type: 'manual',
        message: 'Jumlah stok masuk batch baru minimal 1 unit',
      });
      return;
    }

    const parsedOverride = parseOptionalNumber(values.hargaOverride);
    const parsedDiskon = parseOptionalNumber(values.diskon);
    const parsedBatchModal = parseOptionalNumber(values.hargaModal);

    try {
      if (editingBatch) {
        const updatePayload: ProductBatchUpdateRequest = {
          stokAwal: Number(values.stokAwal),
          stokOnline:
            values.stokOnline !== undefined &&
            !Number.isNaN(Number(values.stokOnline))
              ? Number(values.stokOnline)
              : Number(values.stokAwal),
          tanggalExp: values.tanggalExp,
          hargaOverride: parsedOverride,
          diskon: parsedDiskon,
          hargaModal: parsedBatchModal,
        };
        const res = await api.put<ProductBatchResponse>(
          `/api/inventory/batches/${editingBatch.idProdBatch}`,
          updatePayload
        );
        onSaved(
          `Batch "${res.data.idProdBatch}" untuk "${res.data.namaProduk}" berhasil diperbarui.`
        );
      } else {
        const payload: ProductBatchRequest = {
          productId: values.productId,
          stokAwal: Number(values.stokAwal),
          tanggalExp: values.tanggalExp,
          hargaOverride: parsedOverride,
          diskon: parsedDiskon,
          hargaModal: parsedBatchModal,
        };
        const res = await api.post<ProductBatchResponse>(
          '/api/inventory/batches',
          payload
        );
        onSaved(
          `Batch "${res.data.idProdBatch}" (${res.data.stokAwal} unit) untuk "${res.data.namaProduk}" berhasil ditambahkan.`
        );
      }
    } catch (err) {
      setSubmitErrorState({
        key: sessionKey,
        message: getErrorMessage(
          err,
          editingBatch
            ? 'Gagal memperbarui data batch stok.'
            : 'Gagal menambahkan batch stok. Pastikan tanggal kedaluwarsa berada di masa depan.'
        ),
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
      aria-labelledby="batch-drawer-title"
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
        onSubmit={handleSubmit(onSubmitBatchForm)}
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
              id="batch-drawer-title"
              className="font-heading text-base sm:text-lg font-extrabold text-[#171725] break-words"
            >
              {editingBatch
                ? `Edit Batch Stok: ${editingBatch.idProdBatch}`
                : 'Tambah Batch Stok Baru'}
            </h2>
            <p className="text-xs text-[#4B5068] mt-0.5">
              {editingBatch
                ? 'Perbarui stok awal, sisa stok online, tanggal kedaluwarsa, harga khusus, atau diskon batch.'
                : 'Stok online produk dihitung otomatis dari seluruh batch aktif yang belum kedaluwarsa.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup panel batch stok"
            className="w-10 h-10 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body Drawer */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
          <div className="flex flex-col">
            <label
              htmlFor="batch-product"
              className="block text-xs font-bold text-[#171725] mb-1.5"
            >
              Pilih Produk *
            </label>
            <select
              id="batch-product"
              {...register('productId')}
              disabled={Boolean(editingBatch)}
              className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] bg-white disabled:bg-[#F1F3F8] disabled:text-[#4B5068] focus:outline-none ${
                errors.productId
                  ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                  : 'border-[#E6E8F0] focus:border-[#4737FF]'
              }`}
            >
              <option value="">-- Pilih Produk --</option>
              {products.map((p) => (
                <option key={p.idProduk} value={p.idProduk}>
                  [{p.idProduk}] {p.namaProduk}
                </option>
              ))}
            </select>
            {errors.productId && (
              <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                {errors.productId.message}
              </p>
            )}
          </div>

          <div
            className={`grid grid-cols-1 ${
              editingBatch ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            } gap-4 items-start`}
          >
            <div className="flex flex-col">
              <label
                htmlFor="batch-stok-awal"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                {editingBatch
                  ? 'Stok Awal (Unit) *'
                  : 'Stok Masuk (Unit) *'}
              </label>
              <input
                id="batch-stok-awal"
                type="number"
                min={editingBatch ? 0 : 1}
                {...register('stokAwal')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                  errors.stokAwal
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.stokAwal && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.stokAwal.message}
                </p>
              )}
            </div>

            {editingBatch && (
              <div className="flex flex-col">
                <label
                  htmlFor="batch-stok-online"
                  className="block text-xs font-bold text-[#171725] mb-1.5"
                >
                  Sisa Stok Online *
                </label>
                <input
                  id="batch-stok-online"
                  type="number"
                  min={0}
                  {...register('stokOnline')}
                  className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                    errors.stokOnline
                      ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                      : 'border-[#E6E8F0] focus:border-[#4737FF]'
                  }`}
                />
                {errors.stokOnline && (
                  <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                    {errors.stokOnline.message}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col">
              <label
                htmlFor="batch-exp"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Tanggal Kedaluwarsa *
              </label>
              <input
                id="batch-exp"
                type="date"
                min={editingBatch ? undefined : minExpDate || undefined}
                {...register('tanggalExp')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                  errors.tanggalExp
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.tanggalExp && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.tanggalExp.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="flex flex-col">
              <label
                htmlFor="batch-override"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Harga Khusus Batch (Rp, Opsional)
              </label>
              <input
                id="batch-override"
                type="number"
                step="any"
                min={1}
                placeholder="Kosongkan untuk harga eceran"
                {...register('hargaOverride')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] tabular-nums focus:outline-none ${
                  errors.hargaOverride
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.hargaOverride && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.hargaOverride.message}
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <label
                htmlFor="batch-diskon"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Diskon Promo Batch (%, 0–100)
              </label>
              <input
                id="batch-diskon"
                type="number"
                step="any"
                min={0}
                max={100}
                placeholder="Contoh: 15 (opsional)"
                {...register('diskon')}
                className={`h-11 w-full rounded-xl border px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] tabular-nums focus:outline-none ${
                  errors.diskon
                    ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                    : 'border-[#E6E8F0] focus:border-[#4737FF]'
                }`}
              />
              {errors.diskon && (
                <p className="text-xs font-medium text-[#B91C1C] mt-1.5">
                  {errors.diskon.message}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col">
            <label
              htmlFor="batch-modal"
              className="block text-xs font-bold text-[#171725] mb-1.5"
            >
              Harga Modal Batch (Opsional, kosong = ikut produk)
            </label>
            <input
              id="batch-modal"
              type="number"
              min={0}
              step="any"
              placeholder="Kosongkan untuk mengikuti harga modal produk"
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
                {watchedBatchModal !== null
                  ? `Modal khusus batch: ${formatRupiah(watchedBatchModal)} / unit (hanya berlaku untuk batch ini).`
                  : selectedProduct?.hargaModal !== null &&
                      selectedProduct?.hargaModal !== undefined
                    ? `Kosong = ikut harga modal produk (${formatRupiah(selectedProduct.hargaModal)} / unit).`
                    : 'Kosong = ikut harga modal produk (saat ini modal produk belum diisi).'}
              </p>
            )}
          </div>
        </div>

        {/* Inline Error di Dalam Drawer */}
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
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] cursor-pointer transition-all"
          >
            {isSubmitting
              ? 'Menyimpan Batch...'
              : editingBatch
                ? 'Simpan Perubahan Batch'
                : 'Simpan Batch Stok'}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
