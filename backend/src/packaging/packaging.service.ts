import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePackagingDto } from './dto/create-packaging.dto';

@Injectable()
export class PackagingService {
  constructor(private prisma: PrismaService) {}

  async getNextCode() {
    const entries = await this.prisma.packagingEntry.findMany({
      select: { packageNo: true },
    });
    let maxNum = 0;
    for (const e of entries) {
      const m = String(e.packageNo || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return { packageNo: `PKG-${String(maxNum + 1).padStart(4, '0')}` };
  }

  async findAll(query?: { batchId?: string; fromDate?: string; toDate?: string }) {
    const where: any = {};
    if (query?.batchId) {
      where.batchId = Number(query.batchId);
    }
    if (query?.fromDate || query?.toDate) {
      where.date = {};
      if (query.fromDate) where.date.gte = new Date(query.fromDate);
      if (query.toDate) {
        const end = new Date(query.toDate);
        end.setHours(23, 59, 59, 999);
        where.date.lte = end;
      }
    }

    return this.prisma.packagingEntry.findMany({
      where,
      include: {
        batch: {
          include: { formula: true },
        },
        items: {
          include: {
            product: { include: { unit: true } },
            materialsUsed: {
              include: { rawMaterial: { include: { unit: true } } },
            },
          },
        },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });
  }

  async findOne(id: number) {
    const entry = await this.prisma.packagingEntry.findUnique({
      where: { id },
      include: {
        batch: {
          include: {
            formula: true,
            inputs: { include: { rawMaterial: { include: { unit: true } } } },
          },
        },
        items: {
          include: {
            product: { include: { unit: true } },
            materialsUsed: {
              include: { rawMaterial: { include: { unit: true } } },
            },
          },
        },
      },
    });
    if (!entry) {
      throw new NotFoundException(`Packaging entry #${id} not found`);
    }
    return entry;
  }

  async create(dto: CreatePackagingDto) {
    const validItems = (dto.items || []).filter(i => Number(i.productId) > 0 && Number(i.totalBottles) > 0);
    if (validItems.length === 0) {
      throw new BadRequestException('Please add at least one product row with quantity > 0.');
    }

    const packageNo = (dto.packageNo || '').trim() || (await this.getNextCode()).packageNo;
    const extraWastage = Number(dto.wastageQty || 0);

    return this.prisma.$transaction(async (tx) => {
      let batch: any = null;
      if (dto.batchId) {
        batch = await tx.productionBatch.findUnique({ where: { id: Number(dto.batchId) } });
        if (!batch) {
          throw new NotFoundException(`Production Batch #${dto.batchId} not found.`);
        }
        if (batch.productionMode !== 'BULK') {
          throw new BadRequestException('Only Bulk Production batches can be packaged.');
        }
      }

      // Compute totals
      const totalBulkUsed = validItems.reduce((sum, item) => sum + Number(item.bulkUsed || 0), 0);
      const totalBottles = validItems.reduce((sum, item) => sum + Number(item.totalBottles || 0), 0);
      const totalBoxes = validItems.reduce((sum, item) => sum + Number(item.boxesCount || 0), 0);

      // Check batch remaining balance
      if (batch) {
        const availableBulk =
          Number(batch.producedQty || 0) - Number(batch.packagedQty || 0) - Number(batch.wastageQty || 0);
        if (totalBulkUsed + extraWastage > availableBulk + 0.001) {
          throw new BadRequestException(
            `Packaging quantity (${(totalBulkUsed + extraWastage).toFixed(2)} ${batch.bulkUnit}) exceeds available batch balance (${availableBulk.toFixed(2)} ${batch.bulkUnit}).`,
          );
        }
      }

      // Aggregate packaging raw material usage (bottles, boxes, caps, labels) to validate stocks
      const rmQtyNeeded = new Map<number, number>();
      for (const item of validItems) {
        for (const mat of item.materialsUsed || []) {
          if (Number(mat.rawMaterialId) > 0 && Number(mat.quantityUsed) > 0) {
            const rmId = Number(mat.rawMaterialId);
            rmQtyNeeded.set(rmId, (rmQtyNeeded.get(rmId) || 0) + Number(mat.quantityUsed));
          }
        }
      }

      const rmIds = Array.from(rmQtyNeeded.keys());
      const rawMaterials = rmIds.length
        ? await tx.rawMaterial.findMany({
            where: { id: { in: rmIds } },
            include: { unit: true },
          })
        : [];
      const rmMap = new Map(rawMaterials.map(r => [r.id, r]));

      for (const [rmId, needed] of rmQtyNeeded.entries()) {
        const rm = rmMap.get(rmId);
        if (!rm) {
          throw new BadRequestException(`Packaging Raw Material #${rmId} not found.`);
        }
        const available = Number(rm.currentStock || 0);
        if (needed > available + 0.0001) {
          throw new BadRequestException(
            `Insufficient stock for "${rm.name}". Needed: ${needed} ${rm.unit?.shortCode || ''}, Available: ${available} ${rm.unit?.shortCode || ''}.`,
          );
        }
      }

      // Fetch product records to determine stockCountMode & names
      const productIds = Array.from(new Set(validItems.map(i => Number(i.productId))));
      const products = await tx.product.findMany({ where: { id: { in: productIds } } });
      const productMap = new Map(products.map(p => [p.id, p]));

      let totalPackagingCost = 0;
      const itemCreates = validItems.map(item => {
        const prod = productMap.get(Number(item.productId));
        if (!prod) {
          throw new BadRequestException(`Product #${item.productId} not found.`);
        }
        const boxesCount = Number(item.boxesCount || 0);
        const totalItemBottles = Number(item.totalBottles || 0);
        const stockQtyAdded =
          item.stockQtyAdded !== undefined && item.stockQtyAdded > 0
            ? Number(item.stockQtyAdded)
            : prod.stockCountMode === 'BOXES'
              ? boxesCount
              : totalItemBottles;

        const validMats = (item.materialsUsed || []).filter(
          m => Number(m.rawMaterialId) > 0 && Number(m.quantityUsed) > 0,
        );

        const materialCreates = validMats.map(m => {
          const rm = rmMap.get(Number(m.rawMaterialId))!;
          const rate = Number(rm.purchaseRate || 0);
          const qtyUsed = Number(m.quantityUsed);
          const cost = Number((qtyUsed * rate).toFixed(4));
          totalPackagingCost += cost;
          return {
            rawMaterialId: rm.id,
            materialRole: m.materialRole || 'BOTTLE',
            quantityUsed: qtyUsed,
            rate,
            cost,
          };
        });

        return {
          productId: prod.id,
          packSize: Number(item.packSize || 0),
          packUnit: item.packUnit || 'ML',
          bulkPerUnit: Number(item.bulkPerUnit || 0),
          bottlesPerBox: Number(item.bottlesPerBox || 1),
          boxesCount,
          looseBottles: Number(item.looseBottles || 0),
          totalBottles: totalItemBottles,
          bulkUsed: Number(item.bulkUsed || 0),
          stockQtyAdded,
          materialsUsed: {
            create: materialCreates,
          },
        };
      });

      const entry = await tx.packagingEntry.create({
        data: {
          packageNo,
          date: new Date(dto.date),
          batchId: batch ? batch.id : null,
          notes: dto.notes,
          totalBulkUsed: Number(totalBulkUsed.toFixed(4)),
          totalBottles,
          totalBoxes,
          totalPackagingCost: Number(totalPackagingCost.toFixed(4)),
          items: {
            create: itemCreates,
          },
        },
        include: {
          batch: true,
          items: {
            include: {
              product: { include: { unit: true } },
              materialsUsed: { include: { rawMaterial: { include: { unit: true } } } },
            },
          },
        },
      });

      // 1. Deduct packaging raw materials stock
      for (const [rmId, needed] of rmQtyNeeded.entries()) {
        await tx.rawMaterial.update({
          where: { id: rmId },
          data: { currentStock: { decrement: needed } },
        });
      }

      // 2. Credit finished product stocks + add stock ledger transactions
      const refBatchPart = batch ? ` (${batch.batchNo})` : '';
      for (const createdItem of entry.items) {
        const qtyAdded = Number(createdItem.stockQtyAdded || 0);
        if (qtyAdded > 0) {
          const updatedProd = await tx.product.update({
            where: { id: createdItem.productId },
            data: { currentStock: { increment: qtyAdded } },
          });
          await tx.stockTransaction.create({
            data: {
              productId: createdItem.productId,
              type: 'ADJUSTMENT',
              quantityIn: qtyAdded,
              balance: updatedProd.currentStock,
              reference: `Packaging ${packageNo}${refBatchPart}`,
              date: new Date(dto.date),
            },
          });
        }
      }

      // 3. Optionally save product defaults when employee checks "Save as default pack rule"
      for (const item of validItems) {
        if (item.saveAsProductDefault) {
          await tx.productPackagingMaterial.deleteMany({
            where: { productId: Number(item.productId) },
          });
          const defaultMats = (item.materialsUsed || [])
            .filter(m => Number(m.rawMaterialId) > 0 && Number(m.quantityUsed) > 0)
            .map(m => {
              const role = m.materialRole || 'BOTTLE';
              const basis = m.basis || (role === 'BOX' ? 'PER_BOX' : 'PER_BOTTLE');
              const denom = basis === 'PER_BOX' ? Math.max(1, Number(item.boxesCount || 1)) : Math.max(1, Number(item.totalBottles || 1));
              const qtyPerBasis = m.qtyPerBasis !== undefined ? Number(m.qtyPerBasis) : Number((Number(m.quantityUsed) / denom).toFixed(4));
              return {
                rawMaterialId: Number(m.rawMaterialId),
                materialRole: role,
                basis,
                quantity: qtyPerBasis > 0 ? qtyPerBasis : 1,
              };
            });
          await tx.product.update({
            where: { id: Number(item.productId) },
            data: {
              packSize: Number(item.packSize || 0),
              packUnit: item.packUnit || 'ML',
              bottlesPerBox: Number(item.bottlesPerBox || 1),
              ...(batch?.formulaId ? { formulaId: batch.formulaId } : {}),
              isManufacturingProduct: true,
              packagingMaterials: defaultMats.length > 0 ? { create: defaultMats } : undefined,
            },
          });
        }
      }

      // 4. Update batch packagedQty, wastageQty, and status
      if (batch) {
        const newPackaged = Number(batch.packagedQty || 0) + totalBulkUsed;
        const newWastage = Number(batch.wastageQty || 0) + extraWastage;
        const remaining = Number(batch.producedQty || 0) - newPackaged - newWastage;
        const nextStatus = remaining <= 0.001 ? 'COMPLETED' : 'PARTIALLY_PACKED';
        await tx.productionBatch.update({
          where: { id: batch.id },
          data: {
            packagedQty: Number(newPackaged.toFixed(4)),
            wastageQty: Number(newWastage.toFixed(4)),
            status: nextStatus,
          },
        });
      }

      return entry;
    });
  }

  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.packagingEntry.findUnique({
        where: { id },
        include: {
          batch: true,
          items: {
            include: { materialsUsed: true },
          },
        },
      });
      if (!existing) {
        throw new NotFoundException(`Packaging entry #${id} not found`);
      }

      // 1. Restore packaging raw materials stock
      for (const item of existing.items) {
        for (const mat of item.materialsUsed) {
          await tx.rawMaterial.update({
            where: { id: mat.rawMaterialId },
            data: { currentStock: { increment: Number(mat.quantityUsed) } },
          });
        }

        // 2. Deduct finished product stock + log reversal
        const qtyAdded = Number(item.stockQtyAdded || 0);
        if (qtyAdded > 0) {
          const updatedProd = await tx.product.update({
            where: { id: item.productId },
            data: { currentStock: { decrement: qtyAdded } },
          });
          await tx.stockTransaction.create({
            data: {
              productId: item.productId,
              type: 'ADJUSTMENT',
              quantityOut: qtyAdded,
              balance: updatedProd.currentStock,
              reference: `Packaging Reversed ${existing.packageNo}`,
              date: new Date(),
            },
          });
        }
      }

      // 3. Restore batch packagedQty & status
      if (existing.batchId && existing.batch) {
        const newPackaged = Math.max(0, Number(existing.batch.packagedQty || 0) - Number(existing.totalBulkUsed || 0));
        const produced = Number(existing.batch.producedQty || 0);
        const wastage = Number(existing.batch.wastageQty || 0);
        const remaining = produced - newPackaged - wastage;
        const nextStatus =
          produced <= 0
            ? 'IN_PROGRESS'
            : remaining <= 0.001
              ? 'COMPLETED'
              : newPackaged > 0
                ? 'PARTIALLY_PACKED'
                : 'READY_TO_PACK';

        await tx.productionBatch.update({
          where: { id: existing.batchId },
          data: {
            packagedQty: Number(newPackaged.toFixed(4)),
            status: nextStatus,
          },
        });
      }

      return tx.packagingEntry.delete({ where: { id } });
    });
  }
}
