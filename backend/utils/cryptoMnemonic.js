const crypto = require('crypto');

// Default fallback key (32 bytes, 64 hex characters)
const DEFAULT_KEY = '6b78d2fb6435c24b9a8cf6a928e1c69e2c69e2f9d8f8a8b8c8d8e8f808182838';
const ENCRYPTION_KEY = process.env.MNEMONIC_ENCRYPTION_KEY || DEFAULT_KEY;
const ALGORITHM = 'aes-256-cbc';

/**
 * Generate SHA-256 hash of a string (deterministic lookup)
 */
function sha256(text) {
  if (!text) return '';
  return crypto.createHash('sha256').update(text.trim().toLowerCase().replace(/\s+/g, ' ')).digest('hex');
}

/**
 * Encrypt plain text using AES-256-CBC
 */
function encrypt(text) {
  if (!text) return '';
  const keyBuffer = Buffer.from(ENCRYPTION_KEY, 'hex');
  if (keyBuffer.length !== 32) {
    throw new Error('MNEMONIC_ENCRYPTION_KEY must be exactly 32 bytes (64 hex characters)');
  }
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, keyBuffer, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt text using AES-256-CBC.
 * If text is not encrypted (e.g. legacy entry or missing key), returns text as is.
 */
function decrypt(text) {
  if (!text) return '';
  // Legacy check: if no colon, treat as plain text legacy entry
  if (!text.includes(':')) {
    return text;
  }
  try {
    const parts = text.split(':');
    if (parts.length !== 2) return text;
    const iv = Buffer.from(parts[0], 'hex');
    const encryptedText = Buffer.from(parts[1], 'hex');
    if (iv.length !== 16) return text;

    const keyBuffer = Buffer.from(ENCRYPTION_KEY, 'hex');
    if (keyBuffer.length !== 32) {
      throw new Error('MNEMONIC_ENCRYPTION_KEY must be exactly 32 bytes (64 hex characters)');
    }

    const decipher = crypto.createDecipheriv(ALGORITHM, keyBuffer, iv);
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (e) {
    // Decryption failed, return original text as legacy fallback
    return text;
  }
}

module.exports = {
  sha256,
  encrypt,
  decrypt
};
