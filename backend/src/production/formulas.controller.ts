import { Controller, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { FormulasService } from './formulas.service';
import { CreateFormulaDto, UpdateFormulaDto } from './dto/formula.dto';

@Controller('manufacturing-formulas')
export class FormulasController {
  constructor(private readonly formulasService: FormulasService) {}

  @Get('next-code')
  getNextCode() {
    return this.formulasService.getNextCode();
  }

  @Get()
  findAll() {
    return this.formulasService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.formulasService.findOne(+id);
  }

  @Post()
  create(@Body() dto: CreateFormulaDto) {
    return this.formulasService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateFormulaDto) {
    return this.formulasService.update(+id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.formulasService.remove(+id);
  }
}
