import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductionDto } from './dto/create-production.dto';
import { CreateProductionBatchDto, UpdateProductionBatchDto } from './dto/batch-production.dto';

function computeBatchStatus(
  productionMode: string,
  producedQty: number,
  packagedQty: number,
  wastageQty: number,
): string {
  if (producedQty <= 0) return 'IN_PROGRESS';
  if (productionMode === 'DIRECT') return 'COMPLETED';
  const remaining = producedQty - packagedQty - wastageQty;
  if (remaining <= 0.001) return 'COMPLETED';
  if (packagedQty > 0) return 'PARTIALLY_PACKED';
  return 'READY_TO_PACK';
}

function decorateBatch(batch: any) {
  const producedQty = Number(batch.producedQty || 0);
  const packagedQty = Number(batch.packagedQty || 0);
  const wastageQty = Number(batch.wastageQty || 0);
  const remainingQty = Math.max(0, Number((producedQty - packagedQty - wastageQty).toFixed(4)));
  return {
    ...batch,
    producedQty,
    packagedQty,
    wastageQty,
    remainingQty,
    totalMaterialCost: Number(batch.totalMaterialCost || 0),
    costPerBulkUnit: producedQty > 0 ? Number((Number(batch.totalMaterialCost || 0) / producedQty).toFixed(4)) : 0,
  };
}

@Injectable()
export class ProductionService {
  constructor(private prisma: PrismaService) {}

  // ------------------------------------------------------------------
  // NEW BATCH PRODUCTION APIs (Multi-Raw-Material Bulk & Direct)
  // ------------------------------------------------------------------

