import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ProductsModule } from './products/products.module';
import { CategoriesModule } from './categories/categories.module';
import { BrandsModule } from './brands/brands.module';
import { SuppliersModule } from './suppliers/suppliers.module';
import { CustomersModule } from './customers/customers.module';
import { UnitsModule } from './units/units.module';
import { PaymentModesModule } from './payment-modes/payment-modes.module';
import { PaymentTypesModule } from './payment-types/payment-types.module';
import { ExpenseCategoriesModule } from './expense-categories/expense-categories.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { PurchasesModule } from './purchases/purchases.module';
import { SalesModule } from './sales/sales.module';
import { SupplierPaymentsModule } from './supplier-payments/supplier-payments.module';
import { CustomerReceiptsModule } from './customer-receipts/customer-receipts.module';
import { SettingsModule } from './settings/settings.module';
import { PurchaseReturnsModule } from './purchase-returns/purchase-returns.module';
import { SalesReturnsModule } from './sales-returns/sales-returns.module';
import { ExpensesModule } from './expenses/expenses.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { ReportsModule } from './reports/reports.module';
import { TaxesModule } from './taxes/taxes.module';
import { ProductionModule } from './production/production.module';
import { PackagingModule } from './packaging/packaging.module';
import { RawMaterialPurchasesModule } from './raw-material-purchases/raw-material-purchases.module';
import { RawMaterialsModule } from './raw-materials/raw-materials.module';
import { RawMaterialCategoriesModule } from './raw-material-categories/raw-material-categories.module';
import { PublicCatalogModule } from './public-catalog/public-catalog.module';
import { RolesModule } from './roles/roles.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ConfigModule } from '@nestjs/config';
import { join } from 'path';
import { EstimationsModule } from './estimations/estimations.module';
import { OrdersModule } from './orders/orders.module';
import { ServiceItemsModule } from './service-items/service-items.module';
import { ServiceSalesModule } from './service-sales/service-sales.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'uploads'),
      serveRoot: '/uploads/',
    }),
    ProductsModule, 
    CategoriesModule, 
    BrandsModule, 
    SuppliersModule, 
    CustomersModule, 
    UnitsModule, 
    PaymentModesModule, 
    PaymentTypesModule,
    ExpenseCategoriesModule, 
    PrismaModule, 
    UsersModule, 
    AuthModule, 
    DashboardModule, 
    PurchasesModule, 
    SalesModule, 
    SupplierPaymentsModule, 
    CustomerReceiptsModule, 
    SettingsModule,
    PurchaseReturnsModule,
    SalesReturnsModule,
    ExpensesModule,
    WhatsappModule,
    ReportsModule,
    TaxesModule,
    ProductionModule,
    PackagingModule,
    RawMaterialPurchasesModule,
    RawMaterialsModule,
    RawMaterialCategoriesModule,
    PublicCatalogModule,
    RolesModule,
    EstimationsModule,
    OrdersModule,
    ServiceItemsModule,
    ServiceSalesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
