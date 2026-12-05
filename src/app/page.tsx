'use client';

import React, {
  Suspense,
  useState,
  useMemo,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Snowflake,
  ShieldCheck,
  Truck,
  ShoppingBag,
  RefreshCw,
  AlertCircle,
  Layers,
  CheckCircle2,
  Building2,
  Clock,
  FileText,
  ArrowRight,
  Star,
  Sparkles,
  Tag,
  Utensils,
  Fish,
  Beef,
  Soup,
  Cookie,
  PackageCheck,
  Quote,
  ThumbsUp,
  Zap,
  Flame,
  Percent,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { ProductCatalogResponse } from '@/types/api';
import { formatRupiah, getErrorMessage, getProductStock } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { useCartStore } from '@/store/cart-store';
import ShopSidebar from '@/components/shop/sidebar';
import ProductCard, {
  extractProductPromo,
  formatProductExpDate,
  resolveProductImageUrl,
} from '@/components/shop/product-card';
import HeroCarousel from '@/components/shop/hero-carousel';
import ShopFooter from '@/components/shop/footer';
import IncompleteProfileBanner from '@/components/auth/incomplete-profile-banner';
import CustomerAvatar from '@/components/shop/customer-avatar';

function getCategoryVisual(categoryName: string) {
  const lower = categoryName.toLowerCase();
  if (
    lower.includes('ikan') ||
    lower.includes('seafood') ||
    lower.includes('udang') ||
    lower.includes('cumi')
  ) {
    return { Icon: Fish, desc: 'Olahan laut segar bebas pengawet' };
  }
  if (
    lower.includes('sapi') ||
    lower.includes('daging') ||
    lower.includes('beef') ||
    lower.includes('sosis')
  ) {
    return { Icon: Beef, desc: 'Potongan & olahan daging pilihan' };
  }
  if (
    lower.includes('bakso') ||
    lower.includes('dimsum') ||
    lower.includes('kuah') ||
    lower.includes('dumpling')
  ) {
    return { Icon: Soup, desc: 'Kenyal, gurih & praktis disajikan' };
  }
  if (
    lower.includes('nugget') ||
    lower.includes('ayam') ||
    lower.includes('chicken') ||
    lower.includes('karaage')
  ) {
    return { Icon: Utensils, desc: 'Lauk praktis favorit keluarga' };
  }
  if (
    lower.includes('kentang') ||
    lower.includes('snack') ||
    lower.includes('camilan') ||
    lower.includes('roti')
  ) {
    return { Icon: Cookie, desc: 'Camilan renyah pendamping santai' };
  }
  return { Icon: Snowflake, desc: 'Kualitas rantai dingin -18°C' };
}

const DEALS_FRAME_ITEMS = [
  { Icon: Flame, label: 'FLASH SALE' },
  { Icon: Percent, label: 'HEMAT 20–50%' },
  { Icon: Snowflake, label: '-18°C' },
  { Icon: Truck, label: 'GRATIS ONGKIR' },
  { Icon: FileText, label: 'NOTA PDF' },
  { Icon: Zap, label: 'STOK TERBATAS' },
] as const;

const DEALS_SPARKLE_COORDS = [
  {
    top: '18%',
    right: '19%',
    size: 14,
    minOp: 0.35,
    maxOp: 0.55,
    dur: '10s',
    delay: '0s',
  },
  {
    top: '34%',
    right: '4%',
    size: 12,
    minOp: 0.3,
    maxOp: 0.5,
    dur: '13s',
    delay: '2.5s',
  },
  {
    bottom: '22%',
    right: '26%',
    size: 13,
    minOp: 0.3,
    maxOp: 0.52,
    dur: '11.5s',
    delay: '1.2s',
  },
  {
    bottom: '12%',
    right: '11%',
    size: 12,
    minOp: 0.32,
    maxOp: 0.5,
    dur: '14s',
    delay: '3.8s',
  },
] as const;

function buildRoundedRectSegment(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  return [
    `H ${x + width - r}`,
    `A ${r} ${r} 0 0 1 ${x + width} ${y + r}`,
    `V ${y + height - r}`,
    `A ${r} ${r} 0 0 1 ${x + width - r} ${y + height}`,
    `H ${x + r}`,
    `A ${r} ${r} 0 0 1 ${x} ${y + height - r}`,
    `V ${y + r}`,
    `A ${r} ${r} 0 0 1 ${x + r} ${y}`,
  ].join(' ');
}

function buildRoundedRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  return `M ${x + r} ${y} ${buildRoundedRectSegment(x, y, width, height, r)} Z`;
}

