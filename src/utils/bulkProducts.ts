import * as XLSX from 'xlsx';
import { ProductCategory, ProductStatus, SourcingMethod } from '../types';
import { isSafeImageUrl, isValidIsoDate, MAX_PRODUCT_SIZES, normalizeCategoryName } from './commerce';

export const BULK_TEMPLATE_FILENAME = 'Fashion612-Bulk-Upload-Template.xlsx';

export const BULK_TEMPLATE_COLUMNS = [
  // Core Storefront Fields
  'Product Name *',
  'Category *',
  'Selling Price (INR) *',
  'MRP (INR)',
  'SKU',
  'Stock Qty',
  'Sizes (comma separated)',
  'Colours (comma separated)',
  'Status (draft/published/hidden)',
  'Featured (Yes/No)',
  'Label / Badge',
  'Description',
  // Product Highlights
  'Fabric',
  'Fit / Shape',
  'Length',
  // Additional Details
  'Neck',
  'Sleeve Length',
  'Sleeve Styling',
  'Pattern',
  'Print Or Pattern Type',
  'Net Quantity (N)',
  'Number of Pockets',
  'Occasion',
  'Hemline',
  'Brand',
  'Character',
  'Generic Name',
  'Country of Origin',
  // Care, Sizing & Delivery
  'Care Instructions',
  'Pack Contents',
  'Dispatch Time',
  'Max Delivery Days',
  'Delivery Mode (auto/manual)',
  'Delivery Date (YYYY-MM-DD)',
  'Return Policy',
  'Size Chart',
  // Images (URLs or Bulk Upload Filename Match Key)
  'Image URLs (comma separated)',
  'Image Match Key / Filenames',
  'Colour Images (Brown: img1.jpg, img2.jpg | White: img3.jpg)',
  // Ownership & Strictly Private Admin-Only Fields
  'Uploaded By (partner1/partner2)',
  'Private Internal Notes',
  'Private Sourcing (own/meesho)',
  'Private Supplier Code',
  'Private Supplier Link',
] as const;

export interface BulkProductRow {
  /** Stable local row ID for React keys, photo matching, and import logs. */
  rowId: string;
  /** 1-based Excel row number for clear error reporting. */
  excelRow: number;
  isExample: boolean;
  name: string;
  category: ProductCategory;
  price: number;
  mrp: number;
  sku: string;
  stock: number;
  sizes: string[];
  colors: string[];
  status: ProductStatus;
  featured: boolean;
  badge: string;
  description: string;
  // Highlights
  fabric: string;
  fitShape: string;
  length: string;
  // Additional Details
  neck: string;
  sleeveLength: string;
  sleeveStyling: string;
  pattern: string;
  printOrPatternType: string;
  netQuantity: string;
  numberOfPockets: string;
  occasion: string;
  hemline: string;
  brand: string;
  character: string;
  genericName: string;
  countryOfOrigin: string;
  // Care, Sizing & Delivery
  care: string;
  packContents: string;
  dispatchTime: string;
  maxDeliveryDays: number;
  deliveryMode: 'auto' | 'manual';
  deliveryDate: string;
  returnPolicy: string;
  sizeChart: string;
  // Images
  imageUrls: string[];
  imageMatchKey: string;
  /** Parsed colour-to-images mapping from Excel "Colour Images" column (URLs or filenames). */
  colorImageMap: Record<string, string[]>;
  /** Initial colour tag aligned 1:1 with imageUrls for URL-based imports. */
  colorImageTags: string[];
  /** Plain-English validation issues from the Colour Images column. */
  colorImageErrors: string[];
  // Ownership & Private
  uploadedByAdminId: 'partner1' | 'partner2';
  costPrice: number;
  internalNotes: string;
  sourcingMethod: SourcingMethod;
  supplierCode: string;
  supplierLink: string;
}

export interface BulkRowValidation {
  errors: string[];
  warnings: string[];
  hasValidImage: boolean;
}

const HEADER_ALIASES: Record<string, keyof typeof ALIAS_TARGET_MAP> = {};

