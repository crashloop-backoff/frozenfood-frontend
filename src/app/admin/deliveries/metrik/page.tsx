'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  Calendar,
  Clock,
  Info,
  RefreshCw,
  Route,
  SlidersHorizontal,
  Snowflake,
  TrendingDown,
  Truck,
} from 'lucide-react';
import { MetrikPengirimanChart } from '@/components/admin/metrik-pengiriman-chart';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ToastStack, useToast } from '@/components/ui/toast-banner';
import {
  useHitungUlangKalibrasi,
  useKalibrasi,
  useMetrikPengiriman,
} from '@/hooks/use-delivery-planning';
import {
  formatTanggalPendekTahun,
  getTodayWibYmd,
  shiftYmd,
} from '@/lib/dashboard-report';
import { getBucketJamLabel, getTripStatusInfo } from '@/lib/label-pengiriman';
import { formatWaktuSingkat, getErrorMessage } from '@/lib/utils';

type MetrikPreset = '7-hari' | '30-hari' | 'kustom';

const noopSubscribe = () => () => {};

function useTodayWibYmdClient(): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => getTodayWibYmd(),
    () => null
  );
}

function formatNumber(val: number | null | undefined, digits = 2): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '0';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatPersen(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '-';
  return `${val.toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function toWibIsoNaive(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (Number.isFinite(ms)) {
      const wib = new Date(ms + 7 * 60 * 60 * 1000);
      const yyyy = wib.getUTCFullYear();
      const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(wib.getUTCDate()).padStart(2, '0');
      const hh = String(wib.getUTCHours()).padStart(2, '0');
      const mi = String(wib.getUTCMinutes()).padStart(2, '0');
      const ss = String(wib.getUTCSeconds()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}`;
    }
  }
  return trimmed;
}

function interpretasiFaktor(faktor: number): string {
  if (!Number.isFinite(faktor)) return 'Normal';
  const diffPct = Math.round((faktor - 1) * 100);
  if (diffPct === 0) return 'Sesuai perkiraan awal';
  if (diffPct > 0) return `${diffPct}% lebih lama`;
  return `${Math.abs(diffPct)}% lebih cepat`;
}

