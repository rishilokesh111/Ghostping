/**
 * GhostPing E2EE Crypto Utilities
 * Uses browser-native Web Crypto API (SubtleCrypto) — no external libraries.
 *
 * Protocol:
 *   Key Exchange : ECDH with P-256 curve
 *   Encryption   : AES-GCM 256-bit with a random 12-byte IV per message
 *   Key Storage  : Private key → localStorage (device-local, never sent to server)
 *                  Public key  → MongoDB via API (only public key is shared)
 */

const ECDH_PARAMS = { name: 'ECDH', namedCurve: 'P-256' };
const AES_PARAMS  = { name: 'AES-GCM', length: 256 };

// ─── Key Generation ───────────────────────────────────────────────────────────

/**
 * Generate a new ECDH key pair for this identity.
 * @returns {Promise<CryptoKeyPair>}
 */
export async function generateKeyPair() {
  return window.crypto.subtle.generateKey(ECDH_PARAMS, true, ['deriveKey']);
}

// ─── Key Export / Import ──────────────────────────────────────────────────────

/** Export a public key as a JSON string (safe to send to server). */
export async function exportPublicKey(key) {
  const jwk = await window.crypto.subtle.exportKey('jwk', key);
  return JSON.stringify(jwk);
}

/** Export a private key as a JSON string (stored locally, NEVER sent anywhere). */
export async function exportPrivateKey(key) {
  const jwk = await window.crypto.subtle.exportKey('jwk', key);
  return JSON.stringify(jwk);
}

/** Import a public key from a JSON string. */
export async function importPublicKey(jwkString) {
  const jwk = typeof jwkString === 'string' ? JSON.parse(jwkString) : jwkString;
  return window.crypto.subtle.importKey('jwk', jwk, ECDH_PARAMS, true, []);
}

/** Import a private key from a JSON string. */
export async function importPrivateKey(jwkString) {
  const jwk = typeof jwkString === 'string' ? JSON.parse(jwkString) : jwkString;
  return window.crypto.subtle.importKey('jwk', jwk, ECDH_PARAMS, true, ['deriveKey']);
}

// ─── Key Agreement ────────────────────────────────────────────────────────────

/**
 * Derive a shared AES-GCM key from my private key and their public key.
 * Both sides (sender & recipient) independently derive the SAME key
 * without ever exchanging it — the magic of ECDH.
 */
export async function deriveSharedKey(myPrivateKey, theirPublicKey) {
  return window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: theirPublicKey },
    myPrivateKey,
    AES_PARAMS,
    false,         // not extractable — stays in memory only
    ['encrypt', 'decrypt']
  );
}

// ─── Encrypt / Decrypt ────────────────────────────────────────────────────────

/**
 * Encrypt plaintext with the shared AES-GCM key.
 * Generates a fresh random 12-byte IV for every message.
 * @returns {{ encryptedText: string, iv: string }} — both base64-encoded
 */
export async function encryptMessage(plaintext, sharedKey) {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    sharedKey,
    encoded
  );
  return {
    encryptedText: bufToBase64(cipherBuffer),
    iv: bufToBase64(iv)
  };
}

/**
 * Decrypt a ciphertext with the shared AES-GCM key.
 * @returns {Promise<string>} — the decrypted plaintext
 */
export async function decryptMessage(encryptedTextB64, ivB64, sharedKey) {
  const cipherBuffer = base64ToBuf(encryptedTextB64);
  const iv = base64ToBuf(ivB64);
  const decryptedBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    sharedKey,
    cipherBuffer
  );
  return new TextDecoder().decode(decryptedBuffer);
}

// ─── Private Key Persistence ──────────────────────────────────────────────────

const PRIVKEY_PREFIX = 'ghostping_privkey_';

/**
 * Save private key to localStorage under this user's PIN.
 * localStorage survives browser refresh AND tab close.
 * The key is stored as a JWK JSON string.
 */
export async function storePrivateKey(pin, privateKey) {
  const jwkString = await exportPrivateKey(privateKey);
  try {
    localStorage.setItem(`${PRIVKEY_PREFIX}${pin}`, jwkString);
  } catch (e) {
    // Quota exceeded or private browsing restriction — fall back to session only
    console.warn('[GhostPing E2EE] Could not persist private key to localStorage:', e);
    sessionStorage.setItem(`${PRIVKEY_PREFIX}${pin}`, jwkString);
  }
}

/**
 * Load the private key from localStorage (or sessionStorage fallback).
 * Returns null if no key is found (new device).
 */
