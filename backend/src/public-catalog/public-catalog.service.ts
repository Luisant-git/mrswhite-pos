import { BadRequestException, Injectable } from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePublicOrderDto } from './dto/create-public-order.dto';

@Injectable()
export class PublicCatalogService {
  constructor(private prisma: PrismaService) {}

  async getCatalog() {
    const [settings, categories, brands, products] = await Promise.all([
      this.prisma.settings.findFirst({
        select: {
          shopName: true,
          shopAddress: true,
          city: true,
          state: true,
          phone: true,
          email: true,
          logoImage: true,
          currencySymbol: true,
          currencyPosition: true,
        },
      }),
      this.prisma.category.findMany({
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.brand.findMany({
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.product.findMany({
        select: {
          id: true,
          name: true,
          code: true,
          imageUrl: true,
          sellingRate: true,
          mrp: true,
          currentStock: true,
          packSize: true,
          packUnit: true,
          categoryId: true,
          brandId: true,
          category: { select: { id: true, name: true } },
          brand: { select: { id: true, name: true } },
          unit: { select: { id: true, name: true, shortCode: true } },
        },
        orderBy: [{ name: 'asc' }],
      }),
    ]);

    return {
      store: settings || {
        shopName: 'Our Store',
        currencySymbol: '₹',
        currencyPosition: 'BEFORE',
      },
      categories,
      brands,
      products: products.map((p) => ({
        ...p,
        sellingRate: Number(p.sellingRate || 0),
        mrp: Number(p.mrp || 0),
        currentStock: Number(p.currentStock || 0),
        packSize: p.packSize ? Number(p.packSize) : null,
      })),
    };
  }

  private async resolveCatalogOrderNo(tx: any): Promise<string> {
    const prefix = 'CORD-';
    const existingOrders = await tx.order.findMany({
      where: { orderNo: { startsWith: prefix } },
      select: { orderNo: true },
    });
    let maxNum = 0;
    for (const o of existingOrders) {
      const m = String(o.orderNo || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `${prefix}${String(maxNum + 1).padStart(5, '0')}`;
  }

  async createPublicOrder(dto: CreatePublicOrderDto) {
    const customerName = (dto.customerName || '').trim();
    const customerPhone = (dto.customerPhone || '').trim();
    if (!customerName) {
      throw new BadRequestException('Customer name is required.');
    }
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length < 7) {
      throw new BadRequestException('Please enter a valid phone number.');
    }

    // Aggregate quantities per productId in case duplicates are submitted
    const qtyByProduct = new Map<number, number>();
    for (const item of dto.items || []) {
      const pid = Number(item.productId);
      const qty = Number(item.quantity);
      if (pid <= 0 || qty <= 0) {
        throw new BadRequestException('All items must have a valid product and quantity > 0.');
      }
      qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + qty);
    }
    if (qtyByProduct.size === 0) {
      throw new BadRequestException('Please select at least one product.');
    }

    return this.prisma.$transaction(async (tx) => {
      const productIds = Array.from(qtyByProduct.keys());
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        include: { unit: true },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      let subtotal = 0;
      const orderItemsData: any[] = [];

      for (const [pid, qty] of qtyByProduct.entries()) {
        const prod = productMap.get(pid);
        if (!prod) {
          throw new BadRequestException(`Product #${pid} was not found.`);
        }
        const available = Number(prod.currentStock || 0);
        if (available < qty) {
          throw new BadRequestException(
            available <= 0
              ? `"${prod.name}" is out of stock.`
              : `Only ${available} ${prod.unit?.shortCode || ''} available for "${prod.name}".`,
          );
        }
        const rate = Number(prod.sellingRate || 0);
        const amount = Number((rate * qty).toFixed(2));
        subtotal += amount;
        orderItemsData.push({
          productId: prod.id,
          quantity: qty,
          freeQuantity: 0,
          rate,
          discount: 0,
          tax: 0,
          amount,
        });
      }

      // Resolve or create Customer record by phone
      const tailDigits = digits.length >= 10 ? digits.slice(-10) : digits;
      let customer = await tx.customer.findFirst({
        where: {
          OR: [
            { phone: customerPhone },
            { phone: { endsWith: tailDigits } },
          ],
        },
      });
      if (!customer) {
        customer = await tx.customer.create({
          data: {
            name: customerName,
            phone: customerPhone,
          },
        });
      }

      const defaultUser = await tx.user.findFirst({
        orderBy: { id: 'asc' },
        select: { id: true },
      });
      if (!defaultUser) {
        throw new BadRequestException('Store is not configured with an active system user.');
      }

      const cashMode = await tx.paymentMode.findFirst({
        where: { name: { equals: 'Cash', mode: 'insensitive' } },
        select: { id: true },
      });
      const fallbackMode = cashMode || (await tx.paymentMode.findFirst({ select: { id: true } }));

      const orderNo = await this.resolveCatalogOrderNo(tx);
      const now = new Date();
      const grandTotal = Number(subtotal.toFixed(2));

      const order = await tx.order.create({
        data: {
          orderNo,
          date: now,
          customerId: customer.id,
          customerName,
          customerPhone,
          userId: defaultUser.id,
          paymentModeId: fallbackMode?.id || null,
          orderType: 'SALE',
          orderSource: 'CATALOG',
          status: 'Pending',
          stockDeducted: true,
          subtotal: grandTotal,
          discount: 0,
          tax: 0,
          grandTotal,
          notes: dto.notes?.trim() || null,
          items: {
            create: orderItemsData,
          },
        },
        include: {
          items: {
            include: {
              product: { include: { unit: true } },
            },
          },
        },
      });

      // Deduct stock immediately so concurrent orders cannot oversell
      for (const [pid, qty] of qtyByProduct.entries()) {
        const updatedProduct = await tx.product.update({
          where: { id: pid },
          data: { currentStock: { decrement: qty } },
        });
        await tx.stockTransaction.create({
          data: {
            date: now,
            productId: pid,
            type: TransactionType.ORDER,
            quantityIn: 0,
            quantityOut: qty,
            balance: updatedProduct.currentStock,
            reference: order.orderNo,
          },
        });
      }

      return {
        id: order.id,
        orderNo: order.orderNo,
        date: order.date,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        grandTotal: Number(order.grandTotal),
        items: order.items.map((it) => ({
          productId: it.productId,
          productName: it.product?.name || '',
          imageUrl: it.product?.imageUrl || null,
          unit: it.product?.unit?.shortCode || it.product?.unit?.name || '',
          quantity: Number(it.quantity),
          rate: Number(it.rate),
          amount: Number(it.amount),
        })),
      };
    });
  }
}
