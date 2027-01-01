import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlowDocument } from '@breeze/shared';
import type { AuthContext } from '../../middleware/auth';

const rows = vi.hoisted(() => ({ value: [] as unknown[], reads: 0 }));
vi.mock('../../db', () => ({
  db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => { rows.reads++; return rows.value; } }) }) }) },
}));

import { manualRunDevice } from './manualRunDevice';

const DEVICE = '11111111-1111-4111-8111-111111111111';
const ORG = '22222222-2222-4222-8222-222222222222';
const auth = {} as AuthContext;
const doc = (input: Record<string, unknown>, triggers: unknown[] = []) =>
  ({ version: 2, name: 'x', triggers, quietPeriodMinutes: 60, inputs: [], steps: [{ id: 's1', tool: 't', input }] }) as unknown as FlowDocument;
const onDevice = doc({ deviceIds: ['{{trigger.device.id}}'] });

describe('manualRunDevice', () => {
  beforeEach(() => { rows.value = [{ id: DEVICE, hostname: 'pc-1', siteId: null }]; rows.reads = 0; });

  it('returns the device of the run organization', async () => {
    expect(await manualRunDevice(auth, ORG, onDevice, DEVICE)).toEqual({ ok: true, device: { id: DEVICE, hostname: 'pc-1', siteId: null } });
  });

  it('refuses a device that is not in the organization', async () => {
    rows.value = [];
    expect(await manualRunDevice(auth, ORG, onDevice, DEVICE)).toEqual({ ok: false, error: 'device_not_found' });
  });

  it('refuses a device outside the caller\'s device list without reading it', async () => {
    const bound = { allowedDeviceIds: [] } as unknown as AuthContext;
    expect(await manualRunDevice(bound, ORG, onDevice, DEVICE)).toEqual({ ok: false, error: 'device_not_found' });
    expect(rows.reads).toBe(0);
  });

  it('refuses a missing device', async () => {
    expect(await manualRunDevice(auth, ORG, onDevice, undefined)).toEqual({ ok: false, error: 'device_required' });
  });

  it('refuses a device the flow would ignore', async () => {
    expect(await manualRunDevice(auth, ORG, doc({}), DEVICE)).toEqual({ ok: false, error: 'device_not_supported' });
    const triggered = doc({ deviceIds: ['{{trigger.device.id}}'] }, [{ kind: 'event', eventType: 'device.enrolled', filter: {} }]);
    expect(await manualRunDevice(auth, ORG, triggered, DEVICE)).toEqual({ ok: false, error: 'device_not_supported' });
  });

  it('names the step that reads event data', async () => {
    expect(await manualRunDevice(auth, ORG, doc({ a: '{{trigger.payload.x}}' }), undefined)).toEqual({
      ok: false, error: 'trigger_fields_unavailable', fields: [{ stepId: 's1', field: 'trigger.payload.x' }],
    });
  });

  it('leaves other runs as they were', async () => {
    expect(await manualRunDevice(auth, ORG, doc({}), undefined)).toEqual({ ok: true });
  });
});
