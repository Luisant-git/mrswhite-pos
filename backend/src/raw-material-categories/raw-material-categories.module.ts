import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RawMaterialCategoriesController } from './raw-material-categories.controller';
import { RawMaterialCategoriesService } from './raw-material-categories.service';

@Module({
  imports: [PrismaModule],
  controllers: [RawMaterialCategoriesController],
  providers: [RawMaterialCategoriesService],
  exports: [RawMaterialCategoriesService],
})
export class RawMaterialCategoriesModule {}
