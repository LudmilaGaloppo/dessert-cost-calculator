import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CalendarService } from './calendar.service.js';
import { SaveCalendarNoteDto } from './dto/save-calendar-note.dto.js';
import { IdParamDto } from '../common/dto/id-param.dto.js';

@Controller('notes')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}
  @Get()
  async findAll() { return { notes: await this.calendar.findAll() }; }
  @Post()
  async create(@Body() input: SaveCalendarNoteDto) { return { note: await this.calendar.create(input) }; }
  @Put(':id')
  async update(@Param() { id }: IdParamDto, @Body() input: SaveCalendarNoteDto) { return { note: await this.calendar.update(id, input) }; }
  @Delete(':id') @HttpCode(204)
  async remove(@Param() { id }: IdParamDto) { await this.calendar.remove(id); }
}