const ALIAS_TARGET_MAP = {
  name: ['product name', 'product name *', 'name', 'title', 'product title', 'style name'],
  category: ['category', 'category *', 'product category'],
  price: ['selling price (inr) *', 'selling price', 'selling price (inr)', 'price', 'price (inr)', 'sale price'],
  mrp: ['mrp (inr)', 'mrp', 'original price', 'max retail price'],
  sku: ['sku', 'product sku', 'style code'],
  stock: ['stock qty', 'stock', 'qty', 'quantity', 'available stock'],
  sizes: ['sizes (comma separated)', 'sizes', 'size', 'available sizes'],
  colors: ['colours (comma separated)', 'colors (comma separated)', 'colours', 'colors', 'colour', 'color'],
  status: ['status (draft/published/hidden)', 'status', 'visibility'],
  featured: ['featured (yes/no)', 'featured'],
  badge: ['label / badge', 'label', 'badge', 'tag'],
  description: ['description', 'product description', 'details'],
  fabric: ['fabric', 'material'],
  fitShape: ['fit / shape', 'fit/shape', 'fit', 'shape'],
  length: ['length', 'garment length'],
  neck: ['neck', 'neck type', 'neckline'],
  sleeveLength: ['sleeve length', 'sleeves'],
  sleeveStyling: ['sleeve styling', 'sleeve style'],
  pattern: ['pattern', 'design pattern'],
  printOrPatternType: ['print or pattern type', 'print/pattern type', 'print type', 'pattern type'],
  netQuantity: ['net quantity (n)', 'net quantity', 'net qty', 'pack of'],
  numberOfPockets: ['number of pockets', 'pockets', 'no of pockets'],
  occasion: ['occasion', 'wear type'],
  hemline: ['hemline', 'hem'],
  brand: ['brand', 'brand name'],
  character: ['character'],
  genericName: ['generic name', 'product type'],
  countryOfOrigin: ['country of origin', 'origin', 'made in'],
  care: ['care instructions', 'care', 'wash care'],
  packContents: ['pack contents', 'pack contains', 'in the box'],
  dispatchTime: ['dispatch time', 'dispatch'],
  maxDeliveryDays: ['max delivery days', 'delivery days', 'reach in days', 'max days'],
  deliveryMode: ['delivery mode (auto/manual)', 'delivery mode'],
  deliveryDate: ['delivery date (yyyy-mm-dd)', 'delivery date', 'reach till', 'reach till date'],
  returnPolicy: ['return policy', 'returns'],
  sizeChart: ['size chart', 'size guide'],
  imageUrls: ['image urls (comma separated)', 'image urls', 'image url', 'images', 'photos'],
  imageMatchKey: [
    'image match key / filenames',
    'image match key',
    'image filenames',
    'image filename',
    'photo filenames',
    'match key',
  ],
  colourImages: [
    'colour images (brown: img1.jpg, img2.jpg | white: img3.jpg)',
    'color images (brown: img1.jpg, img2.jpg | white: img3.jpg)',
    'colour images',
    'color images',
    'colour image map',
    'color image map',
    'variant images',
  ],
  uploadedByAdminId: ['uploaded by (partner1/partner2)', 'uploaded by', 'owner', 'admin owner'],
  costPrice: ['private cost price (inr)', 'cost price', 'cost price (inr)', 'private cost'],
  internalNotes: ['private internal notes', 'internal notes', 'notes'],
  sourcingMethod: ['private sourcing (own/meesho)', 'sourcing method', 'sourcing'],
  supplierCode: ['private supplier code', 'supplier code', 'private meesho code'],
  supplierLink: ['private supplier link', 'supplier link', 'source link'],
} as const;

type FieldKey = keyof typeof ALIAS_TARGET_MAP;

for (const [key, aliases] of Object.entries(ALIAS_TARGET_MAP)) {
  for (const a of aliases) {
    HEADER_ALIASES[a.trim().toLowerCase()] = key as FieldKey;
  }
}

