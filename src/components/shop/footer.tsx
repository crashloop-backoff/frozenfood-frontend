'use client';

import React from 'react';
import Link from 'next/link';
import {
  Snowflake,
  MapPin,
  Phone,
  Mail,
  Clock,
  ShieldCheck,
  CreditCard,
  ExternalLink,
  Navigation,
  Heart,
} from 'lucide-react';
import { BRAND_NAME, BRAND_SUPPORT_EMAIL } from '@/lib/brand';

export default function ShopFooter() {
  return (
    <footer className="rounded-2xl bg-white text-[#4B5068] border border-[#E6E8F0] shadow-xs p-4 sm:p-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Kolom 1: Tentang Lezzat Frozen Food */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#4737FF] flex items-center justify-center text-white shrink-0">
              <Snowflake className="w-4 h-4" />
            </div>
            <div>
              <span className="font-heading text-base font-extrabold text-[#171725] block leading-none">
                {BRAND_NAME}
              </span>
              <span className="text-xs font-semibold text-[#4737FF] block mt-0.5">
                Belanja Frozen Food Terpercaya
              </span>
            </div>
          </div>

          <p className="text-xs text-[#4B5068] leading-relaxed">
            Pusat belanja makanan beku keluarga dan mitra distribusi usaha
            kuliner di Yogyakarta. Produk disimpan pada suhu standar{' '}
            <span className="font-semibold text-[#0F5132]">-18°C Segar</span>{' '}
            dengan jaminan rotasi stok segar dan tanggal kedaluwarsa transparan.
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 border border-[#E6E8F0] text-xs font-semibold text-[#171725]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0F5132]" />
              <span>100% Halal &amp; Higienis</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-50 border border-[#E6E8F0] text-xs font-semibold text-[#171725]">
              <CreditCard className="w-3.5 h-3.5 text-[#4737FF]" />
              <span>QRIS &amp; Virtual Account</span>
            </span>
          </div>

          <div className="space-y-1.5 text-xs text-[#4B5068] pt-1 tabular-nums">
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 text-[#4737FF] shrink-0" />
              <span>
                <strong className="text-[#171725]">09.00 – 21.00 WIB</strong>{' '}
                (Sameday ≤ 15.00 WIB)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-[#0F5132] shrink-0" />
              <span>+62 812-3456-7890 (WhatsApp CS &amp; B2B)</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-[#4737FF] shrink-0" />
              <span>{BRAND_SUPPORT_EMAIL}</span>
            </div>
          </div>
        </div>

        {/* Kolom 2: Navigasi Cepat */}
        <div className="lg:col-span-3 space-y-2.5">
          <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#4737FF]">
            Navigasi &amp; Layanan
          </h3>
          <ul className="space-y-2 text-sm text-[#4B5068]">
            <li>
              <Link
                href="/#kategori-pilihan"
                className="hover:text-[#4737FF] transition-colors inline-block"
              >
                Belanja Berdasarkan Kategori
              </Link>
            </li>
            <li>
              <Link
                href="/#fefo-deals"
                className="hover:text-[#9A3412] text-[#C2410C] font-semibold transition-colors inline-block"
              >
                Promo Hemat Mingguan
              </Link>
            </li>
            <li>
              <Link
                href="/#ulasan-pelanggan"
                className="hover:text-[#4737FF] transition-colors inline-block"
              >
                Ulasan &amp; Rating Pelanggan
              </Link>
            </li>
            <li>
              <Link
                href="/checkout"
                className="hover:text-[#4737FF] transition-colors inline-block"
              >
                Keranjang &amp; Estimasi Ongkir
              </Link>
            </li>
            <li>
              <Link
                href="/orders"
                className="hover:text-[#4737FF] transition-colors inline-block"
              >
                Lacak Pesanan &amp; Nota PDF
              </Link>
            </li>
            <li className="pt-1">
              <Link
                href="/register"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-xs font-bold transition-colors"
              >
                <span>Daftar Mitra Grosir (B2B)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </li>
          </ul>
        </div>

        {/* Kolom 3: Lokasi Gudang & Google Maps Ringkas */}
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-xs font-extrabold uppercase tracking-wider text-[#4737FF] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#4737FF]" />
                <span>Lokasi Toko &amp; Gudang Cold-Storage</span>
              </h3>
              <p className="text-xs text-[#4B5068] mt-0.5">
                Jl. Malioboro / Suryatmajan, Kota Yogyakarta, DIY
              </p>
            </div>

            <a
              href="https://www.google.com/maps?q=-7.7925,110.3658"
              target="_blank"
              rel="noreferrer"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-[#E6E8F0] hover:bg-[#4737FF] text-[#4737FF] hover:text-white text-xs font-bold transition-colors shrink-0"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Google Maps</span>
            </a>
          </div>

          <div className="rounded-xl overflow-hidden bg-slate-100 h-36 relative border border-[#E6E8F0]">
            <iframe
              title="Lokasi Gudang Lezzat Frozen Food Yogyakarta"
              src="https://www.google.com/maps?q=-7.7925,110.3658&hl=id&z=14&output=embed"
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
            <div className="pointer-events-none absolute bottom-2 left-2 right-2 bg-white/95 backdrop-blur-xs rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs shadow-2xs">
              <span className="font-semibold text-[#171725] truncate">
                Kurir Toko (Gratis ≤ 5 km)
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-[#0F5132] font-bold text-xs shrink-0">
                Stok Segar -18°C
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bar Hak Cipta */}
      <div className="mt-4 pt-3.5 border-t border-[#E6E8F0] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4 text-xs text-[#5F6479]">
        <p className="leading-relaxed min-w-0">
          © 2026 <strong className="text-[#171725]">{BRAND_NAME}</strong>.
          Dibuat dengan{' '}
          <Heart
            aria-hidden="true"
            className="w-3 h-3 text-[#C2410C] fill-[#C2410C] inline-block align-[-0.15em] mx-0.5"
          />{' '}
          untuk keluarga &amp; mitra kuliner Indonesia.
        </p>
        <p className="font-semibold text-[#4737FF] sm:text-right sm:shrink-0">
          Rantai Dingin -18°C • Stok Terjamin Segar • Pengiriman Cepat
        </p>
      </div>
    </footer>
  );
}