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

  // 5. Customers (1 counter + 4 retail shop customers for Customer Catalog login testing)
  const customerSeed = [
    { name: 'Cash Customer', contactPerson: 'Counter', phone: '0000000000', address: 'Counter', state: '33 - Tamil Nadu' },
    { name: 'Sri Murugan Super Market', contactPerson: 'Murugan', phone: '9876543210', address: 'Main Road, Salem', state: '33 - Tamil Nadu' },
    { name: 'Lakshmi Stores', contactPerson: 'Karthik', phone: '9842012345', address: 'Bus Stand Road, Krishnagiri', state: '33 - Tamil Nadu' },
    { name: 'Balaji Traders', contactPerson: 'Balaji', phone: '9443056789', address: 'Market Street, Dharmapuri', state: '33 - Tamil Nadu' },
    { name: 'Annapoorna Departmental Store', contactPerson: 'Senthil Kumar', phone: '9894011223', address: 'Gandhi Road, Hosur', state: '33 - Tamil Nadu' },
  ];

  const customers: Record<string, any> = {};
  for (const c of customerSeed) {
    const existing = await prisma.customer.findFirst({ where: { name: c.name } });
    if (existing) {
      customers[c.name] = existing.contactPerson
        ? existing
        : await prisma.customer.update({ where: { id: existing.id }, data: { contactPerson: c.contactPerson } });
    } else {
      customers[c.name] = await prisma.customer.create({ data: c });
    }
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

  // Customer-wise fixed rate examples (for Customer Catalog rate override testing)
  const customerRateSeed = [
    { customerName: 'Sri Murugan Super Market', productCode: '19', rate: 55 },
    { customerName: 'Sri Murugan Super Market', productCode: '18', rate: 29 },
    { customerName: 'Lakshmi Stores', productCode: '17', rate: 68 },
    { customerName: 'Annapoorna Departmental Store', productCode: '20', rate: 104 },
  ];
  for (const cr of customerRateSeed) {
    await prisma.customerProductRate.upsert({
      where: {
        customerId_productId: {
          customerId: customers[cr.customerName].id,
          productId: products[cr.productCode].id,
        },
      },
      update: { rate: cr.rate },
      create: {
        customerId: customers[cr.customerName].id,
        productId: products[cr.productCode].id,
        rate: cr.rate,
      },
    });
  }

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

  // 10. Sample Customer Catalog Bulk Orders (for Sales > Customer Orders)
  if ((await prisma.order.count({ where: { orderSource: 'CATALOG' } })) === 0) {
    await prisma.order.create({
      data: {
        orderNo: 'CORD-00001',
        date: new Date(),
        customerId: customers['Sri Murugan Super Market'].id,
        customerName: 'Sri Murugan Super Market (Murugan)',
        customerPhone: '9876543210',
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        orderType: 'SALE',
        orderSource: 'CATALOG',
        status: 'Pending',
        stockDeducted: false,
        subtotal: 2520,
        discount: 0,
        tax: 0,
        grandTotal: 2520,
        notes: 'Bulk retail order',
        items: {
          create: [
            { productId: products['19'].id, quantity: 30, freeQuantity: 0, rate: 55, discount: 0, tax: 0, amount: 1650 },
            { productId: products['18'].id, quantity: 30, freeQuantity: 0, rate: 29, discount: 0, tax: 0, amount: 870 },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        orderNo: 'CORD-00002',
        date: new Date(),
        customerId: customers['Lakshmi Stores'].id,
        customerName: 'Lakshmi Stores (Karthik)',
        customerPhone: '9842012345',
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        orderType: 'SALE',
        orderSource: 'CATALOG',
        status: 'Pending',
        stockDeducted: false,
        subtotal: 3400,
        discount: 0,
        tax: 0,
        grandTotal: 3400,
        items: {
          create: [
            { productId: products['17'].id, quantity: 50, freeQuantity: 0, rate: 68, discount: 0, tax: 0, amount: 3400 },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        orderNo: 'CORD-00003',
        date: new Date(),
        customerId: customers['Balaji Traders'].id,
        customerName: 'Balaji Traders (Balaji)',
        customerPhone: '9443056789',
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        orderType: 'SALE',
        orderSource: 'CATALOG',
        status: 'Pending',
        stockDeducted: false,
        subtotal: 1910,
        discount: 0,
        tax: 0,
        grandTotal: 1910,
        items: {
          create: [
            { productId: products['14'].id, quantity: 50, freeQuantity: 0, rate: 38.2, discount: 0, tax: 0, amount: 1910 },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        orderNo: 'CORD-00004',
        date: new Date(),
        customerId: customers['Annapoorna Departmental Store'].id,
        customerName: 'Annapoorna Departmental Store (Senthil Kumar)',
        customerPhone: '9894011223',
        userId: admin.id,
        paymentModeId: paymentModes.Cash.id,
        orderType: 'SALE',
        orderSource: 'CATALOG',
        status: 'Pending',
        stockDeducted: false,
        subtotal: 2080,
        discount: 0,
        tax: 0,
        grandTotal: 2080,
        items: {
          create: [
            { productId: products['20'].id, quantity: 20, freeQuantity: 0, rate: 104, discount: 0, tax: 0, amount: 2080 },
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
