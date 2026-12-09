import React, { Suspense } from 'react';
import {
  Snowflake,
  ShieldCheck,
  Truck,
  CheckCircle2,
} from 'lucide-react';
import { ProductCatalogResponse } from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';
import ShopFooter from '@/components/shop/footer';
import HomeStorefrontClient from '@/components/shop/home-storefront-client';

function BenefitsStrip() {
  const items = [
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
  ];

  return (
    <section className="bg-white rounded-2xl border border-[#E6E8F0] shadow-xs p-4 sm:p-5 max-md:p-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E6E8F0] max-md:grid-cols-2 max-md:gap-2.5 max-md:divide-y-0 max-md:divide-x-0">
        {items.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className={`flex items-start gap-3 max-md:flex-col max-md:gap-1.5 max-md:p-2.5 max-md:rounded-xl max-md:bg-slate-50 max-md:border max-md:border-[#E6E8F0] ${
                idx > 0 ? 'pt-3 sm:pt-0 sm:pl-4 max-md:pt-2.5 max-md:pl-2.5' : ''
              }`}
            >
              <div className="w-10 h-10 max-md:w-8 max-md:h-8 rounded-xl bg-indigo-50 text-[#4737FF] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5 max-md:w-4 max-md:h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-heading text-sm max-md:text-[13px] font-semibold text-[#171725]">
                  {item.title}
                </h3>
                <p className="text-xs text-[#4B5068] mt-0.5 leading-relaxed max-md:line-clamp-2">
                  {item.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

async function fetchInitialCatalogProducts(): Promise<
  ProductCatalogResponse[] | null
> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    'http://localhost:8080'
  ).replace(/\/+$/, '');

  try {
    const res = await fetch(`${baseUrl}/api/products`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as ProductCatalogResponse[]) : null;
  } catch {
    return null;
  }
}

async function HomeCatalogLoader() {
  const initialProducts = await fetchInitialCatalogProducts();

  return (
    <HomeStorefrontClient
      initialProducts={initialProducts}
      benefitsSlot={<BenefitsStrip />}
      footerSlot={<ShopFooter />}
    />
  );
}

function HomePageSkeleton() {
  return (
    <div className="max-w-[1360px] mx-auto space-y-5 sm:space-y-6 animate-pulse">
      <div className="h-16 rounded-2xl bg-white border border-[#E6E8F0]" />
      <div className="h-64 rounded-2xl bg-white border border-[#E6E8F0]" />
      <BenefitsStrip />
      <div className="h-24 rounded-2xl bg-white border border-[#E6E8F0]" />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <div
            key={n}
            className="rounded-2xl border border-[#E6E8F0] bg-white overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] w-full bg-slate-100" />
            <div className="p-3.5 sm:p-4 space-y-3">
              <div className="h-5 w-20 rounded-full bg-slate-100" />
              <div className="h-4 w-full rounded bg-slate-100" />
              <div className="h-5 w-1/2 rounded bg-slate-100" />
              <div className="h-10 w-full rounded-xl bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="lezzat-shell">
      <ShopSidebar />
      <main className="lezzat-main">
        <Suspense fallback={<HomePageSkeleton />}>
          <HomeCatalogLoader />
        </Suspense>
      </main>
    </div>
  );
}
