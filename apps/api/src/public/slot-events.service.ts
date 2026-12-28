import { Injectable, type MessageEvent } from '@nestjs/common';
import { filter, map, Subject, type Observable } from 'rxjs';

export type SlotEventType = 'slot.taken' | 'slot.released';

export interface SlotEvent {
  username: string;
  type: SlotEventType;
  startUtc: string;
}

@Injectable()
export class SlotEventsService {
  private readonly subject = new Subject<SlotEvent>();

  emit(username: string, type: SlotEventType, startUtc: string): void {
    this.subject.next({ username, type, startUtc });
  }

  stream(username: string): Observable<MessageEvent> {
    return this.subject.asObservable().pipe(
      filter((event) => event.username === username),
      map((event) => ({
        type: event.type,
        data: { startUtc: event.startUtc, type: event.type },
      })),
    );
  }
}
