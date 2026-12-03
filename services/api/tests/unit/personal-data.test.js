import { describe, expect, it } from 'vitest';
import { encryptPersonalIdNumber, isValidSouthAfricanId } from '../../src/modules/users/personal-data.js';

const KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

describe('South African personal data', () => {
  it('validates ID dates and the checksum', () => {
    expect(isValidSouthAfricanId('8001015009087')).toBe(true);
    expect(isValidSouthAfricanId('8001325009087')).toBe(false);
    expect(isValidSouthAfricanId('8001015009088')).toBe(false);
    expect(isValidSouthAfricanId('not-an-id')).toBe(false);
  });

  it('encrypts identity numbers with authenticated, non-deterministic ciphertext', () => {
    const first = encryptPersonalIdNumber('8001015009087', KEY);
    const second = encryptPersonalIdNumber('8001015009087', KEY);

    expect(first).toMatch(/^v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    expect(first).not.toContain('8001015009087');
    expect(first).not.toBe(second);
  });

  it('fails explicitly when encryption is not configured', () => {
    expect(() => encryptPersonalIdNumber('8001015009087', undefined))
      .toThrow('Personal ID encryption is not configured. Contact the platform administrator.');
  });
});
