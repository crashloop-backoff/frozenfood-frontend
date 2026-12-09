'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { api } from '@/lib/axios';
import { useAuthStore } from '@/store/auth-store';
import { CustomerResponse } from '@/types/api';

interface IncompleteProfileBannerProps {
  onStatusChange?: (
    isIncomplete: boolean,
    profile?: CustomerResponse | null
  ) => void;
}

export default function IncompleteProfileBanner({
  onStatusChange,
}: IncompleteProfileBannerProps) {
  const user = useAuthStore((state) => state.user);
  const token = user?.token || null;

  const { data: profile } = useQuery<CustomerResponse | null>({
    queryKey: ['customer-me-profile-check', token],
    queryFn: async () => {
      try {
        const res = await api.get<CustomerResponse>('/api/customers/me');
        return res.data;
      } catch {
        return null;
      }
    },
    enabled: Boolean(token) && user?.tipeAkun !== 'ADMIN',
    staleTime: 15 * 1000,
  });

  const alamat = (profile?.alamat || '').trim();
  const noTelp = (profile?.noTelp || '').trim();

  const isIncomplete =
    Boolean(profile) &&
    (alamat === '-' || alamat === '' || noTelp === '-' || noTelp === '');

  React.useEffect(() => {
    if (onStatusChange) {
      onStatusChange(isIncomplete, profile);
    }
  }, [isIncomplete, profile, onStatusChange]);

  if (!isIncomplete) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--ff-border)] bg-[var(--ff-surface)] px-4 py-3.5 text-sm text-[var(--ff-text-primary)]"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="w-4 h-4 text-[var(--ff-deal-text)] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold text-[var(--ff-text-primary)]">
            Lengkapi alamat dan nomor telepon Anda
          </p>
          <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5 leading-relaxed">
            Alamat pengiriman dan nomor telepon belum diisi. Lengkapi profil
            agar pengiriman pesanan berjalan lancar.
          </p>
        </div>
      </div>

      <Link
        href="/profile"
        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--ff-cta)] hover:bg-[var(--ff-cta-hover)] text-white font-semibold px-4 py-2 text-xs active:scale-[0.98] transition-[background-color,transform] duration-150 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ff-cta)]"
      >
        <span>Lengkapi profil</span>
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}