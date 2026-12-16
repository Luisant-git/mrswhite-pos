import { PartialType } from '@nestjs/mapped-types';
import { CreateRawMaterialCategoryDto } from './create-raw-material-category.dto';

export class UpdateRawMaterialCategoryDto extends PartialType(CreateRawMaterialCategoryDto) {}
