import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, TransformFnParams } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

import { PageDto } from '../../../core/database/page.dto.js';
import type { Attributes } from '../domain/product.js';
import { IsAttributes } from './attributes.validator.js';

const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : (value as unknown);
const trimLower = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : (value as unknown);

export class ProductDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  /** Em centavos. */
  @IsInt()
  @Min(0)
  @Max(100_000_000_000)
  price!: number;

  @Transform(trimLower)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: {
      oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    },
  })
  // Valida o objeto como chegou, sem a conversão do class-transformer.
  @Transform(({ obj }) => (obj as { attributes?: unknown }).attributes)
  @IsOptional()
  @IsAttributes()
  attributes?: Attributes;
}

export class ListProductsDto extends PageDto {
  @ApiPropertyOptional()
  @Transform(trimLower)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category?: string;
}

export class ProductResponseDto {
  id!: string;
  name!: string;
  price!: number;
  category!: string;
  description!: string | null;
  attributes!: Attributes;
}
