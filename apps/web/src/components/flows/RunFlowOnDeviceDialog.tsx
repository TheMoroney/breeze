import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import '@/lib/i18n';
import { manualRunNeeds, type FlowDetailDto } from '@breeze/shared';
import { Dialog } from '../shared/Dialog';
import { getFlow, listFlows } from './api';
import { FlowRunDialog } from './FlowRunDialog';

/** Flows the button can start: enabled, run by hand only, and acting on the triggering device. */
async function loadDeviceFlows(orgId: string): Promise<FlowDetailDto[]> {
  const { flows } = await listFlows({ orgId, status: 'enabled', limit: 100 });
  const manual = flows.filter((f) => (f.triggerTypes ?? [f.triggerType]).every((type) => type === 'manual'));
  const details = await Promise.all(manual.map(async (f) => (await getFlow(f.id)).flow));
  return details.filter((flow) => {
    const needs = manualRunNeeds(flow.definition);
    return needs.device && needs.unavailable.length === 0;
  });
}

export function RunFlowOnDeviceDialog({
  device,
  onClose,
}: {
  device: { id: string; hostname: string; orgId: string };
  onClose: () => void;
}) {
  const { t } = useTranslation('flows');
  const [flows, setFlows] = useState<FlowDetailDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<FlowDetailDto | null>(null);

  useEffect(() => {
    let current = true;
    loadDeviceFlows(device.orgId).then(
      (rows) => { if (current) setFlows(rows); },
      (err) => {
        console.warn('[RunFlowOnDeviceDialog] could not load flows', err);
        if (current) setFailed(true);
      },
    );
    return () => { current = false; };
  }, [device.orgId]);

  if (chosen) return <FlowRunDialog open flow={chosen} device={device} onClose={onClose} />;

  return (
    <Dialog open onClose={onClose} title={t('run.title')} maxWidth="md" className="p-6">
      <div className="space-y-4" data-testid="run-flow-on-device">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t('run.title')}</h2>
          <p className="break-words text-sm text-muted-foreground">{device.hostname}</p>
        </div>
        {failed && <p role="alert" className="text-sm text-destructive">{t('run.flowsFailed')}</p>}
        {!failed && flows === null && <p role="status" className="text-sm text-muted-foreground">{t('run.flowsLoading')}</p>}
        {flows?.length === 0 && <p className="text-sm text-muted-foreground" data-testid="run-flow-none">{t('run.noDeviceFlows')}</p>}
        {flows && flows.length > 0 && (
          <ul className="space-y-1">
            {flows.map((flow) => (
              <li key={flow.id}>
                <button
                  type="button"
                  data-testid={`run-flow-pick-${flow.id}`}
                  className="w-full break-words rounded border px-3 py-2 text-left text-sm hover:bg-muted"
                  onClick={() => setChosen(flow)}
                >
                  {flow.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end">
          <button type="button" className="rounded border px-3 py-1.5 text-sm" onClick={onClose}>{t('actions.cancel')}</button>
        </div>
      </div>
    </Dialog>
  );
}
