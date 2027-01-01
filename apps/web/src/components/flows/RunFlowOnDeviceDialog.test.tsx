import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ listFlows: vi.fn(), getFlow: vi.fn(), startFlowRun: vi.fn() }));
vi.mock('./api', () => api);
vi.mock('../../lib/navigation', () => ({ navigateTo: vi.fn(async () => 'soft') }));

import { RunFlowOnDeviceDialog } from './RunFlowOnDeviceDialog';

const device = { id: '11111111-1111-4111-8111-111111111111', hostname: 'pc-1', orgId: 'org-1' };
const flow = (id: string, input: Record<string, unknown>) => ({
  id,
  name: `Flow ${id}`,
  orgId: 'org-1',
  ownerScope: 'organization',
  definition: { version: 2, name: id, triggers: [], quietPeriodMinutes: 60, inputs: [], steps: [{ id: 's1', tool: 't', input }] },
});
const flows: Record<string, ReturnType<typeof flow>> = {
  a: flow('a', { deviceIds: ['{{trigger.device.id}}'] }),
  b: flow('b', {}),
};

describe('RunFlowOnDeviceDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listFlows.mockResolvedValue({
      flows: [
        { id: 'a', triggerType: 'manual', triggerTypes: ['manual'] },
        { id: 'b', triggerType: 'manual', triggerTypes: ['manual'] },
        { id: 'c', triggerType: 'event', triggerTypes: ['event'] },
      ],
      total: 3,
    });
    api.getFlow.mockImplementation(async (id: string) => ({ flow: flows[id] }));
    api.startFlowRun.mockResolvedValue({ runId: 'r1', duplicate: false });
  });

  it('offers only manual flows that act on the device, and starts the chosen one on it', async () => {
    render(<RunFlowOnDeviceDialog device={device} onClose={() => {}} />);
    fireEvent.click(await screen.findByTestId('run-flow-pick-a'));
    expect(screen.queryByTestId('run-flow-pick-b')).toBeNull();
    expect(api.getFlow).not.toHaveBeenCalledWith('c');
    expect(screen.getByTestId('flow-run-on-device')).toHaveTextContent('pc-1');
    expect(api.startFlowRun).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('flow-run-submit'));
    await waitFor(() => expect(api.startFlowRun).toHaveBeenCalledWith('a', { inputs: {}, deviceId: device.id }));
  });

  it('says so when no flow can run on a device', async () => {
    api.listFlows.mockResolvedValue({ flows: [], total: 0 });
    render(<RunFlowOnDeviceDialog device={device} onClose={() => {}} />);
    expect(await screen.findByTestId('run-flow-none')).toBeInTheDocument();
  });
});
