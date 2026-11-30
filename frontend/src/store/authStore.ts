/**
 * Auth state store using Zustand.
 */

import { create } from 'zustand';
import { api } from '../lib/api';

interface AuthState {
  userId: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, phone?: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  userId: null,
  isAuthenticated: !!sessionStorage.getItem('accessToken'),
  loading: false,

  login: async (email, password) => {
    set({ loading: true });
    try {
      const { data } = await api.post('/auth/login', { email, password });
      sessionStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      set({ isAuthenticated: true, loading: false });
    } catch {
      set({ loading: false });
      throw new Error('Login failed');
    }
  },

  register: async (email, password, phone) => {
    set({ loading: true });
    try {
      await api.post('/auth/register', { email, password, phone });
      set({ loading: false });
    } catch {
      set({ loading: false });
      throw new Error('Registration failed');
    }
  },

  logout: async () => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (refreshToken) {
      await api.post('/auth/logout', { refreshToken }).catch(() => {});
    }
    sessionStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    set({ isAuthenticated: false, userId: null });
  },
}));
