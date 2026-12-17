import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { PublicCatalogService } from './public-catalog.service';
import { CreatePublicOrderDto, RegisterPublicCustomerDto } from './dto/create-public-order.dto';

@Controller('public/catalog')
export class PublicCatalogController {
  constructor(private readonly publicCatalogService: PublicCatalogService) {}

  @Get()
  getCatalog(@Query('phone') phone?: string) {
    return this.publicCatalogService.getCatalog(phone);
  }

  @Get('verify-customer')
  verifyCustomer(@Query('phone') phone: string) {
    return this.publicCatalogService.verifyCustomer(phone);
  }

  @Post('register-customer')
  registerCustomer(@Body() dto: RegisterPublicCustomerDto) {
    return this.publicCatalogService.registerCustomer(dto);
  }

  @Post('orders')
  createOrder(@Body() dto: CreatePublicOrderDto) {
    return this.publicCatalogService.createPublicOrder(dto);
  }
}
