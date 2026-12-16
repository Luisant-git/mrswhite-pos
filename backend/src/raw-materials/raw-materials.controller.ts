import { Controller, Get, Post, Body, Patch, Param, Delete, Query } from '@nestjs/common';
import { RawMaterialsService } from './raw-materials.service';
import { CreateRawMaterialDto } from './dto/create-raw-material.dto';

@Controller('raw-materials')
export class RawMaterialsController {
  constructor(private readonly rawMaterialsService: RawMaterialsService) {}

  @Post()
  create(@Body() createRawMaterialDto: CreateRawMaterialDto) {
    return this.rawMaterialsService.create(createRawMaterialDto);
  }

  @Get()
  findAll(@Query('materialType') materialType?: string, @Query('categoryId') categoryId?: string) {
    return this.rawMaterialsService.findAll(materialType, categoryId ? +categoryId : undefined);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateRawMaterialDto: Partial<CreateRawMaterialDto>) {
    return this.rawMaterialsService.update(+id, updateRawMaterialDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.rawMaterialsService.remove(+id);
  }
}
