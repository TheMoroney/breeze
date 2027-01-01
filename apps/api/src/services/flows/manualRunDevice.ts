/**
 * #16097 — the device of a run started by hand. The check is here, on the
 * server, so the web app, the API and AI tools all go through it.
 */
import { and, eq } from 'drizzle-orm';
import { flowTriggersOf, manualRunNeeds, type FlowDocument } from '@breeze/shared';
import { db } from '../../db';
import { devices } from '../../db/schema';
import type { AuthContext } from '../../middleware/auth';
import type { FlowTriggerScope } from './triggerScope';

export type ManualRunDeviceRefusal =
  | { ok: false; error: 'device_required' | 'device_not_supported' | 'device_not_found' }
  | { ok: false; error: 'trigger_fields_unavailable'; fields: Array<{ stepId: string; field: string }> };

export type ManualRunDeviceResult = { ok: true; device?: FlowTriggerScope['device'] } | ManualRunDeviceRefusal;

/**
 * Decides before anything is written whether `deviceId` (or its absence) fits
 * the publication, and reads the device in the run org. A device outside the
 * org, or outside the caller's device list, answers exactly like a missing one.
 */
export async function manualRunDevice(
  auth: AuthContext,
  orgId: string,
  doc: FlowDocument,
  deviceId: string | undefined,
): Promise<ManualRunDeviceResult> {
  const needs = manualRunNeeds(doc);
  if (needs.unavailable.length > 0) return { ok: false, error: 'trigger_fields_unavailable', fields: needs.unavailable };
  if (deviceId === undefined) return needs.device ? { ok: false, error: 'device_required' } : { ok: true };
  // A flow that never reads the device would run on its own targets instead: refuse, never ignore.
  if (!needs.device || flowTriggersOf(doc).length > 0) return { ok: false, error: 'device_not_supported' };
  if (auth.allowedDeviceIds !== undefined && !auth.allowedDeviceIds.includes(deviceId)) {
    return { ok: false, error: 'device_not_found' };
  }
  const [row] = await db
    .select({ id: devices.id, hostname: devices.hostname, siteId: devices.siteId })
    .from(devices)
    .where(and(eq(devices.id, deviceId), eq(devices.orgId, orgId)))
    .limit(1);
  if (!row) return { ok: false, error: 'device_not_found' };
  return { ok: true, device: { id: row.id, hostname: row.hostname, siteId: row.siteId ?? null } };
}
