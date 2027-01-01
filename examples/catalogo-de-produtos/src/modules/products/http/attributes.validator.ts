import { ValidateBy, ValidationOptions } from 'class-validator';

const key = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

function isValue(value: unknown): boolean {
  if (typeof value === 'string') return value.length <= 255;
  return typeof value === 'boolean' || Number.isFinite(value);
}

function isAttributes(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= 50 && entries.every(([name, item]) => key.test(name) && isValue(item));
}

export const IsAttributes = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isAttributes',
      validator: {
        validate: isAttributes,
        defaultMessage: () =>
          'attributes aceita até 50 chaves simples, com texto (até 255), número ou booleano',
      },
    },
    options,
  );
