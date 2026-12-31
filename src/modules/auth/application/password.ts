import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(argon2);
// Mínimo recomendado pela OWASP para argon2id.
const current = { memory: 19456, passes: 2, parallelism: 1 };

function hash(password: string, nonce: Buffer, params: typeof current): Promise<Buffer> {
  return derive('argon2id', { message: password, nonce, tagLength: 32, ...params });
}

/** `argon2id$memória$passadas$paralelismo$sal$hash`: os parâmetros vão junto. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const digest = await hash(password, salt, current);
  const { memory, passes, parallelism } = current;

  return [
    'argon2id',
    memory,
    passes,
    parallelism,
    salt.toString('base64url'),
    digest.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, memory, passes, parallelism, salt = '', digest = ''] = stored.split('$');
  const actual = await hash(password, Buffer.from(salt, 'base64url'), {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  });
  const expected = Buffer.from(digest, 'base64url');

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
