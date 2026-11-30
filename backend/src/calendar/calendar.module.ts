import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CalendarNote, CalendarNoteSchema } from './calendar-note.entity.js';
import { CalendarController } from './calendar.controller.js';
import { CalendarService } from './calendar.service.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: CalendarNote.name, schema: CalendarNoteSchema }])],
  controllers: [CalendarController], providers: [CalendarService],
})
export class CalendarModule {}
