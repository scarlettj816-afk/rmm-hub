import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'crypto';

const ALGO = 'aes-256-gcm';

/**
 * Encrypts secrets (currently: ScreenConnect API keys) before they touch the
 * database. Requires ENCRYPTION_KEY in the environment — a 32+ character
 * passphrase, run through scrypt to derive an actual 256-bit key so the raw
 * env var itself never has to be exactly-32-bytes-of-hex to be valid.
 */
@Injectable()
export class SecretBox {
  private readonly key: Buffer;

  constructor(config: ConfigService) {
    const passphrase = config.get<string>('ENCRYPTION_KEY');
    if (!passphrase || passphrase.length < 16) {
      throw new Error(
        'ENCRYPTION_KEY is not set (or too short). Set a random 32+ ' +
          'character value in .env — generate one with: openssl rand -hex 32',
      );
    }
    // Fixed salt is acceptable here: we're deriving a single application-wide
    // key from one secret, not hashing many independent user passwords.
    this.key = scryptSync(passphrase, 'rmm-secret-box', 32);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGO, this.key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    // iv : tag : ciphertext, all base64, colon-joined for easy storage as text.
    return [iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':');
  }

  decrypt(payload: string): string {
    const [ivB64, tagB64, dataB64] = payload.split(':');
    if (!ivB64 || !tagB64 || !dataB64) {
      throw new Error('Malformed encrypted payload');
    }
    const decipher = createDecipheriv(ALGO, this.key, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }
}
