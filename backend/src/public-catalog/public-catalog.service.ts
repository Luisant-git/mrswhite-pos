import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePublicOrderDto, RegisterPublicCustomerDto } from './dto/create-public-order.dto';

@Injectable()
export class PublicCatalogService {
  constructor(private prisma: PrismaService) {}

  private normalizePhone(rawPhone: string): { trimmed: string; digits: string; tailDigits: string } {
    const trimmed = (rawPhone || '').trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 7) {
      throw new BadRequestException('Please enter a valid phone number.');
    }
    if (/^0+$/.test(digits)) {
      throw new BadRequestException('Please enter your phone number.');
    }
    const tailDigits = digits.length >= 10 ? digits.slice(-10) : digits;
    return { trimmed, digits, tailDigits };
  }

  private async findOptionalCustomerByPhone(txOrPrisma: any, rawPhone: string) {
    const { trimmed, digits, tailDigits } = this.normalizePhone(rawPhone);
    return txOrPrisma.customer.findFirst({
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
  }

  private async findCustomerByPhone(txOrPrisma: any, rawPhone: string) {
    const customer = await this.findOptionalCustomerByPhone(txOrPrisma, rawPhone);
    if (!customer) {
      throw new NotFoundException(
        'Phone number not found. Please enter your Customer Name and Shop Name to register.',
      );
    }
    return customer;
  }

  async verifyCustomer(phone: string) {
    const customer = await this.findCustomerByPhone(this.prisma, phone);
    const customRates: Record<number, number> = {};
    if (Array.isArray(customer.productRates)) {
      for (const cr of customer.productRates) {
        if (Number(cr.rate) > 0) {
          customRates[Number(cr.productId)] = Number(cr.rate);
        }
      }
    }
    return {
      id: customer.id,
      name: customer.name,
      contactPerson: customer.contactPerson,
      phone: customer.phone,
      address: customer.address,
      state: customer.state,
      gstNumber: customer.gstNumber,
      customRates,
    };
  }

  async registerCustomer(dto: RegisterPublicCustomerDto) {
    const { trimmed } = this.normalizePhone(dto.phone);
    const customerName = (dto.customerName || '').trim();
    const shopName = (dto.shopName || '').trim();

    if (!customerName) {
      throw new BadRequestException('Customer Name is required.');
    }
    if (!shopName) {
      throw new BadRequestException('Shop Name is required.');
    }

    const existing = await this.findOptionalCustomerByPhone(this.prisma, trimmed);
    if (existing) {
      const customRates: Record<number, number> = {};
      if (Array.isArray(existing.productRates)) {
        for (const cr of existing.productRates) {
          if (Number(cr.rate) > 0) {
            customRates[Number(cr.productId)] = Number(cr.rate);
          }
        }
      }
      return {
        id: existing.id,
        name: existing.name,
        contactPerson: existing.contactPerson,
        phone: existing.phone,
        address: existing.address,
        state: existing.state,
        gstNumber: existing.gstNumber,
        customRates,
        alreadyRegistered: true,
      };
    }

    const created = await this.prisma.customer.create({
      data: {
        name: shopName,
        contactPerson: customerName,
        phone: trimmed,
      },
    });

    return {
      id: created.id,
      name: created.name,
      contactPerson: created.contactPerson,
      phone: created.phone,
      address: created.address,
      state: created.state,
      gstNumber: created.gstNumber,
      customRates: {},
      alreadyRegistered: false,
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
        enableTax: true,
        taxType: true,
      },
    });

    const store = settings || {
      shopName: 'Our Store',
      currencySymbol: '₹',
      currencyPosition: 'BEFORE',
      enableCustomerWiseRate: false,
      enableTax: true,
      taxType: 'exclusive',
    };

    let customer: any = null;
    const rateMap = new Map<number, number>();
    if (phone && phone.trim()) {
      customer = await this.findCustomerByPhone(this.prisma, phone);
      if (Array.isArray(customer.productRates)) {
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
          taxPercent: true,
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
            contactPerson: customer.contactPerson,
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
        const defaultExclRate = Number(p.sellingRate || 0);
        const effectiveExclRate = customRate !== undefined ? customRate : defaultExclRate;
        const taxPercent = Number(p.taxPercent || 0);
        const toInclTax = (rate: number) =>
          store.taxType === 'inclusive' || taxPercent <= 0
            ? Number(rate.toFixed(2))
            : Number((rate * (1 + taxPercent / 100)).toFixed(2));

        const sellingRate = toInclTax(effectiveExclRate);
        const baseSellingRate = toInclTax(defaultExclRate);

        return {
          ...p,
          taxPercent,
          exclSellingRate: effectiveExclRate,
          sellingRate,
          baseSellingRate,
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
      const { trimmed: trimmedPhone } = this.normalizePhone(dto.customerPhone);
      let customer = await this.findOptionalCustomerByPhone(tx, trimmedPhone);

      if (!customer) {
        const customerName = (dto.customerName || '').trim();
        const shopName = (dto.shopName || '').trim();
        if (!customerName || !shopName) {
          throw new NotFoundException(
            'New customer detected. Please enter Customer Name and Shop Name to register and place order.',
          );
        }
        const createdCustomer = await tx.customer.create({
          data: {
            name: shopName,
            contactPerson: customerName,
            phone: trimmedPhone,
          },
          include: {
            productRates: true,
          },
        });
        customer = createdCustomer;
      }

      const rateMap = new Map<number, number>();
      if (Array.isArray(customer.productRates)) {
        for (const cr of customer.productRates) {
          if (Number(cr.rate) > 0) {
            rateMap.set(Number(cr.productId), Number(cr.rate));
          }
        }
      }

      const settings = await tx.settings.findFirst({
        select: { taxType: true },
      });
      const isInclusiveTax = settings?.taxType === 'inclusive';

      const productIds = Array.from(qtyByProduct.keys());
      const products = await tx.product.findMany({
        where: { id: { in: productIds } },
        include: { unit: true },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      let subtotal = 0;
      let totalTax = 0;
      let grandTotalAccum = 0;
      const orderItemsData: any[] = [];
      const inclUnitRateByProduct = new Map<number, number>();

      // Retail bulk catalog orders do NOT restrict or deduct stock on order placement
      for (const [pid, qty] of qtyByProduct.entries()) {
        const prod = productMap.get(pid);
        if (!prod) {
          throw new BadRequestException(`Product #${pid} was not found.`);
        }
        const customRate = rateMap.get(prod.id);
        const rate = customRate !== undefined ? customRate : Number(prod.sellingRate || 0);
        const taxPercent = Number(prod.taxPercent || 0);

        const inclUnitRate =
          isInclusiveTax || taxPercent <= 0
            ? Number(rate.toFixed(2))
            : Number((rate * (1 + taxPercent / 100)).toFixed(2));
        inclUnitRateByProduct.set(prod.id, inclUnitRate);

        const amount = Number((inclUnitRate * qty).toFixed(2));
        const exclLineSub =
          taxPercent > 0
            ? Number(((amount * 100) / (100 + taxPercent)).toFixed(2))
            : amount;
        const itemTax = Number((amount - exclLineSub).toFixed(2));

        subtotal += exclLineSub;
        totalTax += itemTax;
        grandTotalAccum += amount;

        orderItemsData.push({
          productId: prod.id,
          quantity: qty,
          freeQuantity: 0,
          rate,
          discount: 0,
          tax: itemTax,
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
      const roundedSubtotal = Number(subtotal.toFixed(2));
      const roundedTax = Number(totalTax.toFixed(2));
      const grandTotal = Number(grandTotalAccum.toFixed(2));
      const displayCustomerName = customer.contactPerson
        ? `${customer.name} (${customer.contactPerson})`
        : customer.name;

      const order = await tx.order.create({
        data: {
          orderNo,
          date: now,
          customerId: customer.id,
          customerName: displayCustomerName,
          customerPhone: customer.phone,
          userId: defaultUser.id,
          paymentModeId: fallbackMode?.id || null,
          orderType: 'SALE',
          orderSource: 'CATALOG',
          status: 'Pending',
          stockDeducted: false,
          subtotal: roundedSubtotal,
          discount: 0,
          tax: roundedTax,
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

      return {
        id: order.id,
        orderNo: order.orderNo,
        date: order.date,
        customerName: order.customerName,
        shopName: customer.name,
        contactPerson: customer.contactPerson || '',
        customerPhone: order.customerPhone,
        subtotal: Number(order.subtotal),
        tax: Number(order.tax),
        grandTotal: Number(order.grandTotal),
        items: order.items.map((it) => ({
          productId: it.productId,
          productName: it.product?.name || '',
          imageUrl: it.product?.imageUrl || null,
          unit: it.product?.unit?.shortCode || it.product?.unit?.name || '',
          quantity: Number(it.quantity),
          taxPercent: Number(it.product?.taxPercent || 0),
          rate: inclUnitRateByProduct.get(it.productId) ?? Number(it.rate),
          tax: Number(it.tax || 0),
          amount: Number(it.amount),
        })),
      };
    });
  }
}
