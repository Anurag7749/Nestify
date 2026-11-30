/**
 * Connections & Conversations API client.
 */

import { api } from './api';

export const connectionsApi = {
  list: (status?: string) =>
    api.get(`/connections${status ? `?status=${status}` : ''}`),

  send: (recipientId: string, message?: string) =>
    api.post('/connections', { recipientId, message }),

  accept: (id: string) => api.post(`/connections/${id}/accept`),

  decline: (id: string) => api.post(`/connections/${id}/decline`),

  revoke: (id: string) => api.post(`/connections/${id}/revoke`),

  updateContactConsent: (id: string, fieldType: 'EMAIL' | 'PHONE', status: 'GRANTED' | 'REVOKED') =>
    api.put(`/connections/${id}/contact-consent`, { fieldType, status }),

  getContactDetails: (id: string) => api.get(`/connections/${id}/contact-details`),
};

export const conversationsApi = {
  list: () => api.get('/conversations'),

  getMessages: (id: string, page = 1) =>
    api.get(`/conversations/${id}/messages?page=${page}&pageSize=50`),

  sendMessage: (id: string, body: string) =>
    api.post(`/conversations/${id}/messages`, { body }),
};
