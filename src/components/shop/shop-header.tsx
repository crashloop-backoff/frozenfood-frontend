'use client';

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useAuthStore } from '@/store/auth-store';
import { useCartStore } from '@/store/cart-store';

export const SHOP_SIDEBAR_TOGGLE_EVENT = 'lezzat:toggle-shop-sidebar';

const emptySubscribe = () => () => {};

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || '').trim();
  if (!source) return '';
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export interface ShopHeaderProps {
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  flush?: boolean;
}

export function ShopHeader({
  searchQuery,
  onSearchChange,
  flush = true,
}: ShopHeaderProps = {}) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const cartItems = useCartStore((state) => state.items);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [localSearch, setLocalSearch] = useState('');
  const isControlledSearch = typeof onSearchChange === 'function';
  const activeSearchQuery = isControlledSearch
    ? (searchQuery ?? '')
    : localSearch;

  const handleSearchInput = (nextVal: string) => {
    if (isControlledSearch) {
      onSearchChange(nextVal);
    } else {
      setLocalSearch(nextVal);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isControlledSearch) return;
    const trimmed = activeSearchQuery.trim();
    setMobileSearchOpen(false);
    router.push(trimmed ? `/?q=${encodeURIComponent(trimmed)}#katalog` : '/#katalog');
  };

  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [badgePopKey, setBadgePopKey] = useState(0);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const prevTotalQtyRef = useRef<number | null>(null);

  const activeUser = mounted ? user : null;
  const cartProductCount = mounted ? cartItems.length : 0;
  const cartTotalQty = useMemo(() => {
    if (!mounted) return 0;
    return cartItems.reduce(
      (sum, item) =>
        sum + (Number.isFinite(item.qty) ? Math.max(1, item.qty) : 1),
      0
    );
  }, [mounted, cartItems]);

  // Deteksi scroll dengan IntersectionObserver pada elemen sentinel
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first) {
          setIsScrolled(!first.isIntersecting);
        }
      },
      { threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  // Pantulkan lencana keranjang 250ms saat jumlah bertambah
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
    if (mobileSearchOpen) {
      mobileInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  const handleOpenMobileMenu = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SHOP_SIDEBAR_TOGGLE_EVENT));
    }
  };

  const initials = activeUser
    ? getInitials(activeUser.nama, activeUser.email)
    : '';
  const firstName = activeUser?.nama?.trim().split(/\s+/)[0] || '';

  return (
    <>
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className={`${flush ? '-mt-5 sm:-mt-6' : ''} h-px w-full pointer-events-none`}
      />

      <header
        data-scrolled={isScrolled ? 'true' : 'false'}
        className={`sticky top-0 z-35 ${flush ? '-mx-4 sm:-mx-6' : ''} bg-[var(--ff-header-bg)] border-b border-[var(--ff-header-border)] transition-[box-shadow] duration-200 ${
          isScrolled ? 'shadow-sm' : 'shadow-none'
        }`}
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-4">
          {mobileSearchOpen ? (
            <form
              onSubmit={handleSearchSubmit}
              className="flex md:hidden items-center gap-2 w-full"
            >
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[var(--ff-text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={mobileInputRef}
                  type="search"
                  aria-label="Cari produk"
                  value={activeSearchQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setMobileSearchOpen(false);
                    }
                  }}
                  placeholder="Cari produk"
                  className="w-full h-11 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-search-border)] pl-10 pr-10 text-base text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-tertiary)] focus:border-[var(--ff-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] transition-colors"
                />
                {activeSearchQuery && (
                  <button
                    type="button"
                    onClick={() => handleSearchInput('')}
                    aria-label="Hapus kata kunci pencarian"
                    className="w-9 h-9 rounded-full text-[var(--ff-text-tertiary)] hover:text-[var(--ff-text-primary)] inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="Tutup pencarian"
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-full text-sm font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] inline-flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
              >
                Tutup
              </button>
            </form>
          ) : (
            <>
              {/* Kiri: hanya tombol hamburger di layar kecil + kolom cari mengisi ruang */}
              <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={handleOpenMobileMenu}
                  aria-label="Buka menu navigasi"
                  className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 rounded-full text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] hover:bg-[var(--ff-pill-indigo-bg)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                >
                  <Menu className="w-5 h-5" aria-hidden="true" />
                </button>

                {/* Kolom cari pil putih (tablet & desktop, mengisi ruang bekas logo maks 560px) */}
                <form
                  onSubmit={handleSearchSubmit}
                  className="hidden md:block flex-1 max-w-[560px]"
                >
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-[var(--ff-text-tertiary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Cari produk"
                      value={activeSearchQuery}
                      onChange={(e) => handleSearchInput(e.target.value)}
                      placeholder="Cari bakso, nugget, dimsum, sosis"
                      className="w-full h-11 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-search-border)] pl-10 pr-10 text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-tertiary)] focus:border-[var(--ff-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] transition-colors"
                    />
                    {activeSearchQuery && (
                      <button
                        type="button"
                        onClick={() => handleSearchInput('')}
                        aria-label="Hapus kata kunci pencarian"
                        className="w-8 h-8 rounded-full text-[var(--ff-text-tertiary)] hover:text-[var(--ff-text-primary)] inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </form>
              </div>

              {/* Kanan: ikon cari mobile + pil akun + pil keranjang */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(true)}
                  aria-label="Cari produk"
                  aria-expanded={mobileSearchOpen}
                  className="md:hidden min-w-[44px] min-h-[44px] rounded-full bg-[var(--ff-surface)] border border-[var(--ff-search-border)] text-[var(--ff-text-secondary)] hover:text-[var(--ff-primary)] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                </button>

                {activeUser ? (
                  <Link
                    href="/profile"
                    aria-label={`Profil ${activeUser.nama}`}
                    className="min-w-[44px] min-h-[44px] pl-1.5 pr-1.5 sm:pr-3.5 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-header-border)] text-sm font-medium text-[var(--ff-text-primary)] hover:border-[var(--ff-search-border)] hover:text-[var(--ff-primary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] text-xs font-semibold inline-flex items-center justify-center shrink-0">
                      {initials || <User className="w-4 h-4" aria-hidden="true" />}
                    </span>
                    <span className="hidden sm:inline max-w-[120px] truncate">
                      {firstName}
                    </span>
                  </Link>
                ) : (
                  <Link
                    href="/login"
                    aria-label="Masuk akun"
                    className="min-w-[44px] min-h-[44px] pl-1.5 pr-1.5 sm:pr-3.5 rounded-full bg-[var(--ff-surface)] border border-[var(--ff-header-border)] text-sm font-medium text-[var(--ff-text-primary)] hover:border-[var(--ff-search-border)] hover:text-[var(--ff-primary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                  >
                    <span className="w-8 h-8 rounded-full bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] inline-flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="hidden sm:inline">Masuk</span>
                  </Link>
                )}

                <Link
                  href="/cart"
                  aria-label={
                    cartProductCount > 0
                      ? `Keranjang belanja, ${cartProductCount} produk`
                      : 'Keranjang belanja'
                  }
                  className="relative min-w-[44px] min-h-[44px] px-3 sm:px-4 rounded-full bg-[var(--ff-pill-indigo-bg)] hover:bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-primary)]"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline text-sm font-semibold">
                    Keranjang
                  </span>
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
            </>
          )}
        </div>
      </header>
    </>
  );
}

export default ShopHeader;
