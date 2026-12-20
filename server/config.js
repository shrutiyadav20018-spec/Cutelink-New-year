// Loads configuration from environment variables (and an optional .env file).
// No third-party dependencies.
const fs = require('fs');
const path = require('path');

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m) continue;
    let [, key, val] = m;
    if (/^["'].*["']$/.test(val)) val = val.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadDotEnv(path.join(__dirname, '..', '.env'));

const env = process.env;

const config = {
  port: parseInt(env.PORT || '3000', 10),
  publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),
  nodeEnv: env.NODE_ENV || 'development',

  // Pricing (amount in the smallest currency unit, e.g. paise)
  pricePaise: parseInt(env.CARD_PRICE_PAISE || '4900', 10),
  currency: env.CARD_CURRENCY || 'INR',
  brandName: env.BRAND_NAME || 'CuteLink',

  // Supabase (server-side only; the service role key must never reach the browser)
  supabaseUrl: (env.SUPABASE_URL || '').replace(/\/$/, ''),
  supabaseServiceKey: env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabaseBucket: env.SUPABASE_BUCKET || 'card-photos',

  // Local fallback storage (used only when Supabase is not configured)
  localDataDir: env.LOCAL_DATA_DIR || path.join(__dirname, '..', 'data'),

  // Limits
  maxPhotosPerCard: parseInt(env.MAX_PHOTOS_PER_CARD || '24', 10),
  maxPhotoBytes: parseInt(env.MAX_PHOTO_BYTES || String(2.5 * 1024 * 1024), 10),

  // Manual UPI QR payments (customer pays by QR, enters UTR, admin approves)
  upiId: env.UPI_ID || '',
  upiPayeeName: env.UPI_PAYEE_NAME || '',
  upiQrPath: env.UPI_QR_PATH || '/img/upi-qr.jpg',
  adminPassword: env.ADMIN_PASSWORD || '',
};

config.useSupabase = Boolean(config.supabaseUrl && config.supabaseServiceKey);
// QR payments need an admin password, otherwise nobody could approve them.
config.manualUpiEnabled = env.MANUAL_UPI_ENABLED !== 'false' && config.adminPassword.length >= 8;

module.exports = config;
