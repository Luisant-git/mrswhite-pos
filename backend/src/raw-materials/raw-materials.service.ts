import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRawMaterialDto } from './dto/create-raw-material.dto';

@Injectable()
export class RawMaterialsService {
  constructor(private prisma: PrismaService) {}

  async create(createRawMaterialDto: CreateRawMaterialDto) {
    const existing = await this.prisma.rawMaterial.findUnique({ where: { code: createRawMaterialDto.code } });
    if (existing) {
      throw new BadRequestException('Raw Material Code already exists');
    }
    const resolved = await this.resolveCategoryFields(createRawMaterialDto);
    return this.prisma.rawMaterial.create({
      data: resolved,
      include: { unit: true, category: true },
    });
  }

  findAll(materialType?: string, categoryId?: number) {
    const where: any = {};
    if (categoryId) {
      where.categoryId = categoryId;
    } else if (materialType) {
      where.materialType = materialType;
    }
    return this.prisma.rawMaterial.findMany({
      where: Object.keys(where).length ? where : undefined,
      include: {
        unit: true,
        category: true,
        rawMaterialPurchaseItems: {
          orderBy: { id: 'desc' },
          take: 1
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  async update(id: number, updateRawMaterialDto: Partial<CreateRawMaterialDto>) {
    const resolved = await this.resolveCategoryFields(updateRawMaterialDto);
    return this.prisma.rawMaterial.update({
      where: { id },
      data: resolved,
      include: { unit: true, category: true },
    });
  }

  private async resolveCategoryFields<T extends Partial<CreateRawMaterialDto>>(dto: T): Promise<T> {
    const data: any = { ...dto };
    if (dto.categoryId !== undefined) {
      if (dto.categoryId === null) {
        data.categoryId = null;
        if (dto.materialType === undefined) data.materialType = '';
      } else {
        const cat = await this.prisma.rawMaterialCategory.findUnique({ where: { id: Number(dto.categoryId) } });
        if (!cat) {
          throw new BadRequestException('Selected material category not found');
        }
        data.categoryId = cat.id;
        data.materialType = cat.name;
      }
    }
    return data;
  }

  remove(id: number) {
    return this.prisma.rawMaterial.delete({
      where: { id }
    });
  }
}
