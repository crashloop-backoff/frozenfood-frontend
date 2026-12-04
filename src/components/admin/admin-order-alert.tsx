'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  BellRing,
  Volume2,
  VolumeX,
  Truck,
  AlertTriangle,
  ArrowRight,
  Clock,
  CheckCircle2,
  Sparkles,
  ChevronDown,
  X,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import {
  getDeliveryStatusInfo,
  getMetodeDelivInfo,
  getPelaksanaInfo,
} from '@/lib/label-pengiriman';
import { formatRupiah } from '@/lib/utils';
import { DeliveryListResponse, DeliveryResponse } from '@/types/api';

interface AdminOrderAlertProps {
  /**
   * Jika diberikan (misalnya di halaman /admin/deliveries),
   * tombol "Isi Ongkir Sekarang" akan langsung membuka form konfirmasi ongkir.
   */
  onQuickConfirm?: (delivery: DeliveryResponse) => void;
  /**
   * 'banner' (default): tampilan penuh untuk halaman /admin/deliveries.
   * 'compact': penanda kecil "Pantauan pesanan: aktif" di header dengan popover kontrol suara.
   */
  variant?: 'banner' | 'compact';
  /**
   * Jika true pada mode compact, tombol pemicu disembunyikan sementara polling & toast tetap aktif (mis. Mode Kurir).
   */
  hideCompactTrigger?: boolean;
}

