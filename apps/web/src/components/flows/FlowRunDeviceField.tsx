import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import '@/lib/i18n';
import { fetchWithAuth } from '../../stores/auth';

const PAGE_LIMIT = 50;

interface Candidate {
  id: string;
  hostname: string;
}

/**
 * The device of a run started by hand (#16097): one of the run organization's
 * devices, found by name. The server checks the choice again.
 */
export function FlowRunDeviceField({
  orgId,
  value,
  onChange,
}: {
  orgId: string;
  value: string;
  onChange: (deviceId: string) => void;
}) {
  const { t } = useTranslation('flows');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Candidate[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ limit: String(PAGE_LIMIT), orgId });
      if (query.trim()) params.set('search', query.trim());
      try {
        const res = await fetchWithAuth(`/devices?${params.toString()}`, { orgIdOverride: orgId, signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { data?: Candidate[] };
        setRows(Array.isArray(body.data) ? body.data : []);
        setFailed(false);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.warn('[FlowRunDeviceField] could not load devices', err);
        setFailed(true);
      }
    }, query ? 250 : 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [orgId, query]);

  return (
    <div className="space-y-1">
      <label className="text-sm font-medium" htmlFor="flow-run-device">{t('run.device')}</label>
      <input
        type="search"
        aria-label={t('run.deviceSearch')}
        placeholder={t('run.deviceSearch')}
        data-testid="flow-run-device-search"
        className="w-full rounded border bg-background p-2 text-sm"
        value={query}
        onChange={(e) => {
          // A choice the new results do not show must not be sent unseen.
          onChange('');
          setQuery(e.target.value);
        }}
      />
      <select
        id="flow-run-device"
        data-testid="flow-run-device"
        className="w-full rounded border bg-background p-2 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{t('run.selectDevice')}</option>
        {rows.map((d) => <option key={d.id} value={d.id}>{d.hostname}</option>)}
      </select>
      {failed && <p role="alert" className="text-xs text-destructive">{t('run.devicesFailed')}</p>}
    </div>
  );
}
