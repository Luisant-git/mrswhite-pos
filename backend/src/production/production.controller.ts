import { Controller, Get, Post, Body, Param, Patch, Delete, Query } from '@nestjs/common';
import { ProductionService } from './production.service';
import { CreateProductionDto } from './dto/create-production.dto';
import { CreateProductionBatchDto, UpdateProductionBatchDto } from './dto/batch-production.dto';

@Controller('production')
export class ProductionController {
  constructor(private readonly productionService: ProductionService) {}

  // --- New Batch Production Routes (placed before :id) ---
  @Get('batches/next-code')
  getNextBatchCode() {
    return this.productionService.getNextBatchCode();
  }

  @Get('batches')
  findAllBatches(@Query() query: any) {
    return this.productionService.findAllBatches(query);
  }

  @Get('batches/:id')
  findOneBatch(@Param('id') id: string) {
    return this.productionService.findOneBatch(+id);
  }

  @Post('batches')
  createBatch(@Body() dto: CreateProductionBatchDto) {
    return this.productionService.createBatch(dto);
  }

  @Patch('batches/:id')
  updateBatch(@Param('id') id: string, @Body() dto: UpdateProductionBatchDto) {
    return this.productionService.updateBatch(+id, dto);
  }

  @Delete('batches/:id')
  removeBatch(@Param('id') id: string) {
    return this.productionService.removeBatch(+id);
  }

  // --- Legacy Routes ---
  @Post()
  create(@Body() createProductionDto: CreateProductionDto) {
    return this.productionService.create(createProductionDto);
  }

  @Get()
  findAll() {
    return this.productionService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productionService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateData: { outcomeQuantity: number }) {
    return this.productionService.update(+id, updateData);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.productionService.remove(+id);
  }
}