function DealsOrbitFrame() {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const [dims, setDims] = useState({ w: 0, h: 0, band: 30, rOut: 16 });

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const parent = el.parentElement;
      const cs = parent ? getComputedStyle(parent) : null;
      const band = cs
        ? parseFloat(cs.getPropertyValue('--band')) || (w < 600 ? 22 : 30)
        : w < 600
          ? 22
          : 30;
      const rOut = cs ? parseFloat(cs.borderTopLeftRadius) || 16 : 16;

      setDims((prev) =>
        prev.w === w && prev.h === h && prev.band === band && prev.rOut === rOut
          ? prev
          : { w, h, band, rOut }
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h, band, rOut } = dims;
  const isReady = w > 0 && h > 0;
  const isMobile = band <= 22;
  const rIn = isMobile ? 10 : 14;
  const rMid = isMobile ? 14 : 18;
  const innerW = Math.max(0, w - 2 * band);
  const innerH = Math.max(0, h - 2 * band);
  const midW = Math.max(0, w - band);
  const midH = Math.max(0, h - band);
  const rMidClamped = Math.max(0, Math.min(rMid, midW / 2, midH / 2));

  const P = 2 * (midW + midH) - (8 - 2 * Math.PI) * rMidClamped;
  const N = Math.max(8, Math.round(P / 230));
  const step = P / N;
  const orbitDur = P / 55;

  const midPath1LapId = `deals-mid-1-${uid}`;
  const midPath2LapId = `deals-mid-2-${uid}`;
  const innerPath1LapId = `deals-in-1-${uid}`;

  const ringPath = isReady
    ? `${buildRoundedRectPath(0, 0, w, h, rOut)} ${buildRoundedRectPath(
        band,
        band,
        innerW,
        innerH,
        rIn
      )}`
    : '';
  const midPath1Lap = isReady
    ? buildRoundedRectPath(band / 2, band / 2, midW, midH, rMidClamped)
    : '';
  const midPath2Lap = isReady
    ? `M ${band / 2 + rMidClamped} ${band / 2} ${buildRoundedRectSegment(
        band / 2,
        band / 2,
        midW,
        midH,
        rMidClamped
      )} ${buildRoundedRectSegment(
        band / 2,
        band / 2,
        midW,
        midH,
        rMidClamped
      )}`
    : '';
  const innerPath1Lap = isReady
    ? buildRoundedRectPath(band, band, innerW, innerH, rIn)
    : '';

  const iconSize = isMobile ? 12 : 13;
  const iconHalf = iconSize / 2;

  return (
    <div
      ref={frameRef}
      className="deals-frame absolute inset-0 pointer-events-none z-20"
      aria-hidden="true"
    >
      {isReady && (
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className="block w-full h-full overflow-visible"
        >
          <defs>
            <path id={midPath1LapId} d={midPath1Lap} />
            <path id={midPath2LapId} d={midPath2Lap} />
            <path id={innerPath1LapId} d={innerPath1Lap} />
          </defs>

          {/* Cincin jalur berlubang */}
          <path d={ringPath} fill="#141236" fillRule="evenodd" />

          {/* Garis tepi dalam */}
          <rect
            x={band}
            y={band}
            width={innerW}
            height={innerH}
            rx={rIn}
            fill="none"
            stroke="rgba(199, 210, 254, 0.24)"
            strokeWidth="1"
          />

          <g key={`${Math.round(w)}x${Math.round(h)}`}>
            {/* Teks melengkung halus di 4 sisi & 4 sudut */}
            {Array.from({ length: N }, (_, i) => {
              const item = DEALS_FRAME_ITEMS[i % DEALS_FRAME_ITEMS.length];
              const startFrom = step / 2 + i * step;
              const startTo = startFrom + P;

              return (
                <text
                  key={`txt-${i}`}
                  fill="#E0E7FF"
                  fontSize={isMobile ? 9.5 : 11}
                  fontWeight={700}
                  letterSpacing="0.08em"
                  dominantBaseline="central"
                  textAnchor="middle"
                >
                  <textPath href={`#${midPath2LapId}`} startOffset={startFrom}>
                    {item.label}
                    <animate
                      attributeName="startOffset"
                      from={startFrom}
                      to={startTo}
                      dur={`${orbitDur}s`}
                      repeatCount="indefinite"
                    />
                  </textPath>
                </text>
              );
            })}

            {/* Ikon pemisah di celah antar teks */}
            {Array.from({ length: N }, (_, i) => {
              const { Icon } = DEALS_FRAME_ITEMS[i % DEALS_FRAME_ITEMS.length];
              const beginSec = -((i / N) * orbitDur);

              return (
                <g key={`ico-${i}`}>
                  <animateMotion
                    dur={`${orbitDur}s`}
                    repeatCount="indefinite"
                    rotate="auto"
                    begin={`${beginSec}s`}
                  >
                    <mpath href={`#${midPath1LapId}`} />
                  </animateMotion>
                  <g transform={`translate(${-iconHalf}, ${-iconHalf})`}>
                    <Icon size={iconSize} color="#FF7A2F" strokeWidth={2.2} />
                  </g>
                </g>
              );
            })}

            {/* 6 lampu berjalan di tepi dalam */}
            {Array.from({ length: 6 }, (_, k) => {
              const lightDur = orbitDur * 1.4;
              const beginSec = -((k / 6) * lightDur);

              return (
                <circle
                  key={`dot-${k}`}
                  r="3"
                  fill="#FF7A2F"
                  style={{
                    filter: 'drop-shadow(0 0 4px rgba(247, 92, 3, 0.85))',
                  }}
                >
                  <animateMotion
                    dur={`${lightDur}s`}
                    repeatCount="indefinite"
                    begin={`${beginSec}s`}
                  >
                    <mpath href={`#${innerPath1LapId}`} />
                  </animateMotion>
                </circle>
              );
            })}
          </g>
        </svg>
      )}
    </div>
  );
}

function DealProductImage({
  src,
  alt,
  category,
}: {
  src: string | null;
  alt: string;
  category?: string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && failedSrc !== src;

  if (!showImage || !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-100 via-indigo-50/70 to-slate-100 px-3 text-center">
        <Snowflake className="h-7 w-7 text-indigo-300" />
        <span className="text-[10px] font-medium text-slate-400 line-clamp-1">
          {category || 'Foto segera hadir'}
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailedSrc(src)}
      className="h-full w-full object-cover object-center transition-transform duration-500 ease-out motion-safe:group-hover:scale-105 motion-reduce:transition-none"
    />
  );
}

