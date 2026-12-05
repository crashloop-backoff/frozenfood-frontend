'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  GoogleOAuthProvider,
  GoogleLogin,
  CredentialResponse,
} from '@react-oauth/google';
import { Loader2, AlertCircle } from 'lucide-react';
import { api } from '@/lib/axios';
import { useAuthStore } from '@/store/auth-store';
import { AuthResponse } from '@/types/api';
import { getErrorMessage } from '@/lib/utils';

interface GoogleLoginButtonProps {
  onErrorMessage?: (msg: string) => void;
}

export default function GoogleLoginButton({
  onErrorMessage,
}: GoogleLoginButtonProps) {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [buttonWidth, setButtonWidth] = useState<number>(300);
  const containerRef = useRef<HTMLDivElement>(null);

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const measured = Math.floor(el.getBoundingClientRect().width);
      if (measured > 0) {
        const clamped = Math.max(220, Math.min(360, measured));
        setButtonWidth((prev) => (prev === clamped ? prev : clamped));
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  const reportError = (msg: string) => {
    setLocalError(msg);
    if (onErrorMessage) {
      onErrorMessage(msg);
    }
  };

  const handleGoogleSuccess = async (
    credentialResponse: CredentialResponse
  ) => {
    const idToken = credentialResponse.credential;
    if (!idToken) {
      reportError('Gagal memverifikasi akun Google. Silakan coba lagi.');
      return;
    }

    setLocalError(null);
    setIsLoading(true);

    try {
      const response = await api.post<AuthResponse>('/api/auth/google', {
        idToken,
      });

      const authData = response.data;
      login(authData);

      if (authData.tipeAkun === 'ADMIN') {
        router.push('/admin/dashboard');
      } else {
        router.push('/');
      }
    } catch (error) {
      const msg = getErrorMessage(
        error,
        'Gagal masuk dengan akun Google. Silakan coba lagi.'
      );
      reportError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (!clientId) {
    return (
      <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3 text-xs text-[#9A3412] text-center">
        Layanan masuk dengan Google sedang tidak tersedia saat ini.
      </div>
    );
  }

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <div className="w-full space-y-2.5">
        <div
          ref={containerRef}
          className="flex flex-col items-center justify-center w-full overflow-hidden"
        >
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() =>
              reportError('Gagal membuka jendela autentikasi Google.')
            }
            shape="pill"
            size="large"
            text="continue_with"
            width={String(buttonWidth)}
          />
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 text-xs text-[#4B5068] pt-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4737FF]" />
            <span>Memverifikasi akun Google...</span>
          </div>
        )}

        {localError && !onErrorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-[#B91C1C]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localError}</span>
          </div>
        )}
      </div>
    </GoogleOAuthProvider>
  );
}