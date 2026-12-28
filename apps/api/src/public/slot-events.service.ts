import { Injectable, type MessageEvent } from '@nestjs/common';
import { filter, map, Subject, type Observable } from 'rxjs';

export type SlotEventType = 'slot.taken' | 'slot.released' | 'availability.changed';

export interface SlotEvent {
  username: string;
  type: SlotEventType;
  startUtc?: string;
  date?: string;
}

@Injectable()
export class SlotEventsService {
  private readonly subject = new Subject<SlotEvent>();

  emit(username: string, type: SlotEventType, startUtc?: string, date?: string): void {
    this.subject.next({
      username,
      type,
      ...(startUtc ? { startUtc } : {}),
      ...(date ? { date } : {}),
    });
  }

  stream(username: string): Observable<MessageEvent> {
    return this.subject.asObservable().pipe(
      filter((event) => event.username === username),
      map((event) => ({
        type: event.type,
        data: {
          type: event.type,
          ...(event.startUtc ? { startUtc: event.startUtc } : {}),
          ...(event.date ? { date: event.date } : {}),
        },
      })),
    );
  }
}