export async function loadPrivateKey(pin) {
  const jwkString =
    localStorage.getItem(`${PRIVKEY_PREFIX}${pin}`) ||
    sessionStorage.getItem(`${PRIVKEY_PREFIX}${pin}`);
  if (!jwkString) return null;
  try {
    return await importPrivateKey(jwkString);
  } catch (e) {
    console.error('[GhostPing E2EE] Failed to import stored private key:', e);
    return null;
  }
}

/** Remove stored private key (called on account deletion). */
export function removePrivateKey(pin) {
  localStorage.removeItem(`${PRIVKEY_PREFIX}${pin}`);
  sessionStorage.removeItem(`${PRIVKEY_PREFIX}${pin}`);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function bufToBase64(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

function base64ToBuf(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// ─── Group Key Functions ──────────────────────────────────────────────────────

/**
 * Generate a random AES-GCM 256-bit group symmetric key.
 * All group members share this key (each copy wrapped with their own ECDH key).
 */
export async function generateGroupKey() {
  return window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,   // must be extractable so we can wrap it for other members
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt the group key for YOURSELF using an ephemeral ECDH key pair.
 * ECDH requires two different keys — we use a fresh ephemeral pair so
 * you can later decrypt it with ECDH(your_private, ephemeral_public).
 *
 * Returns an envelope: { encryptedKey, iv, ephemeralPublicKey }
 */
export async function encryptGroupKeyForSelf(groupKey, myPublicKey) {
  const ephemeral  = await generateKeyPair();  // fresh throw-away ECDH pair
  const ephPubStr  = await exportPublicKey(ephemeral.publicKey);
  const wrapKey    = await deriveSharedKey(ephemeral.privateKey, myPublicKey);
  const rawBytes   = await window.crypto.subtle.exportKey('raw', groupKey);
  const iv         = window.crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf  = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, rawBytes);
  return {
    encryptedKey:        bufToBase64(cipherBuf),
    iv:                  bufToBase64(iv),
    ephemeralPublicKey:  ephPubStr,   // recipient needs this to derive the same wrap key
    encryptorPin:        null
  };
}

/**
 * Decrypt a group key envelope that was self-encrypted.
 * Uses ECDH(my_private, ephemeral_public) to unwrap.
 */
export async function decryptGroupKeyForSelf(envelope, myPrivateKey) {
  const ephPubKey  = await importPublicKey(envelope.ephemeralPublicKey);
  const wrapKey    = await deriveSharedKey(myPrivateKey, ephPubKey);
  const encrypted  = base64ToBuf(envelope.encryptedKey);
  const iv         = base64ToBuf(envelope.iv);
  const rawBytes   = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrapKey, encrypted);
  return window.crypto.subtle.importKey('raw', rawBytes, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

/**
 * Encrypt the group key for another member using ECDH(encryptor_private, recipient_public).
 * The recipient later decrypts with ECDH(recipient_private, encryptor_public).
 *
 * Returns an envelope: { encryptedKey, iv, encryptorPin }
 */
export async function encryptGroupKeyFor(groupKey, encryptorPrivateKey, recipientPublicKey, encryptorPin) {
  const wrapKey   = await deriveSharedKey(encryptorPrivateKey, recipientPublicKey);
  const rawBytes  = await window.crypto.subtle.exportKey('raw', groupKey);
  const iv        = window.crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, rawBytes);
  return {
    encryptedKey: bufToBase64(cipherBuf),
    iv:           bufToBase64(iv),
    encryptorPin  // recipient fetches this person's public key to unwrap
  };
}

/**
 * Decrypt a group key envelope that was encrypted by another member.
 * Uses ECDH(my_private, encryptor_public) to unwrap.
 */
export async function decryptGroupKeyFrom(envelope, myPrivateKey, encryptorPublicKey) {
  const wrapKey   = await deriveSharedKey(myPrivateKey, encryptorPublicKey);
  const encrypted = base64ToBuf(envelope.encryptedKey);
  const iv        = base64ToBuf(envelope.iv);
  const rawBytes  = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrapKey, encrypted);
  return window.crypto.subtle.importKey('raw', rawBytes, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

/**
 * Encrypt a plaintext message using the group's shared AES-GCM key.
 * Uses a fresh random IV for every message.
 */
export async function encryptWithGroupKey(plaintext, groupKey) {
  const iv         = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded    = new TextEncoder().encode(plaintext);
  const cipherBuf  = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, groupKey, encoded);
  return { encryptedText: bufToBase64(cipherBuf), iv: bufToBase64(iv) };
}

/**
 * Decrypt a group message ciphertext using the group's shared AES-GCM key.
 */
export async function decryptWithGroupKey(encryptedText, ivB64, groupKey) {
  const cipherBuf = base64ToBuf(encryptedText);
  const iv        = base64ToBuf(ivB64);
  const decrypted = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, groupKey, cipherBuf);
  return new TextDecoder().decode(decrypted);
}
