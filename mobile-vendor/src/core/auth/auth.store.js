// @native
import { localStorage } from '@/dom/browser';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      token: null,
      role: null,

      setAuth: (user, token, role) => set({ user, token, role, isAuthenticated: true }),
      clearAuth: () => set({ user: null, token: null, role: null, isAuthenticated: false }),
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => localStorage),
      // The token itself stays in secure storage (see dom/storage.js).
      partialize: ({ user, role, isAuthenticated }) => ({ user, role, isAuthenticated }),
    }
  )
);
