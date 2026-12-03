'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  Navigation,
  Route,
  Sparkles,
  Truck,
} from 'lucide-react';

interface DeliveryNavItem {
  href: string;
  label: string;
  compactLabel: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  exact?: boolean;
}

const DELIVERY_NAV_ITEMS: DeliveryNavItem[] = [
  {
    href: '/admin/deliveries',
    label: 'Semua Pengiriman',
    compactLabel: 'Semua',
    icon: Truck,
    exact: true,
  },
  {
    href: '/admin/deliveries/rencana',
    label: 'Rencana Otomatis',
    compactLabel: 'Rencana',
    icon: Sparkles,
  },
  {
    href: '/admin/deliveries/kurir',
    label: 'Mode Kurir',
    compactLabel: 'Mode Kurir',
    icon: Navigation,
  },
  {
    href: '/admin/deliveries/metrik',
    label: 'Metrik',
    compactLabel: 'Metrik',
    icon: BarChart3,
  },
  {
    href: '/admin/deliveries/rute',
    label: 'Rute Manual',
    compactLabel: 'Rute Manual',
    icon: Route,
  },
];

export function DeliveriesSubnav() {
  const pathname = usePathname();
  const isKurirMode =
    pathname === '/admin/deliveries/kurir' ||
    pathname?.startsWith('/admin/deliveries/kurir/');

  return (
    <nav
      aria-label="Sub-navigasi modul pengiriman"
      className={
        isKurirMode
          ? 'mb-3 pb-2 border-b border-[#E6E8F0] max-w-full'
          : 'mb-5 pb-3 border-b border-[#E6E8F0] max-w-full'
      }
    >
      <div className="overflow-x-auto max-w-full -mx-1 px-1 py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        <ul
          className={`inline-flex min-w-max items-center ${
            isKurirMode ? 'gap-1.5' : 'gap-2'
          }`}
        >
          {DELIVERY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = item.exact
              ? pathname === item.href || pathname === `${item.href}/`
              : pathname === item.href || pathname?.startsWith(`${item.href}/`);

            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-xl border whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4737FF] ${
                    isKurirMode
                      ? 'min-h-[38px] px-3 py-1.5 text-xs'
                      : 'min-h-[42px] px-3.5 py-2 text-xs sm:text-sm'
                  } ${
                    isActive
                      ? 'bg-[#4737FF] border-[#4737FF] text-white font-extrabold shadow-xs shadow-[#4737FF]/25'
                      : 'bg-white border-[#E6E8F0] text-[#4B5068] hover:border-[#4737FF]/50 hover:text-[#171725] hover:bg-[#F8FAFF] font-bold'
                  }`}
                >
                  <Icon
                    aria-hidden={true}
                    className={`shrink-0 ${
                      isKurirMode ? 'w-3.5 h-3.5' : 'w-4 h-4'
                    } ${isActive ? 'text-white' : 'text-[#4737FF]'}`}
                  />
                  {isKurirMode ? (
                    <>
                      <span className="sm:hidden">{item.compactLabel}</span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
