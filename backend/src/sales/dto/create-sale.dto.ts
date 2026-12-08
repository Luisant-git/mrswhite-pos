import { Type } from 'class-transformer';
import { IsString, IsNumber, IsArray, ValidateNested, IsOptional, IsDateString, IsBoolean } from 'class-validator';

class SaleItemDto {
  @IsNumber()
  @IsOptional()
  productId?: number;

  @IsNumber()
  @IsOptional()
  serviceItemId?: number;

  @IsBoolean()
  @IsOptional()
  isService?: boolean;

  @IsString()
  @IsOptional()
  itemName?: string;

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
  @IsOptional()
  tax?: number;

  @IsNumber()
  amount: number;
}

export class CreateSaleDto {
  @IsString()
  invoiceNo: string;

  @IsDateString()
  date: string;

  @IsOptional()
  @IsNumber({}, { message: 'customerId must be a number' })
  customerId?: number;

  @IsNumber()
  paymentModeId: number;

  @IsNumber()
  subtotal: number;

  @IsNumber()
  @IsOptional()
  tax?: number;

  @IsNumber()
  @IsOptional()
  discount?: number;

  @IsNumber()
  @IsOptional()
  freightCharges?: number;

  @IsNumber()
  @IsOptional()
  roundOff?: number;

  @IsNumber()
  grandTotal: number;

  @IsNumber()
  @IsOptional()
  sourceOrderId?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items: SaleItemDto[];
}
