import { createHash, randomBytes } from 'node:crypto';

/** 256 bits: não se adivinha, então um SHA-256 basta para guardar. */
export const newSecret = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url');
