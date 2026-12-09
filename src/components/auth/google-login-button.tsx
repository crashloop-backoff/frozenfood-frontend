'use client';

import React, { useState } from 'react';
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
  mode?: 'login' | 'register';
  onErrorMessage?: (msg: string) => void;
}

function GoogleMarkIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M17.64 9.2045C17.64 8.5663 17.5827 7.9527 17.4764 7.3636H9V10.845H13.8436C13.635 11.97 13.0009 12.9231 12.0477 13.5613V15.8195H14.9564C16.6582 14.2527 17.64 11.9454 17.64 9.2045Z"
        fill="#4285F4"
      />
      <path
        d="M9 18C11.43 18 13.4673 17.1941 14.9564 15.8195L12.0477 13.5613C11.2418 14.1013 10.2109 14.4204 9 14.4204C6.6559 14.4204 4.6718 12.8372 3.9641 10.71H0.9573V13.0418C2.4382 15.9831 5.4818 18 9 18Z"
        fill="#34A853"
      />
      <path
        d="M3.9641 10.71C3.7841 10.17 3.6818 9.5931 3.6818 9C3.6818 8.4068 3.7841 7.83 3.9641 7.29V4.9582H0.9573C0.3477 6.1731 0 7.5477 0 9C0 10.4522 0.3477 11.8268 0.9573 13.0418L3.9641 10.71Z"
        fill="#FBBC05"
      />
      <path
        d="M9 3.5795C10.3214 3.5795 11.5077 4.0336 12.4405 4.9254L15.0218 2.3441C13.4632 0.8918 11.4259 0 9 0C5.4818 0 2.4382 2.0168 0.9573 4.9582L3.9641 7.29C4.6718 5.1627 6.6559 3.5795 9 3.5795Z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function GoogleLoginButton({
  mode = 'login',
  onErrorMessage,
}: GoogleLoginButtonProps) {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [isLoading, setIsLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
  const buttonLabel =
    mode === 'register' ? 'Daftar dengan Google' : 'Lanjutkan dengan Google';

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
      <div className="rounded-[12px] border border-[var(--ff-border)] bg-[var(--ff-bg)] p-3 text-xs text-[var(--ff-text-secondary)] text-center">
        Layanan masuk dengan Google sedang tidak tersedia saat ini.
      </div>
    );
  }

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <div className="w-full space-y-2">
        <div
          aria-busy={isLoading}
          className={`relative w-full h-12 rounded-[12px] border border-[var(--ff-border)] bg-[var(--ff-surface)] text-[var(--ff-text-primary)] overflow-hidden transition-[background-color,border-color,transform] duration-150 focus-within:ring-2 focus-within:ring-[var(--ff-primary)] focus-within:ring-offset-2 ${
            isLoading
              ? 'opacity-70 cursor-wait'
              : 'hover:bg-[var(--ff-bg)] hover:border-[var(--ff-primary-border)] active:scale-[0.98]'
          }`}
        >
          {/* Tampilan visual tombol yang konsisten dengan sistem desain beranda */}
          <div
            aria-hidden="true"
            className="pointer-events-none w-full h-full flex items-center justify-center gap-3 px-4 text-sm font-semibold"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[var(--ff-primary)] shrink-0" />
                <span>Memverifikasi akun Google...</span>
              </>
            ) : (
              <>
                <GoogleMarkIcon />
                <span>{buttonLabel}</span>
              </>
            )}
          </div>

          {/* Iframe resmi Google Identity Services (alur idToken asli tidak diubah) */}
          {!isLoading && (
            <div
              aria-label={buttonLabel}
              className="absolute inset-0 flex items-center justify-center opacity-[0.001] scale-x-[1.2] scale-y-[1.25] overflow-hidden"
            >
              <GoogleLogin
                onSuccess={handleGoogleSuccess}
                onError={() =>
                  reportError('Gagal membuka jendela autentikasi Google.')
                }
                shape="rectangular"
                size="large"
                text={mode === 'register' ? 'signup_with' : 'continue_with'}
                width="400"
              />
            </div>
          )}
        </div>

        {localError && !onErrorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-2 rounded-[12px] border border-[var(--ff-danger)]/35 bg-[#FEF2F2] p-3 text-xs text-[var(--ff-danger-text)]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{localError}</span>
          </div>
        )}
      </div>
    </GoogleOAuthProvider>
  );
}
