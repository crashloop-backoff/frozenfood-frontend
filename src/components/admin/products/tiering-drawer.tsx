'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Trash2, X } from 'lucide-react';
import { api } from '@/lib/axios';
import { formatRupiah, getErrorMessage } from '@/lib/utils';
import { useClientMounted } from '@/hooks/use-client-mounted';
import { useBodyScrollLock } from '@/hooks/use-body-scroll-lock';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { AdminProductResponse, TieringPriceItem } from '@/types/api';

const tieringFormSchema = z
  .object({
    minQty: z.coerce
      .number({ invalid_type_error: 'Min. Qty harus berupa angka' })
      .int('Min. Qty harus bilangan bulat')
      .min(1, 'Min. Qty minimal 1 unit'),
    maxQty: z.coerce
      .number({ invalid_type_error: 'Maks. Qty harus berupa angka' })
      .int('Maks. Qty harus bilangan bulat')
      .min(1, 'Maks. Qty minimal 1 unit'),
    hargaPerUnit: z.coerce
      .number({ invalid_type_error: 'Harga per unit harus berupa angka' })
      .gt(0, 'Harga per unit harus lebih dari Rp 0'),
  })
  .refine((data) => data.minQty <= data.maxQty, {
    path: ['maxQty'],
    message: 'Maks. Qty tidak boleh kurang dari Min. Qty',
  });

type TieringFormValues = z.infer<typeof tieringFormSchema>;

interface TieringDrawerProps {
  product: AdminProductResponse | null;
  onClose: () => void;
  onProductUpdated: (updated: AdminProductResponse) => void;
  onNotify: (
    variant: 'success' | 'error' | 'info',
    message: string,
    title?: string
  ) => void;
}

