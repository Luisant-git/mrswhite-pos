import 'dotenv/config';
import { PrismaClient, TransactionType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = (
  process.env.DATABASE_URL || 'postgresql://postgres:root@localhost:5432/mrswhite-pos?schema=public'
).replace(/^"|"$/g, '');

const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding local POS & Order App data...');

  // 1. Role & User
  const role = await prisma.role.upsert({
    where: { name: 'Admin' },
    update: {},
    create: { name: 'Admin', permissions: ['ALL'] },
  });

  const hashedPassword = await bcrypt.hash('password', 10);
  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: hashedPassword,
      name: 'Mrs. White Admin',
      roleId: role.id,
    },
  });

  // 2. Settings
  await prisma.settings.upsert({
    where: { id: 1 },
    update: {
      shopName: 'MRS. WHITE HOME CARE CLEANING PRODUCTS PVT LTD',
      currencySymbol: '₹',
      enableTax: true,
      taxType: 'exclusive',
      enableCustomerWiseRate: true,
      estimationShowGst: true,
      invoicePrefix: 'INV-',
    },
    create: {
      id: 1,
      shopName: 'MRS. WHITE HOME CARE CLEANING PRODUCTS PVT LTD',
      shopAddress: '3/246A, Reddiyar Thoppu, Kallavi R.F, Bargur Industrial Park, Krishnagiri DT, TN',
      phone: '9791661239',
      gstin: '33AAUCM0008R1Z2',
      state: '33 - Tamil Nadu',
      currencySymbol: '₹',
      currencyPosition: 'before',
      invoicePrefix: 'INV-',
      enableTax: true,
      taxType: 'exclusive',
      enableCustomerWiseRate: true,
      estimationShowGst: true,
      bankName: 'ICICI BANK',
      bankAccountNo: '407305005363',
      bankBranchIfsc: 'ICIC0004073',
    },
  });

  // 3. Payment Modes
  const paymentModes: Record<string, any> = {};
  for (const name of ['Cash', 'Credit', 'UPI', 'Bank Transfer']) {
    paymentModes[name] = await prisma.paymentMode.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  // 4. Units, Categories, Brand, Taxes
  const units: Record<string, any> = {};
  for (const u of [
    { name: 'Liters', shortCode: 'Ltr' },
    { name: 'Pieces', shortCode: 'Pcs' },
    { name: 'Kilograms', shortCode: 'Kg' },
  ]) {
    units[u.shortCode] = await prisma.unit.upsert({
      where: { name: u.name },
      update: {},
      create: u,
    });
  }

  const catLiquids = await prisma.category.upsert({
    where: { name: 'Cleaning Liquids' },
    update: {},
    create: { name: 'Cleaning Liquids' },
  });
  const catCombos = await prisma.category.upsert({
    where: { name: 'Combo Packs' },
    update: {},
    create: { name: 'Combo Packs' },
  });
  const brand = await prisma.brand.upsert({
    where: { name: 'Mrs. White' },
    update: {},
    create: { name: 'Mrs. White' },
  });

  if ((await prisma.tax.count()) === 0) {
    await prisma.tax.createMany({
      data: [
        { name: 'GST 5%', rate: 5 },
        { name: 'GST 12%', rate: 12 },
        { name: 'GST 18%', rate: 18 },
      ],
    });
  }

  for (const name of ['Electricity Bill', 'Shop Rent', 'Maintenance', 'Miscellaneous']) {
    await prisma.expenseCategory.upsert({ where: { name }, update: {}, create: { name } });
  }

  // 5. Customers
  const customerSeed = [
    { name: 'Cash Customer', phone: '0000000000', address: 'Counter', state: '33 - Tamil Nadu' },
    { name: 'Sri Murugan Super Market', phone: '9876543210', address: 'Main Road, Salem', state: '33 - Tamil Nadu' },
    { name: 'Lakshmi Stores', phone: '9842012345', address: 'Bus Stand Road, Krishnagiri', state: '33 - Tamil Nadu' },
    { name: 'Balaji Traders', phone: '9443056789', address: 'Market Street, Dharmapuri', state: '33 - Tamil Nadu' },
  ];

  const customers: Record<string, any> = {};
  for (const c of customerSeed) {
    const existing = await prisma.customer.findFirst({ where: { name: c.name } });
    customers[c.name] = existing || (await prisma.customer.create({ data: c }));
  }

  // 6. Products (including 1 out-of-stock item with currentStock = 0)
  const productSeed = [
    { name: 'TC 250 ML', code: '18', hsnCode: '3808', unitId: units.Ltr.id, categoryId: catLiquids.id, brandId: brand.id, purchaseRate: 22, sellingRate: 32.2, wholesaleRate: 30, mrp: 45, taxPercent: 18, currentStock: 120 },
    { name: 'TC 500 ML', code: '19', hsnCode: '3808', unitId: units.Ltr.id, categoryId: catLiquids.id, brandId: brand.id, purchaseRate: 40, sellingRate: 59.4, wholesaleRate: 55, mrp: 80, taxPercent: 18, currentStock: 85 },
    { name: '150 COMBO PACK', code: '20', hsnCode: '3808', unitId: units.Pcs.id, categoryId: catCombos.id, brandId: brand.id, purchaseRate: 80, sellingRate: 110.2, wholesaleRate: 102, mrp: 150, taxPercent: 18, currentStock: 12 },
    { name: 'FLOOR CLEANER 500 ML', code: '17', hsnCode: '3808', unitId: units.Ltr.id, categoryId: catLiquids.id, brandId: brand.id, purchaseRate: 48, sellingRate: 72, wholesaleRate: 66, mrp: 95, taxPercent: 18, currentStock: 50 },
    { name: 'BLEACHING POWDER 700 GM', code: '14', hsnCode: '3808', unitId: units.Pcs.id, categoryId: catLiquids.id, brandId: brand.id, purchaseRate: 25, sellingRate: 38.2, wholesaleRate: 35, mrp: 50, taxPercent: 12, currentStock: 25 },
    { name: 'SOAP OIL 01 LTR', code: '13', hsnCode: '3808', unitId: units.Pcs.id, categoryId: catLiquids.id, brandId: brand.id, purchaseRate: 36, sellingRate: 55, wholesaleRate: 50, mrp: 75, taxPercent: 18, currentStock: 0 },
  ];

  const products: Record<string, any> = {};
  for (const p of productSeed) {
    products[p.code] = await prisma.product.upsert({
      where: { code: p.code },
      update: {},
      create: p,
    });
  }

  // Customer-wise fixed rate example
  await prisma.customerProductRate.upsert({
    where: {
      customerId_productId: {
        customerId: customers['Sri Murugan Super Market'].id,
        productId: products['19'].id,
      },
    },
    update: {},
    create: {
      customerId: customers['Sri Murugan Super Market'].id,
      productId: products['19'].id,
      rate: 55,
    },
  });

  // 7. Sample Sales Invoices (for Sales Invoices tab)
  if ((await prisma.sale.count()) === 0) {
    const s1 = await prisma.sale.create({
      data: {
        invoiceNo: 'INV-00001',
        date: new Date(),
        customerId: customers['Cash Customer'].id,
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        subtotal: 64.4,
        tax: 11.59,
        discount: 0,
        grandTotal: 75.99,
        items: {
          create: [
            { productId: products['18'].id, quantity: 2, freeQuantity: 0, rate: 32.2, tax: 11.59, amount: 75.99 },
          ],
        },
      },
    });
    await prisma.stockTransaction.create({
      data: { productId: products['18'].id, type: TransactionType.SALE, quantityOut: 2, balance: 120, reference: s1.invoiceNo },
    });

    const s2 = await prisma.sale.create({
      data: {
        invoiceNo: 'INV-00002',
        date: new Date(),
        customerId: customers['Sri Murugan Super Market'].id,
        userId: admin.id,
        paymentModeId: paymentModes.Credit.id,
        subtotal: 220.4,
        tax: 39.67,
        discount: 0,
        grandTotal: 260.07,
        items: {
          create: [
            { productId: products['20'].id, quantity: 2, freeQuantity: 0, rate: 110.2, tax: 39.67, amount: 260.07 },
          ],
        },
      },
    });
    await prisma.stockTransaction.create({
      data: { productId: products['20'].id, type: TransactionType.SALE, quantityOut: 2, balance: 12, reference: s2.invoiceNo },
    });
  }

  // 8. Sample Estimation (for Estimation List tab)
  if ((await prisma.estimation.count()) === 0) {
    await prisma.estimation.create({
      data: {
        estimationNo: 'EST-00001',
        date: new Date(),
        customerId: customers['Lakshmi Stores'].id,
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        subtotal: 144,
        discount: 0,
        grandTotal: 144,
        status: 'Pending',
        items: {
          create: [
            { productId: products['17'].id, quantity: 2, freeQuantity: 0, rate: 72, discount: 0, amount: 144 },
          ],
        },
      },
    });
  }

  // 9. Sample Pending Mobile Orders (for SalesList > Orders, EstimationList > Orders, and Order App)
  if ((await prisma.order.count()) === 0) {
    await prisma.order.create({
      data: {
        orderNo: 'ORD-00001',
        date: new Date(),
        customerId: customers['Sri Murugan Super Market'].id,
        userId: admin.id,
        paymentModeId: paymentModes.Credit.id,
        orderType: 'SALE',
        status: 'Pending',
        subtotal: 165,
        discount: 0,
        tax: 29.7,
        grandTotal: 194.7,
        notes: 'Deliver morning batch',
        items: {
          create: [
            { productId: products['19'].id, quantity: 3, freeQuantity: 0, rate: 55, tax: 29.7, amount: 194.7 },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        orderNo: 'ORD-00002',
        date: new Date(),
        customerId: customers['Balaji Traders'].id,
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        orderType: 'SALE',
        status: 'Pending',
        subtotal: 144,
        discount: 0,
        tax: 25.92,
        grandTotal: 169.92,
        notes: 'Counter pickup',
        items: {
          create: [
            { productId: products['17'].id, quantity: 2, freeQuantity: 0, rate: 72, tax: 25.92, amount: 169.92 },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        orderNo: 'ORD-00003',
        date: new Date(),
        customerId: customers['Lakshmi Stores'].id,
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        orderType: 'ESTIMATION',
        status: 'Pending',
        subtotal: 220.4,
        discount: 0,
        tax: 39.67,
        grandTotal: 260.07,
        notes: 'Send rate estimation',
        items: {
          create: [
            { productId: products['20'].id, quantity: 2, freeQuantity: 0, rate: 110.2, tax: 39.67, amount: 260.07 },
          ],
        },
      },
    });
  }

  console.log('Seed complete! Login -> username: admin | password: password');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
