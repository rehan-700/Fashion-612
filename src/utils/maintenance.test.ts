import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMaintenanceUntilIso,
  DEFAULT_MAINTENANCE_MESSAGE,
  formatMaintenanceCountdown,
  getMaintenanceStatus,
} from './maintenance';

test('getMaintenanceStatus returns inactive when disabled', () => {
  const st = getMaintenanceStatus({ maintenanceEnabled: false, maintenanceUntil: '' }, 1000);
  assert.equal(st.active, false);
  assert.equal(st.countdownText, '');
  assert.equal(st.message, DEFAULT_MAINTENANCE_MESSAGE);
});

test('getMaintenanceStatus stays active with no timer (manual mode)', () => {
  const st = getMaintenanceStatus(
    { maintenanceEnabled: true, maintenanceUntil: '', maintenanceMessage: 'Adding stock' },
    1000
  );
  assert.equal(st.active, true);
  assert.equal(st.untilMs, null);
  assert.equal(st.countdownText, '');
  assert.equal(st.message, 'Adding stock');
});

test('getMaintenanceStatus computes countdown and auto-expires after target time', () => {
  const now = Date.UTC(2026, 11, 28, 12, 0, 0);
  const until = buildMaintenanceUntilIso(90, now);
  const during = getMaintenanceStatus(
    { maintenanceEnabled: true, maintenanceUntil: until },
    now + 30 * 60 * 1000
  );
  assert.equal(during.active, true);
  assert.equal(during.countdownText, '01:00:00');

  const after = getMaintenanceStatus(
    { maintenanceEnabled: true, maintenanceUntil: until },
    now + 91 * 60 * 1000
  );
  assert.equal(after.active, false);
});

test('formatMaintenanceCountdown handles days and zero clamping', () => {
  assert.equal(formatMaintenanceCountdown(-500), '00:00:00');
  assert.equal(formatMaintenanceCountdown((26 * 3600 + 5 * 60 + 9) * 1000), '1d 02:05:09');
});
