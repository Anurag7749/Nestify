/**
 * Jest global setup — load test environment variables.
 */

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:password@localhost:5432/roommate_test?schema=public';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-xxxxxxxxxxxxxxxx';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-xxxxxxxxxxxxxxx';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.PORT = '3002';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.BCRYPT_ROUNDS = '4'; // faster for tests
process.env.SCORE_VERSION = '1.0.0';
process.env.CONNECTION_REQUEST_TTL_MINUTES = '10080';
process.env.EMAIL_FROM = 'test@roommate.local';
