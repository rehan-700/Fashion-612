import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  BULK_TEMPLATE_COLUMNS,
  buildBulkTemplateWorkbook,
  matchBulkPhotosToRows,
  parseBulkSpreadsheet,
  validateBulkRow,
} from './bulkProducts';

test('buildBulkTemplateWorkbook creates Products, Instructions, and Categories sheets with all e-commerce detail columns', () => {
  const wb = buildBulkTemplateWorkbook(['Kurtis', 'Sarees', 'Menswear']);
  assert.deepEqual(wb.SheetNames, ['Products', 'Instructions', 'Categories']);

  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parseBulkSpreadsheet(buf);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.unmappedHeaders.length, 0);
  assert.equal(parsed.rows.length, 2);

  const first = parsed.rows[0];
  assert.equal(first.isExample, true);
  assert.equal(first.status, 'draft');
  assert.equal(first.fabric, 'Cotton Blend');
  assert.equal(first.fitShape, 'Oversize');
  assert.equal(first.length, 'Regular');
  assert.equal(first.neck, 'Round');
  assert.equal(first.sleeveLength, 'Three-Quarter Sleeves');
  assert.equal(first.sleeveStyling, 'Regular');
  assert.equal(first.pattern, 'Printed');
  assert.equal(first.printOrPatternType, 'Typography');
  assert.equal(first.netQuantity, '1');
  assert.equal(first.numberOfPockets, 'No Pocket');
  assert.equal(first.occasion, 'Casual');
  assert.equal(first.hemline, 'Straight');
  assert.equal(first.brand, 'Fashion 612');
  assert.equal(first.character, 'Not Applicable');
  assert.equal(first.genericName, 'Tshirts');
  assert.equal(first.countryOfOrigin, 'India');
  assert.equal(first.costPrice, 240);
  assert.equal(first.maxDeliveryDays, 5);
  assert.equal(first.deliveryMode, 'auto');

  // Verify every declared template column is present
  const sheetAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Products, { header: 1 });
  assert.equal((sheetAoa[0] || []).length, BULK_TEMPLATE_COLUMNS.length);
});

test('parseBulkSpreadsheet supports flexible headers, Indian dates, blank row skipping, and validation', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Name', 'Category', 'Price', 'MRP', 'SKU', 'Color', 'Sizes', 'Status', 'Delivery Date', 'Image URLs'],
    ['Plain Cotton Tee', 'Menswear', '₹399', '₹799', 'TS-101', 'Black, White', 'M, L, XL', 'published', '31/12/2026', 'https://example.com/a.jpg'],
    ['', '', '', '', '', '', '', '', '', ''],
    ['Bad Price Row', 'Kurtis', '0', '100', 'X', 'Red', 'S', 'draft', '', ''],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseBulkSpreadsheet(buf);
  assert.equal(parsed.rows.length, 2);

  const ok = parsed.rows[0];
  assert.equal(ok.price, 399);
  assert.equal(ok.mrp, 799);
  assert.deepEqual(ok.colors, ['Black', 'White']);
  assert.deepEqual(ok.sizes, ['M', 'L', 'XL']);
  assert.equal(ok.deliveryMode, 'manual');
  assert.equal(ok.deliveryDate, '2026-12-31');
  assert.equal(ok.imageUrls.length, 1);
  const okVal = validateBulkRow(ok, ['Menswear', 'Kurtis']);
  assert.equal(okVal.errors.length, 0);
  assert.equal(okVal.hasValidImage, true);

  const bad = parsed.rows[1];
  const badVal = validateBulkRow(bad, ['Menswear', 'Kurtis']);
  assert.ok(badVal.errors.some((e) => /Price/i.test(e)));
  assert.ok(badVal.errors.some((e) => /SKU/i.test(e)));
  assert.equal(badVal.hasValidImage, false);
});

test('matchBulkPhotosToRows matches by explicit filename, SKU prefix, and name slug while reporting unmatched photos', () => {
  const rows = [
    { rowId: 'r1', sku: 'TS-01', name: 'White Oversize Tee', imageMatchKey: 'custom-front.jpg' },
    { rowId: 'r2', sku: 'TS-010', name: 'Black Slim Tee', imageMatchKey: '' },
    { rowId: 'r3', sku: 'KR-99', name: 'Emerald Silk Kurti', imageMatchKey: '' },
  ];
  const res = matchBulkPhotosToRows(
    [
      'custom-front.jpg',
      'TS-01_2.png',
      'TS-010-main.webp',
      'emerald-silk-kurti-back.jpg',
      'random-photo.jpg',
    ],
    rows
  );

  assert.deepEqual(res.matches.r1, [0, 1]);
  assert.deepEqual(res.matches.r2, [2]);
  assert.deepEqual(res.matches.r3, [3]);
  assert.deepEqual(res.unmatchedIndices, [4]);
});
