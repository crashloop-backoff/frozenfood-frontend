'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Snowflake,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME, BRAND_TAGLINE, ENABLE_DEMO_TOOLS } from '@/lib/brand';
import { getErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { AuthResponse } from '@/types/api';
import GoogleLoginButton from '@/components/auth/google-login-button';

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(1, 'Kata sandi wajib diisi'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  {
    label: 'Admin Gudang / Toko',
    email: 'admin@lezzat.id',
    password: 'password123',
  },
  {
    label: 'Pelanggan Retail (B2C)',
    email: 'budi@gmail.com',
    password: 'password123',
  },
  {
    label: 'Mitra Bisnis / Resto (B2B)',
    email: 'mitra@kuliner.id',
    password: 'password123',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const response = await api.post<AuthResponse>('/api/auth/login', values);
      const authData = response.data;
      login(authData);

      if (authData.tipeAkun === 'ADMIN') {
        router.push('/admin/dashboard');
      } else {
        router.push('/');
      }
    } catch (error) {
      setServerError(
        getErrorMessage(
          error,
          'Gagal masuk. Periksa kembali email dan kata sandi Anda.'
        )
      );
    }
  };

  const handleFillDemo = (email: string, password: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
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
            <span>Belanja Frozen Food Terpercaya</span>
          </div>

          <h1 className="font-heading text-4xl xl:text-5xl font-extrabold leading-[1.12] tracking-tight">
            {BRAND_NAME}.
          </h1>

          <p className="text-sm text-white/90 leading-relaxed max-w-md">
            Pilihan frozen food berkualitas tinggi untuk keluarga dan mitra
            kuliner dengan jaminan rantai dingin serta pengiriman cepat.
          </p>
        </div>

        <div className="pt-8 border-t border-white/15 grid grid-cols-3 gap-6 max-w-md">
          <div>
            <p className="font-heading text-2xl font-extrabold text-white tabular-nums">
              -18°C
            </p>
            <p className="text-xs text-white/85 mt-0.5">Rantai Dingin Terjaga</p>
          </div>
          <div>
            <p className="font-heading text-2xl font-extrabold text-white">
              Gratis
            </p>
            <p className="text-xs text-white/85 mt-0.5">Ongkir ≤ 5 km</p>
          </div>
          <div>
            <p className="font-heading text-2xl font-extrabold text-white">
              Grosir
            </p>
            <p className="text-xs text-white/85 mt-0.5">Ritel &amp; Mitra Usaha</p>
          </div>
        </div>
      </div>

      {/* Panel Kanan: Form Masuk */}
      <div className="flex flex-col justify-center p-5 sm:p-10 lg:p-16 bg-white">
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

        <div className="w-full max-w-md mx-auto space-y-6">
          <div>
            <p className="ff-eyebrow text-[#4737FF]">
              Selamat Datang di {BRAND_NAME}
            </p>
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
              Masuk ke akun Anda
            </h2>
            <p className="text-sm text-[#4B5068] mt-1.5">
              Nikmati kemudahan belanja frozen food favorit Anda setiap hari.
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
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[#171725] mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="nama@email.com"
                  {...register('email')}
                  className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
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
                htmlFor="password"
                className="block text-xs font-semibold text-[#171725] mb-1.5"
              >
                Kata sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#5F6479] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register('password')}
                  className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white pl-10 pr-12 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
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

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-60 text-white font-semibold py-3 px-5 text-sm shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
            >
              <span>{isSubmitting ? 'Memproses...' : 'Masuk Sekarang'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="relative flex py-1 items-center">
            <div className="grow border-t border-[#E6E8F0]" />
            <span className="shrink mx-3 text-xs font-semibold text-[#5F6479]">
              Atau masuk dengan Google
            </span>
            <div className="grow border-t border-[#E6E8F0]" />
          </div>

          <GoogleLoginButton onErrorMessage={(msg) => setServerError(msg)} />

          {ENABLE_DEMO_TOOLS && (
            <div className="pt-1 space-y-3">
              <div className="relative flex items-center">
                <div className="grow border-t border-[#E6E8F0]" />
                <span className="shrink mx-3 text-xs font-semibold text-[#5F6479]">
                  Mode Demo
                </span>
                <div className="grow border-t border-[#E6E8F0]" />
              </div>

              <button
                type="button"
                onClick={() => setShowDemoAccounts((prev) => !prev)}
                className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] hover:bg-[#F8FAFF] py-2.5 px-4 text-xs font-semibold text-[#171725] transition-colors cursor-pointer"
              >
                {showDemoAccounts ? 'Sembunyikan akun demo' : 'Lihat akun demo'}
              </button>

              {showDemoAccounts && (
                <div className="rounded-2xl border border-[#E6E8F0] bg-[#F8FAFF] p-3 space-y-2 text-xs">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleFillDemo(acc.email, acc.password)}
                      className="w-full flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E6E8F0] hover:border-[#4737FF] text-left transition-colors cursor-pointer"
                    >
                      <div>
                        <p className="font-bold text-[#171725]">{acc.label}</p>
                        <p className="text-xs text-[#5F6479]">{acc.email}</p>
                      </div>
                      <span className="text-xs font-bold text-[#4737FF] bg-[#E7EFFF] px-2.5 py-1 rounded-lg shrink-0">
                        Isi Otomatis
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <p className="text-center text-sm text-[#4B5068] pt-2">
            Belum punya akun?{' '}
            <Link
              href="/register"
              className="font-bold text-[#C2410C] hover:underline"
            >
              Daftar gratis sekarang
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}