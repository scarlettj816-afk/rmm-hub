import { ConfigService } from '@nestjs/config';
import { SecretBox } from '../secret-box';

function makeSecretBox(key = 'a-sufficiently-long-test-passphrase'): SecretBox {
  const config = { get: () => key } as unknown as ConfigService;
  return new SecretBox(config);
}

describe('SecretBox', () => {
  it('encrypts and decrypts back to the original plaintext', () => {
    const box = makeSecretBox();
    const plaintext = 'sc-api-key-abc123';
    const encrypted = box.encrypt(plaintext);

    expect(encrypted).not.toContain(plaintext);
    expect(box.decrypt(encrypted)).toBe(plaintext);
  });

  it('produces a different ciphertext each time (random IV)', () => {
    const box = makeSecretBox();
    const a = box.encrypt('same-value');
    const b = box.encrypt('same-value');
    expect(a).not.toBe(b);
  });

  it('fails to decrypt if the payload has been tampered with', () => {
    const box = makeSecretBox();
    const encrypted = box.encrypt('sensitive-value');
    const [iv, tag, data] = encrypted.split(':');
    const tampered = [iv, tag, data.slice(0, -4) + 'abcd'].join(':');

    expect(() => box.decrypt(tampered)).toThrow();
  });

  it('refuses to construct with a missing or too-short key', () => {
    expect(() => makeSecretBox('')).toThrow();
    expect(() => makeSecretBox('short')).toThrow();
  });
});
