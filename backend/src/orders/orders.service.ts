import { Injectable, BadRequestException } from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';

@Injectable()
export class OrdersService {
  constructor(private prisma: PrismaService) {}

  private async resolveCustomerId(tx: any, customerId?: number): Promise<number> {
    const numId = Number(customerId) || 0;
    if (numId > 0) {
      const exists = await tx.customer.findUnique({ where: { id: numId }, select: { id: true } });
      if (exists) return exists.id;
    }
    let cashCustomer = await tx.customer.findFirst({ where: { name: 'Cash Customer' } });
    if (!cashCustomer) {
      cashCustomer = await tx.customer.create({
        data: { name: 'Cash Customer', phone: '0000000000' },
      });
    }
    return cashCustomer.id;
  }

  private async resolveUserId(tx: any, userId?: number): Promise<number> {
    const numId = Number(userId) || 0;
    if (numId > 0) {
      const exists = await tx.user.findUnique({ where: { id: numId }, select: { id: true } });
      if (exists) return exists.id;
    }
    const firstUser = await tx.user.findFirst({ select: { id: true } });
    if (!firstUser) {
      throw new BadRequestException('No active user account found.');
    }
    return firstUser.id;
  }

  private async resolvePaymentModeId(tx: any, paymentModeId?: number, paymentType?: string): Promise<number> {
    const numId = Number(paymentModeId) || 0;
    if (numId > 0) {
      const exists = await tx.paymentMode.findUnique({ where: { id: numId }, select: { id: true } });
      if (exists) return exists.id;
    }

    const desiredName = (paymentType || '').trim();
    if (desiredName) {
      const matched = await tx.paymentMode.findFirst({
        where: { name: { equals: desiredName, mode: 'insensitive' } },
        select: { id: true },
      });
      if (matched) return matched.id;

      // Auto-create standard payment modes like Cash / Credit if not yet in master
      if (desiredName.toLowerCase() === 'cash' || desiredName.toLowerCase() === 'credit') {
        const created = await tx.paymentMode.create({
          data: {
            name: desiredName.charAt(0).toUpperCase() + desiredName.slice(1).toLowerCase(),
            description: 'Auto-created from Order Taking',
          },
          select: { id: true },
        });
        return created.id;
      }
    }

    const cashMode = await tx.paymentMode.findFirst({
      where: { name: { equals: 'Cash', mode: 'insensitive' } },
      select: { id: true },
    });
    if (cashMode) return cashMode.id;

    const firstMode = await tx.paymentMode.findFirst({ select: { id: true } });
    if (!firstMode) {
      throw new BadRequestException('No payment mode configured.');
    }
    return firstMode.id;
  }

  private async resolveUniqueOrderNo(tx: any, requestedNo?: string): Promise<string> {
    const trimmed = (requestedNo || '').trim();
    if (trimmed && trimmed !== 'Generating...') {
      const existing = await tx.order.findUnique({
        where: { orderNo: trimmed },
        select: { id: true },
      });
      if (!existing) return trimmed;
    }

    const prefix = 'ORD-';
    const allOrders = await tx.order.findMany({
      where: { orderNo: { startsWith: prefix } },
      select: { orderNo: true },
    });

    let maxNumber = 0;
    for (const o of allOrders) {
      const match = o.orderNo.substring(prefix.length).match(/^(\d+)/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed > maxNumber) {
          maxNumber = parsed;
        }
      }
    }

