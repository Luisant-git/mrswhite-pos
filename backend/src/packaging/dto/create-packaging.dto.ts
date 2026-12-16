import { IsArray, IsBoolean, IsDateString, IsInt, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class PackagingMaterialUsageDto {
  @IsInt()
  rawMaterialId: number;

  @IsString()
  @IsOptional()
  materialRole?: string; // BOTTLE | BOX | CAP | LABEL | OTHER

  @IsString()
  @IsOptional()
  basis?: string; // PER_BOTTLE | PER_BOX (used when saving default product config)

  @IsNumber()
  @Min(0)
  quantityUsed: number;

  @IsNumber()
  @IsOptional()
  qtyPerBasis?: number;
}

export class PackagingItemDto {
  @IsInt()
  productId: number;

  @IsNumber()
  @Min(0)
  packSize: number;

  @IsString()
  packUnit: string; // ML | LTR | GM | KG | PCS

  @IsNumber()
  @Min(0)
  bulkPerUnit: number; // In batch bulkUnit (e.g. 0.25 Ltr for 250ML)

  @IsInt()
  @Min(1)
  bottlesPerBox: number;

  @IsInt()
  @Min(0)
  boxesCount: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  looseBottles?: number;

  @IsInt()
  @Min(1)
  totalBottles: number;

  @IsNumber()
  @Min(0)
  bulkUsed: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  stockQtyAdded?: number;

  @IsBoolean()
  @IsOptional()
  saveAsProductDefault?: boolean;

  @IsArray()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => PackagingMaterialUsageDto)
  materialsUsed?: PackagingMaterialUsageDto[];
}

export class CreatePackagingDto {
  @IsString()
  @IsOptional()
  packageNo?: string;

  @IsDateString()
  date: string;

  @IsInt()
  @IsOptional()
  batchId?: number | null;

  @IsNumber()
  @IsOptional()
  @Min(0)
  wastageQty?: number;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PackagingItemDto)
  items: PackagingItemDto[];
}