function normalizeHeader(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function cleanStr(val: unknown, maxLen: number): string {
  if (val === null || val === undefined) return '';
  return String(val).trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function parsePositiveNum(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const cleaned = String(val ?? '')
    .replace(/[₹,\s]/g, '')
    .trim();
  if (!cleaned) return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function splitTokens(val: unknown, sep = /[,;\n]/): string[] {
  if (val === null || val === undefined) return [];
  return String(val)
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBoolYesNo(val: unknown, fallback = false): boolean {
  const s = String(val ?? '').trim().toLowerCase();
  if (!s) return fallback;
  return s === 'yes' || s === 'true' || s === '1' || s === 'y';
}

function parseStatusValue(val: unknown): ProductStatus {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'published' || s === 'live' || s === 'active') return 'published';
  if (s === 'hidden' || s === 'archived' || s === 'inactive') return 'hidden';
  return 'draft';
}

function parseExcelDateToIso(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const iso = `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      return isValidIsoDate(iso) ? iso : '';
    }
  }
  const s = String(val).trim();
  // Support DD-MM-YYYY or DD/MM/YYYY commonly entered in India
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return isValidIsoDate(iso) ? iso : '';
  }
  if (isValidIsoDate(s)) return s;
  return '';
}

function makeFallbackSku(index: number, name: string): string {
  const prefix = name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4) || 'ITEM';
  return `F612-${prefix}-${String(index).padStart(2, '0')}`.slice(0, 32);
}

/**
 * Generates the official Fashion 612 Bulk Upload Excel workbook (.xlsx)
 * with Products template sheet (including 2 clearly marked Draft examples),
 * Instructions sheet, and live Categories sheet.
 */
export function buildBulkTemplateWorkbook(categories: string[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const sampleCat1 = categories[0] || 'Kurtis';
  const sampleCat2 = categories.find((c) => c.toLowerCase().includes('menswear')) || categories[1] || 'Menswear';

  const exampleRow1 = [
    '[EXAMPLE] Ivory Cotton Typography Oversize Tee',
    sampleCat2,
    499,
    999,
    'EX-TS-001',
    20,
    'S, M, L, XL',
    'White',
    'draft',
    'No',
    'New Arrival',
    'Comfortable cotton blend oversized tee with crisp typography print for everyday casual wear.',
    'Cotton Blend',
    'Oversize',
    'Regular',
    'Round',
    'Three-Quarter Sleeves',
    'Regular',
    'Printed',
    'Typography',
    '1',
    'No Pocket',
    'Casual',
    'Straight',
    'Fashion 612',
    'Not Applicable',
    'Tshirts',
    'India',
    'Cold gentle machine wash',
    '1 T-shirt',
    'Dispatches in 2-3 working days',
    5,
    'auto',
    '',
    '7-day size exchange assistance on unused items with tags.',
    'Size | Chest | Length\nS | 38 | 26\nM | 40 | 27\nL | 42 | 28\nXL | 44 | 29',
    '',
    'EX-TS-001',
    '',
    'partner1',
    'Example row — delete or replace before publishing',
    'own',
    '',
    '',
  ];

  const exampleRow2 = [
    '[EXAMPLE] Festive Rose Rayon Embroidered Kurti',
    sampleCat1,
    899,
    1799,
    'EX-KR-002',
    15,
    'M, L, XL, XXL',
    'Rose Pink, Ivory',
    'draft',
    'Yes',
    'Bestseller',
    'Soft rayon straight kurti with delicate threadwork neckline and side slits.',
    'Rayon',
    'Straight',
    'Knee Length',
    'Round',
    'Three-Quarter Sleeves',
    'Regular',
    'Embroidered',
    'Floral',
    '1',
    '1',
    'Festive',
    'Straight',
    'Fashion 612',
    'Not Applicable',
    'Kurtis',
    'India',
    'Hand wash separately in cold water',
    '1 Kurti',
    'Dispatches in 1-2 working days',
    6,
    'auto',
    '',
    '7-day size exchange assistance on unused items with tags.',
    '',
    '',
    'EX-KR-002',
    'Rose Pink: EX-KR-002_rose_1.jpg | Ivory: EX-KR-002_ivory_1.jpg',
    'partner1',
    'Example row — delete or replace before publishing',
    'own',
    '',
    '',
  ];

  const prodSheet = XLSX.utils.aoa_to_sheet([
    [...BULK_TEMPLATE_COLUMNS],
    exampleRow1,
    exampleRow2,
  ]);

  prodSheet['!cols'] = BULK_TEMPLATE_COLUMNS.map((col) => {
    if (col === 'Description' || col === 'Size Chart' || col === 'Image URLs (comma separated)') {
      return { wch: 36 };
    }
    if (col === 'Product Name *' || col === 'Return Policy') return { wch: 32 };
    if (col.startsWith('Private ')) return { wch: 24 };
    return { wch: 20 };
  });

  XLSX.utils.book_append_sheet(wb, prodSheet, 'Products');

  const instructionsRows = [
    ['Fashion 612 — Bulk Product Upload Guide', ''],
    ['', ''],
    ['Step 1', 'Keep Row 1 headers unchanged in the Products sheet. Delete the 2 [EXAMPLE] rows (or replace them with your real items).'],
    ['Step 2', 'Fill required columns marked with *: Product Name *, Category *, Selling Price (INR) *.'],
    ['Step 3', 'Product Highlights shown in a 2-column grid on the product page: Fabric, Colours, Fit / Shape, Length.'],
    ['Step 4', 'Additional Details shown in the expandable details table: Neck, Sleeve Length, Sleeve Styling, Pattern, Print Or Pattern Type, Net Quantity (N), Number of Pockets, Occasion, Hemline, Brand, Character, Generic Name, Country of Origin.'],
    ['Step 5 (Empty fields)', 'Any optional column you leave blank is cleanly hidden on the customer product page.'],
    ['Step 6 (Delivery)', 'Use Max Delivery Days (1–90) + Delivery Mode "auto" for rolling daily estimates, OR set Delivery Mode "manual" with Delivery Date (YYYY-MM-DD).'],
    ['Step 7 (Adding Photos & Colours)', 'List colours in "Colours (comma separated)" (e.g. Brown, White, Black, Maroon). To assign exact photos per colour, use "Colour Images" like: Brown: brown1.jpg, brown2.jpg | White: white1.jpg (works with both filenames AND full https:// links). Old Excel sheets without Colours/Colour Images still import as single-colour products.'],
    ['Step 8 (New Categories)', 'If you type a brand-new Category name in Excel, it is automatically created in Admin → Categories without a photo. Upload its category image manually anytime in Admin → Categories.'],
    ['Step 9 (Privacy)', 'Columns starting with "Private" (Internal Notes, Sourcing, Supplier Code/Link) are optional admin-only notes and are NEVER shown to customers.'],
    ['Step 10 (Safety)', 'Status defaults to "draft" so you can review everything before publishing. Every imported product automatically receives its own permanent Fashion 612 Product Code (F612-XXXXXX).'],
  ];
  const guideSheet = XLSX.utils.aoa_to_sheet(instructionsRows);
  guideSheet['!cols'] = [{ wch: 24 }, { wch: 92 }];
  XLSX.utils.book_append_sheet(wb, guideSheet, 'Instructions');

  const catSheet = XLSX.utils.aoa_to_sheet([
    ['Available Store Categories'],
    ...categories.map((c) => [c]),
  ]);
  catSheet['!cols'] = [{ wch: 28 }];
  XLSX.utils.book_append_sheet(wb, catSheet, 'Categories');

  return wb;
}

export function downloadBulkTemplateExcel(categories: string[]): void {
  const wb = buildBulkTemplateWorkbook(categories);
  XLSX.writeFile(wb, BULK_TEMPLATE_FILENAME);
}

/**
 * Parses an optional "Colour Images" cell formatted as:
 * "Brown: img1.jpg, img2.jpg | White: img3.jpg"
 * Supports both full https:// image URLs and local filenames (for bulk photo matching).
 */
export function parseColourImagesCell(
  raw: unknown,
  excelRow: number
): { map: Record<string, string[]>; errors: string[] } {
  const text = String(raw ?? '').trim();
  const map: Record<string, string[]> = {};
  const errors: string[] = [];
  if (!text) return { map, errors };

  const groups = text
    .split(/[|\n]+/)
    .map((g) => g.trim())
    .filter(Boolean);

  for (const group of groups) {
    const colonIdx = group.indexOf(':');
    if (colonIdx <= 0) {
      errors.push(
        `Row ${excelRow}: Colour Images entry "${group.slice(0, 50)}" is missing a colon. Use format "Brown: img1.jpg, img2.jpg | White: img3.jpg".`
      );
      continue;
    }
    const colorName = group.slice(0, colonIdx).trim().slice(0, 60);
    const itemsRaw = group.slice(colonIdx + 1).trim();
    if (!colorName) {
      errors.push(`Row ${excelRow}: Missing colour name before ":" in Colour Images.`);
      continue;
    }
    const tokens = itemsRaw
      .split(/[,;]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) {
      errors.push(`Row ${excelRow}, Colour "${colorName}": no images listed after ":".`);
      continue;
    }
    const validTokens: string[] = [];
    for (const tok of tokens) {
      const looksLikeUrl = /^https?:\/\//i.test(tok) || tok.startsWith('//') || tok.startsWith('data:');
      if (looksLikeUrl) {
        if (isSafeImageUrl(tok)) {
          validTokens.push(tok);
        } else {
          errors.push(`Row ${excelRow}, Colour "${colorName}": invalid image URL "${tok.slice(0, 60)}".`);
        }
      } else {
        // Local filename reference (matched when admin uploads photos in Bulk Photo Upload)
        validTokens.push(tok.slice(0, 160));
      }
    }
    if (validTokens.length > 0) {
      map[colorName] = [...(map[colorName] || []), ...validTokens];
    }
  }

  return { map, errors };
}

/**
 * Parses an uploaded Excel (.xlsx / .xls) or CSV ArrayBuffer into validated BulkProductRow items.
 */
export function parseBulkSpreadsheet(
  buffer: ArrayBuffer,
  options?: {
    defaultCategory?: string;
    defaultOwner?: 'partner1' | 'partner2';
  }
): { rows: BulkProductRow[]; unmappedHeaders: string[]; error?: string } {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheetName =
      wb.SheetNames.find((n) => n.trim().toLowerCase() === 'products') ||
      wb.SheetNames[0];
    if (!sheetName) {
      return { rows: [], unmappedHeaders: [], error: 'The uploaded file has no sheets.' };
    }
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (matrix.length < 2) {
      return {
        rows: [],
        unmappedHeaders: [],
        error: 'No product rows found. Please fill at least one row below the header row.',
      };
    }

    const headerRow = (matrix[0] || []).map((h) => String(h ?? ''));
    const columnMap = new Map<number, FieldKey>();
    const unmappedHeaders: string[] = [];

    headerRow.forEach((rawH, idx) => {
      const trimmed = rawH.trim();
      if (!trimmed) return;
      const key = HEADER_ALIASES[normalizeHeader(trimmed)];
      if (key) {
        if (!Array.from(columnMap.values()).includes(key)) {
          columnMap.set(idx, key);
        }
      } else {
        unmappedHeaders.push(trimmed);
      }
    });

    if (columnMap.size === 0 || !Array.from(columnMap.values()).includes('name')) {
      return {
        rows: [],
        unmappedHeaders,
        error:
          'Could not find the "Product Name *" column. Please download and use the official Fashion 612 Excel template.',
      };
    }

    const rows: BulkProductRow[] = [];
    for (let r = 1; r < matrix.length; r += 1) {
      const rawCells = matrix[r] || [];
      const hasAnyValue = rawCells.some((c) => String(c ?? '').trim() !== '');
      if (!hasAnyValue) continue;

      const mapped: Partial<Record<FieldKey, unknown>> = {};
      columnMap.forEach((fieldKey, colIdx) => {
        mapped[fieldKey] = rawCells[colIdx];
      });

      const name = cleanStr(mapped.name, 120);
      const isExample = /^\[example\]/i.test(name);
      const skuRaw = cleanStr(mapped.sku, 32);
      const categoryRaw = normalizeCategoryName(String(mapped.category ?? ''));
      const category = categoryRaw || options?.defaultCategory || 'Kurtis';
      const priceNum = parsePositiveNum(mapped.price);
      const mrpNumRaw = parsePositiveNum(mapped.mrp);
      const mrpNum = Number.isFinite(mrpNumRaw) && mrpNumRaw > 0
        ? mrpNumRaw
        : Number.isFinite(priceNum)
        ? priceNum
        : NaN;
      const stockRaw = parsePositiveNum(mapped.stock);
      const stock = Number.isFinite(stockRaw) ? Math.max(0, Math.round(stockRaw)) : 10;

      const sizeTokens = Array.from(
        new Map(
          splitTokens(mapped.sizes)
            .map((s) => s.replace(/\s+/g, ' ').slice(0, 32))
            .filter(Boolean)
            .map((s) => [s.toLowerCase(), s])
        ).values()
      ).slice(0, MAX_PRODUCT_SIZES);
      const rawColorTokens = Array.from(
        new Map(
          splitTokens(mapped.colors)
            .map((c) => c.replace(/\s+/g, ' ').slice(0, 60))
            .filter(Boolean)
            .map((c) => [c.toLowerCase(), c])
        ).values()
      ).slice(0, 16);

      const parsedColourImages = parseColourImagesCell(mapped.colourImages, r + 1);
      const colorTokenMap = new Map<string, string>();
      rawColorTokens.forEach((c) => colorTokenMap.set(c.toLowerCase(), c));
      Object.keys(parsedColourImages.map).forEach((c) => {
        if (!colorTokenMap.has(c.toLowerCase()) && colorTokenMap.size < 16) {
          colorTokenMap.set(c.toLowerCase(), c);
        }
      });
      const colorTokens = Array.from(colorTokenMap.values());

      const baseImageUrls = splitTokens(mapped.imageUrls, /[\s,;\n]+/)
        .map((u) => u.trim())
        .filter((u) => isSafeImageUrl(u));
      const imageUrls: string[] = [];
      const imageUrlSeen = new Set<string>();
      const colorImageTags: string[] = [];

      // First add URL-based entries from Colour Images so they stay tagged to their exact colour
      for (const [colName, entries] of Object.entries(parsedColourImages.map)) {
        for (const entry of entries) {
          if (isSafeImageUrl(entry) && !imageUrlSeen.has(entry)) {
            imageUrlSeen.add(entry);
            imageUrls.push(entry);
            colorImageTags.push(colName);
          }
        }
      }
      // Then add any remaining general Image URLs (auto-tagged if single colour)
      const fallbackSingleColor = colorTokens.length === 1 ? colorTokens[0] : '';
      for (const u of baseImageUrls) {
        if (!imageUrlSeen.has(u)) {
          imageUrlSeen.add(u);
          imageUrls.push(u);
          colorImageTags.push(fallbackSingleColor);
        }
      }

      const deliveryModeRaw = String(mapped.deliveryMode ?? '').trim().toLowerCase();
      const deliveryDate = parseExcelDateToIso(mapped.deliveryDate);
      const deliveryMode: 'auto' | 'manual' =
        deliveryModeRaw === 'manual' || (deliveryModeRaw === '' && deliveryDate !== '')
          ? 'manual'
          : 'auto';
      const maxDaysRaw = parsePositiveNum(mapped.maxDeliveryDays);
      const maxDeliveryDays = Number.isFinite(maxDaysRaw)
        ? Math.max(0, Math.min(90, Math.round(maxDaysRaw)))
        : 0;

      const ownerRaw = String(mapped.uploadedByAdminId ?? '').trim().toLowerCase();
      const uploadedByAdminId: 'partner1' | 'partner2' =
        ownerRaw === 'partner2' || ownerRaw === '2' || ownerRaw === 'p2'
          ? 'partner2'
          : ownerRaw === 'partner1' || ownerRaw === '1' || ownerRaw === 'p1'
          ? 'partner1'
          : options?.defaultOwner || 'partner1';

      const costRaw = parsePositiveNum(mapped.costPrice);
      const costPrice = Number.isFinite(costRaw) && costRaw >= 0 ? Math.round(costRaw) : 0;
      const sourcingRaw = String(mapped.sourcingMethod ?? '').trim().toLowerCase();
      const sourcingMethod: SourcingMethod = sourcingRaw === 'meesho' ? 'meesho' : 'own';

      const sku = skuRaw || makeFallbackSku(rows.length + 1, name);
      const matchKey = cleanStr(mapped.imageMatchKey, 200);

      rows.push({
        rowId: `bulk_${r}_${Date.now().toString(36)}_${rows.length}`,
        excelRow: r + 1,
        isExample,
        name,
        category,
        price: Number.isFinite(priceNum) ? Math.round(priceNum) : 0,
        mrp: Number.isFinite(mrpNum) ? Math.round(mrpNum) : 0,
        sku,
        stock,
        sizes: sizeTokens.length > 0 ? sizeTokens : ['Free Size'],
        colors: colorTokens.length > 0 ? colorTokens : ['Standard'],
        status: parseStatusValue(mapped.status),
        featured: parseBoolYesNo(mapped.featured, false),
        badge: cleanStr(mapped.badge, 32),
        description: cleanStr(mapped.description, 1500),
        fabric: cleanStr(mapped.fabric, 120),
        fitShape: cleanStr(mapped.fitShape, 80),
        length: cleanStr(mapped.length, 80),
        neck: cleanStr(mapped.neck, 80),
        sleeveLength: cleanStr(mapped.sleeveLength, 80),
        sleeveStyling: cleanStr(mapped.sleeveStyling, 80),
        pattern: cleanStr(mapped.pattern, 80),
        printOrPatternType: cleanStr(mapped.printOrPatternType, 80),
        netQuantity: cleanStr(mapped.netQuantity, 40),
        numberOfPockets: cleanStr(mapped.numberOfPockets, 40),
        occasion: cleanStr(mapped.occasion, 80),
        hemline: cleanStr(mapped.hemline, 80),
        brand: cleanStr(mapped.brand, 80),
        character: cleanStr(mapped.character, 80),
        genericName: cleanStr(mapped.genericName, 80),
        countryOfOrigin: cleanStr(mapped.countryOfOrigin, 80),
        care: cleanStr(mapped.care, 200),
        packContents: cleanStr(mapped.packContents, 200),
        dispatchTime: cleanStr(mapped.dispatchTime, 120),
        maxDeliveryDays,
        deliveryMode,
        deliveryDate,
        returnPolicy: cleanStr(mapped.returnPolicy, 300),
        sizeChart: String(mapped.sizeChart ?? '').trim().slice(0, 1500),
        imageUrls,
        imageMatchKey: matchKey,
        colorImageMap: parsedColourImages.map,
        colorImageTags,
        colorImageErrors: parsedColourImages.errors,
        uploadedByAdminId,
        costPrice,
        internalNotes: cleanStr(mapped.internalNotes, 500),
        sourcingMethod,
        supplierCode: cleanStr(mapped.supplierCode, 64),
        supplierLink: cleanStr(mapped.supplierLink, 500),
      });
    }

    if (rows.length === 0) {
      return { rows: [], unmappedHeaders, error: 'All rows in the sheet appear to be empty.' };
    }

    return { rows, unmappedHeaders };
  } catch {
    return {
      rows: [],
      unmappedHeaders: [],
      error: 'Could not read this file. Please upload a valid .xlsx, .xls, or .csv spreadsheet.',
    };
  }
}

export function validateBulkRow(
  row: BulkProductRow,
  knownCategories: string[] = []
): BulkRowValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!row.name || row.name.trim().length < 2) {
    errors.push('Product Name must be at least 2 characters.');
  }
  if (!row.category || row.category.trim().length < 2) {
    errors.push('Category is required.');
  } else if (
    knownCategories.length > 0 &&
    !knownCategories.some((c) => c.toLowerCase() === row.category.trim().toLowerCase())
  ) {
    warnings.push(`New category "${row.category}" will be auto-created (no photo — add it later in Admin → Categories).`);
  }
  if (!row.sku || row.sku.trim().length < 2) {
    errors.push('SKU must be at least 2 characters.');
  }
  if (!Number.isFinite(row.price) || row.price < 1 || row.price > 500000) {
    errors.push('Selling Price must be ₹1–₹5,00,000.');
  }
  if (!Number.isFinite(row.mrp) || row.mrp < row.price || row.mrp > 1000000) {
    errors.push('MRP must be at least Selling Price (max ₹10,00,000).');
  }
  if (!Number.isFinite(row.stock) || row.stock < 0 || row.stock > 100000) {
    errors.push('Stock Qty must be 0–1,00,000.');
  }
  if (row.deliveryMode === 'manual' && row.deliveryDate && !isValidIsoDate(row.deliveryDate)) {
    errors.push(`Row ${row.excelRow}: Delivery Date must be YYYY-MM-DD.`);
  }
  if (Array.isArray(row.colorImageErrors) && row.colorImageErrors.length > 0) {
    errors.push(...row.colorImageErrors);
  }

  const validImages = row.imageUrls.filter((u) => isSafeImageUrl(u));
  const hasValidImage = validImages.length > 0;
  if (!hasValidImage) {
    warnings.push('Add at least 1 photo before importing.');
  }
  if (row.isExample) {
    warnings.push('Example row from template — remove or edit before importing.');
  }

  return { errors, warnings, hasValidImage };
}

function stripFileExt(fileName: string): string {
  return fileName
    .trim()
    .toLowerCase()
    .replace(/\.[a-z0-9]{2,5}$/i, '');
}

function normalizeMatchToken(raw: string): string {
  return stripFileExt(raw)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Matches bulk-selected image filenames to product rows using:
 * 1) Explicit filename / match key listed in row.imageMatchKey (comma-separated)
 * 2) Exact or prefix match on row.sku (e.g. "F612-TS-01_1.jpg" -> SKU "F612-TS-01")
 * 3) Prefix match on slugified row.name (e.g. "ivory-cotton-tee-front.jpg")
 */
export function matchBulkPhotosToRows(
  fileNames: string[],
  rows: Array<
    Pick<BulkProductRow, 'rowId' | 'sku' | 'name' | 'imageMatchKey'> & {
      colorImageMap?: Record<string, string[]>;
    }
  >
): {
  matches: Record<string, number[]>;
  unmatchedIndices: number[];
} {
  const matches: Record<string, number[]> = {};
  const unmatchedIndices: number[] = [];

  fileNames.forEach((rawName, fileIdx) => {
    const baseLower = rawName.trim().toLowerCase();
    const baseNoExt = stripFileExt(rawName);
    const fileNorm = normalizeMatchToken(rawName);
    let matchedRowId: string | null = null;

    // 0. Exact match from Excel "Colour Images" column (e.g. "Brown: brown-front.jpg")
    for (const row of rows) {
      if (!row.colorImageMap) continue;
      for (const entries of Object.values(row.colorImageMap)) {
        for (const entry of entries) {
          if (/^https?:\/\//i.test(entry)) continue;
          const eLower = entry.trim().toLowerCase();
          const eNoExt = stripFileExt(entry);
          if (eLower === baseLower || (eNoExt.length >= 2 && eNoExt === baseNoExt)) {
            matchedRowId = row.rowId;
            break;
          }
        }
        if (matchedRowId) break;
      }
      if (matchedRowId) break;
    }

    // 1. Explicit exact filename or key in imageMatchKey
    if (!matchedRowId) {
      for (const row of rows) {
        if (!row.imageMatchKey) continue;
        const keys = splitTokens(row.imageMatchKey, /[,;\n]+/).map((k) => k.trim());
        for (const k of keys) {
          const kLower = k.toLowerCase();
          const kNoExt = stripFileExt(k);
          const kNorm = normalizeMatchToken(k);
          if (
            kLower === baseLower ||
            kNoExt === baseNoExt ||
            (kNorm.length >= 2 &&
              (fileNorm === kNorm ||
                fileNorm.startsWith(`${kNorm}-`) ||
                fileNorm.startsWith(`${kNorm}_`)))
          ) {
            matchedRowId = row.rowId;
            break;
          }
          if (kNorm.length >= 2 && baseNoExt.startsWith(`${kNoExt}_`)) {
            matchedRowId = row.rowId;
            break;
          }
        }
        if (matchedRowId) break;
      }
    }

    // 2. Match against SKU (prefer longest matching SKU so TS-010 beats TS-01)
    if (!matchedRowId) {
      const candidates = rows
        .map((r) => ({ rowId: r.rowId, skuNorm: normalizeMatchToken(r.sku) }))
        .filter((c) => c.skuNorm.length >= 2)
        .sort((a, b) => b.skuNorm.length - a.skuNorm.length);
      for (const c of candidates) {
        if (fileNorm === c.skuNorm || fileNorm.startsWith(`${c.skuNorm}-`)) {
          matchedRowId = c.rowId;
          break;
        }
      }
    }

    // 3. Match against slugified product name prefix (unambiguous match)
    if (!matchedRowId && fileNorm.length >= 4) {
      const nameCandidates = rows
        .map((r) => ({ rowId: r.rowId, nameNorm: normalizeMatchToken(r.name) }))
        .filter((c) => c.nameNorm.length >= 4)
        .sort((a, b) => b.nameNorm.length - a.nameNorm.length);
      for (const c of nameCandidates) {
        if (
          fileNorm === c.nameNorm ||
          fileNorm.startsWith(`${c.nameNorm}-`) ||
          c.nameNorm.startsWith(`${fileNorm}-`)
        ) {
          matchedRowId = c.rowId;
          break;
        }
      }
    }

    if (matchedRowId) {
      if (!matches[matchedRowId]) matches[matchedRowId] = [];
      matches[matchedRowId].push(fileIdx);
    } else {
      unmatchedIndices.push(fileIdx);
    }
  });

  return { matches, unmatchedIndices };
}

/**
 * Detects a matching colour label from a photo filename (e.g., "KR-01_rose_pink_2.jpg" -> "Rose Pink").
 * Returns "" when no specific colour matches (or when the row only has "Standard").
 */
export function detectPhotoColorFromFileName(
  fileName: string,
  rowColors: string[],
  colorImageMap?: Record<string, string[]>
): string {
  // Check explicit Colour Images filename map first (exact or stem match)
  if (colorImageMap) {
    const fLower = fileName.trim().toLowerCase();
    const fStem = stripFileExt(fileName);
    for (const [colName, entries] of Object.entries(colorImageMap)) {
      for (const entry of entries) {
        if (/^https?:\/\//i.test(entry)) continue;
        if (
          entry.trim().toLowerCase() === fLower ||
          (fStem.length >= 2 && stripFileExt(entry) === fStem)
        ) {
          return colName.trim();
        }
      }
    }
  }

  const cleanColors = rowColors
    .map((c) => c.trim())
    .filter((c) => c && c.toLowerCase() !== 'standard');
  if (cleanColors.length === 0) return '';

  const paddedFile = `-${normalizeMatchToken(fileName)}-`;
  const sorted = [...cleanColors].sort((a, b) => b.length - a.length);
  for (const color of sorted) {
    const token = normalizeMatchToken(color);
    if (token.length >= 2 && paddedFile.includes(`-${token}-`)) {
      return color;
    }
  }
  return '';
}

/**
 * Returns deduplicated, normalized category names from bulk rows that do not yet exist
 * in knownCategories (case-insensitive comparison).
 */
export function findNewCategories(
  rowCategories: string[],
  knownCategories: string[]
): string[] {
  const knownLower = new Set(knownCategories.map((c) => c.trim().toLowerCase()));
  const seen = new Set<string>();
  const created: string[] = [];

  for (const raw of rowCategories) {
    const clean = normalizeCategoryName(raw);
    if (clean.length < 2) continue;
    const lower = clean.toLowerCase();
    if (knownLower.has(lower) || seen.has(lower)) continue;
    seen.add(lower);
    created.push(clean);
  }
  return created;
}
