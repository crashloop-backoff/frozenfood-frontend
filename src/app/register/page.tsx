'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Snowflake,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Lock,
  Mail,
  User,
  Phone,
  MapPin,
  Eye,
  EyeOff,
  ShieldCheck,
  Building2,
  ShoppingBag,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME, BRAND_TAGLINE } from '@/lib/brand';
import { getErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { AuthResponse } from '@/types/api';
import GoogleLoginButton from '@/components/auth/google-login-button';

const registerSchema = z.object({
  nama: z.string().min(2, 'Nama lengkap minimal 2 karakter'),
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter'),
  noTelp: z
    .string()
    .min(10, 'Nomor telepon tidak valid, minimal 10 digit.')
    .max(13, 'Nomor telepon maksimal 13 digit.'),
  alamat: z.string().min(5, 'Alamat lengkap minimal 5 karakter'),
  tipeAkun: z.enum(['B2C', 'B2B']),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      nama: '',
      email: '',
      password: '',
      noTelp: '',
      alamat: '',
      tipeAkun: 'B2C',
    },
  });

  const selectedTipeAkun = useWatch({ control, name: 'tipeAkun' });
  const noTelpRegister = register('noTelp');

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/\D/g, '');

    if (value.startsWith('628')) {
      value = '08' + value.slice(3);
    } else if (value === '6' || value === '62') {
      // Izinkan transisi saat mengetik awalan 628
    } else if (value.length > 0 && !value.startsWith('0')) {
      value = '08' + (value.startsWith('8') ? value.slice(1) : '');
    } else if (value.length >= 2 && !value.startsWith('08')) {
      value = '08' + value.slice(2);
    }

    value = value.slice(0, 13);
    e.target.value = value;
    setValue('noTelp', value, { shouldDirty: true });

    if (value.length === 0 || value.length >= 10) {
      clearErrors('noTelp');
    }
  };

  const handlePhoneBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    noTelpRegister.onBlur(e);
    let value = e.target.value.replace(/\D/g, '');

    if (value === '6' || value === '62') {
      value = '08';
      e.target.value = value;
      setValue('noTelp', value, { shouldDirty: true });
    }

    if (value.length > 0 && value.length < 10) {
      setError('noTelp', {
        type: 'manual',
        message: 'Nomor telepon tidak valid, minimal 10 digit.',
      });
    } else if (value.length === 0 || (value.length >= 10 && value.length <= 13)) {
      clearErrors('noTelp');
    }
  };

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const response = await api.post<AuthResponse>('/api/auth/register', {
        nama: values.nama.trim(),
        email: values.email.trim(),
        password: values.password,
        noTelp: values.noTelp.trim(),
        alamat: values.alamat.trim(),
        tipeAkun: values.tipeAkun,
      });

      const authData = response.data;
      if (authData && authData.token) {
        login(authData);
        router.push('/');
      } else {
        router.push('/login');
      }
    } catch (error) {
      setServerError(
        getErrorMessage(
          error,
          'Gagal mendaftarkan akun. Pastikan email belum terdaftar.'
        )
      );
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F8FAFF]">
      {/* Panel Kiri: Identitas Merek */}
      <div className="hidden lg:flex flex-col justify-between ff-hero-gradient text-white p-12 xl:p-16 relative overflow-hidden">
        <Link href="/" className="inline-flex items-center gap-3 w-fit">
          <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center backdrop-blur-xs">
            <Snowflake className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-heading text-xl font-extrabold tracking-tight block leading-none">
              {BRAND_NAME}
            </span>
            <span className="text-xs text-white/85 font-medium mt-1 block">
              {BRAND_TAGLINE}
            </span>
          </div>
        </Link>

        <div className="my-auto max-w-lg space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/20 text-xs font-semibold text-white">
            <ShieldCheck className="w-4 h-4 text-orange-300 shrink-0" />
            <span>Gabung bersama {BRAND_NAME}</span>
          </div>

          <h1 className="font-heading text-4xl xl:text-5xl font-extrabold leading-[1.12] tracking-tight">
            Belanja Ritel &amp; Mitra Grosir Lebih Praktis.
          </h1>

          <p className="text-sm text-white/90 leading-relaxed max-w-md">
            Daftarkan akun keluarga atau akun usaha kuliner Anda untuk menikmati
            stok segar berstandar rantai dingin -18°C setiap hari.
          </p>
        </div>

        <div className="pt-8 border-t border-white/15 grid grid-cols-3 gap-6 max-w-md">
          <div>
            <p className="font-heading text-2xl font-extrabold text-white">
              Gratis
            </p>
            <p className="text-xs text-white/85 mt-0.5">Ongkir ≤ 5 km</p>
          </div>
          <div>
            <p className="font-heading text-2xl font-extrabold text-white">
              Segar
            </p>
            <p className="text-xs text-white/85 mt-0.5">Stok Terjamin Baru</p>
          </div>
          <div>
            <p className="font-heading text-2xl font-extrabold text-white">
              Nota PDF
            </p>
            <p className="text-xs text-white/85 mt-0.5">Bukti Pesanan Resmi</p>
          </div>
        </div>
      </div>

      {/* Panel Kanan: Form Registrasi */}
      <div className="flex flex-col justify-center p-5 sm:p-10 lg:p-14 bg-white overflow-y-auto">
        {/* Header Ringan Khusus Mobile (< 1024px) */}
        <div className="lg:hidden w-full max-w-md mx-auto mb-6 pb-4 border-b border-[#E6E8F0] flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#4737FF] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Snowflake className="w-4 h-4" />
            </div>
            <span className="font-heading text-sm font-bold text-[#171725] truncate">
              {BRAND_NAME}
            </span>
          </Link>
          <Link
            href="/"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-[#4B5068] hover:text-[#171725] transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Katalog</span>
          </Link>
        </div>

        <div className="w-full max-w-md mx-auto space-y-5">
          <div>
            <p className="ff-eyebrow text-[#4737FF]">Pendaftaran Akun Baru</p>
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
              Buat Akun {BRAND_NAME}
            </h2>
            <p className="text-sm text-[#4B5068] mt-1">
              Lengkapi data Anda di bawah untuk mulai memesan produk pilihan.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-[#E5484D]/30 bg-red-50 p-3.5 text-sm text-[#B91C1C] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            {/* Pilihan Tipe Akun B2C / B2B */}
            <div>
              <label className="block text-xs font-semibold text-[#171725] mb-1.5">
                Pilih Jenis Akun
              </label>
              <div
                role="group"
                aria-label="Pilih jenis akun"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                <button
                  type="button"
                  aria-pressed={selectedTipeAkun === 'B2C'}
                  onClick={() => setValue('tipeAkun', 'B2C')}
                  className={`min-h-[56px] p-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    selectedTipeAkun === 'B2C'
                      ? 'border-[#4737FF] bg-[#E7EFFF]/60'
                      : 'border-[#E6E8F0] bg-[#F8FAFF] hover:border-[#4737FF]/50'
                  }`}
                >
                  <ShoppingBag
                    className={`w-4 h-4 shrink-0 ${
                      selectedTipeAkun === 'B2C'
                        ? 'text-[#4737FF]'
                        : 'text-[#5F6479]'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-extrabold text-[#171725]">
                      Retail (B2C)
                    </p>
                    <p className="text-xs text-[#5F6479]">
                      Belanja rumah tangga
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  aria-pressed={selectedTipeAkun === 'B2B'}
                  onClick={() => setValue('tipeAkun', 'B2B')}
                  className={`min-h-[56px] p-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    selectedTipeAkun === 'B2B'
                      ? 'border-[#4737FF] bg-[#E7EFFF]/60'
                      : 'border-[#E6E8F0] bg-[#F8FAFF] hover:border-[#4737FF]/50'
                  }`}
                >
                  <Building2
                    className={`w-4 h-4 shrink-0 ${
                      selectedTipeAkun === 'B2B'
                        ? 'text-[#4737FF]'
                        : 'text-[#5F6479]'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-extrabold text-[#171725]">
                      Mitra Usaha (B2B)
                    </p>
                    <p className="text-xs text-[#5F6479]">
                      Resto, kafe &amp; reseller
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="nama"
                className="block text-xs font-semibold text-[#171725] mb-1.5"
              >
                Nama Lengkap / Nama Usaha *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="nama"
                  type="text"
                  autoComplete="name"
                  placeholder="Contoh: Budi Santoso / Warung Dimsum Berkah"
                  {...register('nama')}
                  className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
                />
              </div>
              {errors.nama && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {errors.nama.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-semibold text-[#171725] mb-1.5"
                >
                  Email *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="nama@email.com"
                    {...register('email')}
                    className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
                  />
                </div>
                {errors.email && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="noTelp"
                  className="block text-xs font-semibold text-[#171725] mb-1.5"
                >
                  No. WhatsApp / Telepon *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="noTelp"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={13}
                    placeholder="081234567890"
                    {...noTelpRegister}
                    onChange={handlePhoneChange}
                    onBlur={handlePhoneBlur}
                    className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none tabular-nums"
                  />
                </div>
                {errors.noTelp && (
                  <p className="mt-1 text-xs text-[#B91C1C]">
                    {errors.noTelp.message}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[#171725] mb-1.5"
              >
                Kata Sandi *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
                  {...register('password')}
                  className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-12 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? 'Sembunyikan kata sandi'
                      : 'Tampilkan kata sandi'
                  }
                  aria-pressed={showPassword}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-xl flex items-center justify-center text-[#5F6479] hover:text-[#171725] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="alamat"
                className="block text-xs font-semibold text-[#171725] mb-1.5"
              >
                Alamat Lengkap Pengiriman *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-3.5 pointer-events-none" />
                <textarea
                  id="alamat"
                  rows={2}
                  placeholder="Jl. Kaliurang Km 5, Sleman, Yogyakarta..."
                  {...register('alamat')}
                  className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none"
                />
              </div>
              {errors.alamat && (
                <p className="mt-1 text-xs text-[#B91C1C]">
                  {errors.alamat.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white font-semibold py-3 px-5 text-sm shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
            >
              <span>
                {isSubmitting ? 'Mendaftarkan Akun...' : 'Daftar Sekarang'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="grow border-t border-[#E6E8F0]" />
            <span className="shrink mx-3 text-xs font-semibold text-[#5F6479]">
              Atau daftar dengan Google
            </span>
            <div className="grow border-t border-[#E6E8F0]" />
          </div>

          <GoogleLoginButton onErrorMessage={(msg) => setServerError(msg)} />

          <p className="text-center text-sm text-[#4B5068] pt-1">
            Sudah punya akun?{' '}
            <Link
              href="/login"
              className="font-bold text-[#4737FF] hover:underline"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}