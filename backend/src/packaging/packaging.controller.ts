import { Controller, Get, Post, Body, Param, Delete, Query } from '@nestjs/common';
import { PackagingService } from './packaging.service';
import { CreatePackagingDto } from './dto/create-packaging.dto';

@Controller('packaging')
export class PackagingController {
  constructor(private readonly packagingService: PackagingService) {}

  @Get('next-code')
  getNextCode() {
    return this.packagingService.getNextCode();
  }

  @Get()
  findAll(@Query() query: any) {
    return this.packagingService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.packagingService.findOne(+id);
  }

  @Post()
  create(@Body() dto: CreatePackagingDto) {
    return this.packagingService.create(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.packagingService.remove(+id);
  }
}
