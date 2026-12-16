import { IsArray, IsDateString, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class FormulaItemDto {
  @IsInt()
  rawMaterialId: number;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateFormulaDto {
  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  bulkUnit?: string;

  @IsNumber()
  @IsOptional()
  @Min(0.001)
  standardBatchQty?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FormulaItemDto)
  items: FormulaItemDto[];
}

export class UpdateFormulaDto {
  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  bulkUnit?: string;

  @IsNumber()
  @IsOptional()
  @Min(0.001)
  standardBatchQty?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => FormulaItemDto)
  items?: FormulaItemDto[];
}
