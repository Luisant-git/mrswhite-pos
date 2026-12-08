import { Type } from 'class-transformer';
import { IsString, IsNumber, IsArray, ValidateNested, IsOptional, IsDateString } from 'class-validator';

class EstimationItemDto {
  @IsNumber()
  productId: number;

  @IsNumber()
  quantity: number;

  @IsNumber()
  @IsOptional()
  freeQuantity?: number;

  @IsNumber()
  rate: number;

  @IsNumber()
  @IsOptional()
  discount?: number;

  @IsNumber()
  amount: number;
}

export class CreateEstimationDto {
  @IsString()
  @IsOptional()
  estimationNo?: string;

  @IsDateString()
  date: string;

  @IsNumber()
  customerId: number;

  @IsNumber()
  subtotal: number;

  @IsNumber()
  @IsOptional()
  discount?: number;

  @IsNumber()
  grandTotal: number;

  @IsNumber()
  @IsOptional()
  paymentModeId?: number;

  @IsNumber()
  @IsOptional()
  sourceOrderId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EstimationItemDto)
  items: EstimationItemDto[];
}
