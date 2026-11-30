import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { CalendarNote as NoteData } from '@dessert-cost/shared';
import { CalendarNote } from './calendar-note.entity.js';
import type { SaveCalendarNoteDto } from './dto/save-calendar-note.dto.js';

function toNote(document: CalendarNote & { _id: { toString(): string } }): NoteData {
  return { id: document._id.toString(), title: document.title, content: document.content, date: document.date ?? null, color: document.color, pinned: document.pinned };
}

@Injectable()
export class CalendarService {
  constructor(@InjectModel(CalendarNote.name) private readonly notes: Model<CalendarNote>) {}

  async findAll(): Promise<NoteData[]> {
    return (await this.notes.find().sort({ pinned: -1, _id: -1 }).lean().exec()).map(toNote);
  }

  async create(input: SaveCalendarNoteDto): Promise<NoteData> {
    return toNote(await this.notes.create(input));
  }

  async update(id: string, input: SaveCalendarNoteDto): Promise<NoteData> {
    const document = await this.notes.findByIdAndUpdate(id, { $set: input }, { returnDocument: 'after', runValidators: true }).lean().exec();
    if (!document) throw new NotFoundException('La nota no existe.');
    return toNote(document);
  }

  async remove(id: string): Promise<void> {
    if (!await this.notes.findByIdAndDelete(id).lean().exec()) throw new NotFoundException('La nota no existe.');
  }
}
