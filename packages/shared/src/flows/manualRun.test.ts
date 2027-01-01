import { describe, expect, it } from 'vitest';
import type { FlowDocument } from '../validators/flows';
import { manualRunNeeds } from './manualRun';

const doc = (steps: unknown[], triggers: unknown[] = []) =>
  ({ version: 2, name: 'x', triggers, quietPeriodMinutes: 60, inputs: [], steps }) as unknown as FlowDocument;
const step = (input: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ id: 's1', tool: 't', input, ...extra });

describe('manualRunNeeds', () => {
  it('asks for a device when a step reads it', () => {
    expect(manualRunNeeds(doc([step({ deviceIds: ['{{trigger.device.id}}'] })]))).toEqual({ device: true, unavailable: [] });
    expect(manualRunNeeds(doc([step({}, { when: "trigger.device.hostname == 'a'" })])).device).toBe(true);
  });

  it('names the step and field for event data, once each', () => {
    const needs = manualRunNeeds(doc([step({ a: '{{trigger.payload.reenrollment}}', b: 'x {{trigger.payload.reenrollment}}' })]));
    expect(needs.unavailable).toEqual([{ stepId: 's1', field: 'trigger.payload.reenrollment' }]);
  });

  it('reads expressions, but not what exists() only asks about', () => {
    expect(manualRunNeeds(doc([step({}, { when: 'trigger.event.type == "x"' })])).unavailable).toHaveLength(1);
    expect(manualRunNeeds(doc([step({}, { when: 'exists(trigger.payload)' })])).unavailable).toEqual([]);
  });

  it('allows the fields every manual run has', () => {
    expect(manualRunNeeds(doc([step({ a: '{{trigger.orgId}} {{trigger.firedAt}} {{trigger.kind}}' })]))).toEqual({ device: false, unavailable: [] });
  });

  it('does not judge a flow that has triggers', () => {
    const triggered = doc([step({ a: '{{trigger.device.id}} {{trigger.payload.x}}' })], [{ kind: 'event', eventType: 'device.enrolled', filter: {} }]);
    expect(manualRunNeeds(triggered)).toEqual({ device: false, unavailable: [] });
  });
});
