'use client';

import React from 'react';
import Link from 'next/link';
import {
  Snowflake,
  MapPin,
  Phone,
  Mail,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { BRAND_NAME, BRAND_SUPPORT_EMAIL } from '@/lib/brand';

export default function ShopFooter() {
  return (
    <footer className="rounded-[12px] bg-[var(--ff-surface)] text-[var(--ff-text-secondary)] border border-[var(--ff-border)] p-6 sm:p-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 items-start">
        {/* Kolom 1: Tentang */}
        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[var(--ff-cta)] text-white inline-flex items-center justify-center shrink-0">
              <Snowflake className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-heading text-base font-semibold text-[var(--ff-text-primary)] leading-none">
              {BRAND_NAME}
            </span>
          </div>

          <p className="text-sm text-[var(--ff-text-secondary)] leading-relaxed">
            Belanja makanan beku untuk rumah tangga dan mitra usaha kuliner di
            Yogyakarta. Disimpan pada suhu -18°C dengan rotasi stok terpantau.
          </p>

          <div className="space-y-2 text-xs text-[var(--ff-text-secondary)] tabular-nums">
            <div className="flex items-center gap-2">
              <Clock
                className="w-4 h-4 text-[var(--ff-text-tertiary)] shrink-0"
                aria-hidden="true"
              />
              <span>09.00–21.00 WIB (Sameday ≤ 15.00 WIB)</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone
                className="w-4 h-4 text-[var(--ff-text-tertiary)] shrink-0"
                aria-hidden="true"
              />
              <span>+62 812-3456-7890 (CS &amp; B2B)</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail
                className="w-4 h-4 text-[var(--ff-text-tertiary)] shrink-0"
                aria-hidden="true"
              />
              <span>{BRAND_SUPPORT_EMAIL}</span>
            </div>
          </div>
        </div>

        {/* Kolom 2: Navigasi */}
        <div className="lg:col-span-2 space-y-3">
          <h3 className="font-heading text-sm font-semibold text-[var(--ff-text-primary)]">
            Navigasi
          </h3>
          <ul className="space-y-2.5 text-sm text-[var(--ff-text-secondary)]">
            <li>
              <Link
                href="/#katalog"
                className="hover:text-[var(--ff-cta)] transition-colors inline-block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded"
              >
                Katalog produk
              </Link>
            </li>
            <li>
              <Link
                href="/#fefo-deals"
                className="hover:text-[var(--ff-cta)] transition-colors inline-block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded"
              >
                Stok terbatas
              </Link>
            </li>
            <li>
              <Link
                href="/cart"
                className="hover:text-[var(--ff-cta)] transition-colors inline-block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded"
              >
                Keranjang belanja
              </Link>
            </li>
            <li>
              <Link
                href="/orders"
                className="hover:text-[var(--ff-cta)] transition-colors inline-block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded"
              >
                Lacak pesanan &amp; nota PDF
              </Link>
            </li>
            <li>
              <Link
                href="/register"
                className="text-[var(--ff-cta)] hover:text-[var(--ff-cta-hover)] font-medium transition-colors inline-flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded"
              >
                <span>Daftar mitra B2B</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </div>

        {/* Kolom 3: Layanan */}
        <div className="lg:col-span-3 space-y-3">
          <h3 className="font-heading text-sm font-semibold text-[var(--ff-text-primary)]">
            Layanan
          </h3>
          <ul className="space-y-2.5 text-sm text-[var(--ff-text-secondary)]">
            <li>Penyimpanan rantai dingin suhu -18°C</li>
            <li>Gratis ongkir radius ≤ 5 km Yogyakarta</li>
            <li>Kirim hari sama untuk pesanan ≤ 15.00 WIB</li>
            <li>Harga grosir bertingkat &amp; nota PDF resmi</li>
            <li>Pembayaran QRIS dan Virtual Account</li>
          </ul>
        </div>

        {/* Kolom 4: Lokasi & Peta */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <h3 className="font-heading text-sm font-semibold text-[var(--ff-text-primary)] flex items-center gap-1.5">
                <MapPin
                  className="w-4 h-4 text-[var(--ff-text-tertiary)] shrink-0"
                  aria-hidden="true"
                />
                <span>Lokasi gudang</span>
              </h3>
              <p className="text-xs text-[var(--ff-text-secondary)]">
                Jl. Malioboro / Suryatmajan, Kota Yogyakarta, DIY
              </p>
            </div>

            <a
              href="https://www.google.com/maps?q=-7.7925,110.3658"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-[var(--ff-cta)] hover:text-[var(--ff-cta-hover)] hover:underline inline-flex items-center gap-1 shrink-0 min-h-[36px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)] rounded"
            >
              <span>Buka peta</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="rounded-[12px] overflow-hidden bg-[var(--ff-bg)] h-36 border border-[var(--ff-border)]">
            <iframe
              title="Lokasi Gudang Lezzat Frozen Food Yogyakarta"
              src="https://www.google.com/maps?q=-7.7925,110.3658&hl=id&z=14&output=embed"
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </div>

      {/* Bar Hak Cipta */}
      <div className="mt-8 pt-4 border-t border-[var(--ff-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--ff-text-tertiary)]">
        <p>© 2026 {BRAND_NAME}. Hak cipta dilindungi.</p>
        <p className="tabular-nums">
          Rantai dingin -18°C · Halal &amp; higienis · Yogyakarta
        </p>
      </div>
    </footer>
  );
}
