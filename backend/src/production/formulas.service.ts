import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFormulaDto, UpdateFormulaDto } from './dto/formula.dto';

@Injectable()
export class FormulasService {
  constructor(private prisma: PrismaService) {}

  async getNextCode() {
    const formulas = await this.prisma.manufacturingFormula.findMany({
      select: { code: true },
    });
    let maxNum = 0;
    for (const f of formulas) {
      const m = String(f.code || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return { code: `FRM-${String(maxNum + 1).padStart(3, '0')}` };
  }

  async findAll() {
    return this.prisma.manufacturingFormula.findMany({
      include: {
        items: {
          include: {
            rawMaterial: {
              include: { unit: true },
            },
          },
        },
        products: {
          select: {
            id: true,
            code: true,
            name: true,
            packSize: true,
            packUnit: true,
            bottlesPerBox: true,
            currentStock: true,
          },
        },
      },
      orderBy: { id: 'desc' },
    });
  }

  async findOne(id: number) {
    const formula = await this.prisma.manufacturingFormula.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            rawMaterial: { include: { unit: true } },
          },
        },
        products: {
          include: {
            unit: true,
            packagingMaterials: {
              include: { rawMaterial: { include: { unit: true } } },
            },
          },
        },
      },
    });
    if (!formula) {
      throw new NotFoundException(`Formula #${id} not found`);
    }
    return formula;
  }

  async create(dto: CreateFormulaDto) {
    const code = (dto.code || '').trim() || (await this.getNextCode()).code;
    const name = dto.name.trim();
    const validItems = (dto.items || []).filter(i => Number(i.rawMaterialId) > 0 && Number(i.quantity) > 0);
    if (validItems.length === 0) {
      throw new BadRequestException('Please add at least one raw material to the formula.');
    }

    try {
      return await this.prisma.manufacturingFormula.create({
        data: {
          code,
          name,
          bulkUnit: dto.bulkUnit || 'Ltr',
          standardBatchQty: dto.standardBatchQty || 1000,
          notes: dto.notes,
          items: {
            create: validItems.map(i => ({
              rawMaterialId: Number(i.rawMaterialId),
              quantity: Number(i.quantity),
              notes: i.notes,
            })),
          },
        },
        include: {
          items: { include: { rawMaterial: { include: { unit: true } } } },
          products: true,
        },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new BadRequestException('Formula code or name already exists.');
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateFormulaDto) {
    const existing = await this.prisma.manufacturingFormula.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Formula #${id} not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.items !== undefined) {
        const validItems = dto.items.filter(i => Number(i.rawMaterialId) > 0 && Number(i.quantity) > 0);
        if (validItems.length === 0) {
          throw new BadRequestException('Please keep at least one raw material in the formula.');
        }
        await tx.manufacturingFormulaItem.deleteMany({ where: { formulaId: id } });
      }

      try {
        return await tx.manufacturingFormula.update({
          where: { id },
          data: {
            ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.bulkUnit !== undefined ? { bulkUnit: dto.bulkUnit } : {}),
            ...(dto.standardBatchQty !== undefined ? { standardBatchQty: dto.standardBatchQty } : {}),
            ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
            ...(dto.items !== undefined
              ? {
                  items: {
                    create: dto.items
                      .filter(i => Number(i.rawMaterialId) > 0 && Number(i.quantity) > 0)
                      .map(i => ({
                        rawMaterialId: Number(i.rawMaterialId),
                        quantity: Number(i.quantity),
                        notes: i.notes,
                      })),
                  },
                }
              : {}),
          },
          include: {
            items: { include: { rawMaterial: { include: { unit: true } } } },
            products: true,
          },
        });
      } catch (error: any) {
        if (error?.code === 'P2002') {
          throw new BadRequestException('Formula code or name already exists.');
        }
        throw error;
      }
    });
  }

  async remove(id: number) {
    return this.prisma.manufacturingFormula.delete({ where: { id } });
  }
}
