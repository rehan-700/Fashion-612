import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  BULK_TEMPLATE_COLUMNS,
  buildBulkTemplateWorkbook,
  detectPhotoColorFromFileName,
  findNewCategories,
  matchBulkPhotosToRows,
  parseBulkSpreadsheet,
  parseColourImagesCell,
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
  assert.equal(first.maxDeliveryDays, 5);
  assert.equal(first.deliveryMode, 'auto');

  // Verify every declared template column is present and Private Cost Price is removed
  const sheetAoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Products, { header: 1 });
  assert.equal((sheetAoa[0] || []).length, BULK_TEMPLATE_COLUMNS.length);
  assert.equal((sheetAoa[0] || []).includes('Private Cost Price (INR)'), false);
});

test('legacy Excel sheets containing Private Cost Price (INR) still import with zero errors', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Product Name *', 'Category *', 'Selling Price (INR) *', 'MRP (INR)', 'SKU', 'Private Cost Price (INR)', 'Image URLs (comma separated)'],
    ['Classic Tee', 'Menswear', '325', '325', 'F612-MW-101', '265', 'https://example.com/tee.jpg'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseBulkSpreadsheet(buf);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.unmappedHeaders.length, 0);
  assert.equal(parsed.rows.length, 1);
  const val = validateBulkRow(parsed.rows[0], ['Menswear']);
  assert.equal(val.errors.length, 0);
  assert.equal(val.hasValidImage, true);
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

test('parseBulkSpreadsheet keeps unlimited image URLs (no 7-photo limit)', () => {
  const urls = Array.from({ length: 10 }, (_, i) => `https://example.com/p${i + 1}.jpg`);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Product Name *', 'Category *', 'Selling Price (INR) *', 'MRP (INR)', 'Image URLs (comma separated)'],
    ['Multi Photo Lehenga', 'Lehengas', '2999', '4999', urls.join(', ')],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseBulkSpreadsheet(buf);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].imageUrls.length, 10);
});

test('detectPhotoColorFromFileName matches longest colour name accurately', () => {
  const colors = ['Pink', 'Rose Pink', 'Ivory', 'Standard'];
  assert.equal(detectPhotoColorFromFileName('KR-01_rose_pink_2.jpg', colors), 'Rose Pink');
  assert.equal(detectPhotoColorFromFileName('KR-01-pink-front.webp', colors), 'Pink');
  assert.equal(detectPhotoColorFromFileName('KR-01_ivory_back.png', colors), 'Ivory');
  assert.equal(detectPhotoColorFromFileName('KR-01_detail.jpg', colors), '');
  assert.equal(detectPhotoColorFromFileName('KR-01_standard.jpg', ['Standard']), '');
});

test('findNewCategories returns deduplicated normalized names missing from known list', () => {
  const found = findNewCategories(
    ['Dupattas', 'dupattas', 'kurtis', 'Anarkali Sets', '  Kids Wear  ', 'x'],
    ['Kurtis', 'Sarees', 'Menswear']
  );
  assert.deepEqual(found, ['Dupattas', 'Anarkali Sets', 'Kids Wear']);
});

test('parseColourImagesCell parses URLs and filenames and emits plain-English row/colour errors', () => {
  const ok = parseColourImagesCell(
    'Brown: brown1.jpg, https://example.com/b2.jpg | White: white1.jpg',
    4
  );
  assert.equal(ok.errors.length, 0);
  assert.deepEqual(ok.map.Brown, ['brown1.jpg', 'https://example.com/b2.jpg']);
  assert.deepEqual(ok.map.White, ['white1.jpg']);

  const bad = parseColourImagesCell('Brown: https:// | InvalidEntryNoColon', 7);
  assert.equal(bad.errors.length, 2);
  assert.match(bad.errors[0], /Row 7.*Brown/i);
  assert.match(bad.errors[1], /Row 7/i);

  // Explicit filename map takes precedence in matchBulkPhotosToRows & detectPhotoColorFromFileName
  const rows = [
    {
      rowId: 'polo',
      sku: 'PL-01',
      name: 'Polo Tee',
      imageMatchKey: '',
      colorImageMap: ok.map,
    },
  ];
  const matched = matchBulkPhotosToRows(['white1.jpg', 'brown1.jpg', 'other.jpg'], rows);
  assert.deepEqual(matched.matches.polo, [0, 1]);
  assert.deepEqual(matched.unmatchedIndices, [2]);
  assert.equal(detectPhotoColorFromFileName('white1.jpg', ['Brown', 'White'], ok.map), 'White');
});

test('parseBulkSpreadsheet imports Colour Images URLs tagged to their exact colour and handles legacy sheets without Colours', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Product Name *', 'Category *', 'Selling Price (INR) *', 'MRP (INR)', 'Colours (comma separated)', 'Colour Images (Brown: img1.jpg, img2.jpg | White: img3.jpg)'],
    ['Polo Tee', 'Menswear', '300', '599', 'Brown, White', 'Brown: https://example.com/b1.jpg | White: https://example.com/w1.jpg'],
    ['Legacy Scarf', 'Dupattas', '199', '399', '', ''],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseBulkSpreadsheet(buf);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.rows.length, 2);
  assert.deepEqual(parsed.rows[0].imageUrls, ['https://example.com/b1.jpg', 'https://example.com/w1.jpg']);
  assert.deepEqual(parsed.rows[0].colorImageTags, ['Brown', 'White']);
  assert.deepEqual(parsed.rows[1].colors, ['Standard']);
});

