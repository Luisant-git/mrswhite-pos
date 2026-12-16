import { IsNotEmpty, IsString } from 'class-validator';

export class CreateRawMaterialCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}
