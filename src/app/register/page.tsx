'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FieldErrors, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  User,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { getErrorMessage } from '@/lib/utils';
import { useAuthStore } from '@/store/auth-store';
import { AuthResponse } from '@/types/api';
import AuthShell from '@/components/auth/auth-shell';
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

const REGISTER_FACTS = [
  { value: '-18°C', label: 'Rantai dingin terjaga' },
  { value: '≤ 5 km', label: 'Gratis ongkir Yogyakarta' },
  { value: 'Grosir B2B', label: 'Harga bertingkat & nota PDF' },
] as const;

const ACCOUNT_OPTIONS = [
  {
    value: 'B2C' as const,
    title: 'Retail (B2C)',
    description: 'Belanja rumah tangga',
    Icon: ShoppingBag,
  },
  {
    value: 'B2B' as const,
    title: 'Mitra Usaha (B2B)',
    description: 'Resto, kafe & reseller',
    Icon: Building2,
  },
] as const;

const FIELD_ORDER: Array<keyof RegisterFormValues> = [
  'nama',
  'email',
  'noTelp',
  'password',
  'alamat',
];

export default function RegisterPage() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  const b2cRadioRef = useRef<HTMLButtonElement>(null);
  const b2bRadioRef = useRef<HTMLButtonElement>(null);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    shouldFocusError: false,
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

  const triggerShake = () => {
    setIsShaking(false);
    window.requestAnimationFrame(() => {
      setIsShaking(true);
    });
  };

  const handleSelectAccountType = (
    nextType: 'B2C' | 'B2B',
    shouldFocus = false
  ) => {
    setValue('tipeAkun', nextType, { shouldDirty: true });
    if (shouldFocus) {
      if (nextType === 'B2C') {
        b2cRadioRef.current?.focus();
      } else {
        b2bRadioRef.current?.focus();
      }
    }
  };

  const handleAccountRadioKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    current: 'B2C' | 'B2B'
  ) => {
    if (
      e.key === 'ArrowRight' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowUp'
    ) {
      e.preventDefault();
      const next = current === 'B2C' ? 'B2B' : 'B2C';
      handleSelectAccountType(next, true);
    }
  };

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

  const onInvalid = (fieldErrors: FieldErrors<RegisterFormValues>) => {
    triggerShake();
    for (const fieldName of FIELD_ORDER) {
      if (fieldErrors[fieldName]) {
        setFocus(fieldName);
        break;
      }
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
      triggerShake();
    }
  };

  return (
    <AuthShell
      panelTitle="Buat akun, belanja lebih praktis"
      panelDescription="Tersedia akun ritel untuk kebutuhan rumah tangga dan akun mitra grosir untuk usaha kuliner."
      facts={REGISTER_FACTS}
      formTitle="Daftar"
      formDescription="Lengkapi data singkat di bawah untuk mulai memesan."
    >
      <div className="space-y-4">
        <form
          onSubmit={handleSubmit(onSubmit, onInvalid)}
          onAnimationEnd={() => setIsShaking(false)}
          className={`space-y-3.5 ${isShaking ? 'ff-auth-shake' : ''}`}
          noValidate
        >
          {/* Pilihan Jenis Akun (Radiogroup dengan navigasi panah keyboard) */}
          <div>
            <span
              id="register-account-type-label"
              className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
            >
              Jenis akun
            </span>
            <div
              role="radiogroup"
              aria-labelledby="register-account-type-label"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              {ACCOUNT_OPTIONS.map(({ value, title, description, Icon }) => {
                const isSelected = selectedTipeAkun === value;
                return (
                  <button
                    key={value}
                    ref={value === 'B2C' ? b2cRadioRef : b2bRadioRef}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => handleSelectAccountType(value)}
                    onKeyDown={(e) => handleAccountRadioKeyDown(e, value)}
                    className={`min-h-[56px] p-3 rounded-[12px] border text-left transition-[border-color,background-color] duration-150 cursor-pointer flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-1 ${
                      isSelected
                        ? 'border-[var(--ff-primary)] bg-[color-mix(in_srgb,var(--ff-primary)_6%,white)]'
                        : 'border-[var(--ff-border)] bg-[var(--ff-surface)] hover:border-[var(--ff-primary-border)]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected
                          ? 'text-[var(--ff-primary)]'
                          : 'text-[var(--ff-text-muted)]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-[var(--ff-text-primary)] leading-tight">
                        {title}
                      </p>
                      <p className="text-xs text-[var(--ff-text-secondary)] leading-snug mt-0.5 truncate">
                        {description}
                      </p>
                    </div>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="w-5 h-5 rounded-full bg-[var(--ff-primary)] text-white flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedTipeAkun === 'B2B' && (
              <p className="mt-1.5 text-xs font-medium text-[var(--ff-primary)]">
                Harga grosir bertingkat dan nota PDF resmi untuk mitra.
              </p>
            )}
          </div>

          {/* Nama Lengkap / Usaha */}
          <div>
            <label
              htmlFor="nama"
              className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1"
            >
              Nama lengkap / usaha{' '}
              <span className="text-[var(--ff-danger)]" aria-hidden="true">
                *
              </span>
            </label>
            <div className="relative">
              <User
                className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="nama"
                type="text"
                autoComplete="name"
                placeholder="Budi Santoso atau Warung Dimsum"
                aria-invalid={Boolean(errors.nama)}
                aria-describedby={errors.nama ? 'register-nama-error' : undefined}
                {...register('nama')}
                className={`w-full h-12 rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-4 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
                  errors.nama
                    ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                    : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/25'
                }`}
              />
            </div>
            {errors.nama && (
              <p
                id="register-nama-error"
                className="mt-1 text-xs font-medium text-[var(--ff-danger-text)]"
              >
                {errors.nama.message}
              </p>
            )}
          </div>

          {/* Email & WhatsApp (2 kolom di desktop) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="email"
                className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1"
              >
                Email{' '}
                <span className="text-[var(--ff-danger)]" aria-hidden="true">
                  *
                </span>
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
                  placeholder="nama@email.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? 'register-email-error' : undefined
                  }
                  {...register('email')}
                  className={`w-full h-12 rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-3.5 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
                    errors.email
                      ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                      : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/25'
                  }`}
                />
              </div>
              {errors.email && (
                <p
                  id="register-email-error"
                  className="mt-1 text-xs font-medium text-[var(--ff-danger-text)]"
                >
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="noTelp"
                className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1"
              >
                WhatsApp{' '}
                <span className="text-[var(--ff-danger)]" aria-hidden="true">
                  *
                </span>
              </label>
              <div className="relative">
                <Phone
                  className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="noTelp"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={13}
                  placeholder="081234567890"
                  aria-invalid={Boolean(errors.noTelp)}
                  aria-describedby={
                    errors.noTelp ? 'register-phone-error' : undefined
                  }
                  {...noTelpRegister}
                  onChange={handlePhoneChange}
                  onBlur={handlePhoneBlur}
                  className={`w-full h-12 rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-3.5 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] tabular-nums focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
                    errors.noTelp
                      ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                      : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/25'
                  }`}
                />
              </div>
              {errors.noTelp && (
                <p
                  id="register-phone-error"
                  className="mt-1 text-xs font-medium text-[var(--ff-danger-text)]"
                >
                  {errors.noTelp.message}
                </p>
              )}
            </div>
          </div>

          {/* Kata Sandi */}
          <div>
            <label
              htmlFor="password"
              className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1"
            >
              Kata sandi{' '}
              <span className="text-[var(--ff-danger)]" aria-hidden="true">
                *
              </span>
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Buat kata sandi"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password
                    ? 'register-password-error register-password-hint'
                    : 'register-password-hint'
                }
                {...register('password')}
                className={`w-full h-12 rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-12 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 ${
                  errors.password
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
            {errors.password ? (
              <p
                id="register-password-error"
                className="mt-1 text-xs font-medium text-[var(--ff-danger-text)]"
              >
                {errors.password.message}
              </p>
            ) : (
              <p
                id="register-password-hint"
                className="mt-1 text-xs text-[var(--ff-text-muted)]"
              >
                Minimal 6 karakter
              </p>
            )}
          </div>

          {/* Alamat Lengkap (textarea 3 baris) */}
          <div>
            <label
              htmlFor="alamat"
              className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1"
            >
              Alamat lengkap{' '}
              <span className="text-[var(--ff-danger)]" aria-hidden="true">
                *
              </span>
            </label>
            <div className="relative">
              <MapPin
                className="w-4 h-4 text-[var(--ff-text-muted)] absolute left-3.5 top-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <textarea
                id="alamat"
                rows={3}
                autoComplete="street-address"
                placeholder="Jl. Kaliurang Km 5, Sleman, Yogyakarta"
                aria-invalid={Boolean(errors.alamat)}
                aria-describedby={
                  errors.alamat ? 'register-alamat-error' : undefined
                }
                {...register('alamat')}
                className={`w-full rounded-[12px] border bg-[var(--ff-surface)] pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:outline-none focus:ring-2 transition-[border-color,box-shadow] duration-150 resize-y ${
                  errors.alamat
                    ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                    : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/25'
                }`}
              />
            </div>
            {errors.alamat && (
              <p
                id="register-alamat-error"
                className="mt-1 text-xs font-medium text-[var(--ff-danger-text)]"
              >
                {errors.alamat.message}
              </p>
            )}
          </div>

          {serverError && (
            <div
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
              <span>Daftar</span>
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
          mode="register"
          onErrorMessage={(msg) => setServerError(msg)}
        />

        <p className="text-center text-sm text-[var(--ff-text-secondary)] pt-0.5">
          Sudah punya akun?{' '}
          <Link
            href="/login"
            className="font-semibold text-[var(--ff-primary)] hover:text-[var(--ff-primary-hover)] hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
          >
            Masuk
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
