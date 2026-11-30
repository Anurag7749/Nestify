/**
 * Foundation smoke test — verifies config loads and app creates without crashing.
 */

import { createApp } from '../app';

describe('App bootstrap', () => {
  it('creates an express application without throwing', () => {
    expect(() => createApp()).not.toThrow();
  });

  it('has /api/v1/health endpoint defined', async () => {
    const app = createApp();
    const request = await import('supertest');
    // We don't need a live DB for this — just check route exists (503 is acceptable)
    const res = await request.default(app).get('/api/v1/health');
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty('checks');
  });
});
