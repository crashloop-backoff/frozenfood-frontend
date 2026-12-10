'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { FieldErrors, useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { ENABLE_DEMO_TOOLS } from '@/lib/brand';
import { getErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { AuthResponse } from '@/types/api';
import AuthShell from '@/components/auth/auth-shell';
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
] as const;

const LOGIN_FACTS = [
  { value: '-18°C', label: 'Rantai dingin terjaga' },
  { value: '≤ 5 km', label: 'Gratis ongkir Yogyakarta' },
  { value: 'Sameday', label: 'Pesan sebelum 15.00 WIB' },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [serverError, setServerError] = useState<string | null>(null);
  const [hasAuthError, setHasAuthError] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const emailRegister = register('email');
  const passwordRegister = register('password');

  const triggerShake = () => {
    setIsShaking(false);
    window.requestAnimationFrame(() => {
      setIsShaking(true);
    });
  };

  const onInvalid = (fieldErrors: FieldErrors<LoginFormValues>) => {
    triggerShake();
    if (fieldErrors.email) {
      setFocus('email');
    } else if (fieldErrors.password) {
      setFocus('password');
    }
  };

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setHasAuthError(false);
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
      const isUnauthorized =
        axios.isAxiosError(error) && error.response?.status === 401;
      setHasAuthError(isUnauthorized);
      setServerError(
        isUnauthorized
          ? 'Email atau kata sandi salah.'
          : getErrorMessage(
              error,
              'Gagal masuk. Periksa kembali email dan kata sandi Anda.'
            )
      );
      triggerShake();
    }
  };

  const handleFillDemo = (email: string, password: string) => {
    setServerError(null);
    setHasAuthError(false);
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  const emailHasError = Boolean(errors.email) || hasAuthError;
  const passwordHasError = Boolean(errors.password) || hasAuthError;

  return (
    <AuthShell
      panelTitle="Masuk dan lanjutkan belanja"
      panelDescription="Pantau pesanan dan nikmati harga sesuai akunmu."
      facts={LOGIN_FACTS}
      formTitle="Masuk"
      formDescription="Masukkan email dan kata sandi akun Anda untuk melanjutkan."
    >
      <div className="space-y-5">
        <form
          onSubmit={handleSubmit(onSubmit, onInvalid)}
          onAnimationEnd={() => setIsShaking(false)}
          className={`space-y-4 ${isShaking ? 'ff-auth-shake' : ''}`}
          noValidate
        >
          <div>
            <label
              htmlFor="email"
              className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                placeholder="nama@email.com"
                aria-invalid={emailHasError}
                aria-describedby={
                  errors.email
                    ? 'login-email-error'
                    : serverError
                      ? 'login-server-error'
                      : undefined
                }
                {...emailRegister}
                onChange={(e) => {
                  void emailRegister.onChange(e);
                  if (hasAuthError) setHasAuthError(false);
                }}
                className={`w-full h-12 rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-4 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
                  emailHasError
                    ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                    : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/25'
                }`}
              />
            </div>
            {errors.email && (
              <p
                id="login-email-error"
                className="mt-1.5 text-xs font-medium text-[var(--ff-danger-text)]"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
            >
              Kata sandi
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                aria-invalid={passwordHasError}
                aria-describedby={
                  errors.password
                    ? 'login-password-error'
                    : serverError
                      ? 'login-server-error'
                      : undefined
                }
                {...passwordRegister}
                onChange={(e) => {
                  void passwordRegister.onChange(e);
                  if (hasAuthError) setHasAuthError(false);
                }}
                className={`w-full h-12 rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-12 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
                  passwordHasError
                    ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                    : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/25'
                }`}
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
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 rounded-[10px] flex items-center justify-center text-[var(--ff-text-muted)] hover:text-[var(--ff-text-primary)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {errors.password && (
              <p
                id="login-password-error"
                className="mt-1.5 text-xs font-medium text-[var(--ff-danger-text)]"
              >
                {errors.password.message}
              </p>
            )}
          </div>

          {serverError && (
            <div
              id="login-server-error"
              role="alert"
              aria-live="assertive"
              className="flex items-start gap-2.5 rounded-[12px] border border-[var(--ff-danger)]/35 bg-[#FEF2F2] px-3.5 py-3 text-sm text-[var(--ff-danger-text)] font-medium"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5 text-[var(--ff-danger)]"
                aria-hidden="true"
              />
              <span>{serverError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-[12px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:opacity-65 text-white font-semibold px-5 text-sm active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>Masuk</span>
            )}
          </button>
        </form>

        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-[var(--ff-border)]" />
          <span className="text-xs font-medium text-[var(--ff-text-muted)]">
            atau
          </span>
          <div className="h-px flex-1 bg-[var(--ff-border)]" />
        </div>

        <GoogleLoginButton
          mode="login"
          onErrorMessage={(msg) => {
            setHasAuthError(false);
            setServerError(msg);
          }}
        />

        {ENABLE_DEMO_TOOLS && (
          <div className="pt-1 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowDemoAccounts((prev) => !prev)}
              className="w-full min-h-[44px] rounded-[12px] border border-[var(--ff-border)] hover:border-[var(--ff-primary-border)] hover:bg-[var(--ff-bg)] py-2 px-4 text-xs font-semibold text-[var(--ff-text-secondary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
            >
              {showDemoAccounts ? 'Sembunyikan akun demo' : 'Lihat akun demo'}
            </button>

            {showDemoAccounts && (
              <div className="rounded-[12px] border border-[var(--ff-border)] bg-[var(--ff-bg)] p-2.5 space-y-2 text-xs">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleFillDemo(acc.email, acc.password)}
                    className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-[10px] bg-[var(--ff-surface)] border border-[var(--ff-border)] hover:border-[var(--ff-primary)] text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--ff-text-primary)] truncate">
                        {acc.label}
                      </p>
                      <p className="text-xs text-[var(--ff-text-muted)] truncate">
                        {acc.email}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[var(--ff-primary)] shrink-0 ml-2">
                      Isi otomatis
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <p className="text-center text-sm text-[var(--ff-text-secondary)] pt-1">
          Belum punya akun?{' '}
          <Link
            href="/register"
            className="font-semibold text-[var(--ff-primary)] hover:text-[var(--ff-primary-hover)] hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
          >
            Daftar
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
