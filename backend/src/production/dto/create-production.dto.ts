import { IsInt, IsNotEmpty, IsNumber, IsString, IsDateString } from 'class-validator';

export class CreateProductionDto {
  @IsDateString()
  date: string;

  @IsString()
  @IsNotEmpty()
  workName: string;

  @IsInt()
  rawMaterialId: number;

  @IsNumber()
  intakeQuantity: number;

  @IsInt()
  finishedProductId: number;

  @IsNumber()
  outcomeQuantity: number;
}
