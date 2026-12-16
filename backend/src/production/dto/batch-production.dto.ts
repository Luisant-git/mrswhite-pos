import { IsArray, IsDateString, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class BatchInputDto {
  @IsInt()
  rawMaterialId: number;

  @IsNumber()
  @Min(0.0001)
  quantity: number;
}

export class CreateProductionBatchDto {
  @IsString()
  @IsOptional()
  batchNo?: string;

  @IsDateString()
  date: string;

  @IsString()
  @IsNotEmpty()
  workName: string;

  @IsString()
  @IsOptional()
  productionMode?: string; // 'BULK' | 'DIRECT'

  @IsInt()
  @IsOptional()
  formulaId?: number | null;

  @IsString()
  @IsOptional()
  bulkProductName?: string;

  @IsString()
  @IsOptional()
  bulkUnit?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  producedQty?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  wastageQty?: number;

  @IsInt()
  @IsOptional()
  finishedProductId?: number | null;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchInputDto)
  inputs: BatchInputDto[];
}

export class UpdateProductionBatchDto {
  @IsDateString()
  @IsOptional()
  date?: string;

  @IsString()
  @IsOptional()
  workName?: string;

  @IsString()
  @IsOptional()
  bulkProductName?: string;

  @IsString()
  @IsOptional()
  bulkUnit?: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  producedQty?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  wastageQty?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}