    let nextNumber = maxNumber + 1;
    while (true) {
      const candidate = `${prefix}${String(nextNumber).padStart(5, '0')}`;
      const conflict = await tx.order.findUnique({
        where: { orderNo: candidate },
        select: { id: true },
      });
      if (!conflict) return candidate;
      nextNumber += 1;
    }
  }

  async create(createOrderDto: CreateOrderDto, userId: number) {
    if (!createOrderDto.items || createOrderDto.items.length === 0) {
      throw new BadRequestException('Order must contain at least one product.');
    }

    return this.prisma.$transaction(async (tx) => {
      const finalOrderNo = await this.resolveUniqueOrderNo(tx, createOrderDto.orderNo);
      const resolvedCustomerId = await this.resolveCustomerId(tx, createOrderDto.customerId);
      const actualUserId = await this.resolveUserId(tx, userId);
      const resolvedPaymentModeId = await this.resolvePaymentModeId(
        tx,
        createOrderDto.paymentModeId,
        createOrderDto.paymentType,
      );

      for (const item of createOrderDto.items) {
        const prod = await tx.product.findUnique({
          where: { id: Number(item.productId) },
          select: { id: true },
        });
        if (!prod) {
          throw new BadRequestException(`Product not found: ${item.productId}`);
        }
      }

      const parsedDate = createOrderDto.date ? new Date(createOrderDto.date) : new Date();
      const validDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
      const orderType = createOrderDto.orderType === 'ESTIMATION' ? 'ESTIMATION' : 'SALE';

      return tx.order.create({
        data: {
          orderNo: finalOrderNo,
          date: validDate,
          customerId: resolvedCustomerId,
          userId: actualUserId,
          paymentModeId: resolvedPaymentModeId,
          orderType,
          status: 'Pending',
          subtotal: Number(createOrderDto.subtotal) || 0,
          discount: Number(createOrderDto.discount) || 0,
          tax: Number(createOrderDto.tax) || 0,
          grandTotal: Number(createOrderDto.grandTotal) || 0,
          notes: createOrderDto.notes || null,
          items: {
            create: createOrderDto.items.map((item) => ({
              productId: Number(item.productId),
              quantity: Number(item.quantity) || 0,
              freeQuantity: Number(item.freeQuantity) || 0,
              rate: Number(item.rate) || 0,
              discount: Number(item.discount) || 0,
              tax: Number(item.tax) || 0,
              amount: Number(item.amount) || 0,
            })),
          },
        },
        include: {
          customer: true,
          paymentMode: true,
          user: { select: { id: true, name: true, username: true } },
          items: {
            include: {
              product: { include: { unit: true } },
            },
          },
        },
      });
    });
  }

  async getNextOrderNo(): Promise<string> {
    return this.resolveUniqueOrderNo(this.prisma);
  }

  findAll(query?: any) {
    const where: any = {};
    if (query?.orderType && (query.orderType === 'SALE' || query.orderType === 'ESTIMATION')) {
      where.orderType = query.orderType;
    }
    if (query?.status) {
      where.status = query.status;
    }
    if (query?.customerId) {
      where.customerId = Number(query.customerId);
    }
    if (query?.fromDate || query?.toDate) {
      where.date = {};
      if (query.fromDate) where.date.gte = new Date(query.fromDate);
      if (query.toDate) where.date.lte = new Date(query.toDate);
    }

    return this.prisma.order.findMany({
      where,
      include: {
        customer: true,
        paymentMode: true,
        user: { select: { id: true, name: true, username: true } },
        items: {
          include: {
            product: { include: { unit: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: number) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        paymentMode: true,
        user: { select: { id: true, name: true, username: true } },
        items: {
          include: {
            product: { include: { unit: true } },
          },
        },
      },
    });
    if (!order) {
      throw new BadRequestException('Order not found');
    }
    return order;
  }

  async updateStatus(id: number, status: string, convertedType?: string, convertedRef?: string) {
    return this.prisma.order.update({
      where: { id },
      data: {
        status,
        ...(convertedType !== undefined ? { convertedType } : {}),
        ...(convertedRef !== undefined ? { convertedRef } : {}),
      },
      include: {
        customer: true,
        paymentMode: true,
        user: { select: { id: true, name: true, username: true } },
        items: {
          include: {
            product: { include: { unit: true } },
          },
        },
      },
    });
  }

  async remove(id: number) {
    return this.prisma.order.delete({ where: { id } });
  }

  private async getNextInvoiceNo(tx: any): Promise<string> {
    const settings = await tx.settings.findUnique({ where: { id: 1 } });
    const prefix = settings?.invoicePrefix || 'INV-';
    const salesWithPrefix = await tx.sale.findMany({
      where: { invoiceNo: { startsWith: prefix } },
      select: { invoiceNo: true },
    });
    let maxNumber = 0;
    for (const s of salesWithPrefix) {
      const match = s.invoiceNo.substring(prefix.length).match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNumber) maxNumber = num;
      }
    }
    let nextNumber = maxNumber + 1;
    while (true) {
      const candidate = `${prefix}${String(nextNumber).padStart(5, '0')}`;
      const conflict = await tx.sale.findUnique({ where: { invoiceNo: candidate }, select: { id: true } });
      if (!conflict) return candidate;
      nextNumber += 1;
    }
  }

  private async getNextEstimationNo(tx: any): Promise<string> {
    const prefix = 'EST-';
    const allEsts = await tx.estimation.findMany({
      where: { estimationNo: { startsWith: prefix } },
      select: { estimationNo: true },
    });
    let maxNumber = 0;
    for (const est of allEsts) {
      const match = est.estimationNo.substring(prefix.length).match(/^(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (!isNaN(num) && num > maxNumber) maxNumber = num;
      }
    }
    let nextNumber = maxNumber + 1;
    while (true) {
      const candidate = `${prefix}${String(nextNumber).padStart(5, '0')}`;
      const conflict = await tx.estimation.findUnique({ where: { estimationNo: candidate }, select: { id: true } });
      if (!conflict) return candidate;
      nextNumber += 1;
    }
  }

  async bulkConvertToSale(orderIds: number[], userId: number) {
    const ids = (orderIds || []).map(Number).filter((id) => id > 0);
    if (ids.length === 0) {
      throw new BadRequestException('Select at least one order to convert.');
    }

    return this.prisma.$transaction(async (tx) => {
      const orders = await tx.order.findMany({
        where: { id: { in: ids }, status: { not: 'Converted' } },
        include: { items: true },
        orderBy: { id: 'asc' },
      });

      if (orders.length === 0) {
        throw new BadRequestException('No pending orders found to convert.');
      }

      const converted: any[] = [];
      for (const order of orders) {
        const invoiceNo = await this.getNextInvoiceNo(tx);
        const resolvedCustomerId = await this.resolveCustomerId(tx, order.customerId);
        const resolvedUserId = await this.resolveUserId(tx, order.userId || userId);
        const resolvedPaymentModeId = await this.resolvePaymentModeId(tx, order.paymentModeId || undefined);
        const saleDate = new Date();

        const sale = await tx.sale.create({
          data: {
            invoiceNo,
            date: saleDate,
            customerId: resolvedCustomerId,
            userId: resolvedUserId,
            paymentModeId: resolvedPaymentModeId,
            subtotal: order.subtotal,
            tax: order.tax,
            discount: order.discount,
            freightCharges: 0,
            roundOff: 0,
            grandTotal: order.grandTotal,
            items: {
              create: order.items.map((item) => ({
                productId: item.productId,
                quantity: item.quantity,
                freeQuantity: item.freeQuantity,
                rate: item.rate,
                discount: item.discount,
                tax: item.tax,
                amount: item.amount,
              })),
            },
          },
        });

        for (const item of order.items) {
          const totalQtyOut = (Number(item.quantity) || 0) + (Number(item.freeQuantity) || 0);
          const updatedProduct = await tx.product.update({
            where: { id: item.productId },
            data: { currentStock: { decrement: totalQtyOut } },
          });
          await tx.stockTransaction.create({
            data: {
              date: saleDate,
              productId: item.productId,
              type: TransactionType.SALE,
              quantityIn: 0,
              quantityOut: totalQtyOut,
              balance: updatedProduct.currentStock,
              reference: sale.invoiceNo,
            },
          });
        }

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'Converted',
            convertedType: 'SALE',
            convertedRef: sale.invoiceNo,
          },
        });

        converted.push({ orderId: order.id, orderNo: order.orderNo, saleId: sale.id, invoiceNo: sale.invoiceNo });
      }

      return { count: converted.length, converted };
    });
  }

  async bulkConvertToEstimation(orderIds: number[], userId: number) {
    const ids = (orderIds || []).map(Number).filter((id) => id > 0);
    if (ids.length === 0) {
      throw new BadRequestException('Select at least one order to convert.');
    }

    return this.prisma.$transaction(async (tx) => {
      const settings = await tx.settings.findUnique({ where: { id: 1 } });
      const orders = await tx.order.findMany({
        where: { id: { in: ids }, status: { not: 'Converted' } },
        include: { items: true },
        orderBy: { id: 'asc' },
      });

      if (orders.length === 0) {
        throw new BadRequestException('No pending orders found to convert.');
      }

      const converted: any[] = [];
      for (const order of orders) {
        const estimationNo = await this.getNextEstimationNo(tx);
        const resolvedCustomerId = await this.resolveCustomerId(tx, order.customerId);
        const resolvedUserId = await this.resolveUserId(tx, order.userId || userId);
        const resolvedPaymentModeId = await this.resolvePaymentModeId(tx, order.paymentModeId || undefined);
        const estDate = new Date();

        const estimation = await tx.estimation.create({
          data: {
            estimationNo,
            date: estDate,
            customerId: resolvedCustomerId,
            userId: resolvedUserId,
            paymentModeId: resolvedPaymentModeId,
            subtotal: order.subtotal,
            discount: order.discount,
            grandTotal: order.grandTotal,
            stockMaintained: settings?.estimationStockMaintain || false,
            items: {
              create: order.items.map((item) => ({
                productId: item.productId,
                quantity: item.quantity,
                freeQuantity: item.freeQuantity,
                rate: item.rate,
                discount: item.discount,
                amount: item.amount,
              })),
            },
          },
        });

        if (settings?.estimationStockMaintain) {
          for (const item of order.items) {
            const totalQtyOut = (Number(item.quantity) || 0) + (Number(item.freeQuantity) || 0);
            const updatedProduct = await tx.product.update({
              where: { id: item.productId },
              data: { currentStock: { decrement: totalQtyOut } },
            });
            await tx.stockTransaction.create({
              data: {
                date: estDate,
                productId: item.productId,
                type: TransactionType.ESTIMATION,
                quantityIn: 0,
                quantityOut: totalQtyOut,
                balance: updatedProduct.currentStock,
                reference: estimation.estimationNo,
              },
            });
          }
        }

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'Converted',
            convertedType: 'ESTIMATION',
            convertedRef: estimation.estimationNo,
          },
        });

        converted.push({ orderId: order.id, orderNo: order.orderNo, estimationId: estimation.id, estimationNo: estimation.estimationNo });
      }

      return { count: converted.length, converted };
    });
  }
}

