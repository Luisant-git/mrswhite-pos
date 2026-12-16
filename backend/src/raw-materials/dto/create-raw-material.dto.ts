import { IsString, IsNotEmpty, IsInt, Min, IsNumber, IsOptional } from 'class-validator';

export class CreateRawMaterialDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsOptional()
  materialType?: string;

  @IsInt()
  @IsOptional()
  categoryId?: number | null;

  @IsString()
  @IsOptional()
  hsnCode?: string;

  @IsInt()
  unitId: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  currentStock?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  purchaseRate?: number;
}
