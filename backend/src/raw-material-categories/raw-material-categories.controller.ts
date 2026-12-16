import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { RawMaterialCategoriesService } from './raw-material-categories.service';
import { CreateRawMaterialCategoryDto } from './dto/create-raw-material-category.dto';
import { UpdateRawMaterialCategoryDto } from './dto/update-raw-material-category.dto';

@Controller('raw-material-categories')
export class RawMaterialCategoriesController {
  constructor(private readonly service: RawMaterialCategoriesService) {}

  @Post()
  create(@Body() dto: CreateRawMaterialCategoryDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateRawMaterialCategoryDto) {
    return this.service.update(+id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(+id);
  }
}
