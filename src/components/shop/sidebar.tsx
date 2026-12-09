'use client';

import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  Suspense,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Snowflake,
  Home,
  ShoppingBag,
  Package,
  User,
  LogIn,
  LogOut,
  ShieldCheck,
  PanelLeftClose,
  Menu,
  X,
  MessageCircle,
} from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { useCartStore } from '@/store/cart-store';
import {
  useChatStore,
  useCustomerUnreadChatCount,
} from '@/store/chat-store';
import CustomerAvatar from '@/components/shop/customer-avatar';
import ChatWidget from '@/components/shop/chat-widget';
import { SHOP_SIDEBAR_TOGGLE_EVENT } from '@/components/shop/shop-header';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/brand';
import { performCleanLogout } from '@/lib/session';

const emptySubscribe = () => () => {};

function subscribeDesktopViewport(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia('(min-width: 1024px)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getDesktopViewportSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(min-width: 1024px)').matches;
}

interface ShopSidebarProps {
  hideMobileTopbar?: boolean;
}

function ShopSidebarContent({ hideMobileTopbar = false }: ShopSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const cartItems = useCartStore((state) => state.items);
  const rawCartProductCount = cartItems.length;
  const setChatMode = useChatStore((state) => state.setMode);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDesktopViewport = useSyncExternalStore(
    subscribeDesktopViewport,
    getDesktopViewportSnapshot,
    () => false
  );

  const [isDesktopHidden, setIsDesktopHidden] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('ff-sidebar-hidden') === '1';
    } catch {
      return false;
    }
  });
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isTopbarScrolled, setIsTopbarScrolled] = useState(false);
  const [badgePopKey, setBadgePopKey] = useState(0);

  const topbarSentinelRef = useRef<HTMLDivElement | null>(null);
  const prevTotalQtyRef = useRef<number | null>(null);

  const cartTotalQty = useMemo(() => {
    if (!mounted) return 0;
    return cartItems.reduce(
      (sum, item) => sum + (Number.isFinite(item.qty) ? Math.max(1, item.qty) : 1),
      0
    );
  }, [mounted, cartItems]);

  useEffect(() => {
    const handleToggleEvent = () => {
      setIsMobileOpen((prev) => !prev);
    };
    window.addEventListener(SHOP_SIDEBAR_TOGGLE_EVENT, handleToggleEvent);
    return () => {
      window.removeEventListener(SHOP_SIDEBAR_TOGGLE_EVENT, handleToggleEvent);
    };
  }, []);

  useEffect(() => {
    if (hideMobileTopbar) return;
    const sentinel = topbarSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first) {
          setIsTopbarScrolled(!first.isIntersecting);
        }
      },
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hideMobileTopbar]);

  useEffect(() => {
    if (!mounted) return;
    if (prevTotalQtyRef.current === null) {
      prevTotalQtyRef.current = cartTotalQty;
      return;
    }
    if (cartTotalQty > prevTotalQtyRef.current) {
      const raf = requestAnimationFrame(() =>
        setBadgePopKey((prev) => prev + 1)
      );
      prevTotalQtyRef.current = cartTotalQty;
      return () => cancelAnimationFrame(raf);
    }
    prevTotalQtyRef.current = cartTotalQty;
  }, [mounted, cartTotalQty]);

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen]);

  const activeUser = mounted ? user : null;
  const customerChatId =
    mounted && activeUser && activeUser.tipeAkun !== 'ADMIN'
      ? activeUser.idUser || activeUser.email || null
      : null;

  // Berbagi satu sumber polling tunggal dengan ChatWidget (jeda otomatis saat tab tersembunyi)
  const unreadChatCount = useCustomerUnreadChatCount(customerChatId);

  const toggleDesktopSidebar = () => {
    setIsDesktopHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ff-sidebar-hidden', next ? '1' : '0');
      } catch {
        // Abaikan
      }
      return next;
    });
  };

  const cartProductCount = mounted ? rawCartProductCount : 0;

  const handleLogout = () => {
    performCleanLogout(queryClient);
    setIsMobileOpen(false);
    router.push('/login');
  };

  const isOnChatRoute =
    pathname === '/chat' || pathname.startsWith('/chat/');

  const navItems = [
    {
      label: 'Beranda & Katalog',
      href: '/',
      icon: Home,
      active: pathname === '/' || pathname.startsWith('/products'),
    },
    {
      label: 'Keranjang',
      href: '/cart',
      icon: ShoppingBag,
      active: pathname.startsWith('/cart') || pathname.startsWith('/checkout'),
      badge: cartProductCount > 0 ? String(cartProductCount) : undefined,
    },
    {
      label: 'Pesanan Saya',
      href: '/orders',
      icon: Package,
      active: pathname.startsWith('/orders'),
    },
    {
      label: 'Profil Saya',
      href: '/profile',
      icon: User,
      active: pathname.startsWith('/profile'),
    },
  ];

  return (
    <>
      {/* Top Bar Sticky Mobile/Tablet Lavender Tipis tanpa logo (56px; disembunyikan di >= 1024px) */}
      {!hideMobileTopbar && (
        <>
          <div
            ref={topbarSentinelRef}
            aria-hidden="true"
            className="h-px w-full pointer-events-none lg:hidden"
          />
          <header
            data-scrolled={isTopbarScrolled ? 'true' : 'false'}
            className="lezzat-shop-topbar"
          >
            <button
              type="button"
              onClick={() => setIsMobileOpen((prev) => !prev)}
              aria-expanded={isMobileOpen}
              aria-controls="shop-sidebar-drawer"
              aria-label={
                isMobileOpen
                  ? 'Tutup menu navigasi'
                  : 'Buka menu navigasi'
              }
              title="Menu navigasi"
              className="min-w-[44px] min-h-[44px] -ml-1.5 rounded-full text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] hover:bg-[var(--ff-pill-indigo-bg)] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {activeUser ? (
                <Link
                  href="/profile"
                  onClick={() => setIsMobileOpen(false)}
                  aria-label={`Profil ${activeUser.nama}`}
                  className="min-w-[44px] min-h-[44px] pl-1.5 pr-1.5 sm:pr-3 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-header-border)] text-sm font-medium text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                >
                  <span className="w-8 h-8 rounded-full bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] text-xs font-semibold inline-flex items-center justify-center shrink-0">
                    {(activeUser.nama || activeUser.email || 'U')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0]?.toUpperCase() || '')
                      .join('')}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {activeUser.nama.trim().split(/\s+/)[0]}
                  </span>
                </Link>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setIsMobileOpen(false)}
                  aria-label="Masuk akun"
                  className="min-w-[44px] min-h-[44px] pl-1.5 pr-1.5 sm:pr-3 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-header-border)] text-sm font-medium text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                >
                  <span className="w-8 h-8 rounded-full bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] inline-flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="hidden sm:inline">Masuk</span>
                </Link>
              )}

              <Link
                href="/cart"
                onClick={() => setIsMobileOpen(false)}
                aria-label={
                  cartProductCount > 0
                    ? `Keranjang belanja, ${cartProductCount} produk`
                    : 'Keranjang belanja'
                }
                className="relative min-w-[44px] min-h-[44px] px-3 rounded-full bg-[var(--ff-pill-indigo-bg)] hover:bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                {cartProductCount > 0 && (
                  <span
                    key={badgePopKey}
                    className={`min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--ff-accent)] text-white text-xs font-bold inline-flex items-center justify-center tabular-nums ${
                      badgePopKey > 0 ? 'ff-badge-pop' : ''
                    }`}
                  >
                    {cartProductCount}
                  </span>
                )}
              </Link>
            </div>
          </header>
        </>
      )}

      {/* Tombol Pembuka Sidebar saat Disembunyikan di Desktop (>= 1024px) */}
      <button
        type="button"
        onClick={toggleDesktopSidebar}
        title="Tampilkan Menu Navigasi"
        className={`fixed top-3.5 left-3.5 z-50 hidden items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--ff-surface)] border border-[var(--ff-border)] text-[var(--ff-text-primary)] hover:text-[var(--ff-cta)] hover:border-[var(--ff-cta)]/40 shadow-sm text-xs font-medium transition-[color,border-color,background-color] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] ${
          isDesktopHidden ? 'lg:inline-flex' : 'lg:hidden'
        }`}
      >
        <Menu className="w-4 h-4 text-[var(--ff-cta)]" />
        <span>Menu</span>
      </button>

      {/* Backdrop Drawer Mobile */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
        />
      )}

      {/* Panel Sidebar Pelanggan */}
      <aside
        id="shop-sidebar-drawer"
        role={isMobileOpen ? 'dialog' : undefined}
        aria-modal={isMobileOpen ? true : undefined}
        aria-label="Menu navigasi pelanggan"
        inert={isDesktopViewport ? isDesktopHidden : !isMobileOpen}
        className={`lezzat-shop-sidebar fixed lg:sticky top-0 left-0 z-50 h-dvh overflow-y-auto bg-[var(--ff-surface)] border-r border-[var(--ff-border)] flex flex-col justify-between gap-4 transition-[transform,opacity] duration-250 motion-reduce:transition-none shrink-0 ${
          isMobileOpen
            ? 'translate-x-0 w-64 p-4 shadow-sm visible pointer-events-auto'
            : '-translate-x-full invisible pointer-events-none lg:translate-x-0'
        } ${
          isDesktopHidden
            ? 'lg:w-0 lg:p-0 lg:border-r-0 lg:overflow-hidden lg:invisible lg:pointer-events-none'
            : 'lg:w-64 lg:p-4 lg:visible lg:pointer-events-auto'
        }`}
      >
        <div className="space-y-5 min-w-[220px]">
          {/* Header Brand + Tombol Sembunyikan */}
          <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-[var(--ff-border)]">
            <Link
              href="/"
              onClick={() => setIsMobileOpen(false)}
              className="flex items-center gap-2.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[var(--ff-cta)] rounded-lg"
            >
              <div className="w-9 h-9 rounded-lg bg-[var(--ff-cta)] text-white flex items-center justify-center shrink-0">
                <Snowflake className="w-4 h-4" />
              </div>
              <div className="truncate">
                <span className="font-heading text-sm font-semibold text-[var(--ff-text-primary)] block leading-tight truncate">
                  {BRAND_NAME}
                </span>
                <span className="text-xs font-normal text-[var(--ff-text-tertiary)] block mt-0.5 truncate" title={BRAND_TAGLINE}>
                  Rantai dingin -18°C
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setIsMobileOpen(false);
                } else {
                  toggleDesktopSidebar();
                }
              }}
              title="Sembunyikan Sidebar"
              aria-label="Sembunyikan Sidebar"
              className="w-11 h-11 lg:w-9 lg:h-9 rounded-xl text-[var(--ff-text-tertiary)] hover:text-[var(--ff-text-primary)] hover:bg-[var(--ff-bg)] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--ff-cta)]"
            >
              <PanelLeftClose className="w-4 h-4 hidden lg:block" />
              <X className="w-4 h-4 lg:hidden" />
            </button>
          </div>

          {/* Menu Navigasi Pelanggan */}
          <nav aria-label="Menu pelanggan" className="space-y-1">
            <p className="px-3 text-xs font-medium text-[var(--ff-text-tertiary)] mb-2">
              Menu pelanggan
            </p>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsMobileOpen(false)}
                  aria-current={item.active ? 'page' : undefined}
                  className={`min-h-[40px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] ${
                    item.active
                      ? 'bg-[var(--ff-cta)] text-white font-semibold'
                      : 'text-[var(--ff-text-secondary)] font-medium hover:bg-[var(--ff-bg)] hover:text-[var(--ff-text-primary)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold inline-flex items-center justify-center tabular-nums ${
                        item.active
                          ? 'bg-white text-[var(--ff-primary)]'
                          : item.href === '/cart'
                            ? 'bg-[var(--ff-accent)] text-white'
                            : 'bg-[var(--ff-primary)] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}

            {/* Tautan Menu "Chat Admin" -> Route /chat (Mode Expanded) */}
            {activeUser?.tipeAkun !== 'ADMIN' && (
              <Link
                href="/chat"
                onClick={() => {
                  setIsMobileOpen(false);
                  setChatMode('expanded');
                }}
                aria-current={isOnChatRoute ? 'page' : undefined}
                className={`min-h-[40px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] ${
                  isOnChatRoute
                    ? 'bg-[var(--ff-cta)] text-white font-semibold'
                    : 'text-[var(--ff-text-secondary)] font-medium hover:bg-[var(--ff-bg)] hover:text-[var(--ff-text-primary)]'
                }`}
              >
                <div className="flex items-center gap-2.5 truncate">
                  <MessageCircle className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">Chat Admin</span>
                </div>
                {unreadChatCount > 0 && (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-xs font-semibold inline-flex items-center justify-center tabular-nums ${
                      isOnChatRoute
                        ? 'bg-white text-[var(--ff-cta)]'
                        : 'bg-[var(--ff-cta)] text-white'
                    }`}
                  >
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </Link>
            )}

            {activeUser?.tipeAkun === 'ADMIN' && (
              <div className="pt-2 mt-2 border-t border-[var(--ff-border)]">
                <Link
                  href="/admin/dashboard"
                  onClick={() => setIsMobileOpen(false)}
                  className="min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[var(--ff-bg)] border border-[var(--ff-border)] text-[var(--ff-cta)] hover:bg-[var(--ff-cta)] hover:text-white text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
                >
                  <ShieldCheck className="w-[18px] h-[18px] shrink-0" />
                  <span>Panel Admin</span>
                </Link>
              </div>
            )}
          </nav>

          {/* Info Suhu Gudang */}
          <div className="rounded-xl bg-[var(--ff-bg)] border border-[var(--ff-border)] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-[var(--ff-text-primary)]">
                Suhu gudang
              </span>
              <span className="font-semibold text-[var(--ff-success-text)] text-xs tabular-nums">
                -18°C
              </span>
            </div>
            <p className="text-xs text-[var(--ff-text-secondary)] leading-relaxed">
              Gratis ongkir ≤ 5 km · Sameday sebelum 15.00 WIB
            </p>
          </div>
        </div>

        {/* Bagian Bawah: Status Akun + Foto Profil */}
        <div className="pt-3.5 border-t border-[#E6E8F0] min-w-[220px]">
          {activeUser ? (
            <div className="space-y-2.5">
              <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-[#E6E8F0] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CustomerAvatar
                    user={activeUser as unknown as Record<string, unknown>}
                    size="sm"
                    enablePreview
                  />
                  <Link
                    href="/profile"
                    onClick={() => setIsMobileOpen(false)}
                    className="min-w-0 hover:text-[#4737FF] transition-colors"
                  >
                    <p className="text-sm font-semibold text-[#171725] truncate">
                      {activeUser.nama}
                    </p>
                    <p className="text-xs text-[#5F6479] truncate">
                      {activeUser.email}
                    </p>
                  </Link>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#4737FF]/10 text-[#4737FF] text-xs font-bold shrink-0">
                  {activeUser.tipeAkun}
                </span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#4B5068] hover:text-[#B91C1C] hover:bg-red-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar Akun</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/login"
                onClick={() => setIsMobileOpen(false)}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk</span>
              </Link>
              <Link
                href="/register"
                onClick={() => setIsMobileOpen(false)}
                className="min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#171725] text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
              >
                <span>Daftar</span>
              </Link>
            </div>
          )}
        </div>
      </aside>
      <ChatWidget isDesktopSidebarHidden={isDesktopHidden} />
    </>
  );
}

export default function ShopSidebar({
  hideMobileTopbar = false,
}: ShopSidebarProps = {}) {
  return (
    <Suspense
      fallback={
        <>
          {!hideMobileTopbar && (
            <div className="lezzat-shop-topbar" aria-hidden="true" />
          )}
          <aside
            aria-hidden="true"
            className="lezzat-shop-sidebar hidden lg:block w-64 shrink-0 bg-[var(--ff-surface)] border-r border-[var(--ff-border)] p-4 h-dvh"
          />
        </>
      }
    >
      <ShopSidebarContent hideMobileTopbar={hideMobileTopbar} />
    </Suspense>
  );
}
