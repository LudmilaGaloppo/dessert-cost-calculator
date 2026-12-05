import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SoldOrder, SoldOrderSchema } from './sold-order.entity.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: SoldOrder.name, schema: SoldOrderSchema }])],
  controllers: [OrdersController], providers: [OrdersService],
})
export class OrdersModule {}
