import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;
}

export class ItemResponseDto {
  id!: string;
  name!: string;
}
