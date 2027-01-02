import { useState, useEffect, useCallback } from 'react';
import { Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime, formatTime } from '@/lib/dateTimeFormat';
import { fetchWithAuth } from '../../stores/auth';
import { useDeviceTimezone } from './deviceTimezone';

export type ActiveSession = {
  id: string;
  username: string;
  sessionType: 'console' | 'rdp' | 'ssh' | 'other' | null;
  osSessionId: string | null;
  loginAt: string | null;
  idleMinutes: number | null;
  activityState: 'active' | 'idle' | 'locked' | 'away' | 'disconnected' | null;
  lastActivityAt: string | null;
  updatedAt: string | null;
};

// The session that best represents "the user at this device": the least idle
// one that is connected and unlocked, with the console winning a tie. Locked
// sessions count only when none is unlocked, and disconnected ones only when
// there is no other.
export function selectIdleSession(sessions: ActiveSession[]): ActiveSession | null {
  const connected = sessions.filter((s) => s.activityState !== 'disconnected');
  const unlocked = connected.filter((s) => s.activityState !== 'locked');
  const pool = unlocked.length > 0 ? unlocked : connected.length > 0 ? connected : sessions;
  const idle = (s: ActiveSession) => s.idleMinutes ?? Number.MAX_SAFE_INTEGER;
  const consoleFirst = (s: ActiveSession) => (s.sessionType === 'console' ? 0 : 1);
  return [...pool].sort((a, b) => idle(a) - idle(b) || consoleFirst(a) - consoleFirst(b))[0] ?? null;
}

function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.floor(totalMinutes % 60);
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

export function formatIdle(session: ActiveSession | null, t?: (key: string) => string): string {
  if (!session) return '—';
  const idle = session.idleMinutes;
  if (session.activityState === 'locked') {
    const locked = t?.('deviceUserIdleStat.locked') ?? 'Locked';
    return idle !== null && idle !== undefined && idle >= 1 ? `${locked} · ${formatDuration(idle)}` : locked;
  }
  if (idle === null || idle === undefined) return t?.('deviceUserIdleStat.notMeasured') ?? 'Not measured';
  if (idle < 1) return t?.('deviceUserIdleStat.active') ?? 'Active';
  return formatDuration(idle);
}

// When the session's values were last reported by the agent.
export function reportedAt(session: ActiveSession | null, timeZone: string | undefined): string | null {
  if (!session?.updatedAt) return null;
  const date = new Date(session.updatedAt);
  return isNaN(date.getTime()) ? null : formatDateTime(date, { timeZone });
}

function tooltip(sessions: ActiveSession[], t: (key: string, options?: Record<string, unknown>) => string, timeZone: string | undefined): string | undefined {
  if (sessions.length === 0) return undefined;
  const lines = sessions.map(
    (s) => `${s.username} (${s.sessionType ?? t('deviceUserIdleStat.unknown')}): ${formatIdle(s, t)}`
  );
  const updatedAt = sessions
    .map((s) => s.updatedAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .pop();
  if (updatedAt) {
    const d = new Date(updatedAt);
    if (!isNaN(d.getTime())) {
      lines.push(t('deviceUserIdleStat.asOf', { time: formatTime(d, { timeZone, hour: '2-digit', minute: '2-digit' }) }));
    }
  }
  return lines.join('\n');
}

// The agent reports sessions every few minutes; re-reading once a minute keeps
// an open page within a minute of the last report.
export const IDLE_REFRESH_MS = 60_000;

type DeviceUserIdleStatProps = {
  deviceId: string;
  deviceStatus?: string;
};

export default function DeviceUserIdleStat({ deviceId, deviceStatus }: DeviceUserIdleStatProps) {
  const { t } = useTranslation('devices');
  const timezone = useDeviceTimezone();
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [error, setError] = useState(false);

  const fetchSessions = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetchWithAuth(`/devices/${deviceId}/sessions/active`);
      if (signal?.aborted) return;
      if (!res.ok) {
        setError(true);
        return;
      }
      const body = await res.json();
      if (signal?.aborted) return;
      setSessions(body?.data?.activeUsers ?? []);
      setError(false);
    } catch {
      if (!signal?.aborted) setError(true);
    }
  }, [deviceId]);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    void fetchSessions(controller.signal);
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchSessions(controller.signal);
    }, IDLE_REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [fetchSessions]);

  const selected = selectIdleSession(sessions);
  // An offline device's stored value describes the past, not the user now.
  const offline = deviceStatus === 'offline' && selected !== null;
  const value = offline ? t('deviceUserIdleStat.offline') : formatIdle(selected, t);
  const reported = offline ? reportedAt(selected, timezone) : null;
  // Decided from the data, not the rendered text, so it holds in every locale.
  const muted =
    !offline && (selected === null || (selected.activityState !== 'locked' && selected.idleMinutes == null));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-1.5 text-xs font-medium text-muted-foreground">
        <Timer className="mt-px h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0">{t('deviceUserIdleStat.label')}</span>
      </div>
      {error ? (
        // Distinct from the legitimate "—" empty state: a fetch failure is
        // interactive (click to retry) and labelled, so a tech can tell
        // "no active session" apart from "couldn't load".
        <button
          type="button"
          onClick={() => { setError(false); void fetchSessions(); }}
          title={t('deviceUserIdleStat.retryTitle')}
          aria-label={t('deviceUserIdleStat.retryAria')}
          className="mt-auto self-start pt-1 text-lg font-semibold text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground"
        >
          —
        </button>
      ) : (
        <div className="mt-auto pt-1" title={tooltip(sessions, t, timezone)}>
          <p className={`text-lg font-semibold ${muted || offline ? 'text-muted-foreground/60' : ''}`}>{value}</p>
          {reported && (
            <p className="text-xs text-muted-foreground">
              {t('deviceUserIdleStat.lastReported', { value: formatIdle(selected, t), time: reported })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
