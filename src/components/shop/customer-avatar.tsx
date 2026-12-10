'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { User, X, ZoomIn, ExternalLink, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/axios';
import { BRAND_NAME } from '@/lib/brand';
import { CustomerResponse } from '@/types/api';

export function resolveProfileImageUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (/^data:image\/svg\+xml/i.test(trimmed)) {
    return null;
  }
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const baseUrl = (
    api.defaults.baseURL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8080'
  ).replace(/\/+$/, '');
  return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function getUserInitials(
  name?: string | null,
  email?: string | null
): string {
  const source = (name || email || 'U').trim();
  if (!source) return 'U';
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export interface CustomerAvatarUser {
  idUser?: string;
  nama?: string;
  email?: string;
  tipeAkun?: string;
  fotoProfil?: string | null;
  [key: string]: unknown;
}

interface CustomerAvatarProps {
  user?: CustomerAvatarUser | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  enablePreview?: boolean;
  showProfileLinkInModal?: boolean;
  fetchSelfProfile?: boolean;
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export default function CustomerAvatar({
  user,
  size = 'sm',
  enablePreview = true,
  showProfileLinkInModal = true,
  fetchSelfProfile = true,
}: CustomerAvatarProps) {
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isPreviewOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPreviewOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isPreviewOpen]);

  const isCustomerAccount =
    Boolean(user?.idUser) &&
    user?.tipeAkun !== 'ADMIN' &&
    fetchSelfProfile;

  // Ambil data profil terbaru agar foto profil selalu muncul di Beranda & Sidebar
  const { data: meProfile } = useQuery<CustomerResponse>({
    queryKey: ['customer-me', user?.idUser],
    enabled: isCustomerAccount,
    staleTime: 60000,
    queryFn: async () => {
      const res = await api.get<CustomerResponse>('/api/customers/me');
      return res.data;
    },
  });

  if (!user) return null;

  const rawFoto =
    (user.fotoProfil as string | undefined) ||
    meProfile?.fotoProfil ||
    (user.foto as string | undefined) ||
    null;

  const resolvedUrl = resolveProfileImageUrl(rawFoto);
  const photoUrl =
    resolvedUrl && failedPhotoUrl !== resolvedUrl ? resolvedUrl : null;
  const displayName = meProfile?.nama || user.nama || 'Pelanggan';
  const displayEmail = meProfile?.email || user.email || '';

  const initials = getUserInitials(displayName, displayEmail);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (enablePreview) setIsPreviewOpen(true);
        }}
        aria-label={
          enablePreview
            ? `Lihat foto profil ${displayName}`
            : `Foto profil ${displayName}`
        }
        title={
          enablePreview
            ? `Klik untuk melihat foto profil ${displayName}`
            : displayName
        }
        className={`group relative rounded-full overflow-hidden shrink-0 border border-[var(--ff-header-border)] bg-[var(--ff-pill-indigo-strong)] text-[var(--ff-primary)] font-heading font-semibold flex items-center justify-center transition-[border-color,box-shadow] duration-150 ${
          SIZE_CLASSES[size]
        } ${
          enablePreview
            ? 'cursor-pointer hover:border-[var(--ff-primary)] hover:shadow-xs'
            : 'cursor-default'
        }`}
      >
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt=""
            onError={() => setFailedPhotoUrl(photoUrl)}
            className="w-full h-full object-cover"
          />
        ) : initials ? (
          <span>{initials}</span>
        ) : (
          <User className="w-4 h-4" aria-hidden="true" />
        )}

        {enablePreview && (
          <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        )}
      </button>

      {/* Modal Popup Lihat Foto Profil */}
      {isPreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsPreviewOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--ff-surface)] rounded-[12px] max-w-sm w-full border border-[var(--ff-border)] shadow-sm overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--ff-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-heading text-sm font-bold text-[var(--ff-text-primary)]">
                  Foto profil
                </span>
                {user.tipeAkun && user.tipeAkun !== 'B2C' && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--ff-pill-indigo-bg)] text-[var(--ff-primary)] text-xs font-semibold">
                    {user.tipeAkun}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                aria-label="Tutup pratinjau foto profil"
                className="w-11 h-11 sm:w-9 sm:h-9 rounded-[10px] bg-[var(--ff-bg)] hover:bg-[var(--ff-border)] text-[var(--ff-text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 bg-[var(--ff-bg)] flex flex-col items-center text-center">
              <div className="w-full max-w-[240px] aspect-square rounded-[12px] overflow-hidden border border-[var(--ff-border)] bg-[var(--ff-pill-indigo-strong)] flex items-center justify-center text-[var(--ff-primary)]">
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoUrl}
                    alt=""
                    onError={() => setFailedPhotoUrl(photoUrl)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-4 text-center">
                    <span className="font-heading text-5xl font-bold mb-2">
                      {initials || 'U'}
                    </span>
                    <span className="text-xs font-medium text-[var(--ff-text-tertiary)]">
                      Belum ada foto profil
                    </span>
                  </div>
                )}
              </div>

              <h3 className="font-heading text-base font-bold text-[var(--ff-text-primary)] mt-4">
                {displayName}
              </h3>
              {displayEmail && (
                <p className="text-xs text-[var(--ff-text-tertiary)] mt-0.5">
                  {displayEmail}
                </p>
              )}

              <div className="mt-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#0F5132] text-xs font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Akun terverifikasi {BRAND_NAME}</span>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[var(--ff-surface)] border-t border-[var(--ff-border)] flex items-center justify-end gap-2">
              {showProfileLinkInModal && (
                <Link
                  href="/profile"
                  onClick={() => setIsPreviewOpen(false)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[var(--ff-primary)] hover:bg-[var(--ff-primary-hover)] text-white text-xs font-semibold transition-colors"
                >
                  <span>Kelola foto</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="min-h-[40px] px-3.5 py-2 rounded-[10px] bg-[var(--ff-bg)] hover:bg-[var(--ff-border)] text-[var(--ff-text-primary)] text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}