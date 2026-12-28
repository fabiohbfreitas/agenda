import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vite-plus/test';

import { SlotEventsService } from './slot-events.service.js';

describe('SlotEventsService', () => {
  it('streams only events for the subscribed username', async () => {
    const service = new SlotEventsService();
    const promise = firstValueFrom(service.stream('demo'));

    service.emit('other', 'slot.taken', '2026-12-30T12:00:00.000Z');
    service.emit('demo', 'slot.released', '2026-12-30T13:00:00.000Z');

    const event = await promise;
    expect(event).toEqual({
      type: 'slot.released',
      data: { startUtc: '2026-12-30T13:00:00.000Z', type: 'slot.released' },
    });
  });
});
