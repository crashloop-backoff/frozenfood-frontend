'use client';

import React, { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogIn, ShieldAlert, Store } from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { BRAND_NAME } from '@/lib/brand';
import AdminWorkspaceShell from '@/components/admin/admin-workspace-shell';
import { AdminOrderMonitorProvider } from '@/components/admin/admin-order-monitor-provider';
import { AdminNewOrderBanner } from '@/components/admin/admin-order-alert';
import { DeliveriesSubnav } from '@/components/admin/deliveries-subnav';
import { AdminOrderAlertProvider } from '@/components/admin/admin-order-alert-context';

const emptySubscribe = () => () => {};

function AdminShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isDeliveriesRoute =
    pathname === '/admin/deliveries' ||
    pathname?.startsWith('/admin/deliveries/');

  useEffect(() => {
    if (mounted && !user) {
      router.replace('/login');
    }
  }, [mounted, user, router]);

  // Setelah hidrasi di klien: jika belum login -> arahkan ke halaman masuk
  if (mounted && !user) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F8FAFC] p-4">
        <div className="ff-card bg-white p-6 sm:p-8 max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#E7EFFF] text-[#4737FF] flex items-center justify-center mx-auto">
            <LogIn className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="font-heading text-lg font-extrabold text-[#171725]">
              Mengarahkan ke Halaman Masuk
            </h1>
            <p className="text-sm text-[#4B5068]">
              Silakan masuk menggunakan akun admin {BRAND_NAME} untuk membuka
              panel operasional.
            </p>
          </div>
          <Link
            href="/login"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk Sekarang</span>
          </Link>
        </div>
      </div>
    );
  }

  // Setelah hidrasi di klien: jika bukan ADMIN -> tahan akses & beri navigasi aman
  if (mounted && user && user.tipeAkun !== 'ADMIN') {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F8FAFC] p-4">
        <div className="ff-card bg-white p-6 sm:p-8 max-w-md w-full text-center space-y-4 border-[#E5484D]/30">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#B91C1C] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-heading text-lg font-extrabold text-[#171725]">
              Akses Khusus Admin
            </h1>
            <p className="text-sm text-[#4B5068] leading-relaxed">
              Akun <strong>{user.email}</strong> ({user.tipeAkun}) tidak
              memiliki izin untuk mengakses panel admin {BRAND_NAME}.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Link
              href="/"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 transition-all"
            >
              <Store className="w-4 h-4" />
              <span>Kembali ke Toko</span>
            </Link>
            <Link
              href="/login"
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] text-[#171725] text-sm font-semibold transition-colors"
            >
              <span>Ganti Akun Admin</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminWorkspaceShell>
      {/* Sub-navigasi modul Pengiriman selalu di posisi atas yang konsisten untuk semua 5 halaman pengiriman */}
      {mounted && isDeliveriesRoute && <DeliveriesSubnav />}

      {/* Banner gelap global PESANAN BARU MASUK! (otomatis hilang saat klik Buka Pengiriman / Tutup) */}
      {mounted && <AdminNewOrderBanner />}

      {/* Kerangka pemuatan selama SSR / sebelum hidrasi selesai */}
      {!mounted && (
        <div
          aria-busy="true"
          aria-label="Memuat panel admin"
          className="space-y-4 animate-pulse"
        >
          <div className="h-9 w-56 rounded-xl bg-[#E6E8F0]" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="h-28 rounded-2xl bg-white border border-[#E6E8F0]" />
            <div className="h-28 rounded-2xl bg-white border border-[#E6E8F0]" />
            <div className="h-28 rounded-2xl bg-white border border-[#E6E8F0]" />
          </div>
          <div className="h-64 rounded-2xl bg-white border border-[#E6E8F0]" />
        </div>
      )}

      {/* Tetap render {children} saat SSR agar validasi Instant Navigation Next.js 16 tidak men-drop segmen anak */}
      <div className={!mounted ? 'hidden' : undefined}>{children}</div>
    </AdminWorkspaceShell>
  );
}

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AdminOrderMonitorProvider>
      <AdminOrderAlertProvider>
        <AdminShellContent>{children}</AdminShellContent>
      </AdminOrderAlertProvider>
    </AdminOrderMonitorProvider>
  );
}