const CUSTOMER_REVIEWS = [
  {
    id: 1,
    name: 'Ibu Ratna Sari',
    role: 'Pelanggan Retail (B2C) • Sleman',
    rating: 5,
    date: '2 hari lalu',
    tag: 'Pengiriman Sameday Cepat',
    comment:
      'Pesan jam 11 siang, jam 1 siang sudah sampai di rumah dalam kondisi masih beku karena kurir tokonya pakai cooler box. Nugget dan dimsumnya segar!',
    verified: true,
  },
  {
    id: 2,
    name: 'Hendra Wijaya (Kedai Dimsum)',
    role: 'Mitra Bisnis (B2B) • Malioboro',
    rating: 5,
    date: '4 hari lalu',
    tag: 'Stok Segar & Nota PDF',
    comment:
      'Sangat terbantu dengan jaminan kesegaran stok Lezzat Frozen Food. Setiap restock untuk kedai, masa kedaluwarsanya selalu panjang dan langsung dapat Nota PDF otomatis.',
    verified: true,
  },
  {
    id: 3,
    name: 'Nadia Putri',
    role: 'Pelanggan Retail (B2C) • Yogyakarta',
    rating: 5,
    date: 'Minggu lalu',
    tag: 'Gratis Ongkir ≤ 5 KM',
    comment:
      'Rumah saya jaraknya 3,8 km dari gudang dan benar-benar dapat Gratis Ongkir! Pembayaran pakai QRIS langsung terkonfirmasi lunas otomatis.',
    verified: true,
  },
  {
    id: 4,
    name: 'Bapak Arifin (Katering Berkah)',
    role: 'Mitra Bisnis (B2B) • Bantul',
    rating: 5,
    date: 'Minggu lalu',
    tag: 'Harga Grosir B2B',
    comment:
      'Begitu login pakai akun B2B, harga grosirnya sangat masuk untuk usaha katering kami. Kualitas bakso sapi dan sosis bratwurst-nya konsisten.',
    verified: true,
  },
];

const emptySubscribe = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function getClientMidnightMs(): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now.getTime();
}

