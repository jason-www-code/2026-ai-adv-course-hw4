const { assertSafeProductionConfig } = require('../src/utils/productionConfig');

const SAFE_ENV = {
  NODE_ENV: 'production',
  JWT_SECRET: 'a-long-random-secret',
  ADMIN_PASSWORD: 'a-strong-password',
};

describe('assertSafeProductionConfig', () => {
  it('accepts custom secrets in production', () => {
    expect(() => assertSafeProductionConfig(SAFE_ENV)).not.toThrow();
  });

  it.each([
    ['未設定 JWT_SECRET', { JWT_SECRET: undefined }, 'JWT_SECRET'],
    ['JWT_SECRET 為範本值', { JWT_SECRET: 'your-jwt-secret-key-here' }, 'JWT_SECRET'],
    ['未設定 ADMIN_PASSWORD', { ADMIN_PASSWORD: undefined }, 'ADMIN_PASSWORD'],
    ['ADMIN_PASSWORD 為預設值', { ADMIN_PASSWORD: '12345678' }, 'ADMIN_PASSWORD'],
  ])('rejects production when %s', (_label, overrides, name) => {
    expect(() => assertSafeProductionConfig({ ...SAFE_ENV, ...overrides })).toThrow(name);
  });

  it('allows the defaults outside production', () => {
    expect(() => assertSafeProductionConfig({ NODE_ENV: 'development' })).not.toThrow();
  });
});
