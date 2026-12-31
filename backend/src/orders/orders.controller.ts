import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Request,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  create(@Body() createOrderDto: CreateOrderDto, @Request() req: any) {
    const userId = req.user?.userId && req.user.userId > 0 ? req.user.userId : 1;
    return this.ordersService.create(createOrderDto, userId);
  }

  @Post('add-stock')
  addQuickStock(
    @Body() body: { productId: number; quantity: number; note?: string },
    @Request() req: any,
  ) {
    const userId = req.user?.userId && req.user.userId > 0 ? req.user.userId : 1;
    return this.ordersService.addQuickStock(body, userId);
  }

  @Post('bulk-convert-to-sale')
  bulkConvertToSale(@Body('orderIds') orderIds: number[], @Request() req: any) {
    const userId = req.user?.userId && req.user.userId > 0 ? req.user.userId : 1;
    return this.ordersService.bulkConvertToSale(orderIds, userId);
  }

  @Post('bulk-convert-to-estimation')
  bulkConvertToEstimation(@Body('orderIds') orderIds: number[], @Request() req: any) {
    const userId = req.user?.userId && req.user.userId > 0 ? req.user.userId : 1;
    return this.ordersService.bulkConvertToEstimation(orderIds, userId);
  }

  @Get()
  findAll(@Query() query: any) {
    return this.ordersService.findAll(query);
  }

  @Get('next-order-no')
  async getNextOrderNo() {
    return { orderNo: await this.ordersService.getNextOrderNo() };
  }

  @Get('report/stock-summary')
  getStockSummaryReport(@Query() query: any) {
    return this.ordersService.getStockSummaryReport(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    if (isNaN(+id)) throw new BadRequestException('Invalid ID');
    return this.ordersService.findOne(+id);
  }

  @Put(':id')
  updatePut(
    @Param('id') id: string,
    @Body() createOrderDto: CreateOrderDto,
    @Request() req: any,
  ) {
    if (isNaN(+id)) throw new BadRequestException('Invalid ID');
    const userId = req.user?.userId && req.user.userId > 0 ? req.user.userId : 1;
    return this.ordersService.updateOrder(+id, createOrderDto, userId);
  }

  @Patch(':id')
  updatePatch(
    @Param('id') id: string,
    @Body() createOrderDto: CreateOrderDto,
    @Request() req: any,
  ) {
    if (isNaN(+id)) throw new BadRequestException('Invalid ID');
    const userId = req.user?.userId && req.user.userId > 0 ? req.user.userId : 1;
    return this.ordersService.updateOrder(+id, createOrderDto, userId);
  }

  @Patch(':id/status')
  updateStatus(
    @Param('id') id: string,
    @Body() body: { status: string; convertedType?: string; convertedRef?: string },
  ) {
    if (isNaN(+id)) throw new BadRequestException('Invalid ID');
    return this.ordersService.updateStatus(+id, body.status, body.convertedType, body.convertedRef);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    if (isNaN(+id)) throw new BadRequestException('Invalid ID');
    return this.ordersService.remove(+id);
  }
}