function HomePageContent() {
  const searchParams = useSearchParams();
  const urlCategoryParam = searchParams.get('kategori')?.trim() || null;
  const user = useAuthStore((state) => state.user);
  const addItem = useCartStore((state) => state.addItem);
  const rawCartProductCount = useCartStore((state) => state.items.length);

  const mounted = useSyncExternalStore(
    emptySubscribe,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );
  const todayMs = useMemo(() => (mounted ? getClientMidnightMs() : null), [mounted]);
  const [searchQuery, setSearchQuery] = useState('');
  const [manualCategory, setManualCategory] = useState<{
    fromUrl: string | null;
    value: string;
  } | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(false);
  const [addedDealId, setAddedDealId] = useState<string | null>(null);
  const [isDealsHoverPaused, setIsDealsHoverPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setPrefersReducedMotion(mq.matches);
    syncPreference();
    mq.addEventListener('change', syncPreference);
    return () => mq.removeEventListener('change', syncPreference);
  }, []);

  const setSelectedCategory = (value: string) => {
    setManualCategory({ fromUrl: urlCategoryParam, value });
  };

  const dealsSliderRef = useRef<HTMLDivElement>(null);

  const scrollDealsSlider = (direction: 'left' | 'right') => {
    const slider = dealsSliderRef.current;
    if (!slider) return;
    const step = 362;
    if (direction === 'right') {
      const isAtEnd =
        slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 24;
      if (isAtEnd) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: step, behavior: 'smooth' });
      }
    } else {
      slider.scrollBy({ left: -step, behavior: 'smooth' });
    }
  };

  const {
    data: products = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<ProductCatalogResponse[]>({
    queryKey: ['catalog-products'],
    queryFn: async () => {
      const res = await api.get<ProductCatalogResponse[]>('/api/products');
      return res.data;
    },
  });

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  const categories = useMemo(() => {
    const map = new Map<string, { count: number; sampleImg?: string }>();
    activeProducts.forEach((p) => {
      const cat = (p.kategori || 'Lainnya').trim();
      const prev = map.get(cat) || { count: 0, sampleImg: undefined };
      map.set(cat, {
        count: prev.count + 1,
        sampleImg: prev.sampleImg || p.gambar || undefined,
      });
    });
    return Array.from(map.entries()).map(([name, info]) => ({
      name,
      count: info.count,
      sampleImg: info.sampleImg,
    }));
  }, [activeProducts]);

  const selectedCategory = useMemo(() => {
    if (manualCategory && manualCategory.fromUrl === urlCategoryParam) {
      return manualCategory.value;
    }
    if (!urlCategoryParam) return 'ALL';
    const matched = categories.find(
      (c) => c.name.toLowerCase() === urlCategoryParam.toLowerCase()
    );
    return matched ? matched.name : urlCategoryParam;
  }, [manualCategory, urlCategoryParam, categories]);

  const { hasRealPromo, fefoDealProducts } = useMemo(() => {
    const available = activeProducts.filter((p) => getProductStock(p) > 0);
    const realClearanceItems = available.filter((p) => {
      const promo = extractProductPromo(p);
      return promo.isClearance && promo.discountPercent > 0;
    });

    const isPromoMode = realClearanceItems.length > 0;
    const sourceList = isPromoMode
      ? realClearanceItems
      : [...available]
          .sort((a, b) => getProductStock(a) - getProductStock(b))
          .slice(0, 8);

    const mapped = sourceList.map((product) => {
      const totalStock = getProductStock(product);
      const promo = extractProductPromo(product);

      const originalPrice = promo.originalPrice ?? product.hargaEceran;
      const effectivePrice = promo.effectivePrice;
      const savedAmount =
        promo.discountPercent > 0
          ? Math.max(0, originalPrice - effectivePrice)
          : 0;
      const displayStock =
        promo.stokClearance > 0 ? promo.stokClearance : totalStock;

      let daysLeft: number | null = null;
      if (promo.nearestExpDate && todayMs !== null) {
        const expDate = new Date(`${promo.nearestExpDate}T00:00:00`);
        if (!Number.isNaN(expDate.getTime())) {
          const diffDays = Math.ceil(
            (expDate.getTime() - todayMs) / (1000 * 60 * 60 * 24)
          );
          daysLeft = Math.max(0, diffDays);
        }
      }

      return {
        product,
        isRealClearance: promo.isClearance && promo.discountPercent > 0,
        displayStock,
        nearestExpDate: promo.nearestExpDate,
        daysLeft,
        discountPct: promo.discountPercent,
        originalPrice,
        discountedPrice: effectivePrice,
        savedAmount,
      };
    });

    return { hasRealPromo: isPromoMode, fefoDealProducts: mapped };
  }, [activeProducts, todayMs]);

  const fefoUrgencyMeta = useMemo(() => {
    if (fefoDealProducts.length === 0) {
      return {
        totalStock: 0,
        minStock: 0,
        nearestDays: null as number | null,
        minDiscountPct: 0,
        maxDiscountPct: 0,
        isCritical: false,
      };
    }

    let totalStock = 0;
    let minStock = Infinity;
    let nearestDays: number | null = null;
    let minDiscountPct = Infinity;
    let maxDiscountPct = 0;

    for (const item of fefoDealProducts) {
      const stock = Number.isFinite(item.displayStock)
        ? Math.max(0, item.displayStock)
        : 0;
      totalStock += stock;
      if (stock < minStock) minStock = stock;

      if (typeof item.daysLeft === 'number' && Number.isFinite(item.daysLeft)) {
        nearestDays =
          nearestDays === null
            ? item.daysLeft
            : Math.min(nearestDays, item.daysLeft);
      }

      if (item.discountPct > 0) {
        if (item.discountPct < minDiscountPct) minDiscountPct = item.discountPct;
        if (item.discountPct > maxDiscountPct) maxDiscountPct = item.discountPct;
      }
    }

    const safeMinStock = minStock === Infinity ? 0 : minStock;
    const safeMinDiscount = minDiscountPct === Infinity ? 0 : minDiscountPct;
    const isCritical =
      (nearestDays !== null && nearestDays <= 7) ||
      safeMinStock <= 6 ||
      totalStock <= 20;

    return {
      totalStock,
      minStock: safeMinStock,
      nearestDays,
      minDiscountPct: safeMinDiscount,
      maxDiscountPct,
      isCritical,
    };
  }, [fefoDealProducts]);

  const isDealsSliderPaused = isDealsHoverPaused || prefersReducedMotion;

  useEffect(() => {
    if (isDealsSliderPaused || fefoDealProducts.length <= 1) return;
    const timer = setInterval(() => {
      const slider = dealsSliderRef.current;
      if (!slider) return;
      const isAtEnd =
        slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 24;
      if (isAtEnd) {
        slider.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        slider.scrollBy({ left: 362, behavior: 'smooth' });
      }
    }, 3600);

    return () => clearInterval(timer);
  }, [isDealsSliderPaused, fefoDealProducts.length]);

  const filteredProducts = useMemo(() => {
    return activeProducts.filter((product) => {
      const matchesCat =
        selectedCategory === 'ALL' ||
        (product.kategori || 'Lainnya').toLowerCase() ===
          selectedCategory.toLowerCase();

      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        product.namaProduk.toLowerCase().includes(q) ||
        (product.kategori && product.kategori.toLowerCase().includes(q)) ||
        (product.deskripsiProduk &&
          product.deskripsiProduk.toLowerCase().includes(q));

      const matchesStock = !onlyAvailable || getProductStock(product) > 0;

      return matchesCat && matchesSearch && matchesStock;
    });
  }, [activeProducts, selectedCategory, searchQuery, onlyAvailable]);

  const handleQuickAddDeal = (product: ProductCatalogResponse) => {
    if (getProductStock(product) <= 0) return;
    addItem(product, 1);
    setAddedDealId(product.idProduk);
    setTimeout(() => setAddedDealId(null), 1300);
  };

  const cartProductCount = mounted ? rawCartProductCount : 0;

  return (
    <div className="lezzat-shell">
      <ShopSidebar />

      <main className="lezzat-main">
        <div className="max-w-[1200px] mx-auto space-y-5 sm:space-y-6">
          <IncompleteProfileBanner />

          {/* Header Bar Pencarian, Foto Profil & Keranjang */}
          <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-xl">
              <Search className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari bakso, nugget, dimsum, sosis premium..."
                className="w-full min-h-[44px] sm:min-h-[40px] rounded-xl border border-[#E6E8F0] bg-slate-50 focus:bg-white pl-10 pr-3.5 py-2 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus-visible:outline-2 focus-visible:outline-[#4737FF] transition-colors"
              />
            </div>

            <div className="flex items-center gap-2.5">
              {mounted && user && (
                <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-[#E6E8F0] text-sm">
                  <CustomerAvatar
                    user={user as unknown as Record<string, unknown>}
                    size="sm"
                    enablePreview
                  />
                  <Link
                    href="/profile"
                    className="hidden sm:flex items-center gap-1.5 hover:text-[#4737FF] transition-colors"
                  >
                    <span className="text-[#4B5068]">Halo,</span>
                    <strong className="font-semibold text-[#171725]">
                      {user.nama}
                    </strong>
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/70 text-[#3730A3] text-xs font-bold">
                      {user.tipeAkun}
                    </span>
                  </Link>
                </div>
              )}

              <Link
                href="/cart"
                aria-label={
                  cartProductCount > 0
                    ? `Keranjang belanja (${cartProductCount} produk)`
                    : 'Keranjang belanja'
                }
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
              >
                <ShoppingBag className="w-4 h-4 text-white" />
                <span>Keranjang</span>
                {cartProductCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white text-[#F75C03] text-xs font-bold tabular-nums">
                    {cartProductCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* Banner Hero Ringkas + Running Marquee */}
          <HeroCarousel featuredProducts={activeProducts} />

          {/* Strip Keunggulan Utama */}
          <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E6E8F0]">
              {[
                {
                  icon: ShieldCheck,
                  title: 'Produk Berkualitas',
                  desc: 'Bahan pilihan berkualitas tinggi & bersertifikasi higienis.',
                },
                {
                  icon: Snowflake,
                  title: 'Suhu -18°C Terjaga',
                  desc: 'Freezer dikontrol ketat dengan rotasi stok terjadwal.',
                },
                {
                  icon: Truck,
                  title: 'Pengiriman Aman',
                  desc: 'Kurir berinsulasi menjaga kesegaran hingga pintu Anda.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Belanja Praktis',
                  desc: 'Pemesanan cepat, transparan & nota PDF otomatis.',
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className={`flex items-start gap-3 ${
                      idx > 0 ? 'pt-3 sm:pt-0 sm:pl-4' : ''
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#4737FF] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading text-sm font-semibold text-[#171725]">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#4B5068] mt-0.5 leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 1. SHOP BY CATEGORY */}
          {categories.length > 0 && (
            <section
              id="kategori-pilihan"
              className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="ff-eyebrow inline-flex items-center gap-1.5 text-xs font-semibold text-[#4737FF]">
                    <Sparkles className="w-3.5 h-3.5 text-[#F75C03]" />
                    <span>PILIHAN KATEGORI</span>
                  </span>
                  <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#171725] mt-0.5">
                    Belanja Berdasarkan Kategori
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('ALL');
                    document
                      .getElementById('katalog-produk')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-sm font-semibold text-[#3730A3] hover:text-[#4737FF] hover:underline cursor-pointer tabular-nums"
                >
                  Semua Kategori ({activeProducts.length}) →
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {categories.map((cat) => {
                  const visual = getCategoryVisual(cat.name);
                  const Icon = visual.Icon;
                  const isSelected = selectedCategory === cat.name;

                  return (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(isSelected ? 'ALL' : cat.name);
                        document
                          .getElementById('katalog-produk')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`group text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between min-h-[120px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                        isSelected
                          ? 'bg-[#4737FF] border-[#4737FF] text-white shadow-xs'
                          : 'bg-slate-50 border-[#E6E8F0] hover:bg-indigo-50/70 hover:border-indigo-200 text-[#171725]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-transform group-hover:scale-105 ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-indigo-50 text-[#4737FF]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-[#4B5068] border border-[#E6E8F0]'
                          }`}
                        >
                          {cat.count} item
                        </span>
                      </div>

                      <div className="mt-3">
                        <p
                          className={`font-heading text-sm font-semibold line-clamp-1 ${
                            isSelected ? 'text-white' : 'text-[#171725]'
                          }`}
                        >
                          {cat.name}
                        </p>
                        <p
                          className={`text-xs line-clamp-1 mt-0.5 ${
                            isSelected ? 'text-white/85' : 'text-[#5F6479]'
                          }`}
                        >
                          {visual.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. PROMO HEMAT & STOK TERBATAS */}
          {fefoDealProducts.length > 0 && (
            <section
              id="fefo-deals"
              onMouseEnter={() => setIsDealsHoverPaused(true)}
              onMouseLeave={() => setIsDealsHoverPaused(false)}
              className="deals-section relative rounded-2xl overflow-hidden border border-white/25 shadow-xs text-white"
            >
              <span className="sr-only">
                Promo: diskon 20 sampai 50 persen, stok terbatas, gratis ongkir
                radius 5 kilometer
              </span>

              {/* z-0: Dekorasi latar elegan (hanya terlihat di ruang kosong) */}
              <div
                className="absolute inset-[var(--band)] z-0 overflow-hidden pointer-events-none rounded-[14px]"
                aria-hidden="true"
              >
                <div
                  className="deals-bg-float hidden sm:block absolute right-[12%] top-[28%] text-[#C7D2FE]/[0.08]"
                  style={
                    {
                      '--float-dur': '8s',
                      '--float-delay': '0s',
                    } as React.CSSProperties
                  }
                >
                  <Percent
                    size={170}
                    strokeWidth={1.5}
                    className="-rotate-10"
                  />
                </div>
                <div
                  className="deals-bg-float hidden sm:block absolute right-[3%] bottom-[4%] text-[#C7D2FE]/[0.08]"
                  style={
                    {
                      '--float-dur': '7s',
                      '--float-delay': '1.4s',
                    } as React.CSSProperties
                  }
                >
                  <Flame size={130} strokeWidth={1.5} className="rotate-12" />
                </div>
                <div
                  className="deals-bg-float hidden sm:block absolute right-[25%] top-[6%] text-[#C7D2FE]/[0.07]"
                  style={
                    {
                      '--float-dur': '9s',
                      '--float-delay': '0.7s',
                    } as React.CSSProperties
                  }
                >
                  <Snowflake size={120} strokeWidth={1.5} />
                </div>

                {/* Sticker starburst "HEMAT s.d. 50%" */}
                <div className="deals-starburst hidden sm:flex absolute right-[7%] top-[62%] w-[84px] h-[84px] bg-[#141236]/85 text-[#FF944D] flex-col items-center justify-center text-center leading-tight shadow-md">
                  <span className="text-[11px] font-extrabold tracking-wide uppercase">
                    HEMAT
                  </span>
                  <span className="text-[12px] font-black">s.d. 50%</span>
                </div>

                {/* 4 ikon Sparkles minimalis */}
                {DEALS_SPARKLE_COORDS.map((sp, idx) => (
                  <Sparkles
                    key={idx}
                    size={sp.size}
                    className="deals-sparkle absolute text-white"
                    style={
                      {
                        top: 'top' in sp ? sp.top : undefined,
                        bottom: 'bottom' in sp ? sp.bottom : undefined,
                        right: sp.right,
                        '--sparkle-min': sp.minOp,
                        '--sparkle-max': sp.maxOp,
                        '--sparkle-dur': sp.dur,
                        '--sparkle-delay': sp.delay,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>

              {/* z-20: Frame running text 4-sisi melengkung halus */}
              <DealsOrbitFrame />

              {/* z-10: Konten utama */}
              <div className="relative z-10 p-[calc(var(--band)+6px)] sm:p-[calc(var(--band)+10px)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-dashed border-white/35">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="deals-badge-pulse inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F75C03] text-white text-xs font-bold shadow-sm">
                        <Flame className="deals-flame-pulse w-3.5 h-3.5 shrink-0 text-white fill-white" />
                        <span>{hasRealPromo ? 'Promo Hemat' : 'Stok Terbatas'}</span>
                      </span>
                      <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#141236]/75 border border-indigo-200/30 text-xs font-medium text-white">
                        <Snowflake className="w-3.5 h-3.5 text-white shrink-0" />
                        <span>Kualitas beku -18°C terjamin</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-heading font-extrabold tracking-tight text-xl sm:text-2xl leading-tight text-white drop-shadow-[0_2px_10px_rgba(20,18,54,0.45)]">
                        {hasRealPromo ? (
                          <>
                            Promo Hemat{' '}
                            <span className="relative inline-block text-[#FF944D]">
                              Pilihan
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-[#F75C03]"
                              />
                            </span>
                          </>
                        ) : (
                          'Stok Terbatas — Pilihan Favorit Siap Kirim'
                        )}
                      </h2>
                      {hasRealPromo && fefoUrgencyMeta.maxDiscountPct > 0 && (
                        <span className="inline-flex items-center -rotate-2 rounded-md bg-[#F75C03] px-2.5 py-0.5 text-xs sm:text-[13px] font-black uppercase tracking-wide text-white shadow-sm">
                          {fefoUrgencyMeta.minDiscountPct ===
                          fefoUrgencyMeta.maxDiscountPct
                            ? `${fefoUrgencyMeta.maxDiscountPct}% OFF`
                            : `${fefoUrgencyMeta.minDiscountPct}%–${fefoUrgencyMeta.maxDiscountPct}% OFF`}
                        </span>
                      )}
                    </div>

                    <div>
                      <span
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] sm:text-xs font-semibold backdrop-blur-md tabular-nums ${
                          fefoUrgencyMeta.isCritical
                            ? 'border-orange-400/50 bg-[#141236]/80 text-orange-100'
                            : 'border-indigo-200/30 bg-[#141236]/75 text-indigo-50'
                        }`}
                      >
                        <span
                          className="relative flex h-2 w-2 shrink-0"
                          aria-hidden="true"
                        >
                          <span
                            className={`deals-telemetry-ping absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping ${
                              fefoUrgencyMeta.isCritical
                                ? 'bg-[#FF7A2F]'
                                : 'bg-cyan-300'
                            }`}
                          />
                          <span
                            className={`relative inline-flex rounded-full h-2 w-2 ${
                              fefoUrgencyMeta.isCritical
                                ? 'bg-[#FF7A2F]'
                                : 'bg-cyan-300'
                            }`}
                          />
                        </span>
                        <span>
                          {fefoUrgencyMeta.isCritical
                            ? `Batch Kritis • Sisa ${fefoUrgencyMeta.totalStock} pack${
                                fefoUrgencyMeta.nearestDays !== null &&
                                fefoUrgencyMeta.nearestDays >= 0
                                  ? ` • Exp terdekat ${fefoUrgencyMeta.nearestDays}h`
                                  : ''
                              }`
                            : `Monitor FEFO • ${fefoUrgencyMeta.totalStock} pack tersedia`}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-semibold text-white mr-1 hidden md:inline tabular-nums">
                      {fefoDealProducts.length}{' '}
                      {hasRealPromo ? 'produk promo' : 'produk pilihan'}
                    </span>
                    <button
                      type="button"
                      onClick={() => scrollDealsSlider('left')}
                      aria-label="Geser produk promo ke kiri"
                      className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-[#141236]/55 hover:bg-[#141236]/80 border border-indigo-200/25 flex items-center justify-center text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F75C03]"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollDealsSlider('right')}
                      aria-label="Geser produk promo ke kanan"
                      className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-[#141236]/55 hover:bg-[#141236]/80 border border-indigo-200/25 flex items-center justify-center text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F75C03]"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={dealsSliderRef}
                  className="flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                  {fefoDealProducts.map(
                    ({
                      product,
                      displayStock,
                      nearestExpDate,
                      daysLeft,
                      discountPct,
                      originalPrice,
                      discountedPrice,
                      savedAmount,
                    }) => {
                      const isAdded = addedDealId === product.idProduk;
                      const imgUrl = resolveProductImageUrl(product.gambar);
                      const dealExpInfo = formatProductExpDate(
                        nearestExpDate,
                        daysLeft
                      );

                      return (
                        <article
                          key={product.idProduk}
                          className="w-[min(82vw,336px)] max-w-full sm:w-[360px] sm:max-w-none shrink-0 snap-start group flex flex-row items-stretch overflow-hidden rounded-2xl bg-white p-0 shadow-lg border border-white/60 text-[#171725]"
                        >
                          <Link
                            href={`/products/${product.idProduk}`}
                            className="relative w-[40%] sm:w-[42%] shrink-0 self-stretch min-h-[184px] overflow-hidden bg-slate-100 block"
                          >
                            <DealProductImage
                              key={`${product.idProduk}-${imgUrl ?? 'none'}`}
                              src={imgUrl}
                              alt={product.namaProduk}
                              category={product.kategori}
                            />

                            {discountPct > 0 && (
                              <div className="absolute top-2.5 left-2.5 flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F75C03] text-white text-xs font-bold shadow-sm tabular-nums">
                                <Tag className="w-3 h-3" />
                                <span>-{discountPct}%</span>
                              </div>
                            )}

                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent pt-6 pb-2.5 px-2.5 flex items-end">
                              <span className="inline-block max-w-full truncate bg-white/95 text-slate-900 text-[10px] font-semibold px-2 py-0.5 rounded-md shadow-sm whitespace-nowrap tabular-nums">
                                {dealExpInfo
                                  ? `Exp ${dealExpInfo.formatted}`
                                  : daysLeft !== null
                                    ? `Exp ${daysLeft} hari`
                                    : discountPct > 0
                                      ? 'Promo Hemat'
                                      : 'Stok Terbatas'}
                              </span>
                            </div>
                          </Link>

                          <div className="flex flex-1 min-w-0 flex-col justify-between gap-2 p-3.5 sm:p-4">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold text-[#3730A3] truncate">
                                  {product.kategori || 'Frozen Food'}
                                </span>
                                {discountPct > 0 && savedAmount > 0 && (
                                  <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200/80 text-[#D94E00] text-xs font-semibold shrink-0 tabular-nums">
                                    Hemat {formatRupiah(savedAmount)}
                                  </span>
                                )}
                              </div>

                              <Link
                                href={`/products/${product.idProduk}`}
                                className="font-heading text-sm font-semibold text-[#171725] hover:text-[#4737FF] line-clamp-2 block"
                              >
                                {product.namaProduk}
                              </Link>

                              <div className="pt-0.5">
                                <div className="flex justify-between text-xs text-[#64748B] mb-1 tabular-nums">
                                  <span>
                                    {discountPct > 0 ? 'Stok Promo' : 'Stok Tersedia'}
                                  </span>
                                  <span className="font-semibold text-[#D94E00]">
                                    Sisa {displayStock} pack
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-orange-100 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#FF7A2F] to-[#F75C03]"
                                    style={{
                                      width: `${Math.min(
                                        90,
                                        Math.max(25, 100 - displayStock)
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-[#E6E8F0] flex flex-col items-stretch gap-2">
                              <div className="space-y-0.5">
                                {discountPct > 0 && (
                                  <div className="flex flex-wrap items-center gap-2 leading-none">
                                    <span className="text-[13px] text-[#64748B] line-through font-medium tabular-nums">
                                      {formatRupiah(originalPrice)}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded-md bg-orange-50 border border-orange-200/80 text-[#D94E00] text-xs font-semibold leading-none tabular-nums">
                                      -{discountPct}%
                                    </span>
                                  </div>
                                )}
                                <span className="font-heading text-base font-extrabold tracking-tight text-slate-900 block mt-0.5 tabular-nums">
                                  {formatRupiah(discountedPrice)}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleQuickAddDeal(product)}
                                className={`${
                                  isAdded ? '' : 'deals-shine'
                                } w-full justify-center min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 shrink-0 text-white ${
                                  isAdded
                                    ? 'bg-[#0F5132] border border-transparent shadow-2xs'
                                    : 'bg-[#F75C03] hover:bg-[#D94800] shadow-sm shadow-[#F75C03]/25'
                                }`}
                              >
                                <ShoppingBag className="w-3.5 h-3.5 text-white" />
                                <span>
                                  {isAdded
                                    ? 'Masuk!'
                                    : discountPct > 0
                                      ? '+ Ambil Promo'
                                      : '+ Keranjang'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    }
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 3. C. KATALOG LENGKAP FROZEN FOOD & TAB KATEGORI */}
          <section id="katalog-produk" className="space-y-4">
            <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-heading text-2xl font-bold text-[#171725]">
                    Katalog Lengkap {BRAND_NAME}
                  </h2>
                  <p className="text-sm text-[#5F6479] mt-0.5 tabular-nums">
                    Menampilkan {filteredProducts.length} produk dari inventori
                    aktif siap kirim
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedCategory !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('ALL')}
                      className="min-h-[40px] px-3.5 py-2 rounded-full bg-indigo-50 border border-indigo-200/70 text-[#3730A3] text-sm font-semibold cursor-pointer"
                    >
                      Filter: {selectedCategory} ✕
                    </button>
                  )}

                  <label className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 border border-[#E6E8F0] text-sm font-medium text-[#171725] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyAvailable}
                      onChange={(e) => setOnlyAvailable(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#4737FF]"
                    />
                    <span>Stok Tersedia</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-[#E6E8F0] text-sm font-medium text-[#171725] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF]"
                  >
                    <RefreshCw className="w-4 h-4 text-[#4737FF]" />
                    <span>Segarkan</span>
                  </button>
                </div>
              </div>

              {/* Tab Kategori: 14px, berat 500 (aktif 600), tinggi >= 40px, scroll-snap di mobile */}
              {categories.length > 0 && (
                <div
                  role="tablist"
                  aria-label="Filter kategori produk"
                  className="flex items-center gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth pt-1 pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === 'ALL'}
                    onClick={() => setSelectedCategory('ALL')}
                    className={`snap-start min-h-[40px] px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                      selectedCategory === 'ALL'
                        ? 'bg-[#4737FF] text-white font-semibold shadow-sm'
                        : 'bg-slate-50 border border-[#E6E8F0] text-[#4B5068] font-medium hover:bg-slate-100 hover:text-[#171725]'
                    }`}
                  >
                    Semua ({activeProducts.length})
                  </button>
                  {categories.map((cat) => {
                    const isActive = selectedCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setSelectedCategory(cat.name)}
                        className={`snap-start min-h-[40px] px-4 py-2 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                          isActive
                            ? 'bg-[#4737FF] text-white font-semibold shadow-sm'
                            : 'bg-slate-50 border border-[#E6E8F0] text-[#4B5068] font-medium hover:bg-slate-100 hover:text-[#171725]'
                        }`}
                      >
                        {cat.name} ({cat.count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {isLoading && (
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <div
                    key={n}
                    className="rounded-2xl border border-[#E6E8F0] bg-white h-80 animate-pulse p-4 space-y-3"
                  >
                    <div className="h-40 rounded-xl bg-slate-100" />
                    <div className="h-4 w-2/3 rounded bg-slate-100" />
                    <div className="h-5 w-1/2 rounded bg-slate-100" />
                    <div className="h-10 w-full rounded-xl bg-slate-100" />
                  </div>
                ))}
              </div>
            )}

            {!isLoading && isError && (
              <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-6 text-center max-w-md mx-auto">
                <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
                <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
                  Gagal Memuat Katalog Produk
                </h3>
                <p className="text-sm text-[#4B5068] mb-4">
                  {getErrorMessage(
                    error,
                    'Gagal memuat daftar produk. Periksa koneksi internet Anda lalu coba lagi.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => refetch()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#4737FF] text-white text-sm font-semibold cursor-pointer"
                >
                  Muat Ulang Katalog
                </button>
              </div>
            )}

            {!isLoading && !isError && filteredProducts.length === 0 && (
              <div className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-8 text-center">
                <Layers className="w-8 h-8 text-[#4737FF]/50 mx-auto mb-2" />
                <h3 className="font-heading text-base font-bold text-[#171725] mb-1">
                  Produk Tidak Ditemukan
                </h3>
                <p className="text-sm text-[#4B5068] mb-4">
                  Coba ubah kata kunci pencarian atau reset filter kategori.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('ALL');
                    setOnlyAvailable(false);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#4737FF] text-white text-sm font-semibold cursor-pointer"
                >
                  Reset Filter
                </button>
              </div>
            )}

            {/* Grid Katalog: 2 kolom di mobile & sm, 3 kolom di lg (>=1024px), 4 kolom di xl (>=1280px) */}
            {!isLoading && !isError && filteredProducts.length > 0 && (
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {filteredProducts.map((product) => (
                  <ProductCard key={product.idProduk} product={product} />
                ))}
              </div>
            )}
          </section>

          {/* 4. PENILAIAN & ULASAN PELANGGAN */}
          <section
            id="ulasan-pelanggan"
            className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 space-y-4"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center pb-4 border-b border-[#E6E8F0]">
              <div className="lg:col-span-5 flex items-center gap-4">
                <div className="w-18 h-18 rounded-2xl bg-[#4737FF] text-white flex flex-col items-center justify-center shrink-0 p-3 tabular-nums">
                  <span className="font-heading text-2xl font-bold leading-none">
                    4.9
                  </span>
                  <span className="text-xs text-white/85 mt-1">
                    dari 5.0
                  </span>
                </div>

                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#0F5132] text-xs font-bold">
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>99% Pelanggan Puas</span>
                  </span>
                  <h2 className="font-heading text-lg sm:text-xl font-bold text-[#171725]">
                    Penilaian Toko dari Pelanggan
                  </h2>
                  <p className="text-sm text-[#5F6479]">
                    Ulasan terverifikasi pelanggan B2C &amp; mitra usaha B2B.
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-[#171725]">
                      Suhu Beku
                    </span>
                    <span className="font-bold text-[#0F5132] tabular-nums">
                      5.0 ★
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5068]">
                    Tetap -18°C saat tiba
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-[#171725]">
                      Kurir Toko
                    </span>
                    <span className="font-bold text-[#4737FF] tabular-nums">
                      4.9 ★
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5068]">
                    Tepat sesuai estimasi WIB
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-[#171725]">
                      Kualitas Stok
                    </span>
                    <span className="font-bold text-[#4737FF] tabular-nums">
                      4.9 ★
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5068]">
                    Masa kedaluwarsa panjang
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {CUSTOMER_REVIEWS.map((rev) => (
                <div
                  key={rev.id}
                  className="p-4 rounded-xl bg-slate-50 border border-[#E6E8F0] flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-0.5 text-[#F75C03]">
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star
                            key={i}
                            className="w-3.5 h-3.5 fill-[#F75C03] text-[#F75C03]"
                          />
                        ))}
                      </div>
                      <span className="text-xs text-[#5F6479]">{rev.date}</span>
                    </div>

                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#4737FF]/10 text-[#4737FF] text-xs font-semibold">
                      {rev.tag}
                    </span>

                    <p className="text-sm text-[#4B5068] leading-relaxed">
                      <Quote className="w-3.5 h-3.5 text-[#5F6479] inline mr-1 -mt-0.5" />
                      {rev.comment}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#E6E8F0] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#171725] truncate">
                        {rev.name}
                      </p>
                      <p className="text-xs text-[#5F6479] truncate">
                        {rev.role}
                      </p>
                    </div>
                    {rev.verified && (
                      <span
                        title="Transaksi Terverifikasi"
                        className="w-6 h-6 rounded-full bg-emerald-50 text-[#0F5132] flex items-center justify-center shrink-0"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 5. TENTANG LEZZAT FROZEN FOOD */}
          <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 space-y-2.5">
              <span className="ff-eyebrow inline-block px-2.5 py-0.5 rounded-md bg-[#4737FF]/10 text-[#4737FF] text-xs font-semibold">
                TENTANG {BRAND_NAME.toUpperCase()}
              </span>
              <h2 className="font-heading text-lg sm:text-xl font-bold text-[#171725]">
                Solusi Rantai Dingin Terpadu untuk Rumah Tangga &amp; Bisnis Kuliner
              </h2>
              <p className="text-sm text-[#4B5068] leading-relaxed">
                <strong>{BRAND_NAME}</strong> mengintegrasikan pengelolaan stok
                berdasarkan masa kedaluwarsa terdekat dengan pengiriman
                berpendingin. Cocok untuk belanja rumah tangga maupun pasokan
                rutin restoran, kafe, dan reseller.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/register"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-semibold transition-colors"
                >
                  <Building2 className="w-4 h-4" />
                  <span>Gabung Mitra B2B / Pelanggan</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/orders"
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#171725] text-sm font-semibold transition-colors"
                >
                  <FileText className="w-4 h-4 text-[#4737FF]" />
                  <span>Lacak Pesanan &amp; Nota PDF</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0] space-y-1">
                <div className="w-8 h-8 rounded-lg bg-[#4737FF]/10 text-[#4737FF] flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <p className="font-heading font-semibold text-[#171725]">
                  Jadwal Sameday
                </p>
                <p className="text-xs text-[#4B5068] leading-relaxed">
                  Buka 09.00–21.00 WIB. Pesan sebelum 15.00 WIB dikirim hari ini.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E6E8F0] space-y-1">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#0F5132] flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <p className="font-heading font-semibold text-[#171725]">
                  Nota PDF Resmi
                </p>
                <p className="text-xs text-[#4B5068] leading-relaxed">
                  Pembayaran QRIS &amp; Virtual Account disertai unduhan nota PDF.
                </p>
              </div>
            </div>
          </section>

          <ShopFooter />
        </div>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="lezzat-shell">
          <ShopSidebar />
          <main className="lezzat-main">
            <div className="max-w-[1200px] mx-auto space-y-5 animate-pulse">
              <div className="h-16 rounded-2xl bg-white border border-[#E6E8F0]" />
              <div className="h-64 rounded-2xl bg-white border border-[#E6E8F0]" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-72 rounded-2xl bg-white border border-[#E6E8F0]"
                  />
                ))}
              </div>
            </div>
          </main>
        </div>
      }
    >
      <HomePageContent />
    </Suspense>
  );
}
