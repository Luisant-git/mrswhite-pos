import { Module } from '@nestjs/common';
import { ProductionService } from './production.service';
import { ProductionController } from './production.controller';
import { FormulasService } from './formulas.service';
import { FormulasController } from './formulas.controller';

@Module({
  controllers: [ProductionController, FormulasController],
  providers: [ProductionService, FormulasService],
})
export class ProductionModule {}