export function TieringDrawer({
  product,
  onClose,
  onProductUpdated,
  onNotify,
}: TieringDrawerProps) {
  const open = Boolean(product);
  const sessionKey = product?.idProduk ?? '__closed__';
  const [submitErrorState, setSubmitErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [deleteTierState, setDeleteTierState] = useState<{
    key: string;
    tier: TieringPriceItem;
  } | null>(null);
  const [isDeletingTier, setIsDeletingTier] = useState<boolean>(false);

  const submitError =
    submitErrorState && submitErrorState.key === sessionKey
      ? submitErrorState.message
      : null;
  const deleteTierTarget =
    deleteTierState && deleteTierState.key === sessionKey
      ? deleteTierState.tier
      : null;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TieringFormValues>({
    resolver: zodResolver(tieringFormSchema),
    defaultValues: {
      minQty: 10,
      maxQty: 49,
      hargaPerUnit: 20000,
    },
  });

  const productId = product?.idProduk;
  const productHargaEceran = product?.hargaEceran;

  useEffect(() => {
    if (!productId) return;
    reset({
      minQty: 10,
      maxQty: 49,
      hargaPerUnit: Math.max(
        1,
        Math.round((productHargaEceran || 25000) * 0.9)
      ),
    });
  }, [productId, productHargaEceran, reset]);

  const isClientMounted = useClientMounted();
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !isSubmitting &&
        !isDeletingTier &&
        !deleteTierTarget
      ) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, isSubmitting, isDeletingTier, deleteTierTarget, onClose]);

  const onSubmitAddTier = async (values: TieringFormValues) => {
    if (!product) return;
    setSubmitErrorState(null);

    try {
      await api.post(
        `/api/products/${product.idProduk}/tiering`,
        {
          minQty: Number(values.minQty),
          maxQty: Number(values.maxQty),
          hargaPerUnit: Number(values.hargaPerUnit),
        }
      );
      const updatedRes = await api.get<AdminProductResponse>(
        `/api/admin/products/${product.idProduk}`
      );
      onProductUpdated(updatedRes.data);
      onNotify(
        'success',
        `Aturan harga grosir (${values.minQty}–${values.maxQty} unit: ${formatRupiah(values.hargaPerUnit)}) ditambahkan untuk "${product.namaProduk}".`,
        'Aturan grosir ditambahkan'
      );
    } catch (err) {
      setSubmitErrorState({
        key: sessionKey,
        message: getErrorMessage(err, 'Gagal menambahkan aturan harga grosir.'),
      });
    }
  };

  const handleConfirmDeleteTier = async () => {
    if (!product || !deleteTierTarget) return;
    setSubmitErrorState(null);
    setIsDeletingTier(true);

    try {
      await api.delete(`/api/products/tiering/${deleteTierTarget.idTiering}`);
      const updatedRes = await api.get<AdminProductResponse>(
        `/api/admin/products/${product.idProduk}`
      );
      onProductUpdated(updatedRes.data);
      onNotify(
        'success',
        `Aturan harga grosir (${deleteTierTarget.minQty}–${deleteTierTarget.maxQty} unit) berhasil dihapus.`,
        'Aturan grosir dihapus'
      );
      setDeleteTierState(null);
    } catch (err) {
      setSubmitErrorState({
        key: sessionKey,
        message: getErrorMessage(err, 'Gagal menghapus aturan harga grosir.'),
      });
      setDeleteTierState(null);
    } finally {
      setIsDeletingTier(false);
    }
  };

  if (!isClientMounted) return null;

  return (
    <>
      {createPortal(
        <div
          role="dialog"
          aria-modal={open}
          aria-hidden={!open}
          inert={!open}
          aria-labelledby="tiering-drawer-title"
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
              if (!isSubmitting && !isDeletingTier) onClose();
            }}
            className={`fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-300 ease-in-out ${
              open ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Panel Drawer Kanan */}
          <form
            onSubmit={handleSubmit(onSubmitAddTier)}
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
                id="tiering-drawer-title"
                className="font-heading text-base sm:text-lg font-extrabold text-[#171725] break-words"
              >
                Harga Grosir Bertingkat: {product?.namaProduk || ''}
              </h2>
              <p className="text-xs text-[#4B5068] mt-0.5 tabular-nums">
                Harga Eceran Normal:{' '}
                <strong className="text-[#171725]">
                  {formatRupiah(product?.hargaEceran || 0)}
                </strong>{' '}
                • Berlaku otomatis di Keranjang, Checkout &amp; Nota PDF
              </p>
            </div>
            <button
              type="button"
              disabled={isSubmitting || isDeletingTier}
              onClick={onClose}
              aria-label="Tutup panel harga grosir"
              className="w-10 h-10 rounded-xl text-[#4B5068] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Body Drawer */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[#171725]">
                Daftar Aturan Harga Grosir Aktif
              </p>
              {!product?.tieringPrices || product.tieringPrices.length === 0 ? (
                <p className="text-sm text-[#4B5068] bg-[#F8FAFF] rounded-xl p-4 border border-[#E6E8F0]">
                  Belum ada aturan harga grosir untuk produk ini.
                </p>
              ) : (
                <div className="space-y-2">
                  {product.tieringPrices.map((tier) => (
                    <div
                      key={tier.idTiering}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] text-sm"
                    >
                      <div className="tabular-nums">
                        <span className="font-bold text-[#171725]">
                          {tier.minQty} – {tier.maxQty} unit
                        </span>
                        <span className="ml-2 font-extrabold text-[#4737FF]">
                          → {formatRupiah(tier.hargaPerUnit)} / unit
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isDeletingTier}
                        onClick={() =>
                          setDeleteTierState({ key: sessionKey, tier })
                        }
                        className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-[#B91C1C] text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E6E8F0] space-y-3">
              <p className="text-xs font-bold text-[#171725]">
                Tambah Rentang Kuantitas Baru
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <div className="flex flex-col">
                  <label
                    htmlFor="tier-min-qty"
                    className="block text-xs font-bold text-[#4B5068] mb-1.5"
                  >
                    Min. Qty *
                  </label>
                  <input
                    id="tier-min-qty"
                    type="number"
                    min={1}
                    {...register('minQty')}
                    className={`h-11 w-full rounded-xl border px-3 py-2 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                      errors.minQty
                        ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                        : 'border-[#E6E8F0] focus:border-[#4737FF]'
                    }`}
                  />
                  {errors.minQty && (
                    <p className="text-xs font-medium text-[#B91C1C] mt-1">
                      {errors.minQty.message}
                    </p>
                  )}
                </div>

                <div className="flex flex-col">
                  <label
                    htmlFor="tier-max-qty"
                    className="block text-xs font-bold text-[#4B5068] mb-1.5"
                  >
                    Maks. Qty *
                  </label>
                  <input
                    id="tier-max-qty"
                    type="number"
                    min={1}
                    {...register('maxQty')}
                    className={`h-11 w-full rounded-xl border px-3 py-2 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                      errors.maxQty
                        ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                        : 'border-[#E6E8F0] focus:border-[#4737FF]'
                    }`}
                  />
                  {errors.maxQty && (
                    <p className="text-xs font-medium text-[#B91C1C] mt-1">
                      {errors.maxQty.message}
                    </p>
                  )}
                </div>

                <div className="flex flex-col">
                  <label
                    htmlFor="tier-harga-unit"
                    className="block text-xs font-bold text-[#4B5068] mb-1.5"
                  >
                    Harga / Unit (Rp) *
                  </label>
                  <input
                    id="tier-harga-unit"
                    type="number"
                    min={1}
                    step="any"
                    {...register('hargaPerUnit')}
                    className={`h-11 w-full rounded-xl border px-3 py-2 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none ${
                      errors.hargaPerUnit
                        ? 'border-[#B91C1C] focus:ring-2 focus:ring-[#B91C1C]/20'
                        : 'border-[#E6E8F0] focus:border-[#4737FF]'
                    }`}
                  />
                  {errors.hargaPerUnit && (
                    <p className="text-xs font-medium text-[#B91C1C] mt-1">
                      {errors.hargaPerUnit.message}
                    </p>
                  )}
                </div>
              </div>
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
                disabled={isSubmitting || isDeletingTier}
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold cursor-pointer border border-[#E6E8F0] bg-white text-[#4B5068] hover:bg-slate-100 hover:text-[#171725] transition-colors disabled:opacity-50"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isDeletingTier}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 cursor-pointer transition-all"
              >
                {isSubmitting ? 'Menyimpan...' : '+ Tambah Aturan Grosir'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* ConfirmDialog (z-[1000]) untuk Hapus Aturan Harga Grosir */}
      <ConfirmDialog
        open={Boolean(deleteTierTarget)}
        title="Hapus aturan harga grosir?"
        description={
          deleteTierTarget
            ? `Rentang pembelian ${deleteTierTarget.minQty}–${deleteTierTarget.maxQty} unit dengan harga ${formatRupiah(deleteTierTarget.hargaPerUnit)}/unit akan dihapus dari produk "${product?.namaProduk || ''}".`
            : ''
        }
        confirmLabel="Ya, Hapus Aturan"
        cancelLabel="Batal"
        tone="danger"
        isPending={isDeletingTier}
        pendingLabel="Menghapus..."
        onConfirm={handleConfirmDeleteTier}
        onCancel={() => {
          if (!isDeletingTier) setDeleteTierState(null);
        }}
      />
    </>
  );
}
