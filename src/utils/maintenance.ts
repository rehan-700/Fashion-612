import { StorePublicConfig } from '../types';

export interface MaintenanceStatus {
  active: boolean;
  untilMs: number | null;
  remainingMs: number;
  countdownText: string;
  message: string;
}

export const DEFAULT_MAINTENANCE_MESSAGE =
  'We are currently updating products. You can browse styles freely — purchasing will resume shortly.';

/**
 * Computes whether site maintenance mode is currently active given `nowMs`.
 * If `maintenanceUntil` is set and has already passed, maintenance automatically ends.
 */
export function getMaintenanceStatus(
  config?: Pick<StorePublicConfig, 'maintenanceEnabled' | 'maintenanceUntil' | 'maintenanceMessage'> | null,
  nowMs: number = Date.now()
): MaintenanceStatus {
  const message = (config?.maintenanceMessage || '').trim() || DEFAULT_MAINTENANCE_MESSAGE;
  if (!config?.maintenanceEnabled) {
    return { active: false, untilMs: null, remainingMs: 0, countdownText: '', message };
  }
  const rawUntil = (config.maintenanceUntil || '').trim();
  if (!rawUntil) {
    return { active: true, untilMs: null, remainingMs: 0, countdownText: '', message };
  }
  const parsed = Date.parse(rawUntil);
  if (!Number.isFinite(parsed)) {
    return { active: true, untilMs: null, remainingMs: 0, countdownText: '', message };
  }
  const remainingMs = parsed - nowMs;
  if (remainingMs <= 0) {
    return { active: false, untilMs: parsed, remainingMs: 0, countdownText: '', message };
  }
  return {
    active: true,
    untilMs: parsed,
    remainingMs,
    countdownText: formatMaintenanceCountdown(remainingMs),
    message,
  };
}

/** Formats remaining milliseconds into `HH:MM:SS` (or `Xd HH:MM:SS` when >= 24h). */
export function formatMaintenanceCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

/** Builds an ISO timestamp `minutes` from `nowMs`, clamped between 1 min and 30 days. */
export function buildMaintenanceUntilIso(minutes: number, nowMs: number = Date.now()): string {
  const safeMins = Math.max(1, Math.min(30 * 24 * 60, Math.round(minutes)));
  return new Date(nowMs + safeMins * 60 * 1000).toISOString();
}

/** Converts an ISO timestamp to `YYYY-MM-DDTHH:mm` for `<input type="datetime-local">`. */
export function isoToDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
