import { createCipheriv, randomBytes } from 'node:crypto';
import { AppError } from '../../shared/errors.js';

export function isValidSouthAfricanId(value) {
  if (!/^\d{13}$/.test(value)) return false;
  const year = Number(value.slice(0, 2));
  const month = Number(value.slice(2, 4));
  const day = Number(value.slice(4, 6));
  const hasValidDate = [1900 + year, 2000 + year].some((fullYear) => {
    const date = new Date(Date.UTC(fullYear, month - 1, day));
    return date.getUTCFullYear() === fullYear
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day;
  });
  if (!hasValidDate) return false;

  let sum = 0;
  for (let index = 0; index < 12; index += 1) {
    let digit = Number(value[index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return (sum + Number(value[12])) % 10 === 0;
}

export function encryptPersonalIdNumber(value, encryptionKey) {
  if (!encryptionKey) {
    throw new AppError(503, 'PERSONAL_DATA_ENCRYPTION_NOT_CONFIGURED',
      'Personal ID encryption is not configured. Contact the platform administrator.');
  }
  const key = Buffer.from(encryptionKey, 'hex');
  if (key.length !== 32) {
    throw new AppError(503, 'PERSONAL_DATA_ENCRYPTION_NOT_CONFIGURED',
      'Personal ID encryption is not configured correctly. Contact the platform administrator.');
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${encrypted.toString('base64url')}`;
}
