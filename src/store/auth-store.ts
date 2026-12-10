import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { clearCheckoutDraft } from '@/store/checkout-store';
import { AuthResponse } from '@/types/api';

interface AuthState {
  user: AuthResponse | null;
  login: (userData: AuthResponse) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      login: (userData) => {
        const previousUserId = get().user?.idUser ?? null;
        if (previousUserId !== userData.idUser) {
          clearCheckoutDraft({ resetSession: true });
        }
        if (typeof window !== 'undefined') {
          localStorage.setItem('token', userData.token);
        }
        set({ user: userData });
      },
      logout: () => {
        clearCheckoutDraft({ resetSession: true });
        if (typeof window !== 'undefined') {
          localStorage.removeItem('token');
        }
        set({ user: null });
      },
    }),
    {
      name: 'lezzat-auth-storage',
    }
  )
);