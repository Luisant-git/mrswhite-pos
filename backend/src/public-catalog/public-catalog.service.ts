import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePublicOrderDto } from './dto/create-public-order.dto';

@Injectable()
export class PublicCatalogService {
  constructor(private prisma: PrismaService) {}

  private async findCustomerByPhone(txOrPrisma: any, rawPhone: string) {
    const trimmed = (rawPhone || '').trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7) {
      throw new BadRequestException('Please enter a valid phone number.');
    }
    if (/^0+$/.test(digits)) {
      throw new BadRequestException('Please enter your registered phone number.');
    }

    const tailDigits = digits.length >= 10 ? digits.slice(-10) : digits;
    const customer = await txOrPrisma.customer.findFirst({
      where: {
        OR: [
          { phone: trimmed },
          { phone: digits },
          { phone: { endsWith: tailDigits } },
        ],
      },
      include: {
        productRates: true,
      },
    });

    if (!customer) {
      throw new NotFoundException(
        'Phone number not found in Customer Master. Please contact the store to register your number.',
      );
    }
    return customer;
  }

  async verifyCustomer(phone: string) {
    const customer = await this.findCustomerByPhone(this.prisma, phone);
    const settings = await this.prisma.settings.findFirst({
      select: { enableCustomerWiseRate: true },
    });
    const customRates: Record<number, number> = {};
    if (settings?.enableCustomerWiseRate && Array.isArray(customer.productRates)) {
      for (const cr of customer.productRates) {
        if (Number(cr.rate) > 0) {
          customRates[Number(cr.productId)] = Number(cr.rate);
        }
      }
    }
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      state: customer.state,
      gstNumber: customer.gstNumber,
      customRates,
    };
  }

  async getCatalog(phone?: string) {
    const settings = await this.prisma.settings.findFirst({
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
        enableCustomerWiseRate: true,
      },
    });

    const store = settings || {
      shopName: 'Our Store',
      currencySymbol: '₹',
      currencyPosition: 'BEFORE',
      enableCustomerWiseRate: false,
    };

    let customer: any = null;
    const rateMap = new Map<number, number>();
    if (phone && phone.trim()) {
      customer = await this.findCustomerByPhone(this.prisma, phone);
      if (store.enableCustomerWiseRate && Array.isArray(customer.productRates)) {
        for (const cr of customer.productRates) {
          if (Number(cr.rate) > 0) {
            rateMap.set(Number(cr.productId), Number(cr.rate));
          }
        }
      }
    }

    const [categories, brands, products] = await Promise.all([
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
      store,
      customer: customer
        ? {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            address: customer.address,
            state: customer.state,
            gstNumber: customer.gstNumber,
          }
        : null,
      categories,
      brands,
      products: products.map((p) => {
        const customRate = rateMap.get(p.id);
        const defaultSellingRate = Number(p.sellingRate || 0);
        const effectiveRate = customRate !== undefined ? customRate : defaultSellingRate;
        return {
          ...p,
          sellingRate: effectiveRate,
          baseSellingRate: defaultSellingRate,
          isCustomerRate: customRate !== undefined,
          mrp: Number(p.mrp || 0),
          currentStock: Number(p.currentStock || 0),
          packSize: p.packSize ? Number(p.packSize) : null,
        };
      }),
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
      // Strictly verify customer against Customer Master by phone number
      const customer = await this.findCustomerByPhone(tx, dto.customerPhone);
      const settings = await tx.settings.findFirst({
        select: { enableCustomerWiseRate: true },
      });

      const rateMap = new Map<number, number>();
      if (settings?.enableCustomerWiseRate && Array.isArray(customer.productRates)) {
        for (const cr of customer.productRates) {
          if (Number(cr.rate) > 0) {
            rateMap.set(Number(cr.productId), Number(cr.rate));
          }
        }
      }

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
        const customRate = rateMap.get(prod.id);
        const rate = customRate !== undefined ? customRate : Number(prod.sellingRate || 0);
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
          customerName: customer.name,
          customerPhone: customer.phone,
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
