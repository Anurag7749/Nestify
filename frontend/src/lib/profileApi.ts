/**
 * Profile API client helpers.
 */

import { api } from './api';

export const profileApi = {
  getMe: () => api.get('/profile/me'),

  updateProfile: (data: {
    displayName?: string;
    bio?: string;
    occupationType?: string;
    visibility?: string;
  }) => api.put('/profile/me', data),

  updateVisibility: (visibility: string) => api.put('/profile/me/visibility', { visibility }),

  updateLifestyle: (data: Record<string, unknown>) =>
    api.put('/profile/preferences/lifestyle', data),

  createSchedule: (data: {
    category: string;
    startMin: number;
    endMin: number;
    dayPattern: string[];
    timezone: string;
    approximate?: boolean;
  }) => api.post('/profile/schedules', data),

  deleteSchedule: (id: string) => api.delete(`/profile/schedules/${id}`),

  updateBudget: (data: {
    minBudget: number;
    maxBudget: number;
    currency?: string;
    period?: string;
  }) => api.put('/profile/preferences/budget', data),

  updateLocation: (locations: Array<{ cityId: string; areaId: string; preferenceLevel?: number }>) =>
    api.put('/profile/preferences/location', { locations }),

  deleteAccount: () => api.delete('/profile/me'),
};
