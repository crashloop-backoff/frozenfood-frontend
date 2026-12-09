'use client';

import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  User,
  Camera,
  Save,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  LogIn,
  X,
  Eye,
  ZoomIn,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { performCleanLogout } from '@/lib/session';
import { useAuthStore } from '@/store/auth-store';
import { CustomerResponse, CustomerUpdateRequest } from '@/types/api';
import { getErrorMessage } from '@/lib/utils';
import { formatTanggalWaktuWib } from '@/lib/format';
import ShopSidebar from '@/components/shop/sidebar';
import { ShopHeader } from '@/components/shop/shop-header';
import { PageHeading } from '@/components/shop/page-heading';
import { EmptyState } from '@/components/shop/empty-state';
import {
  getUserInitials,
  resolveProfileImageUrl,
} from '@/components/shop/customer-avatar';

const emptySubscribe = () => () => {};

const INDONESIAN_PHONE_REGEX = /^08[1-9][0-9]{7,10}$/;
const PHONE_PREFIX_ERROR =
  'Nomor telepon wajib diawali 08 (contoh: 081234567890).';

function getPhoneValidationError(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed) {
    return 'Nomor telepon wajib diisi (contoh: 081234567890).';
  }
  if (!trimmed.startsWith('08')) {
    return PHONE_PREFIX_ERROR;
  }
  if (trimmed.length >= 3 && trimmed[2] === '0') {
    return 'Nomor telepon harus diawali 081–089 (contoh: 081234567890).';
  }
  if (!/^\d+$/.test(trimmed)) {
    return 'Nomor telepon hanya boleh berisi angka (contoh: 081234567890).';
  }
  if (trimmed.length < 10 || trimmed.length > 13) {
    return 'Nomor telepon harus terdiri dari 10–13 digit (contoh: 081234567890).';
  }
  return 'Format nomor telepon Indonesia tidak valid (contoh: 081234567890).';
}

