import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { IdParamDto } from '../common/dto/id-param.dto.js';
import { SaveSoldOrderDto } from './dto/save-sold-order.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}
  @Get()
  async findAll() { return { orders: await this.orders.findAll() }; }
  @Post()
  async create(@Body() input: SaveSoldOrderDto) { return { order: await this.orders.create(input) }; }
  @Put(':id')
  async update(@Param() { id }: IdParamDto, @Body() input: SaveSoldOrderDto) { return { order: await this.orders.update(id, input) }; }
  @Delete(':id') @HttpCode(204)
  async remove(@Param() { id }: IdParamDto) { await this.orders.remove(id); }
}
