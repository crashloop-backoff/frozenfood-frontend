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
  Mail,
  Phone,
  MapPin,
  Lock,
  Eye,
  ZoomIn,
} from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { performCleanLogout } from '@/lib/session';
import { useAuthStore } from '@/store/auth-store';
import { CustomerResponse, CustomerUpdateRequest } from '@/types/api';
import { getErrorMessage, formatDateTimeId } from '@/lib/utils';
import ShopSidebar from '@/components/shop/sidebar';
import { resolveProfileImageUrl } from '@/components/shop/customer-avatar';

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

  return (
    <div className="lezzat-shell">
      <ShopSidebar />

      <main className="lezzat-main">
        <div className="max-w-4xl mx-auto">
          {/* Header Profil */}
          <div className="mb-6">
            <p className="ff-eyebrow text-[#4737FF]">
              {BRAND_NAME} • Pengaturan Akun
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#171725] mt-1">
              Profil Saya
            </h1>
            <p className="text-sm text-[#4B5068] mt-1">
              Kelola informasi pribadi, alamat pengiriman, foto profil, dan
              keamanan akun Anda.
            </p>
          </div>

          {/* Belum Login */}
          {mounted && !activeUser && (
            <div className="ff-card bg-white p-8 text-center">
              <User className="w-10 h-10 text-[#4737FF]/60 mx-auto mb-3" />
              <h2 className="font-heading text-base font-bold text-[#171725] mb-1">
                Anda Belum Masuk ke Akun
              </h2>
              <p className="text-sm text-[#4B5068] mb-5 max-w-md mx-auto">
                Silakan masuk terlebih dahulu untuk melihat dan mengubah profil
                pelanggan Anda.
              </p>
              <Link
                href="/login"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk ke Akun</span>
              </Link>
            </div>
          )}

          {/* Sudah Login */}
          {activeUser && (
            <>
              {actionError && (
                <div
                  role="alert"
                  className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-[#E5484D]/30 bg-red-50 p-4 text-sm text-[#B91C1C]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-medium">{actionError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    aria-label="Tutup pesan kesalahan"
                    className="w-9 h-9 -mt-1.5 -mr-1.5 rounded-xl flex items-center justify-center text-[#B91C1C] hover:bg-red-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {actionSuccess && (
                <div
                  role="status"
                  className="mb-6 flex items-start justify-between gap-3 rounded-2xl border border-[#159A68]/30 bg-[#ECFDF5] p-4 text-sm text-[#0F5132]"
                >
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="font-semibold">{actionSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActionSuccess(null)}
                    aria-label="Tutup pesan notifikasi"
                    className="w-9 h-9 -mt-1.5 -mr-1.5 rounded-xl flex items-center justify-center text-[#0F5132] hover:bg-emerald-100 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {isLoading && (
                <div className="space-y-4 animate-pulse">
                  <div className="h-32 ff-card bg-white" />
                  <div className="h-80 ff-card bg-white" />
                </div>
              )}

              {!isLoading && isError && (
                <div className="ff-card bg-white border border-[#E5484D]/30 p-6 text-center">
                  <AlertCircle className="w-7 h-7 text-[#B91C1C] mx-auto mb-2" />
                  <p className="font-heading text-base font-bold text-[#171725] mb-1">
                    Gagal Memuat Profil
                  </p>
                  <p className="text-sm text-[#4B5068] mb-4">
                    {getErrorMessage(error, 'Tidak dapat mengambil data profil.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => refetch()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#4737FF] hover:bg-[#3529BF] text-white text-sm font-bold cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              )}

              {!isLoading && !isError && profile && (
                <div className="space-y-6">
                  {/* Kartu Foto Profil & Ringkasan Akun */}
                  <section className="ff-card bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                    <div className="flex items-center gap-4">
                      {/* Klik Foto untuk Melihat Ukuran Penuh */}
                      <button
                        type="button"
                        onClick={() => setShowPhotoModal(true)}
                        aria-label={`Lihat foto profil ${profile.nama}`}
                        title="Klik untuk melihat foto profil ukuran penuh"
                        className="group relative w-20 h-20 rounded-2xl bg-[#E7EFFF] border-2 border-[#D1CDFF] hover:border-[#4737FF] overflow-hidden flex items-center justify-center text-[#4737FF] shrink-0 shadow-xs cursor-pointer transition-all"
                      >
                        {photoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photoUrl}
                            alt={profile.nama}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-8 h-8 opacity-70" />
                        )}
                        <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-xs font-bold">
                          <ZoomIn className="w-4 h-4 mb-0.5" />
                          <span>Lihat</span>
                        </span>
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-heading text-lg font-extrabold text-[#171725]">
                            {profile.nama}
                          </h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-bold uppercase ${
                              profile.tipeAkun === 'B2B'
                                ? 'bg-[#FFEDD5] text-[#C2410C]'
                                : 'bg-[#E7EFFF] text-[#4737FF]'
                            }`}
                          >
                            Akun {profile.tipeAkun}
                          </span>
                        </div>
                        <p className="text-sm text-[#4B5068] mt-0.5 truncate">
                          {profile.email}
                        </p>
                        {profile.createdAt && (
                          <p className="text-xs text-[#5F6479] mt-1 tabular-nums">
                            Bergabung sejak {formatDateTimeId(profile.createdAt)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Tombol Lihat Foto & Ganti Foto Profil */}
                    <div className="flex flex-wrap items-center gap-2.5">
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
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F8FAFF] hover:border-[#4737FF] text-[#171725] text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-[#4737FF]" />
                        <span>Lihat Foto Profil</span>
                      </button>

                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 transition-all cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>
                          {isUploadingPhoto
                            ? 'Mengunggah Foto...'
                            : 'Ganti Foto Profil'}
                        </span>
                      </button>
                    </div>
                  </section>

                  {/* Form Edit Profil */}
                  <section className="ff-card bg-white p-5 sm:p-6">
                    <div className="pb-4 mb-5 border-b border-[#E6E8F0]">
                      <h2 className="font-heading text-base font-extrabold text-[#171725]">
                        Informasi Pribadi &amp; Alamat Pengiriman
                      </h2>
                      <p className="text-sm text-[#4B5068] mt-0.5">
                        Pastikan nomor WhatsApp dan alamat pengiriman selalu
                        terbaru agar pengantaran pesanan berjalan lancar.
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
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#171725] mb-1.5"
                          >
                            <User className="w-3.5 h-3.5 text-[#4737FF]" />
                            <span>Nama Lengkap / Nama Usaha *</span>
                          </label>
                          <input
                            id="profile-nama"
                            type="text"
                            {...register('nama')}
                            className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] focus:border-[#4737FF] focus:outline-none transition-colors"
                          />
                          {errors.nama && (
                            <p className="mt-1 text-xs text-[#B91C1C]">
                              {errors.nama.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="profile-email"
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#171725] mb-1.5"
                          >
                            <Mail className="w-3.5 h-3.5 text-[#4737FF]" />
                            <span>Alamat Email *</span>
                          </label>
                          <input
                            id="profile-email"
                            type="email"
                            {...register('email')}
                            className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] focus:border-[#4737FF] focus:outline-none transition-colors"
                          />
                          {errors.email && (
                            <p className="mt-1 text-xs text-[#B91C1C]">
                              {errors.email.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                        <div>
                          <label
                            htmlFor="profile-noTelp"
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#171725] mb-1.5"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#4737FF]" />
                            <span>Nomor Telepon / WhatsApp *</span>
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
                            className={`w-full min-h-[44px] rounded-xl border bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] tabular-nums focus:outline-none transition-colors ${
                              errors.noTelp
                                ? 'border-red-400 focus:border-red-500'
                                : 'border-[#E6E8F0] focus:border-[#4737FF]'
                            }`}
                          />
                          {errors.noTelp && (
                            <p className="mt-1 text-xs text-[#B91C1C]">
                              {errors.noTelp.message}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="profile-passwordBaru"
                            className="flex items-center gap-1.5 text-xs font-semibold text-[#171725] mb-1.5"
                          >
                            <Lock className="w-3.5 h-3.5 text-[#4737FF]" />
                            <span>Password Baru (Opsional)</span>
                          </label>
                          <input
                            id="profile-passwordBaru"
                            type="password"
                            placeholder="Kosongkan jika tidak ingin ganti password"
                            {...register('passwordBaru')}
                            className="w-full min-h-[44px] rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] placeholder:text-[#5F6479] focus:border-[#4737FF] focus:outline-none transition-colors"
                          />
                          {errors.passwordBaru && (
                            <p className="mt-1 text-xs text-[#B91C1C]">
                              {errors.passwordBaru.message}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="profile-alamat"
                          className="flex items-center gap-1.5 text-xs font-semibold text-[#171725] mb-1.5"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#4737FF]" />
                          <span>Alamat Lengkap Pengiriman *</span>
                        </label>
                        <textarea
                          id="profile-alamat"
                          rows={3}
                          {...register('alamat')}
                          className="w-full rounded-xl border border-[#E6E8F0] bg-[#F8FAFF] focus:bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#171725] focus:border-[#4737FF] focus:outline-none transition-colors"
                        />
                        {errors.alamat && (
                          <p className="mt-1 text-xs text-[#B91C1C]">
                            {errors.alamat.message}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-end pt-2">
                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F75C03] hover:bg-[#D94800] disabled:opacity-50 text-white text-sm font-semibold shadow-sm shadow-[#F75C03]/25 active:scale-[0.98] transition-all duration-150 cursor-pointer"
                        >
                          <Save className="w-4 h-4" />
                          <span>
                            {isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </section>

                  {/* Zona Berbahaya: Nonaktifkan Akun */}
                  <section className="rounded-2xl bg-red-50/70 p-5 sm:p-6 border border-[#E5484D]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <ShieldAlert className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                      <div>
                        <h3 className="font-heading text-sm font-bold text-[#171725]">
                          Nonaktifkan Akun Pelanggan
                        </h3>
                        <p className="text-xs text-[#4B5068] mt-0.5 leading-relaxed">
                          Menonaktifkan akun akan mengeluarkan Anda dari sesi
                          saat ini dan menonaktifkan akses masuk Anda.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowDeactivateModal(true)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold transition-colors shrink-0 self-start sm:self-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Nonaktifkan Akun</span>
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
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#101018]/75 backdrop-blur-xs p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl max-w-md w-full border border-[#E6E8F0] shadow-2xl overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-[#E6E8F0] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-heading text-sm font-extrabold text-[#171725] truncate">
                      Foto Profil {profile.nama}
                    </h3>
                    <p className="text-xs text-[#5F6479] truncate">
                      {profile.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPhotoModal(false)}
                    aria-label="Tutup pratinjau foto profil"
                    className="w-11 h-11 sm:w-9 sm:h-9 rounded-xl bg-[#F1F3F8] hover:bg-[#E6E8F0] text-[#171725] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-6 bg-[#F8FAFF] flex flex-col items-center justify-center">
                  <div className="w-full max-w-[288px] aspect-square rounded-2xl overflow-hidden border-4 border-white shadow-md bg-[#E7EFFF] flex items-center justify-center text-[#4737FF]">
                    {photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={photoUrl}
                        alt={profile.nama}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center p-4">
                        <User className="w-16 h-16 opacity-50 mb-2" />
                        <p className="text-sm font-bold text-[#171725]">
                          Belum Ada Foto Profil
                        </p>
                        <p className="text-xs text-[#5F6479] mt-0.5">
                          Klik tombol Ganti Foto di bawah untuk mengunggah foto
                          Anda.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-4 bg-white border-t border-[#E6E8F0] flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPhotoModal(false);
                      fileInputRef.current?.click();
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F75C03] hover:bg-[#D94800] text-white text-xs font-semibold shadow-sm shadow-[#F75C03]/25 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Ganti Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPhotoModal(false)}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F1F3F8] text-[#171725] text-xs font-semibold cursor-pointer"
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
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#101018]/60 backdrop-blur-xs p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl p-6 max-w-md w-full border border-[#E6E8F0] shadow-xl space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-red-50 text-[#B91C1C] flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h3
                      id="deactivate-modal-title"
                      className="font-heading text-base font-extrabold text-[#171725]"
                    >
                      Nonaktifkan Akun Anda?
                    </h3>
                    <p className="text-sm text-[#4B5068] mt-1 leading-relaxed">
                      Akun Anda akan dinonaktifkan dan Anda tidak dapat masuk
                      kembali menggunakan email serta kata sandi ini.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isDeactivating}
                    onClick={() => setShowDeactivateModal(false)}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E6E8F0] bg-white hover:bg-[#F1F3F8] text-[#171725] text-xs font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isDeactivating}
                    onClick={handleDeactivateAccount}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {isDeactivating
                      ? 'Memproses...'
                      : 'Ya, Nonaktifkan Sekarang'}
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