import { BadRequestException, CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';

const reserved = ['__proto__', 'constructor', 'prototype'];

/**
 * O ValidationPipe apaga estas chaves antes de validar, e o pedido passaria sem
 * elas. O guard roda antes do pipe e ainda vê o corpo como chegou.
 */
@Injectable()
export class ReservedKeysGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const body = context.switchToHttp().getRequest<Request>().body as
      { attributes?: unknown } | undefined;
    const attributes = body?.attributes;

    if (typeof attributes === 'object' && attributes !== null) {
      const found = reserved.filter((key) => Object.hasOwn(attributes, key));
      if (found.length > 0) {
        throw new BadRequestException([`attributes não aceita a chave ${found.join(', ')}`]);
      }
    }
    return true;
  }
}
