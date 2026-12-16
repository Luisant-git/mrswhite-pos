import { Body, Controller, Get, Post } from '@nestjs/common';
import { PublicCatalogService } from './public-catalog.service';
import { CreatePublicOrderDto } from './dto/create-public-order.dto';

@Controller('public/catalog')
export class PublicCatalogController {
  constructor(private readonly publicCatalogService: PublicCatalogService) {}

  @Get()
  getCatalog() {
    return this.publicCatalogService.getCatalog();
  }

  @Post('orders')
  createOrder(@Body() dto: CreatePublicOrderDto) {
    return this.publicCatalogService.createPublicOrder(dto);
  }
}
