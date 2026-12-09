import React, { Suspense } from 'react';
import { ProductCatalogResponse } from '@/types/api';
import ShopSidebar from '@/components/shop/sidebar';
import ShopFooter from '@/components/shop/footer';
import HomeStorefrontClient from '@/components/shop/home-storefront-client';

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
      footerSlot={<ShopFooter />}
    />
  );
}

function HomePageSkeleton() {
  return (
    <div className="max-w-[1360px] mx-auto space-y-8">
      <div className="-mt-5 sm:-mt-6 -mx-4 sm:-mx-6 h-16 bg-[var(--ff-surface)] border-b border-[var(--ff-border)]" />
      <div className="rounded-[12px] bg-[var(--ff-surface)] border border-[var(--ff-border)] p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-4">
          <div className="h-4 w-32 rounded ff-shimmer" />
          <div className="h-10 w-5/6 rounded ff-shimmer" />
          <div className="h-5 w-full rounded ff-shimmer" />
          <div className="flex gap-3 pt-2">
            <div className="h-11 w-40 rounded-[10px] ff-shimmer" />
            <div className="h-11 w-28 rounded-[10px] ff-shimmer" />
          </div>
        </div>
        <div className="lg:col-span-6 aspect-[16/10] lg:aspect-[4/3] rounded-2xl ff-shimmer" />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <div
            key={n}
            className="rounded-[12px] border border-[var(--ff-border)] bg-[var(--ff-surface)] overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] w-full ff-shimmer" />
            <div className="p-4 space-y-3">
              <div className="h-4 w-4/5 rounded ff-shimmer" />
              <div className="h-3 w-1/3 rounded ff-shimmer" />
              <div className="h-5 w-1/2 rounded ff-shimmer" />
              <div className="h-11 w-full rounded-[10px] ff-shimmer" />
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
      <ShopSidebar hideMobileTopbar />
      <main className="lezzat-main">
        <Suspense fallback={<HomePageSkeleton />}>
          <HomeCatalogLoader />
        </Suspense>
      </main>
    </div>
  );
}
