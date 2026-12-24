#!/usr/bin/env node
/**
 * scripts/backup_verify_local.mjs — Real local AES-256-GCM + HKDF-SHA256 + AAD
 * backup round-trip and tamper-detection verifier against Edge `encryptAes256Gcm`.
 * Never connects to Production or prints real secret values.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptAes256Gcm } from '../supabase/functions/admin-secure-ops/handler.ts';

const AAD = new TextEncoder().encode('anthariksha-backup-v2');
const hexToBytes = (h) => new Uint8Array(h.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
const b64ToBytes = (b64) => new Uint8Array(Buffer.from(b64, 'base64'));

async function sha256Hex(bytes) {
  const d = await crypto.webcrypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function decryptV2(enc, rawSecret) {
  const baseKey = await crypto.webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(rawSecret),
    { name: 'HKDF' },
    false,
    ['deriveKey']
  );
  const key = await crypto.webcrypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: hexToBytes(enc.saltHex), info: AAD },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  return new Uint8Array(
    await crypto.webcrypto.subtle.decrypt(
      { name: 'AES-GCM', iv: hexToBytes(enc.ivHex), additionalData: AAD },
      key,
      b64ToBytes(enc.ciphertextBase64)
    )
  );
}

const secret = 'synthetic-local-test-backup-secret-not-real';
const manifest = {
  exportedAt: new Date().toISOString(),
  scope: 'anthariksha_tables_only',
  restorable_verified: false,
  rowCounts: { treks: 2, bookings: 3 },
  data: {
    treks: [{ id: 'kudremukh', name: 'Kudremukh' }, { id: 'gokarna', name: 'Gokarna' }],
    bookings: [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }],
  },
};
const plaintext = new TextEncoder().encode(JSON.stringify(manifest));
const expectedSha = await sha256Hex(plaintext);

const enc = await encryptAes256Gcm(plaintext, secret);
assert.equal(enc.version, 2);
assert.equal(enc.kdf, 'HKDF-SHA256');
assert.equal(enc.saltHex.length, 32); // 16 random bytes
assert.equal(enc.ivHex.length, 24); // 12 random bytes

// 1. Round-trip decrypt matches exact plaintext & SHA-256
const decrypted = await decryptV2(enc, secret);
assert.equal(await sha256Hex(decrypted), expectedSha);
assert.deepEqual(JSON.parse(new TextDecoder().decode(decrypted)), manifest);
console.log('PASS  1. HKDF-SHA256 + AES-256-GCM v2 round-trip decrypt & SHA-256 match');

// 2. Random salt/IV guarantee distinct ciphertexts per export
const enc2 = await encryptAes256Gcm(plaintext, secret);
assert.notEqual(enc.saltHex, enc2.saltHex);
assert.notEqual(enc.ivHex, enc2.ivHex);
assert.notEqual(enc.ciphertextBase64, enc2.ciphertextBase64);
console.log('PASS  2. Fresh random salt & IV produce unique ciphertext each run');

// 3. Wrong secret rejected
await assert.rejects(() => decryptV2(enc, 'wrong-secret-value'));
console.log('PASS  3. Wrong decryption key rejected by AES-GCM tag');

// 4. Tampered ciphertext rejected
const ctBytes = b64ToBytes(enc.ciphertextBase64);
ctBytes[0] ^= 0xff;
await assert.rejects(() => decryptV2({ ...enc, ciphertextBase64: Buffer.from(ctBytes).toString('base64') }, secret));
console.log('PASS  4. Tampered ciphertext rejected by AES-GCM auth tag');

// 5. Tampered salt rejected
await assert.rejects(() => decryptV2({ ...enc, saltHex: '00'.repeat(16) }, secret));
console.log('PASS  5. Tampered HKDF salt rejected');

console.log('\nBACKUP ENCRYPTION VERIFIER: 5 passed, 0 failed');
