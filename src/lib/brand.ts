/**
 * Konstanta identitas merek resmi dan konfigurasi alat bantu demo aplikasi.
 * Menjadi satu sumber kebenaran agar nama toko, email, dan flag pengujian
 * konsisten di seluruh halaman storefront dan panel admin.
 */
export const BRAND_NAME = 'Lezzat Frozen Food';
export const BRAND_SHORT_NAME = 'Lezzat';
export const BRAND_TAGLINE = 'Segar Beku -18°C di Setiap Sajian';
export const BRAND_DESCRIPTION =
  'Belanja frozen food berkualitas untuk rumah tangga dan mitra usaha dengan penyimpanan rantai dingin -18°C dan pengiriman cepat.';

export const BRAND_SUPPORT_EMAIL = 'halo@lezzatfrozenfood.id';
export const BRAND_ADMIN_EMAIL_FALLBACK = 'admin@lezzatfrozenfood.id';
export const BRAND_CUSTOMER_EMAIL_FALLBACK = 'pelanggan@lezzatfrozenfood.id';

/**
 * Mengaktifkan alat bantu pengujian/demo (mis. tautan Simulator Pembayaran
 * Sandbox dan tombol konfirmasi lunas manual di halaman detail pesanan).
 * Default nonaktif agar tidak tampil untuk pelanggan umum.
 * Atur NEXT_PUBLIC_ENABLE_DEMO_TOOLS="true" di .env.local untuk menyalakannya.
 */
export const ENABLE_DEMO_TOOLS =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_TOOLS === 'true';
