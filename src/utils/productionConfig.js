const DEFAULT_ADMIN_PASSWORD = '12345678';
const PLACEHOLDER_JWT_SECRET = 'your-jwt-secret-key-here';

/**
 * Refuse to run production with secrets that are published in this repository.
 * Must be called before the database seeds the admin account.
 */
function assertSafeProductionConfig(env = process.env) {
  if (env.NODE_ENV !== 'production') return;

  if (!env.JWT_SECRET || env.JWT_SECRET === PLACEHOLDER_JWT_SECRET) {
    throw new Error('正式環境必須設定 JWT_SECRET，且不可使用 .env.example 的範本值');
  }
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD === DEFAULT_ADMIN_PASSWORD) {
    throw new Error('正式環境必須設定 ADMIN_PASSWORD，且不可使用預設密碼');
  }
}

module.exports = {
  DEFAULT_ADMIN_PASSWORD,
  assertSafeProductionConfig
};
