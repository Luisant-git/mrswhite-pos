import { Injectable } from '@nestjs/common';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CustomersService {
  constructor(private prisma: PrismaService) {}

  create(createCustomerDto: CreateCustomerDto) {
    const { productRates, ...data } = createCustomerDto;
    return this.prisma.customer.create({
      data: {
        ...data,
        productRates: productRates?.length ? {
          create: productRates
        } : undefined
      },
      include: {
        productRates: {
          include: {
            product: true
          }
        }
      }
    });
  }

  findAll() {
    return this.prisma.customer.findMany({
      orderBy: { id: 'desc' },
      include: {
        productRates: {
          include: {
            product: true
          }
        }
      }
    });
  }

  findOne(id: number) {
    return this.prisma.customer.findUnique({
      where: { id },
      include: {
        productRates: {
          include: {
            product: true
          }
        }
      }
    });
  }

  async update(id: number, updateCustomerDto: UpdateCustomerDto) {
    const { productRates, ...data } = updateCustomerDto;
    
    if (productRates) {
      await this.prisma.customerProductRate.deleteMany({ where: { customerId: id } });
    }

    return this.prisma.customer.update({
      where: { id },
      data: {
        ...data,
        productRates: productRates?.length ? {
          create: productRates
        } : undefined
      },
      include: {
        productRates: {
          include: {
            product: true
          }
        }
      }
    });
  }

  remove(id: number) {
    return this.prisma.customer.delete({
      where: { id },
    });
  }

  async getCustomerRates(customerId: number) {
    return this.prisma.customerProductRate.findMany({
      where: { customerId },
      include: { product: true },
      orderBy: { productId: 'asc' },
    });
  }

  async upsertCustomerRate(customerId: number, productId: number, rate: number) {
    const numericRate = Number(rate) || 0;
    if (numericRate <= 0) {
      await this.prisma.customerProductRate.deleteMany({
        where: { customerId, productId },
      });
      return null;
    }
    return this.prisma.customerProductRate.upsert({
      where: {
        customerId_productId: { customerId, productId },
      },
      update: { rate: numericRate },
      create: { customerId, productId, rate: numericRate },
    });
  }

  async setCustomerRates(customerId: number, rates: { productId: number; rate: number }[], replaceAll = true) {
    if (replaceAll) {
      const rateMap = new Map<number, number>();
      for (const item of rates) {
        const pid = Number(item.productId);
        const rate = Number(item.rate);
        if (pid > 0 && rate > 0) {
          rateMap.set(pid, rate);
        }
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.customerProductRate.deleteMany({ where: { customerId } });
        if (rateMap.size > 0) {
          await tx.customerProductRate.createMany({
            data: Array.from(rateMap.entries()).map(([productId, rate]) => ({
              customerId,
              productId,
              rate,
            })),
          });
        }
      });
      return this.getCustomerRates(customerId);
    }
    const results = [];
    for (const item of rates) {
      const pid = Number(item.productId);
      if (pid > 0) {
        const res = await this.upsertCustomerRate(customerId, pid, Number(item.rate));
        if (res) results.push(res);
      }
    }
    return results;
  }
}
