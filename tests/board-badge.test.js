import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeData, sheetSlot, SHEET, academicYear, badgeLabel } from '../src/utils/boardBadge.js';

const row = { id: 'abcd1234-0000-4000-8000-000000000000', full_name: 'أمين', position: 'الرئيس', translations: { name_latin: 'Amine' } };

test('board badge: defaults, language and manual edits', () => {
  const d = badgeData(row, 'fr', '2026/2027', {}, 'https://x.test');
  assert.equal(d.name, 'Amine');
  assert.equal(d.memberId, 'IAE-2026-ABCD');
  assert.equal(d.qrUrl, `https://x.test/verify-board/${row.id}`);
  assert.equal(badgeData(row, 'ar', '2026/2027').name, 'أمين');
  assert.equal(badgeData(row, 'fr', null, { name_fr: '', year: '2030' }).name, '');
  assert.equal(academicYear(null, new Date(2026, 11, 29)), '2026/2027');
  for (const l of ['ar', 'fr', 'en']) assert.ok(badgeLabel('official', l));
});

test('board badge: four per A4 page, inside the sheet', () => {
  assert.deepEqual([0, 3, 4, 7, 8].map((i) => sheetSlot(i).page), [0, 0, 1, 1, 2]);
  const last = sheetSlot(3);
  assert.ok(last.x + SHEET.w <= 210 && last.y + SHEET.h <= 297);
});