  async getNextBatchCode() {
    const batches = await this.prisma.productionBatch.findMany({
      select: { batchNo: true },
    });
    let maxNum = 0;
    for (const b of batches) {
      const match = String(b.batchNo || '').match(/(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    }
    return { batchNo: `BCH-${String(maxNum + 1).padStart(4, '0')}` };
  }

  async createBatch(dto: CreateProductionBatchDto) {
    const productionMode = dto.productionMode || (dto.finishedProductId ? 'DIRECT' : 'BULK');
    const validInputs = (dto.inputs || []).filter(i => Number(i.rawMaterialId) > 0 && Number(i.quantity) > 0);
    if (validInputs.length === 0) {
      throw new BadRequestException('Please add at least one raw material with a valid quantity.');
    }
    if (productionMode === 'DIRECT' && !dto.finishedProductId) {
      throw new BadRequestException('Finished Product is required.');
    }

    const batchNo = (dto.batchNo || '').trim() || (await this.getNextBatchCode()).batchNo;
    const producedQty = Number(dto.producedQty || 0);
    const wastageQty = Number(dto.wastageQty || 0);

    return this.prisma.$transaction(async (tx) => {
      let resolvedProductName = (dto.bulkProductName || '').trim();
      let resolvedUnit = dto.bulkUnit || 'Pcs';
      if (dto.finishedProductId) {
        const finishedProd = await tx.product.findUnique({
          where: { id: dto.finishedProductId },
          include: { unit: true },
        });
        if (!finishedProd) {
          throw new BadRequestException('Selected Finished Product not found.');
        }
        if (!resolvedProductName) resolvedProductName = finishedProd.name;
        if (!dto.bulkUnit) resolvedUnit = finishedProd.unit?.shortCode || finishedProd.unit?.name || 'Pcs';
      }
      if (!resolvedProductName) {
        throw new BadRequestException('Product Name is required.');
      }
      // Aggregate requested raw materials to validate stock accurately
      const qtyByMaterial = new Map<number, number>();
      for (const inp of validInputs) {
        const rmId = Number(inp.rawMaterialId);
        qtyByMaterial.set(rmId, (qtyByMaterial.get(rmId) || 0) + Number(inp.quantity));
      }

      const rmIds = Array.from(qtyByMaterial.keys());
      const rawMaterials = await tx.rawMaterial.findMany({
        where: { id: { in: rmIds } },
        include: { unit: true },
      });
      const rmMap = new Map(rawMaterials.map(r => [r.id, r]));

      for (const [rmId, needed] of qtyByMaterial.entries()) {
        const rm = rmMap.get(rmId);
        if (!rm) {
          throw new BadRequestException(`Raw Material #${rmId} not found.`);
        }
        const available = Number(rm.currentStock || 0);
        if (needed > available + 0.0001) {
          throw new BadRequestException(
            `Insufficient stock for "${rm.name}". Needed: ${needed} ${rm.unit?.shortCode || ''}, Available: ${available} ${rm.unit?.shortCode || ''}.`,
          );
        }
      }

      let totalMaterialCost = 0;
      const inputCreates = validInputs.map(inp => {
        const rm = rmMap.get(Number(inp.rawMaterialId))!;
        const qty = Number(inp.quantity);
        const rate = Number(rm.purchaseRate || 0);
        const cost = Number((qty * rate).toFixed(4));
        totalMaterialCost += cost;
        return {
          rawMaterialId: rm.id,
          quantity: qty,
          rate,
          cost,
        };
      });

      const status = computeBatchStatus(productionMode, producedQty, 0, wastageQty);

      const batch = await tx.productionBatch.create({
        data: {
          batchNo,
          date: new Date(dto.date),
          workName: dto.workName.trim(),
          productionMode,
          formulaId: dto.formulaId || null,
          bulkProductName: resolvedProductName,
          bulkUnit: resolvedUnit,
          producedQty,
          packagedQty: 0,
          wastageQty,
          finishedProductId: productionMode === 'DIRECT' ? dto.finishedProductId || null : null,
          status,
          totalMaterialCost: Number(totalMaterialCost.toFixed(4)),
          notes: dto.notes,
          inputs: {
            create: inputCreates,
          },
        },
        include: {
          formula: true,
          finishedProduct: { include: { unit: true } },
          inputs: { include: { rawMaterial: { include: { unit: true } } } },
          packagingEntries: true,
        },
      });

      // Deduct raw material stock
      for (const [rmId, needed] of qtyByMaterial.entries()) {
        await tx.rawMaterial.update({
          where: { id: rmId },
          data: { currentStock: { decrement: needed } },
        });
      }

      // If DIRECT mode and producedQty > 0, credit finished product stock immediately
      if (productionMode === 'DIRECT' && dto.finishedProductId && producedQty > 0) {
        const product = await tx.product.update({
          where: { id: dto.finishedProductId },
          data: { currentStock: { increment: producedQty } },
        });
        await tx.stockTransaction.create({
          data: {
            productId: dto.finishedProductId,
            type: 'ADJUSTMENT',
            quantityIn: producedQty,
            balance: product.currentStock,
            reference: `Production ${batchNo} - ${dto.workName}`,
            date: new Date(dto.date),
          },
        });
      }

      return decorateBatch(batch);
    });
  }

  async findAllBatches(query?: { readyToPack?: string; status?: string; fromDate?: string; toDate?: string }) {
    const where: any = {};
    if (query?.status) {
      where.status = query.status;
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

    const batches = await this.prisma.productionBatch.findMany({
      where,
      include: {
        formula: {
          include: {
            products: {
              include: {
                unit: true,
                packagingMaterials: { include: { rawMaterial: { include: { unit: true } } } },
              },
            },
          },
        },
        finishedProduct: { include: { unit: true } },
        inputs: {
          include: { rawMaterial: { include: { unit: true } } },
        },
        packagingEntries: {
          include: {
            items: { include: { product: true } },
          },
          orderBy: { id: 'desc' },
        },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });

    const decorated = batches.map(decorateBatch);
    if (query?.readyToPack === 'true') {
      return decorated.filter(b => b.productionMode === 'BULK' && b.remainingQty > 0.001);
    }
    return decorated;
  }

  async findOneBatch(id: number) {
    const batch = await this.prisma.productionBatch.findUnique({
      where: { id },
      include: {
        formula: {
          include: {
            products: {
              include: {
                unit: true,
                packagingMaterials: { include: { rawMaterial: { include: { unit: true } } } },
              },
            },
          },
        },
        finishedProduct: { include: { unit: true } },
        inputs: {
          include: { rawMaterial: { include: { unit: true } } },
        },
        packagingEntries: {
          include: {
            items: {
              include: {
                product: { include: { unit: true } },
                materialsUsed: { include: { rawMaterial: { include: { unit: true } } } },
              },
            },
          },
          orderBy: { id: 'desc' },
        },
      },
    });
    if (!batch) {
      throw new NotFoundException(`Production batch #${id} not found`);
    }
    return decorateBatch(batch);
  }

  async updateBatch(id: number, dto: UpdateProductionBatchDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.productionBatch.findUnique({
        where: { id },
        include: { finishedProduct: true },
      });
      if (!existing) {
        throw new NotFoundException(`Production batch #${id} not found`);
      }

      const newProducedQty = dto.producedQty !== undefined ? Number(dto.producedQty) : Number(existing.producedQty);
      const newWastageQty = dto.wastageQty !== undefined ? Number(dto.wastageQty) : Number(existing.wastageQty);
      const packagedQty = Number(existing.packagedQty || 0);

      if (newProducedQty + 0.001 < packagedQty + newWastageQty) {
        throw new BadRequestException(
          `Produced quantity (${newProducedQty}) cannot be less than already packaged + wastage (${packagedQty + newWastageQty}).`,
        );
      }

      const status = computeBatchStatus(existing.productionMode, newProducedQty, packagedQty, newWastageQty);

      const updated = await tx.productionBatch.update({
        where: { id },
        data: {
          ...(dto.date !== undefined ? { date: new Date(dto.date) } : {}),
          ...(dto.workName !== undefined ? { workName: dto.workName.trim() } : {}),
          ...(dto.bulkProductName !== undefined ? { bulkProductName: dto.bulkProductName.trim() } : {}),
          ...(dto.bulkUnit !== undefined ? { bulkUnit: dto.bulkUnit } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          producedQty: newProducedQty,
          wastageQty: newWastageQty,
          status,
        },
        include: {
          formula: true,
          finishedProduct: { include: { unit: true } },
          inputs: { include: { rawMaterial: { include: { unit: true } } } },
          packagingEntries: true,
        },
      });

      if (existing.productionMode === 'DIRECT' && existing.finishedProductId) {
        const delta = newProducedQty - Number(existing.producedQty || 0);
        if (Math.abs(delta) > 0.0001) {
          const prod = await tx.product.update({
            where: { id: existing.finishedProductId },
            data: { currentStock: { increment: delta } },
          });
          await tx.stockTransaction.create({
            data: {
              productId: existing.finishedProductId,
              type: 'ADJUSTMENT',
              quantityIn: delta > 0 ? delta : 0,
              quantityOut: delta < 0 ? Math.abs(delta) : 0,
              balance: prod.currentStock,
              reference: `Production Update ${existing.batchNo}`,
              date: new Date(),
            },
          });
        }
      }

      return decorateBatch(updated);
    });
  }

  async removeBatch(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.productionBatch.findUnique({
        where: { id },
        include: { inputs: true, packagingEntries: true },
      });
      if (!existing) {
        throw new NotFoundException(`Production batch #${id} not found`);
      }
      if (existing.packagingEntries.length > 0) {
        throw new BadRequestException(
          'Cannot delete batch because packaging entries exist for it. Delete the packaging entries first.',
        );
      }

      for (const inp of existing.inputs) {
        await tx.rawMaterial.update({
          where: { id: inp.rawMaterialId },
          data: { currentStock: { increment: Number(inp.quantity) } },
        });
      }

      if (existing.productionMode === 'DIRECT' && existing.finishedProductId && Number(existing.producedQty) > 0) {
        const qty = Number(existing.producedQty);
        const prod = await tx.product.update({
          where: { id: existing.finishedProductId },
          data: { currentStock: { decrement: qty } },
        });
        await tx.stockTransaction.create({
          data: {
            productId: existing.finishedProductId,
            type: 'ADJUSTMENT',
            quantityOut: qty,
            balance: prod.currentStock,
            reference: `Production Deleted ${existing.batchNo}`,
            date: new Date(),
          },
        });
      }

      return tx.productionBatch.delete({ where: { id } });
    });
  }

  // ------------------------------------------------------------------
  // LEGACY PRODUCTION APIs (Preserved for backward compatibility)
  // ------------------------------------------------------------------

  async create(createProductionDto: CreateProductionDto) {
    const { date, workName, rawMaterialId, intakeQuantity, finishedProductId, outcomeQuantity } = createProductionDto;

    return this.prisma.$transaction(async (tx) => {
      const production = await tx.production.create({
        data: {
          date: new Date(date),
          workName,
          rawMaterialId,
          intakeQuantity,
          finishedProductId,
          outcomeQuantity,
        },
      });

      await tx.rawMaterial.update({
        where: { id: rawMaterialId },
        data: { currentStock: { decrement: intakeQuantity } },
      });

      if (Number(outcomeQuantity) > 0) {
        const finishedProduct = await tx.product.update({
          where: { id: finishedProductId },
          data: { currentStock: { increment: outcomeQuantity } },
        });

        await tx.stockTransaction.create({
          data: {
            productId: finishedProductId,
            type: 'ADJUSTMENT',
            quantityIn: outcomeQuantity,
            balance: finishedProduct.currentStock,
            reference: `Production Outcome - ${workName}`,
            date: new Date(date),
          },
        });
      }

      return production;
    });
  }

  findAll() {
    return this.prisma.production.findMany({
      include: {
        rawMaterial: true,
        finishedProduct: true,
      },
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: number) {
    const production = await this.prisma.production.findUnique({
      where: { id },
      include: {
        rawMaterial: true,
        finishedProduct: true,
      },
    });
    if (!production) {
      throw new NotFoundException('Production entry not found');
    }
    return production;
  }

  async update(id: number, updateData: { outcomeQuantity: number }) {
    return this.prisma.$transaction(async (tx) => {
      const oldProduction = await tx.production.findUnique({
        where: { id },
        include: { finishedProduct: true },
      });

      if (!oldProduction) {
        throw new NotFoundException('Production entry not found');
      }

      const delta = Number(updateData.outcomeQuantity) - Number(oldProduction.outcomeQuantity);

      if (delta === 0) {
        return oldProduction;
      }

      const production = await tx.production.update({
        where: { id },
        data: { outcomeQuantity: updateData.outcomeQuantity },
      });

      const finishedProduct = await tx.product.update({
        where: { id: oldProduction.finishedProductId },
        data: { currentStock: { increment: delta } },
      });

      await tx.stockTransaction.create({
        data: {
          productId: oldProduction.finishedProductId,
          type: 'ADJUSTMENT',
          quantityIn: delta > 0 ? delta : 0,
          quantityOut: delta < 0 ? Math.abs(delta) : 0,
          balance: finishedProduct.currentStock,
          reference: `Production Outcome Update - ${oldProduction.workName}`,
          date: new Date(),
        },
      });

      return production;
    });
  }

  async remove(id: number) {
    return this.prisma.$transaction(async (tx) => {
      const oldProduction = await tx.production.findUnique({ where: { id } });
      if (!oldProduction) {
        throw new NotFoundException('Production entry not found');
      }
      await tx.rawMaterial.update({
        where: { id: oldProduction.rawMaterialId },
        data: { currentStock: { increment: Number(oldProduction.intakeQuantity) } },
      });
      if (Number(oldProduction.outcomeQuantity) > 0) {
        const prod = await tx.product.update({
          where: { id: oldProduction.finishedProductId },
          data: { currentStock: { decrement: Number(oldProduction.outcomeQuantity) } },
        });
        await tx.stockTransaction.create({
          data: {
            productId: oldProduction.finishedProductId,
            type: 'ADJUSTMENT',
            quantityOut: Number(oldProduction.outcomeQuantity),
            balance: prod.currentStock,
            reference: `Production Reversed - ${oldProduction.workName}`,
            date: new Date(),
          },
        });
      }
      return tx.production.delete({ where: { id } });
    });
  }
}
