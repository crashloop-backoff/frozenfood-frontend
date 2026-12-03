'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Snowflake,
  BarChart3,
  Truck,
  ChevronDown,
  Package,
  Users,
  MessageSquare,
  Store,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { useAdminUnreadChatCount } from '@/store/chat-store';
import { useAdminOrderMonitor } from '@/components/admin/admin-order-monitor-provider';
import { BRAND_ADMIN_EMAIL_FALLBACK, BRAND_NAME } from '@/lib/brand';
import { performCleanLogout } from '@/lib/session';

const DRAWER_ID = 'admin-sidebar-drawer';

interface AdminNavBadge {
  count: number;
  ariaLabel: string;
  className: string;
}

interface AdminNavLeafItem {
  type: 'link';
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: AdminNavBadge;
}

interface AdminNavSubItem {
  href: string;
  label: string;
  exact?: boolean;
}

interface AdminNavGroupItem {
  type: 'group';
  id: string;
  label: string;
  icon: LucideIcon;
  basePath: string;
  badge?: AdminNavBadge;
  children: AdminNavSubItem[];
}

type AdminNavItem = AdminNavLeafItem | AdminNavGroupItem;

function isPathInGroup(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

function isSubItemActive(pathname: string, item: AdminNavSubItem): boolean {
  if (item.exact) {
    return pathname === item.href || pathname === `${item.href}/`;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function AdminSidebarInner() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const unreadChatCount = useAdminUnreadChatCount(user?.tipeAkun === 'ADMIN');
  const { waitingPickupCount } = useAdminOrderMonitor();

  // Simpan pathname saat drawer dibuka agar perpindahan route otomatis menutup drawer tanpa efek tambahan.
  const [openPath, setOpenPath] = useState<string | null>(null);
  const mobileOpen = openPath === pathname;

  // Keadaan buka-tutup grup menu disimpan di state komponen saja dan di-reset saat pathname berubah
  // agar grup otomatis terbuka lagi saat masuk ke halaman pengiriman, sambil tetap bisa di-toggle manual.
  const [prevPathname, setPrevPathname] = useState<string>(pathname);
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>(
    {}
  );
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setGroupOverrides({});
  }

  const topbarRef = useRef<HTMLElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const shouldRestoreFocusRef = useRef(false);

  const openDrawer = () => {
    shouldRestoreFocusRef.current = false;
    setOpenPath(pathname);
  };

  const closeDrawer = (restoreFocus: boolean) => {
    shouldRestoreFocusRef.current = restoreFocus;
    setOpenPath(null);
  };

  useEffect(() => {
    if (!mobileOpen) {
      if (shouldRestoreFocusRef.current) {
        shouldRestoreFocusRef.current = false;
        menuButtonRef.current?.focus();
      }
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusFrame = window.requestAnimationFrame(() => {
      const closeBtn = closeButtonRef.current;
      if (closeBtn && window.getComputedStyle(closeBtn).display !== 'none') {
        closeBtn.focus();
      } else {
        drawerRef.current?.focus();
      }
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        shouldRestoreFocusRef.current = true;
        setOpenPath(null);
        return;
      }

      if (event.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        const visibleFocusables = Array.from(focusables).filter(
          (el) => window.getComputedStyle(el).display !== 'none'
        );
        if (visibleFocusables.length === 0) return;

        const first = visibleFocusables[0];
        const last = visibleFocusables[visibleFocusables.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    // Jika viewport melebar ke mode desktop (topbar disembunyikan CSS), tutup state drawer
    // sehingga kunci scroll body langsung dilepas.
    const handleResize = () => {
      const topbar = topbarRef.current;
      if (topbar && window.getComputedStyle(topbar).display === 'none') {
        shouldRestoreFocusRef.current = false;
        setOpenPath(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [mobileOpen]);

  const handleLogout = () => {
    performCleanLogout(queryClient);
    closeDrawer(false);
    router.push('/login');
  };

  const adminNavItems: AdminNavItem[] = [
    {
      type: 'link',
      href: '/admin/dashboard',
      label: 'Laporan & Omzet',
      icon: BarChart3,
    },
    {
      type: 'group',
      id: 'pengiriman',
      label: 'Pengiriman',
      icon: Truck,
      basePath: '/admin/deliveries',
      badge:
        waitingPickupCount > 0
          ? {
              count: waitingPickupCount,
              ariaLabel: `${waitingPickupCount} pesanan menunggu pickup`,
              className:
                'bg-orange-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums inline-flex items-center justify-center leading-none shrink-0',
            }
          : undefined,
      children: [
        {
          href: '/admin/deliveries',
          label: 'Semua Pengiriman',
          exact: true,
        },
        {
          href: '/admin/deliveries/rencana',
          label: 'Rencana Otomatis',
        },
        {
          href: '/admin/deliveries/kurir',
          label: 'Mode Kurir (HP)',
        },
        {
          href: '/admin/deliveries/metrik',
          label: 'Metrik Pengiriman',
        },
        {
          href: '/admin/deliveries/rute',
          label: 'Rute Manual',
        },
      ],
    },
    {
      type: 'link',
      href: '/admin/products',
      label: 'Produk & Batch Stok',
      icon: Package,
    },
    {
      type: 'link',
      href: '/admin/customers',
      label: 'Data Pelanggan',
      icon: Users,
    },
    {
      type: 'link',
      href: '/admin/chats',
      label: 'Chat Pelanggan',
      icon: MessageSquare,
      badge:
        unreadChatCount > 0
          ? {
              count: unreadChatCount,
              ariaLabel: `${unreadChatCount} pesan belum dibaca`,
              className:
                'min-w-[20px] h-5 px-1.5 rounded-full bg-[#C2410C] text-white text-xs font-extrabold inline-flex items-center justify-center leading-none shrink-0 tabular-nums',
            }
          : undefined,
    },
  ];

  const isGroupOpen = (group: AdminNavGroupItem): boolean => {
    if (group.id in groupOverrides) {
      return groupOverrides[group.id];
    }
    return isPathInGroup(pathname, group.basePath);
  };

  const toggleGroup = (group: AdminNavGroupItem) => {
    const currentlyOpen = isGroupOpen(group);
    setGroupOverrides((prev) => ({
      ...prev,
      [group.id]: !currentlyOpen,
    }));
  };

  return (
    <>
      {/* Top Bar Sticky Mobile (56px, dalam alur layout; disembunyikan di desktop oleh CSS) */}
      <header ref={topbarRef} className="lezzat-admin-topbar">
        <Link
          href="/admin/dashboard"
          className="flex items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-xl"
        >
          <div className="w-8 h-8 rounded-xl bg-[#4737FF] flex items-center justify-center text-white shrink-0">
            <Snowflake className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-heading text-sm font-extrabold tracking-tight block leading-none truncate">
              {BRAND_NAME}
            </span>
            <span className="text-xs text-[#ACA5FF] font-semibold uppercase tracking-widest block mt-0.5 truncate">
              Panel Admin
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2 shrink-0">
          {waitingPickupCount > 0 && (
            <Link
              href="/admin/deliveries"
              aria-label={`Pengiriman (${waitingPickupCount} pesanan menunggu pickup)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-orange-500 text-white text-xs font-bold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>
                {waitingPickupCount > 99 ? '99+' : waitingPickupCount}
              </span>
            </Link>
          )}

          {unreadChatCount > 0 && (
            <Link
              href="/admin/chats"
              aria-label={`Chat Pelanggan (${unreadChatCount} pesan belum dibaca)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#C2410C] text-white text-xs font-extrabold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{unreadChatCount > 99 ? '99+' : unreadChatCount}</span>
            </Link>
          )}

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => (mobileOpen ? closeDrawer(true) : openDrawer())}
            aria-expanded={mobileOpen}
            aria-controls={DRAWER_ID}
            aria-label={
              mobileOpen ? 'Tutup menu navigasi admin' : 'Buka menu navigasi admin'
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>
      </header>

      {/* Backdrop Drawer Mobile */}
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={() => closeDrawer(true)}
          className="lezzat-admin-backdrop"
        />
      )}

      {/* Sidebar Desktop & Drawer Mobile (markup tunggal, mode dikendalikan penuh oleh CSS) */}
      <aside
        id={DRAWER_ID}
        ref={drawerRef}
        tabIndex={-1}
        data-open={mobileOpen ? 'true' : 'false'}
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label="Menu navigasi admin"
        className="lezzat-admin-sidebar focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
      >
        {/* 1. Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-1 pb-6">
          <Link
            href="/admin/dashboard"
            onClick={() => closeDrawer(false)}
            className="flex items-center gap-3 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white rounded-xl"
          >
            <div className="w-10 h-10 rounded-2xl bg-[#4737FF] flex items-center justify-center text-white shadow-lg shadow-[#4737FF]/30 shrink-0">
              <Snowflake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-heading text-base font-extrabold text-white tracking-tight block leading-tight truncate">
                {BRAND_NAME}
              </span>
              <span className="text-xs font-bold tracking-[0.12em] text-[#ACA5FF] uppercase block mt-0.5 truncate">
                Panel Admin
              </span>
            </div>
          </Link>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => closeDrawer(true)}
            aria-label="Tutup menu navigasi admin"
            className="lezzat-admin-close-btn w-8 h-8 rounded-xl bg-white/10 hover:bg-white/15 text-white shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 2. Area Tengah (scroll internal mandiri pada tinggi layar kecil) */}
        <div className="lezzat-admin-scroll flex-1 min-h-0 overflow-y-auto space-y-6 pb-4">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#4737FF] text-white font-bold text-xs flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {user?.nama || 'Administrator'}
                </p>
                <p className="text-xs text-[#ACA5FF] truncate">
                  {user?.email || BRAND_ADMIN_EMAIL_FALLBACK}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <p className="px-3 text-xs font-bold uppercase tracking-[0.12em] text-[#9EA0B3] mb-2">
              MANAJEMEN OPERASIONAL
            </p>
            <nav aria-label="Menu operasional admin" className="space-y-1">
              {adminNavItems.map((item) => {
                if (item.type === 'group') {
                  const Icon = item.icon;
                  const open = isGroupOpen(item);
                  const hasActiveChild = item.children.some((child) =>
                    isSubItemActive(pathname, child)
                  );
                  const submenuId = `admin-nav-group-${item.id}`;
                  const groupBadge = item.badge;
                  const groupBadgeText =
                    groupBadge && groupBadge.count > 99
                      ? '99+'
                      : groupBadge?.count;

                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggleGroup(item)}
                        aria-expanded={open}
                        aria-controls={submenuId}
                        className={`w-full min-h-[42px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                          hasActiveChild
                            ? 'bg-[#4737FF]/20 text-white hover:bg-[#4737FF]/30'
                            : 'text-slate-200 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className="w-[18px] h-[18px] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="flex items-center gap-2 shrink-0">
                          {groupBadge && groupBadge.count > 0 && (
                            <span
                              aria-label={groupBadge.ariaLabel}
                              className={groupBadge.className}
                            >
                              {groupBadgeText}
                            </span>
                          )}
                          <ChevronDown
                            aria-hidden="true"
                            className={`w-4 h-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                              open ? 'rotate-180' : ''
                            } ${hasActiveChild ? 'text-[#ACA5FF]' : 'text-slate-300'}`}
                          />
                        </span>
                      </button>

                      <div
                        id={submenuId}
                        hidden={!open}
                        className={
                          open
                            ? 'mt-1 ml-5 pl-3 border-l border-white/15 space-y-1'
                            : 'hidden'
                        }
                      >
                        {open &&
                          item.children.map((child) => {
                            const childActive = isSubItemActive(
                              pathname,
                              child
                            );
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                onClick={() => closeDrawer(false)}
                                aria-current={childActive ? 'page' : undefined}
                                className={`flex items-center min-h-[38px] px-3 py-1.5 rounded-xl text-[13px] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                                  childActive
                                    ? 'bg-[#4737FF] text-white font-semibold shadow-md shadow-[#4737FF]/30'
                                    : 'text-slate-300 font-medium hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span className="truncate">{child.label}</span>
                              </Link>
                            );
                          })}
                      </div>
                    </div>
                  );
                }

                const Icon = item.icon;
                const isActive = pathname.startsWith(item.href);
                const badge = item.badge;
                const badgeText =
                  badge && badge.count > 99 ? '99+' : badge?.count;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => closeDrawer(false)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[42px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      isActive
                        ? 'bg-[#4737FF] text-white shadow-md shadow-[#4737FF]/30'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className="w-[18px] h-[18px] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>

                    {badge && badge.count > 0 && (
                      <span
                        aria-label={badge.ariaLabel}
                        className={badge.className}
                      >
                        {badgeText}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>

        {/* 3. Footer (selalu terlihat di bawah) */}
        <div className="shrink-0 space-y-2.5 pt-4 border-t border-white/10">
          <Link
            href="/"
            onClick={() => closeDrawer(false)}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Store className="w-4 h-4 text-[#ACA5FF]" />
            <span>Lihat Toko Pelanggan</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-red-500/30 hover:bg-red-500/15 text-red-400 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Sesi Admin</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export default function AdminSidebar() {
  return (
    <Suspense
      fallback={
        <>
          <div className="lezzat-admin-topbar" aria-hidden="true" />
          <aside className="lezzat-admin-sidebar" aria-hidden="true" />
        </>
      }
    >
      <AdminSidebarInner />
    </Suspense>
  );
}