export default function AdminOrderAlert({
  onQuickConfirm,
  variant = 'banner',
  hideCompactTrigger = false,
}: AdminOrderAlertProps) {
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(false);
  const [popoverOpen, setPopoverOpen] = useState<boolean>(false);
  const [newOrderToast, setNewOrderToast] = useState<DeliveryResponse | null>(
    null
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const knownDeliveryIdsRef = useRef<Set<string>>(new Set());
  const isInitialLoadRef = useRef<boolean>(true);
  const compactContainerRef = useRef<HTMLDivElement | null>(null);

  // Inisialisasi & buka kunci AudioContext (tanpa mutasi state React)
  const initAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {
        // Abaikan jika browser memblokir autoplay audio
      });
    }
    return audioCtxRef.current;
  }, []);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {
          // Abaikan error penutupan AudioContext
        });
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleFirstInteraction = () => {
      if (initAudioContext()) {
        setAudioUnlocked(true);
      }
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {
          // Abaikan jika ditolak
        });
      }
    };

    window.addEventListener('click', handleFirstInteraction, { once: true });
    window.addEventListener('keydown', handleFirstInteraction, { once: true });

    return () => {
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
    };
  }, [initAudioContext]);

  /**
   * Nada 1: Alarm Prioritas Konfirmasi Ongkir Pihak Ketiga (3 Nada Cepat: C6 - E6 - G6)
   */
  const playUrgentConfirmSound = useCallback(() => {
    if (!soundEnabled) return;
    const ctx = initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [1046.5, 1318.5, 1567.98, 1318.5, 1567.98]; // C6, E6, G6, E6, G6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.16);

        gain.gain.setValueAtTime(0.001, now + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.28, now + idx * 0.16 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.15);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.16);
        osc.stop(now + idx * 0.16 + 0.16);
      });
    } catch {
      // Abaikan jika browser belum mengizinkan audio
    }
  }, [soundEnabled, initAudioContext]);

  /**
   * Nada 2: Lonceng Pesanan Baru Masuk (2 Nada Halus: E5 -> B5)
   */
  const playNewOrderSound = useCallback(() => {
    if (!soundEnabled) return;
    const ctx = initAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [659.25, 987.77]; // E5 -> B5 (Ding-Dong)
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.22);

        gain.gain.setValueAtTime(0.001, now + idx * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.25, now + idx * 0.22 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.22);
        osc.stop(now + idx * 0.22 + 0.36);
      });
    } catch {
      // Abaikan jika browser belum mengizinkan audio
    }
  }, [soundEnabled, initAudioContext]);

  // Polling daftar pengiriman setiap 10 detik untuk mendeteksi pesanan baru secara real-time
  const { data: deliveries = [] } = useQuery<DeliveryResponse[]>({
    queryKey: ['admin-live-delivery-alerts'],
    queryFn: async () => {
      const res = await api.get<DeliveryListResponse | DeliveryResponse[]>(
        '/api/deliveries',
        {
          params: { page: 0, size: 50 },
        }
      );
      const raw = res.data;
      if (Array.isArray(raw)) return raw;
      if (raw && Array.isArray(raw.content)) return raw.content;
      return [];
    },
    refetchInterval: 10000,
  });

  // Pisahkan pengiriman yang butuh konfirmasi ongkir Admin vs menunggu pickup
  const waitingConfirmList = deliveries.filter(
    (d) => d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN'
  );
  const waitingPickupList = deliveries.filter(
    (d) => d.statusDelivery === 'MENUNGGU_PICKUP'
  );

  // Deteksi setiap kali ada ID pengiriman baru yang masuk
  useEffect(() => {
    if (!deliveries || deliveries.length === 0) return;

    if (isInitialLoadRef.current) {
      deliveries.forEach((d) => knownDeliveryIdsRef.current.add(d.idDelivery));
      isInitialLoadRef.current = false;

      // Jika saat pertama buka halaman sudah ada yang menunggu konfirmasi ongkir, bunyikan sekali
      if (
        deliveries.some((d) => d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN')
      ) {
        if (!hideCompactTrigger) {
          playUrgentConfirmSound();
        }
      }
      return;
    }

    const newlyArrived: DeliveryResponse[] = [];
    deliveries.forEach((d) => {
      if (!knownDeliveryIdsRef.current.has(d.idDelivery)) {
        knownDeliveryIdsRef.current.add(d.idDelivery);
        newlyArrived.push(d);
      }
    });

    let toastTimer: number | undefined;

    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      toastTimer = window.setTimeout(() => {
        setNewOrderToast(latest);
      }, 0);

      const hasUrgentConfirm = newlyArrived.some(
        (d) => d.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN'
      );

      if (!hideCompactTrigger) {
        if (hasUrgentConfirm) {
          playUrgentConfirmSound();
        } else {
          playNewOrderSound();
        }
      }

      // Tampilkan Desktop Notification jika diizinkan browser (aman di mobile/browser terbatas)
      if (
        !hideCompactTrigger &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(
            hasUrgentConfirm
              ? '⚠️ Pesanan Baru Butuh Konfirmasi Ongkir!'
              : `📦 Pesanan Baru Masuk — ${BRAND_NAME}`,
            {
              body: `Pesanan #${latest.idOrder.slice(0, 8)} • ${getPelaksanaInfo(latest.pelaksana).label} (${latest.jarak} km) ke ${latest.alamatTujuan}`,
            }
          );
        } catch {
          // Beberapa browser mobile mewajibkan ServiceWorkerRegistration.showNotification
        }
      }
    }

    return () => {
      if (toastTimer !== undefined) {
        window.clearTimeout(toastTimer);
      }
    };
  }, [deliveries, hideCompactTrigger, playUrgentConfirmSound, playNewOrderSound]);

  // Pengingat suara berulang setiap 25 detik selama masih ada pengiriman MENUNGGU_KONFIRMASI_ADMIN
  // Dinonaktifkan pada Mode Kurir (hideCompactTrigger=true) agar kurir tidak diganggu alarm tanpa tombol bisukan
  useEffect(() => {
    if (hideCompactTrigger || !soundEnabled || waitingConfirmList.length === 0)
      return;

    const reminderTimer = setInterval(() => {
      playUrgentConfirmSound();
    }, 25000);

    return () => clearInterval(reminderTimer);
  }, [
    hideCompactTrigger,
    soundEnabled,
    waitingConfirmList.length,
    playUrgentConfirmSound,
  ]);

  // Tutup popover compact saat klik di luar atau tekan Escape
  useEffect(() => {
    if (!popoverOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        compactContainerRef.current &&
        !compactContainerRef.current.contains(event.target as Node)
      ) {
        setPopoverOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPopoverOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  if (variant === 'compact') {
    const hasUrgent = waitingConfirmList.length > 0;
    return (
      <>
        {!hideCompactTrigger && (
          <div ref={compactContainerRef} className="relative">
            <button
              type="button"
              onClick={() => {
                if (initAudioContext()) {
                  setAudioUnlocked(true);
                }
                setPopoverOpen((prev) => !prev);
              }}
              aria-expanded={popoverOpen}
              aria-haspopup="dialog"
              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer shadow-2xs ${
                hasUrgent
                  ? 'bg-[#FFF7ED] border-[#F75C03]/50 text-[#C2410C] hover:bg-[#FFEDD5]'
                  : 'bg-white border-[#E6E8F0] text-[#171725] hover:bg-[#F8FAFF]'
              }`}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span
                  className={`motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    hasUrgent ? 'bg-[#F75C03]' : 'bg-[#159A68]'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    hasUrgent ? 'bg-[#F75C03]' : 'bg-[#159A68]'
                  }`}
                />
              </span>
              <span>Pantauan pesanan: aktif</span>
              {hasUrgent && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#C2410C] text-white text-xs font-bold leading-none tabular-nums">
                  {waitingConfirmList.length}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#5F6479] transition-transform ${
                  popoverOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {popoverOpen && (
              <div
                role="dialog"
                aria-label="Kontrol pantauan pesanan"
                className="fixed inset-x-4 top-[4.25rem] sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-[320px] rounded-2xl bg-white border border-[#E6E8F0] shadow-xl p-4 z-50 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#171725]">
                      Pantauan pesanan aktif
                    </p>
                    <p className="text-xs text-[#4B5068] mt-0.5 leading-relaxed">
                      Memeriksa pesanan masuk otomatis setiap 10 detik dengan
                      notifikasi suara.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPopoverOpen(false)}
                    aria-label="Tutup popover pantauan pesanan"
                    className="w-9 h-9 rounded-xl text-[#5F6479] hover:text-[#171725] hover:bg-[#F1F3F8] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(waitingConfirmList.length > 0 ||
                  waitingPickupList.length > 0) && (
                  <div className="rounded-xl bg-[#F8FAFF] border border-[#E6E8F0] p-3 space-y-1.5 text-xs tabular-nums">
                    {waitingConfirmList.length > 0 && (
                      <p className="font-bold text-[#C2410C]">
                        {waitingConfirmList.length} pesanan menunggu konfirmasi
                        ongkir pihak ketiga.
                      </p>
                    )}
                    {waitingPickupList.length > 0 && (
                      <p className="font-medium text-[#171725]">
                        {waitingPickupList.length} pesanan menunggu diambil
                        kurir.
                      </p>
                    )}
                    <Link
                      href="/admin/deliveries"
                      onClick={() => setPopoverOpen(false)}
                      className="inline-flex items-center gap-1 font-bold text-[#4737FF] hover:underline pt-0.5"
                    >
                      <span>Buka halaman Pengiriman</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (initAudioContext()) {
                        setAudioUnlocked(true);
                      }
                      playUrgentConfirmSound();
                    }}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-[#171725] text-sm font-bold transition-colors cursor-pointer"
                  >
                    <BellRing className="w-4 h-4 text-[#C2410C]" />
                    <span>Tes Suara / Bunyikan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (initAudioContext()) {
                        setAudioUnlocked(true);
                      }
                      setSoundEnabled((prev) => !prev);
                    }}
                    className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                      soundEnabled
                        ? 'bg-[#0F5132] hover:bg-[#0B3D26] text-white'
                        : 'bg-slate-200 hover:bg-slate-300 text-[#171725]'
                    }`}
                  >
                    {soundEnabled ? (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span>
                          Suara aktif{' '}
                          {!audioUnlocked ? '(klik untuk buka)' : ''}
                        </span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-4 h-4" />
                        <span>Suara dibisukan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Toast Melayang Saat Pesanan Baru Masuk */}
        {newOrderToast && (
          <div className="fixed bottom-4 right-4 z-50 max-w-md w-[calc(100vw-2rem)] rounded-2xl bg-[#171725] text-white p-4 shadow-xl border border-[#4737FF] flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#C2410C] text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#C2410C] text-xs font-bold">
                    Pesanan baru masuk
                  </span>
                  <span className="font-mono text-xs font-bold text-orange-300">
                    Pesanan #{newOrderToast.idOrder.slice(0, 8)}
                  </span>
                </div>
                <p className="text-sm text-white/90 mt-1 break-words">
                  Tujuan: <strong>{newOrderToast.alamatTujuan}</strong> (
                  {newOrderToast.jarak} km •{' '}
                  {getPelaksanaInfo(newOrderToast.pelaksana).label})
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <Link
                href="/admin/deliveries"
                onClick={() => setNewOrderToast(null)}
                className="px-3.5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
              >
                Buka Pengiriman
              </Link>
              <button
                type="button"
                onClick={() => setNewOrderToast(null)}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-3 mb-6">
      {/* Pop-up Toast Pesanan Baru Masuk */}
      {newOrderToast && (
        <div className="rounded-2xl bg-[#171725] text-white p-4 shadow-lg border border-[#4737FF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C2410C] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#C2410C] text-xs font-extrabold uppercase">
                  PESANAN BARU MASUK!
                </span>
                <span className="font-mono text-xs font-bold text-orange-300">
                  Pesanan #{newOrderToast.idOrder.slice(0, 8)}
                </span>
              </div>
              <p className="text-sm text-white/90 mt-0.5">
                Tujuan: <strong>{newOrderToast.alamatTujuan}</strong> (
                {newOrderToast.jarak} km •{' '}
                {getPelaksanaInfo(newOrderToast.pelaksana).label})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {newOrderToast.statusDelivery === 'MENUNGGU_KONFIRMASI_ADMIN' &&
            onQuickConfirm ? (
              <button
                type="button"
                onClick={() => {
                  onQuickConfirm(newOrderToast);
                  setNewOrderToast(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
              >
                Isi Ongkir Sekarang
              </button>
            ) : (
              <Link
                href="/admin/deliveries"
                onClick={() => setNewOrderToast(null)}
                className="px-3.5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
              >
                Buka Pengiriman
              </Link>
            )}
            <button
              type="button"
              onClick={() => setNewOrderToast(null)}
              className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Panel Utama Notifikasi Pesanan & Konfirmasi Ongkir Pihak Ketiga */}
      <section
        className={`rounded-2xl border p-4 sm:p-5 transition-all ${
          waitingConfirmList.length > 0
            ? 'bg-[#FFF7ED] border-2 border-[#F75C03] shadow-md'
            : waitingPickupList.length > 0
              ? 'bg-[#E7EFFF] border border-[#4737FF]/40'
              : 'bg-white border border-[#E6E8F0]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                waitingConfirmList.length > 0
                  ? 'bg-[#C2410C] text-white'
                  : waitingPickupList.length > 0
                    ? 'bg-[#4737FF] text-white'
                    : 'bg-emerald-50 text-[#0F5132]'
              }`}
            >
              {waitingConfirmList.length > 0 ? (
                <AlertTriangle className="w-5 h-5" />
              ) : waitingPickupList.length > 0 ? (
                <BellRing className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-heading text-sm sm:text-base font-extrabold text-[#171725]">
                  {waitingConfirmList.length > 0
                    ? `${waitingConfirmList.length} Pesanan Kurir Pihak Ketiga Menunggu Konfirmasi Ongkir`
                    : waitingPickupList.length > 0
                      ? `${waitingPickupList.length} Pesanan Menunggu Diambil Kurir`
                      : 'Pantauan Pesanan Masuk Real-Time (Aktif)'}
                </p>

                {waitingConfirmList.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C2410C] text-white text-xs font-bold">
                    Wajib isi ongkir
                  </span>
                )}

                {waitingPickupList.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#4737FF] text-white text-xs font-extrabold">
                    {waitingPickupList.length}{' '}
                    {getDeliveryStatusInfo('MENUNGGU_PICKUP').label}
                  </span>
                )}
              </div>

              <p className="text-sm text-[#4B5068] mt-0.5">
                {waitingConfirmList.length > 0
                  ? 'Pelanggan tidak dapat melanjutkan pembayaran online sebelum Admin menetapkan biaya ongkir & nama ekspedisi.'
                  : 'Sistem memantau pesanan baru otomatis setiap 10 detik lengkap dengan notifikasi suara.'}
              </p>
            </div>
          </div>

          {/* Kontrol Suara Alarm & Tes Bunyi */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (initAudioContext()) {
                  setAudioUnlocked(true);
                }
                playUrgentConfirmSound();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-[#171725] text-xs font-bold transition-colors cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 text-[#F75C03]" />
              <span>Tes Suara Alarm</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (initAudioContext()) {
                  setAudioUnlocked(true);
                }
                setSoundEnabled((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-[#0F5132] hover:bg-[#0B3D26] text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-[#171725]'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>
                    Suara Aktif {!audioUnlocked ? '(Klik untuk Buka)' : ''}
                  </span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span>Suara Dibisukan</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Daftar Pesanan yang Membutuhkan Konfirmasi Ongkir Segera */}
        {waitingConfirmList.length > 0 && (
          <div className="mt-4 pt-3.5 border-t border-[#FED7AA] space-y-2">
            {waitingConfirmList.map((item) => (
              <div
                key={item.idDelivery}
                className="p-3 rounded-xl bg-white border border-[#F75C03]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-extrabold text-[#4737FF]">
                      Pesanan #{item.idOrder.slice(0, 8)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-xs font-bold">
                      {getPelaksanaInfo(item.pelaksana).label} •{' '}
                      {getMetodeDelivInfo(item.metodeDeliv).label}
                    </span>
                    <span className="font-bold text-[#171725] tabular-nums">
                      Jarak: {item.jarak} km
                    </span>
                  </div>
                  <p className="text-sm text-[#4B5068] line-clamp-1">
                    Alamat Tujuan:{' '}
                    <strong className="text-[#171725]">
                      {item.alamatTujuan}
                    </strong>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onQuickConfirm ? (
                    <button
                      type="button"
                      onClick={() => onQuickConfirm(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-extrabold shadow-xs cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>Isi Ongkir & Konfirmasi</span>
                    </button>
                  ) : (
                    <Link
                      href="/admin/deliveries"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-extrabold shadow-xs"
                    >
                      <span>Konfirmasi di Menu Pengiriman</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Ringkasan Pesanan Baru Lainnya (Menunggu Diambil Kurir) */}
        {waitingPickupList.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[#D1CDFF] flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2 text-[#171725]">
              <Clock className="w-4 h-4 text-[#4737FF] shrink-0" />
              <span>
                Terdapat <strong>{waitingPickupList.length} pesanan</strong>{' '}
                berstatus{' '}
                <strong>{getDeliveryStatusInfo('MENUNGGU_PICKUP').label}</strong>{' '}
                (Terbaru: <strong>#{waitingPickupList[0].idOrder.slice(0, 8)}</strong>{' '}
                • Ongkir {formatRupiah(waitingPickupList[0].ongkir)})
              </span>
            </div>

            {!onQuickConfirm && (
              <Link
                href="/admin/deliveries"
                className="font-extrabold text-[#4737FF] hover:underline inline-flex items-center gap-1 text-xs"
              >
                <span>Lihat Semua Pengiriman</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  );
}