const profileSchema = z.object({
  nama: z.string().min(2, 'Nama lengkap minimal 2 karakter'),
  email: z.string().email('Format email tidak valid'),
  noTelp: z.string().superRefine((val, ctx) => {
    const trimmed = val.trim();
    if (!INDONESIAN_PHONE_REGEX.test(trimmed)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: getPhoneValidationError(trimmed),
      });
    }
  }),
  alamat: z.string().min(5, 'Alamat lengkap minimal 5 karakter'),
  passwordBaru: z
    .string()
    .optional()
    .refine((val) => !val || val.length >= 6, {
      message: 'Password baru minimal 6 karakter',
    }),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function CustomerProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, login } = useAuthStore();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [showDeactivateModal, setShowDeactivateModal] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!showPhotoModal && !showDeactivateModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showPhotoModal) {
        setShowPhotoModal(false);
      } else if (showDeactivateModal && !isDeactivating) {
        setShowDeactivateModal(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showPhotoModal, showDeactivateModal, isDeactivating]);

  const activeUser = mounted ? user : null;

  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<CustomerResponse>({
    queryKey: ['customer-me', activeUser?.idUser],
    enabled: Boolean(activeUser),
    queryFn: async () => {
      const res = await api.get<CustomerResponse>('/api/customers/me');
      return res.data;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      nama: '',
      email: '',
      noTelp: '',
      alamat: '',
      passwordBaru: '',
    },
  });

  const noTelpRegister = register('noTelp');

  useEffect(() => {
    if (profile) {
      reset({
        nama: profile.nama || '',
        email: profile.email || '',
        noTelp: profile.noTelp || '',
        alamat: profile.alamat || '',
        passwordBaru: '',
      });
    }
  }, [profile, reset]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let cleaned = e.target.value.replace(/\D/g, '');

    if (cleaned.startsWith('628')) {
      cleaned = '08' + cleaned.slice(3);
    } else if (cleaned.startsWith('8')) {
      cleaned = '08' + cleaned.slice(1);
    }

    cleaned = cleaned.slice(0, 13);

    if (e.target.value !== cleaned) {
      e.target.value = cleaned;
    }

    setValue('noTelp', cleaned, { shouldDirty: true, shouldValidate: false });
    setActionSuccess(null);

    if (cleaned.length === 0) {
      clearErrors('noTelp');
      return;
    }

    const isTransitionalPrefix =
      cleaned === '0' || cleaned === '6' || cleaned === '62';

    if (!cleaned.startsWith('08') && !isTransitionalPrefix) {
      setError('noTelp', {
        type: 'manual',
        message: PHONE_PREFIX_ERROR,
      });
      return;
    }

    if (cleaned.length >= 3 && cleaned[2] === '0') {
      setError('noTelp', {
        type: 'manual',
        message:
          'Nomor telepon harus diawali 081–089 (contoh: 081234567890).',
      });
      return;
    }

    clearErrors('noTelp');
  };

  const handlePhoneBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    noTelpRegister.onBlur(e);
    const trimmed = e.target.value.trim();

    if (trimmed.length > 0 && !INDONESIAN_PHONE_REGEX.test(trimmed)) {
      setError('noTelp', {
        type: 'manual',
        message: getPhoneValidationError(trimmed),
      });
    }
  };

  const onInvalidProfile = () => {
    setActionError(null);
    setActionSuccess(null);
  };

  const onSubmitProfile = async (values: ProfileFormValues) => {
    setActionError(null);
    setActionSuccess(null);

    const trimmedPhone = values.noTelp.trim();
    if (!INDONESIAN_PHONE_REGEX.test(trimmedPhone)) {
      setError('noTelp', {
        type: 'manual',
        message: getPhoneValidationError(trimmedPhone),
      });
      return;
    }

    const payload: CustomerUpdateRequest = {
      nama: values.nama.trim(),
      email: values.email.trim(),
      noTelp: trimmedPhone,
      alamat: values.alamat.trim(),
      passwordBaru:
        values.passwordBaru && values.passwordBaru.trim() !== ''
          ? values.passwordBaru.trim()
          : undefined,
    };

    try {
      const res = await api.put<CustomerResponse>(
        '/api/customers/me',
        payload
      );
      if (activeUser) {
        login({
          ...activeUser,
          token: res.data.token || activeUser.token,
          nama: res.data.nama,
          email: res.data.email,
        });
      }
      setActionSuccess('Profil akun Anda berhasil diperbarui.');
      await refetch();
      queryClient.invalidateQueries({ queryKey: ['customer-me'] });
    } catch (err) {
      setActionError(
        getErrorMessage(err, 'Gagal memperbarui data profil pelanggan.')
      );
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setActionError(null);
    setActionSuccess(null);
    setIsUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      await api.put<CustomerResponse>('/api/customers/me/photo', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setActionSuccess('Foto profil berhasil diperbarui.');
      await refetch();
      queryClient.invalidateQueries({ queryKey: ['customer-me'] });
    } catch (err) {
      setActionError(
        getErrorMessage(
          err,
          'Gagal mengunggah foto profil. Pastikan file berupa gambar JPG/PNG/WEBP maksimal 2MB.'
        )
      );
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDeactivateAccount = async () => {
    setActionError(null);
    setActionSuccess(null);
    setIsDeactivating(true);

    try {
      await api.delete('/api/customers/me');
      setShowDeactivateModal(false);
      performCleanLogout(queryClient);
      router.push('/login');
    } catch (err) {
      setActionError(
        getErrorMessage(err, 'Gagal menonaktifkan akun pelanggan.')
      );
      setShowDeactivateModal(false);
    } finally {
      setIsDeactivating(false);
    }
  };

  const photoUrl = resolveProfileImageUrl(profile?.fotoProfil);
  const hasValidPhoto = Boolean(photoUrl && failedPhotoUrl !== photoUrl);
  const profileInitials = getUserInitials(profile?.nama);

  return (
    <div className="lezzat-shell">
      <ShopSidebar hideMobileTopbar />

      <main className="lezzat-main">
        <ShopHeader />

        <div className="max-w-4xl mx-auto pt-5 sm:pt-6">
          <PageHeading
            title="Profil Saya"
            description="Kelola informasi pribadi, alamat pengiriman, foto profil, dan keamanan akun Anda."
            className="mb-6"
          />

          {/* Belum Login */}
          {mounted && !activeUser && (
            <EmptyState
              icon={<User className="w-6 h-6" />}
              title="Anda belum masuk ke akun"
              description="Silakan masuk terlebih dahulu untuk melihat dan mengubah profil pelanggan Anda."
              actions={
                <Link
                  href="/login"
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Masuk ke akun</span>
                </Link>
              }
            />
          )}

          {/* Sudah Login */}
          {activeUser && (
            <>
              {actionError && (
                <div
                  role="alert"
                  className="mb-6 flex items-start justify-between gap-3 rounded-[12px] border border-[var(--ff-danger)]/30 bg-[#FEF2F2] p-4 text-sm text-[var(--ff-danger-text)]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-medium">{actionError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    aria-label="Tutup pesan kesalahan"
                    className="w-9 h-9 -mt-1.5 -mr-1.5 rounded-[10px] flex items-center justify-center text-[var(--ff-danger-text)] hover:bg-red-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {actionSuccess && (
                <div
                  role="status"
                  className="mb-6 flex items-start justify-between gap-3 rounded-[12px] border border-[#159A68]/30 bg-[#ECFDF5] p-4 text-sm text-[#0F5132]"
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-semibold">{actionSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionSuccess(null)}
                    aria-label="Tutup pesan notifikasi"
                    className="w-9 h-9 -mt-1.5 -mr-1.5 rounded-[10px] flex items-center justify-center text-[#0F5132] hover:bg-emerald-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {isLoading && (
                <div className="space-y-4">
                  <div className="ff-card bg-white p-6 flex items-center gap-4">
                    <div className="w-20 h-20 rounded-full ff-shimmer shrink-0" />
                    <div className="space-y-2 flex-1">
                      <div className="h-5 w-44 rounded ff-shimmer" />
                      <div className="h-4 w-56 rounded ff-shimmer" />
                    </div>
                  </div>
                  <div className="ff-card bg-white p-6 h-72 ff-shimmer" />
                </div>
              )}

              {!isLoading && isError && (
                <EmptyState
                  tone="danger"
                  icon={<AlertCircle className="w-6 h-6" />}
                  title="Gagal memuat profil"
                  description={getErrorMessage(
                    error,
                    'Tidak dapat mengambil data profil.'
                  )}
                  actions={
                    <button
                      type="button"
                      onClick={() => refetch()}
                      className="min-h-[44px] px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-sm font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                    >
                      Coba lagi
                    </button>
                  }
                />
              )}

              {!isLoading && !isError && profile && (
                <div className="space-y-6">
                  {/* Kartu Foto Profil & Ringkasan Akun */}
                  <section className="ff-card bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="flex items-center gap-4 min-w-0">
                      {/* Klik Avatar untuk Melihat Ukuran Penuh */}
                      <button
                        type="button"
                        onClick={() => setShowPhotoModal(true)}
                        aria-label={`Lihat foto profil ${profile.nama}`}
                        title="Klik untuk melihat foto profil"
                        className="group relative w-20 h-20 rounded-full bg-[var(--ff-pill-indigo-strong)] border border-[var(--ff-primary-border)] hover:border-[var(--ff-primary)] overflow-hidden flex items-center justify-center text-[var(--ff-primary)] font-heading font-bold text-2xl shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                      >
                        {hasValidPhoto && photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photoUrl}
                            alt=""
                            onError={() => setFailedPhotoUrl(photoUrl)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span aria-hidden="true">{profileInitials}</span>
                        )}
                        <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-xs font-semibold">
                          <ZoomIn className="w-4 h-4 mb-0.5" />
                          <span>Lihat</span>
                        </span>
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-heading text-lg font-bold text-[var(--ff-text-primary)] truncate">
                            {profile.nama}
                          </h2>
                          {profile.tipeAkun === 'B2B' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--ff-pill-indigo)] text-[var(--ff-primary)] text-xs font-semibold">
                              Mitra B2B
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[var(--ff-text-secondary)] mt-0.5 truncate">
                          {profile.email}
                        </p>
                        {profile.createdAt && (
                          <p className="text-xs text-[var(--ff-text-muted)] mt-1 tabular-nums">
                            Bergabung sejak {formatTanggalWaktuWib(profile.createdAt)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Tombol Lihat Foto & Ganti Foto (Sekunder) */}
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoChange}
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => setShowPhotoModal(true)}
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-[var(--ff-border)] bg-white hover:border-[var(--ff-primary)] text-[var(--ff-text-primary)] hover:text-[var(--ff-primary)] text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                      >
                        <Eye className="w-4 h-4 text-[var(--ff-primary)]" />
                        <span>Lihat foto</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-[10px] border border-[var(--ff-primary-border)] bg-[var(--ff-pill-indigo)] hover:bg-[var(--ff-pill-indigo-strong)] disabled:opacity-50 text-[var(--ff-primary)] text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)]"
                      >
                        <Camera className="w-4 h-4" />
                        <span>
                          {isUploadingPhoto ? 'Mengunggah...' : 'Ganti foto'}
                        </span>
                      </button>
                    </div>
                  </section>

                  {/* Form Edit Profil */}
                  <section className="ff-card bg-white p-5 sm:p-6">
                    <div className="pb-4 mb-5 border-b border-[var(--ff-border)]">
                      <h2 className="font-heading text-base font-bold text-[var(--ff-text-primary)]">
                        Informasi pribadi &amp; alamat pengiriman
                      </h2>
                      <p className="text-sm text-[var(--ff-text-secondary)] mt-0.5">
                        Pastikan nomor WhatsApp dan alamat pengiriman selalu
                        terbaru agar pengantaran berjalan lancar.
                      </p>
                    </div>

                    <form
                      onSubmit={handleSubmit(onSubmitProfile, onInvalidProfile)}
                      noValidate
                      className="space-y-4"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="profile-nama"
                            className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
                          >
                            Nama lengkap / nama usaha *
                          </label>
                          <input
                            id="profile-nama"
                            type="text"
                            {...register('nama')}
                            className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 transition-colors"
                          />
                          {errors.nama && (
                            <p className="mt-1 text-xs text-[var(--ff-danger-text)]">
                              {errors.nama.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="profile-email"
                            className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
                          >
                            Alamat email *
                          </label>
                          <input
                            id="profile-email"
                            type="email"
                            {...register('email')}
                            className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 transition-colors"
                          />
                          {errors.email && (
                            <p className="mt-1 text-xs text-[var(--ff-danger-text)]">
                              {errors.email.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                        <div>
                          <label
                            htmlFor="profile-noTelp"
                            className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
                          >
                            Nomor telepon / WhatsApp *
                          </label>
                          <input
                            id="profile-noTelp"
                            type="tel"
                            inputMode="numeric"
                            maxLength={13}
                            placeholder="081234567890"
                            aria-invalid={Boolean(errors.noTelp)}
                            {...noTelpRegister}
                            onChange={handlePhoneChange}
                            onBlur={handlePhoneBlur}
                            className={`w-full min-h-[44px] rounded-[10px] border bg-white px-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] tabular-nums focus:outline-none focus:ring-2 transition-colors ${
                              errors.noTelp
                                ? 'border-[var(--ff-danger)] focus:border-[var(--ff-danger)] focus:ring-[var(--ff-danger)]/20'
                                : 'border-[var(--ff-border)] focus:border-[var(--ff-primary)] focus:ring-[var(--ff-primary)]/20'
                            }`}
                          />
                          {errors.noTelp && (
                            <p className="mt-1 text-xs text-[var(--ff-danger-text)]">
                              {errors.noTelp.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="profile-passwordBaru"
                            className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
                          >
                            Password baru (opsional)
                          </label>
                          <input
                            id="profile-passwordBaru"
                            type="password"
                            placeholder="Kosongkan jika tidak ingin ganti password"
                            {...register('passwordBaru')}
                            className="w-full min-h-[44px] rounded-[10px] border border-[var(--ff-border)] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] placeholder:text-[var(--ff-text-muted)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 transition-colors"
                          />
                          {errors.passwordBaru && (
                            <p className="mt-1 text-xs text-[var(--ff-danger-text)]">
                              {errors.passwordBaru.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="profile-alamat"
                          className="block text-[13px] font-semibold text-[var(--ff-text-primary)] mb-1.5"
                        >
                          Alamat lengkap pengiriman *
                        </label>
                        <textarea
                          id="profile-alamat"
                          rows={3}
                          {...register('alamat')}
                          className="w-full rounded-[10px] border border-[var(--ff-border)] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[var(--ff-text-primary)] focus:border-[var(--ff-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ff-primary)]/20 transition-colors"
                        />
                        {errors.alamat && (
                          <p className="mt-1 text-xs text-[var(--ff-danger-text)]">
                            {errors.alamat.message}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-end pt-2">
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] disabled:opacity-50 text-white text-sm font-semibold active:scale-[0.98] transition-[background-color,transform] duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-primary)] focus-visible:ring-offset-2"
                        >
                          <Save className="w-4 h-4" />
                          <span>
                            {isSubmitting ? 'Menyimpan...' : 'Simpan perubahan'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Zona Berbahaya: Nonaktifkan Akun (gaya tenang outline merah) */}
                  <section className="rounded-[12px] bg-white p-5 sm:p-6 border border-[var(--ff-danger)]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="w-5 h-5 text-[var(--ff-danger-text)] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-heading text-sm font-bold text-[var(--ff-text-primary)]">
                          Nonaktifkan akun pelanggan
                        </h3>
                        <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5 leading-relaxed">
                          Menonaktifkan akun akan mengeluarkan Anda dari sesi
                          saat ini dan menutup akses masuk untuk email ini.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowDeactivateModal(true)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-white border border-[var(--ff-danger)]/55 hover:bg-[#FEF2F2] text-[var(--ff-danger-text)] text-sm font-semibold transition-colors shrink-0 self-start sm:self-auto cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ff-danger)]"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Nonaktifkan akun</span>
                    </button>
                  </section>
                </div>
              )}
            </>
          )}

          {/* Modal Lihat Foto Profil Ukuran Penuh */}
          {showPhotoModal && profile && (
            <div
              role="dialog"
              aria-modal="true"
              onClick={() => setShowPhotoModal(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-[12px] max-w-md w-full border border-[var(--ff-border)] shadow-sm overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-[var(--ff-border)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-bold text-[var(--ff-text-primary)] truncate">
                      Foto profil {profile.nama}
                    </h3>
                    <p className="text-xs text-[var(--ff-text-muted)] truncate">
                      {profile.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPhotoModal(false)}
                    aria-label="Tutup pratinjau foto profil"
                    className="w-11 h-11 sm:w-9 sm:h-9 rounded-[10px] bg-[var(--ff-surface-muted)] hover:bg-[var(--ff-border)] text-[var(--ff-text-primary)] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 bg-[var(--ff-bg)] flex flex-col items-center justify-center">
                  <div className="w-full max-w-[260px] aspect-square rounded-[12px] overflow-hidden border border-[var(--ff-border)] bg-[var(--ff-pill-indigo-strong)] flex items-center justify-center text-[var(--ff-primary)]">
                    {hasValidPhoto && photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photoUrl}
                        alt=""
                        onError={() => setFailedPhotoUrl(photoUrl)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center p-4">
                        <span className="font-heading text-5xl font-bold text-[var(--ff-primary)] mb-3">
                          {profileInitials}
                        </span>
                        <p className="text-sm font-semibold text-[var(--ff-text-primary)]">
                          Belum ada foto profil
                        </p>
                        <p className="text-xs text-[var(--ff-text-muted)] mt-0.5">
                          Pilih tombol Ganti foto untuk mengunggah foto baru.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-4 bg-white border-t border-[var(--ff-border)] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPhotoModal(false);
                      fileInputRef.current?.click();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] border border-[var(--ff-primary-border)] bg-[var(--ff-pill-indigo)] hover:bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] text-sm font-semibold cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Ganti foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPhotoModal(false)}
                    className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--ff-border)] bg-white hover:bg-[var(--ff-surface-muted)] text-[var(--ff-text-primary)] text-sm font-semibold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Modal Konfirmasi Nonaktifkan Akun */}
          {showDeactivateModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="deactivate-modal-title"
              onClick={() => {
                if (!isDeactivating) setShowDeactivateModal(false);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-[12px] p-6 max-w-md w-full border border-[var(--ff-border)] shadow-sm space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[10px] bg-[#FEF2F2] text-[var(--ff-danger-text)] flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h3
                      id="deactivate-modal-title"
                      className="font-heading text-base font-bold text-[var(--ff-text-primary)]"
                    >
                      Nonaktifkan akun Anda?
                    </h3>
                    <p className="text-sm text-[var(--ff-text-secondary)] leading-relaxed">
                      Tindakan ini akan mengeluarkan Anda dari sesi sekarang dan
                      menonaktifkan akses masuk menggunakan email serta kata
                      sandi ini. Riwayat pesanan yang sudah dibuat tetap
                      tersimpan di sistem toko.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isDeactivating}
                    onClick={() => setShowDeactivateModal(false)}
                    className="min-h-[44px] px-4 py-2 rounded-[10px] border border-[var(--ff-border)] bg-white hover:bg-[var(--ff-surface-muted)] text-[var(--ff-text-primary)] text-sm font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isDeactivating}
                    onClick={handleDeactivateAccount}
                    className="min-h-[44px] px-4 py-2 rounded-[10px] bg-[var(--ff-danger-text)] hover:bg-[#991B1B] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {isDeactivating
                      ? 'Memproses...'
                      : 'Ya, nonaktifkan akun'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}