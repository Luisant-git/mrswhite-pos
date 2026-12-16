import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRawMaterialCategoryDto } from './dto/create-raw-material-category.dto';
import { UpdateRawMaterialCategoryDto } from './dto/update-raw-material-category.dto';

@Injectable()
export class RawMaterialCategoriesService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateRawMaterialCategoryDto) {
    const name = (dto.name || '').trim();
    if (!name) {
      throw new BadRequestException('Category name is required');
    }
    const existing = await this.prisma.rawMaterialCategory.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) {
      throw new BadRequestException('Material category already exists');
    }
    return this.prisma.rawMaterialCategory.create({
      data: { name },
    });
  }

  findAll() {
    return this.prisma.rawMaterialCategory.findMany({
      include: {
        _count: { select: { rawMaterials: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async update(id: number, dto: UpdateRawMaterialCategoryDto) {
    const existingCategory = await this.prisma.rawMaterialCategory.findUnique({ where: { id } });
    if (!existingCategory) {
      throw new NotFoundException(`Material category #${id} not found`);
    }
    const name = (dto.name || '').trim();
    if (!name) {
      throw new BadRequestException('Category name is required');
    }
    const duplicate = await this.prisma.rawMaterialCategory.findFirst({
      where: { id: { not: id }, name: { equals: name, mode: 'insensitive' } },
    });
    if (duplicate) {
      throw new BadRequestException('Another material category with this name already exists');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.rawMaterialCategory.update({
        where: { id },
        data: { name },
      });
      await tx.rawMaterial.updateMany({
        where: { categoryId: id },
        data: { materialType: name },
      });
      return updated;
    });
  }

  async remove(id: number) {
    const existing = await this.prisma.rawMaterialCategory.findUnique({
      where: { id },
      include: { _count: { select: { rawMaterials: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Material category #${id} not found`);
    }
    if (existing._count.rawMaterials > 0) {
      throw new BadRequestException(
        `Cannot delete "${existing.name}" because ${existing._count.rawMaterials} raw material(s) use it.`,
      );
    }
    return this.prisma.rawMaterialCategory.delete({ where: { id } });
  }
}
