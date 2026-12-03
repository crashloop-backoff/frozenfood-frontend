import axios from 'axios';
import { performCleanLogout } from '@/lib/session';

// Single-flight guard mencegah redirect berlapis saat beberapa request paralel menerima 401
let isHandlingUnauthorized = false;

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (typeof window !== 'undefined') {
      const status = error.response?.status;
      const token = localStorage.getItem('token');
      const currentPath = window.location.pathname;
      const isAuthPage =
        currentPath === '/login' || currentPath === '/register';
      const requestUrl = String(error.config?.url ?? '');
      const isAuthEndpoint =
        requestUrl.startsWith('/api/auth/') ||
        requestUrl === '/api/auth' ||
        requestUrl.includes('/api/auth/');

      // Kegagalan 401 dari /api/auth/* (mis. salah password) tidak boleh mengalihkan ke /login
      const skipRedirect = isAuthPage || (status === 401 && isAuthEndpoint);

      // Arahkan ke /login jika 401 (sesi berakhir / token tidak valid), atau 403 saat belum ada token
      if ((status === 401 || (status === 403 && !token)) && !skipRedirect) {
        if (!isHandlingUnauthorized) {
          isHandlingUnauthorized = true;
          performCleanLogout();
          window.location.replace(`${window.location.origin}/login`);
          window.setTimeout(() => {
            isHandlingUnauthorized = false;
          }, 3000);
        }
      }
    }
    return Promise.reject(error);
  }
);