export default function AdminMetrikPengirimanPage() {
  const todayWibYmd = useTodayWibYmdClient();
  const [activePreset, setActivePreset] = useState<MetrikPreset>('30-hari');
  const [dariInput, setDariInput] = useState<string>('');
  const [sampaiInput, setSampaiInput] = useState<string>('');
  const [appliedRange, setAppliedRange] = useState<{
    dari?: string;
    sampai?: string;
  }>({});
  const [dateError, setDateError] = useState<string | null>(null);
  const [confirmKalibrasiOpen, setConfirmKalibrasiOpen] =
    useState<boolean>(false);
  const { toasts, pushToast, dismissToast } = useToast();

  const {
    data: metrik,
    isLoading: isLoadingMetrik,
    isFetching: isFetchingMetrik,
    isError: isErrorMetrik,
    error: errorMetrik,
    refetch: refetchMetrik,
  } = useMetrikPengiriman(appliedRange.dari, appliedRange.sampai);

  const {
    data: kalibrasi = [],
    isLoading: isLoadingKalibrasi,
    isFetching: isFetchingKalibrasi,
    isError: isErrorKalibrasi,
    error: errorKalibrasi,
    refetch: refetchKalibrasi,
  } = useKalibrasi();

  const hitungUlangMutation = useHitungUlangKalibrasi();

  const displayedDari = dariInput || metrik?.periode.dari || '';
  const displayedSampai = sampaiInput || metrik?.periode.sampai || '';

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setDateError(null);
    const d = displayedDari;
    const s = displayedSampai;
    if (!d || !s) {
      setDateError('Tanggal awal dan tanggal akhir wajib diisi.');
      return;
    }
    if (d > s) {
      setDateError('Tanggal awal tidak boleh lebih lambat dari tanggal akhir.');
      return;
    }
    setActivePreset('kustom');
    setAppliedRange({ dari: d, sampai: s });
  };

  // Preset 7 Hari selalu menghitung mundur dari hari ini WIB (bukan dari rentang lama)
  const handleSelect7Hari = () => {
    setDateError(null);
    const akhir = todayWibYmd || getTodayWibYmd();
    const awal = shiftYmd(akhir, -6);
    setActivePreset('7-hari');
    setDariInput(awal);
    setSampaiInput(akhir);
    setAppliedRange({ dari: awal, sampai: akhir });
  };

  // Preset 30 Hari menghitung mundur 30 hari dari hari ini WIB
  const handleSelect30Hari = () => {
    setDateError(null);
    const akhir = todayWibYmd || getTodayWibYmd();
    const awal = shiftYmd(akhir, -29);
    setActivePreset('30-hari');
    setDariInput(awal);
    setSampaiInput(akhir);
    setAppliedRange({ dari: awal, sampai: akhir });
  };

  const handleConfirmHitungUlangKalibrasi = () => {
    hitungUlangMutation.mutate(undefined, {
      onSuccess: () => {
        setConfirmKalibrasiOpen(false);
        pushToast(
          'success',
          'Kalibrasi perkiraan tiba seluruh rentang jam berhasil dihitung ulang dari data pengiriman aktual.',
          'Kalibrasi diperbarui'
        );
      },
      onError: (err) => {
        setConfirmKalibrasiOpen(false);
        pushToast(
          'error',
          getErrorMessage(
            err,
            'Gagal menghitung ulang kalibrasi perkiraan tiba.'
          ),
          'Kalibrasi gagal'
        );
      },
    });
  };

  const handleRefreshAll = () => {
    refetchMetrik();
    refetchKalibrasi();
  };

  const isEmptyActual =
    !isLoadingMetrik &&
    !isErrorMetrik &&
    metrik !== undefined &&
    metrik.jumlahTrip === 0;

  const periodeRentangLabel = metrik
    ? `${formatTanggalPendekTahun(metrik.periode.dari)} – ${formatTanggalPendekTahun(metrik.periode.sampai)}`
    : '';

  return (
    <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-extrabold tracking-[0.14em] text-[#4737FF] uppercase">
            EVALUASI PENGIRIMAN
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
            Metrik Pengiriman &amp; Kalibrasi Waktu Tiba
          </h1>
          <p className="text-sm text-[#4B5068] mt-1.5 max-w-2xl leading-relaxed">
            Evaluasi penghematan jarak, ketepatan waktu, keamanan produk beku,
            akurasi perkiraan tiba, serta faktor kecepatan per rentang jam.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isFetchingMetrik || isFetchingKalibrasi}
          title={
            isFetchingMetrik || isFetchingKalibrasi
              ? 'Sedang memuat ulang data metrik'
              : undefined
          }
          className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:bg-[#F8FAFF] disabled:opacity-60 text-[#171725] text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed self-start sm:self-auto shadow-2xs"
        >
          <RefreshCw
            className={`w-4 h-4 text-[#4737FF] ${
              isFetchingMetrik || isFetchingKalibrasi ? 'animate-spin' : ''
            }`}
          />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Filter Rentang Tanggal */}
      <section className="ff-card bg-white p-4 sm:p-6 mb-6">
        <form
          onSubmit={handleApplyFilter}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <div>
              <label
                htmlFor="metrik-dari"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Dari Tanggal
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="metrik-dari"
                  type="date"
                  value={displayedDari}
                  onChange={(e) => {
                    setDariInput(e.target.value);
                    setActivePreset('kustom');
                  }}
                  className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:border-[#4737FF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="metrik-sampai"
                className="block text-xs font-bold text-[#171725] mb-1.5"
              >
                Sampai Tanggal
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="metrik-sampai"
                  type="date"
                  value={displayedSampai}
                  onChange={(e) => {
                    setSampaiInput(e.target.value);
                    setActivePreset('kustom');
                  }}
                  className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:border-[#4737FF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div
            role="group"
            aria-label="Pilih rentang cepat metrik"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              aria-pressed={activePreset === '7-hari'}
              onClick={handleSelect7Hari}
              className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                activePreset === '7-hari'
                  ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs shadow-[#4737FF]/25'
                  : 'bg-[#F8FAFF] border-[#E6E8F0] hover:border-[#4737FF] text-[#171725]'
              }`}
            >
              7 Hari Terakhir
            </button>
            <button
              type="button"
              aria-pressed={activePreset === '30-hari'}
              onClick={handleSelect30Hari}
              className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                activePreset === '30-hari'
                  ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs shadow-[#4737FF]/25'
                  : 'bg-[#F8FAFF] border-[#E6E8F0] hover:border-[#4737FF] text-[#171725]'
              }`}
            >
              30 Hari Terakhir
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#171725] hover:bg-[#2A2A3D] text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              Terapkan
            </button>
          </div>
        </form>

        {dateError && (
          <p role="alert" className="text-xs font-semibold text-[#B91C1C] mt-3">
            {dateError}
          </p>
        )}
      </section>

      {/* Loading State */}
      {isLoadingMetrik && (
        <div className="space-y-6 animate-pulse mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-28 rounded-2xl bg-white border border-[#E6E8F0]"
              />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-white border border-[#E6E8F0]" />
        </div>
      )}

      {/* Error State */}
      {!isLoadingMetrik && isErrorMetrik && (
        <div
          role="alert"
          className="ff-card bg-white border-red-200 p-6 text-center mb-6 space-y-3"
        >
          <AlertCircle className="w-8 h-8 text-[#B91C1C] mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#171725]">
              Gagal Memuat Metrik Pengiriman
            </p>
            <p className="text-sm text-[#B91C1C]">
              {getErrorMessage(
                errorMetrik,
                'Tidak dapat mengambil data metrik.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => refetchMetrik()}
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Konten Metrik */}
      {!isLoadingMetrik && !isErrorMetrik && metrik && (
        <div className="space-y-6">
          {/* Banner Empty State Data Aktual */}
          {isEmptyActual && (
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#4737FF]/25 bg-[#E7EFFF]/60 p-4 text-sm text-[#171725]"
            >
              <div className="flex items-start gap-3">
                <Info className="w-5 h-5 text-[#4737FF] shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold">
                    Belum ada pengiriman selesai pada periode ini
                  </p>
                  <p className="text-sm text-[#4B5068] mt-0.5 leading-relaxed">
                    Metrik aktual hanya menghitung perjalanan berstatus{' '}
                    <strong>{getTripStatusInfo('SELESAI').label}</strong> (
                    {periodeRentangLabel}). Perjalanan berstatus{' '}
                    <strong>{getTripStatusInfo('RENCANA').label}</strong> dan{' '}
                    <strong>{getTripStatusInfo('DISETUJUI').label}</strong>{' '}
                    tampil pada blok Rencana di bawah. Selesaikan perjalanan
                    lewat Mode Kurir (HP) atau susun rencana baru.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/admin/deliveries/rencana"
                  className="min-h-[38px] inline-flex items-center px-3.5 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
                >
                  Buka Rencana Otomatis
                </Link>
                <Link
                  href="/admin/deliveries/kurir"
                  className="min-h-[38px] inline-flex items-center px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-[#171725] text-xs font-bold"
                >
                  Mode Kurir (HP)
                </Link>
              </div>
            </div>
          )}

          {/* 1. Kartu KPI Aktual (Perjalanan Selesai) */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                Hasil Aktual (Perjalanan {getTripStatusInfo('SELESAI').label})
              </h2>
              <span className="text-xs font-semibold text-[#4B5068] tabular-nums">
                Periode: {periodeRentangLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <div className="ff-card bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4B5068]">
                    Pengiriman Selesai
                  </span>
                  <Truck className="w-4 h-4 text-[#4737FF]" />
                </div>
                <p className="font-heading text-2xl font-extrabold text-[#171725] mt-1.5 tabular-nums">
                  {metrik.jumlahPengiriman} pesanan
                </p>
                <p className="text-xs text-[#4B5068] mt-1 tabular-nums">
                  Dari <strong>{metrik.jumlahTrip}</strong> perjalanan •
                  rata-rata{' '}
                  <strong>
                    {formatNumber(metrik.menitRataRataPerPengiriman)} mnt
                  </strong>
                  /titik
                </p>
              </div>

              <div className="ff-card bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4B5068]">
                    Hemat Jarak vs Kirim Satu-Satu
                  </span>
                  <TrendingDown className="w-4 h-4 text-[#0F5132]" />
                </div>
                <p className="font-heading text-2xl font-extrabold text-[#0F5132] mt-1.5 tabular-nums">
                  {formatPersen(metrik.persenHematVsIndividual)}
                </p>
                <p className="text-xs text-[#4B5068] mt-1 tabular-nums">
                  {formatNumber(metrik.kmOptimasi)} km vs{' '}
                  {formatNumber(metrik.kmBaselineIndividual)} km kirim satu-satu
                </p>
              </div>

              <div className="ff-card bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4B5068]">
                    Hemat Jarak vs Urutan Masuk
                  </span>
                  <Route className="w-4 h-4 text-[#4737FF]" />
                </div>
                <p className="font-heading text-2xl font-extrabold text-[#4737FF] mt-1.5 tabular-nums">
                  {formatPersen(metrik.persenHematVsUrutanMasuk)}
                </p>
                <p className="text-xs text-[#4B5068] mt-1 tabular-nums">
                  {formatNumber(metrik.kmOptimasi)} km vs{' '}
                  {formatNumber(metrik.kmBaselineUrutanMasuk)} km urutan masuk
                </p>
              </div>

              <div className="ff-card bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4B5068]">
                    Ketepatan Waktu
                  </span>
                  <Clock className="w-4 h-4 text-[#0F5132]" />
                </div>
                <p className="font-heading text-2xl font-extrabold text-[#171725] mt-1.5 tabular-nums">
                  {formatPersen(metrik.tepatWaktuPersen)}
                </p>
                <p className="text-xs text-[#4B5068] mt-1">
                  Sesuai slot pelanggan atau perkiraan + toleransi 10 menit
                </p>
              </div>

              <div className="ff-card bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4B5068]">
                    Pelanggaran Rantai Dingin
                  </span>
                  <Snowflake
                    className={`w-4 h-4 ${
                      metrik.pelanggaranRantaiDinginTrip > 0
                        ? 'text-[#B91C1C]'
                        : 'text-[#0F5132]'
                    }`}
                  />
                </div>
                <p
                  className={`font-heading text-2xl font-extrabold mt-1.5 tabular-nums ${
                    metrik.pelanggaranRantaiDinginTrip > 0
                      ? 'text-[#B91C1C]'
                      : 'text-[#0F5132]'
                  }`}
                >
                  {metrik.pelanggaranRantaiDinginTrip} perjalanan
                </p>
                <p className="text-xs text-[#4B5068] mt-1">
                  Perjalanan yang melampaui batas aman paparan produk beku
                </p>
              </div>

              <div className="ff-card bg-white p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#4B5068]">
                    Selisih Rata-Rata Perkiraan Tiba
                  </span>
                  <Activity className="w-4 h-4 text-[#C2410C]" />
                </div>
                <p className="font-heading text-2xl font-extrabold text-[#171725] mt-1.5 tabular-nums">
                  {formatNumber(metrik.maeEtaMenit)} menit
                </p>
                <p className="text-xs text-[#4B5068] mt-1">
                  Rata-rata selisih perkiraan tiba terhadap waktu tiba aktual
                </p>
              </div>
            </div>
          </section>

          {/* 2. Grafik Harian Responsif */}
          <MetrikPengirimanChart perHari={metrik.perHari} />

          {/* 3. Blok Terpisah: Rencana (belum dijalankan) */}
          <section className="rounded-2xl border-2 border-dashed border-[#4737FF]/35 bg-[#F8FAFF] p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#E7EFFF] text-[#3529BF] text-xs font-extrabold uppercase mb-1">
                  Angka Rencana • Bukan Hasil Aktual
                </span>
                <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                  Rencana (belum dijalankan)
                </h2>
                <p className="text-sm text-[#4B5068]">
                  Proyeksi dari perjalanan berstatus{' '}
                  <strong>{getTripStatusInfo('RENCANA').label}</strong> dan{' '}
                  <strong>{getTripStatusInfo('DISETUJUI').label}</strong> pada
                  periode terpilih.
                </p>
              </div>

              <Link
                href="/admin/deliveries/rencana"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-xs font-bold text-[#4737FF] self-start sm:self-auto"
              >
                <span>Kelola Rencana</span>
              </Link>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-white border border-[#E6E8F0] p-3.5">
                <span className="text-xs font-semibold text-[#4B5068] block">
                  Perjalanan / Pesanan
                </span>
                <span className="font-heading text-lg font-extrabold text-[#171725] tabular-nums">
                  {metrik.rencana.jumlahTrip} perjalanan /{' '}
                  {metrik.rencana.jumlahPengiriman}
                </span>
              </div>

              <div className="rounded-xl bg-white border border-[#E6E8F0] p-3.5">
                <span className="text-xs font-semibold text-[#4B5068] block">
                  Proyeksi Jarak Optimasi
                </span>
                <span className="font-heading text-lg font-extrabold text-[#4737FF] tabular-nums">
                  {formatNumber(metrik.rencana.kmOptimasi)} km
                </span>
              </div>

              <div className="rounded-xl bg-white border border-[#E6E8F0] p-3.5">
                <span className="text-xs font-semibold text-[#4B5068] block">
                  Proyeksi Hemat vs Kirim Satu-Satu
                </span>
                <span className="font-heading text-lg font-extrabold text-[#0F5132] tabular-nums">
                  {formatPersen(metrik.rencana.persenHematVsIndividual)}
                </span>
                <span className="text-xs text-[#5F6479] block tabular-nums">
                  Kirim satu-satu:{' '}
                  {formatNumber(metrik.rencana.kmBaselineIndividual)} km
                </span>
              </div>

              <div className="rounded-xl bg-white border border-[#E6E8F0] p-3.5">
                <span className="text-xs font-semibold text-[#4B5068] block">
                  Proyeksi Hemat vs Urutan Masuk
                </span>
                <span className="font-heading text-lg font-extrabold text-[#171725] tabular-nums">
                  {formatPersen(metrik.rencana.persenHematVsUrutanMasuk)}
                </span>
                <span className="text-xs text-[#5F6479] block tabular-nums">
                  Urutan masuk:{' '}
                  {formatNumber(metrik.rencana.kmBaselineUrutanMasuk)} km
                </span>
              </div>
            </div>
          </section>

          {/* 4. Tabel Penyesuaian Perkiraan Tiba */}
          <section className="ff-card bg-white p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6E8F0]">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-heading text-base sm:text-lg font-extrabold text-[#171725]">
                    Penyesuaian Perkiraan Tiba per Rentang Jam
                  </h2>
                  <p className="text-xs sm:text-sm text-[#4B5068] mt-0.5">
                    Faktor 1,20 berarti waktu tempuh aktual rata-rata 20% lebih
                    lama dari perkiraan awal.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setConfirmKalibrasiOpen(true)}
                disabled={hitungUlangMutation.isPending}
                title={
                  hitungUlangMutation.isPending
                    ? 'Sedang menghitung ulang faktor kalibrasi'
                    : undefined
                }
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all cursor-pointer disabled:cursor-not-allowed self-start sm:self-auto"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    hitungUlangMutation.isPending ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {hitungUlangMutation.isPending
                    ? 'Menghitung Ulang...'
                    : 'Hitung Ulang Kalibrasi'}
                </span>
              </button>
            </div>

            {isLoadingKalibrasi ? (
              <div className="space-y-2 animate-pulse">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-11 rounded-xl bg-[#F1F3F8]" />
                ))}
              </div>
            ) : isErrorKalibrasi ? (
              <div
                role="alert"
                className="rounded-2xl bg-red-50 border border-red-200 p-5 text-center space-y-3"
              >
                <AlertCircle className="w-7 h-7 text-[#B91C1C] mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#171725]">
                    Gagal Memuat Data Kalibrasi Waktu Tiba
                  </p>
                  <p className="text-sm text-[#B91C1C]">
                    {getErrorMessage(
                      errorKalibrasi,
                      'Tidak dapat mengambil tabel penyesuaian perkiraan tiba saat ini.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => refetchKalibrasi()}
                  className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Coba Lagi</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto -mx-4 sm:mx-0">
                <div className="inline-block min-w-full align-middle px-4 sm:px-0">
                  <table className="min-w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E6E8F0] text-xs font-bold uppercase text-[#4B5068]">
                        <th className="py-2.5 pr-4">Rentang Jam</th>
                        <th className="py-2.5 pr-4">Faktor</th>
                        <th className="py-2.5 pr-4">Interpretasi</th>
                        <th className="py-2.5 pr-4">Sampel</th>
                        <th className="py-2.5">Diperbarui</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E8F0] text-sm">
                      {kalibrasi.map((row) => (
                        <tr key={row.bucket}>
                          <td className="py-3 pr-4 font-bold text-[#171725] whitespace-nowrap tabular-nums">
                            {getBucketJamLabel(row.bucket)}
                          </td>
                          <td className="py-3 pr-4 font-mono font-extrabold text-[#4737FF] tabular-nums whitespace-nowrap">
                            {formatNumber(row.faktor, 2)}
                          </td>
                          <td className="py-3 pr-4 text-sm text-[#4B5068] whitespace-nowrap">
                            {interpretasiFaktor(row.faktor)}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-[#171725] tabular-nums whitespace-nowrap">
                            {row.jumlahSampel} antaran
                          </td>
                          <td className="py-3 text-xs text-[#5F6479] whitespace-nowrap tabular-nums">
                            {row.diperbaruiPada
                              ? formatWaktuSingkat(
                                  toWibIsoNaive(row.diperbaruiPada)
                                )
                              : 'Belum pernah dikalibrasi'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Dialog Konfirmasi Hitung Ulang Kalibrasi */}
      <ConfirmDialog
        open={confirmKalibrasiOpen}
        title="Hitung ulang kalibrasi waktu tiba?"
        description="Sistem akan memperbarui faktor kecepatan untuk seluruh rentang jam (Pagi, Siang, Sore, Malam) berdasarkan riwayat pengiriman aktual terbaru."
        note="Faktor baru langsung dipakai untuk perkiraan tiba pada penyusunan rencana perjalanan berikutnya."
        confirmLabel="Ya, Hitung Ulang"
        cancelLabel="Batal"
        tone="primary"
        isPending={hitungUlangMutation.isPending}
        pendingLabel="Menghitung ulang..."
        onConfirm={handleConfirmHitungUlangKalibrasi}
        onCancel={() => {
          if (!hitungUlangMutation.isPending) setConfirmKalibrasiOpen(false);
        }}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
