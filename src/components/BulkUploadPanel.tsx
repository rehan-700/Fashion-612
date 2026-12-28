import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ProductCategory, ProductStatus, StorePublicConfig } from '../types';
import {
  BulkProductRow,
  BULK_TEMPLATE_FILENAME,
  detectPhotoColorFromFileName,
  downloadBulkTemplateExcel,
  findNewCategories,
  matchBulkPhotosToRows,
  parseBulkSpreadsheet,
  validateBulkRow,
} from '../utils/bulkProducts';
import { compressGalleryImages } from '../utils/imageUpload';
import { formatFriendlyError, formatINR, slugifyProductId } from '../utils/commerce';
import { buildDefaultVariants, suggestColorHex } from '../utils/inventory';
import {
  ensureCategoriesExistAdmin,
  saveProductAdmin,
  saveProductGalleryAdmin,
} from '../services/store';

interface BulkUploadPanelProps {
  categories: string[];
  storeConfig: StorePublicConfig;
  onStoreConfigChanged: (cfg: StorePublicConfig) => void;
  partner1Info: { name: string; phone: string };
  partner2Info: { name: string; phone: string };
  actorUid: string;
  onComplete: () => Promise<void>;
  onClose: () => void;
}

type StatusOverride = 'excel' | 'draft' | 'published';
type OwnerOverride = 'excel' | 'partner1' | 'partner2';

interface UnmatchedPhoto {
  id: string;
  fileName: string;
  file: File;
  previewUrl: string;
}

interface RowImportState {
  status: 'idle' | 'saving' | 'saved' | 'error' | 'skipped';
  message?: string;
}

export function BulkUploadPanel({
  categories,
  storeConfig,
  onStoreConfigChanged,
  partner1Info,
  partner2Info,
  actorUid,
  onComplete,
  onClose,
}: BulkUploadPanelProps) {
  const sheetInputRef = useRef<HTMLInputElement | null>(null);
  const bulkPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const [rows, setRows] = useState<BulkProductRow[]>([]);
  const [rowPhotoColors, setRowPhotoColors] = useState<Record<string, string[]>>({});
  const [fileName, setFileName] = useState('');
  const [parseError, setParseError] = useState('');
  const [unmappedHeaders, setUnmappedHeaders] = useState<string[]>([]);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);

  const [statusOverride, setStatusOverride] = useState<StatusOverride>('excel');
  const [ownerOverride, setOwnerOverride] = useState<OwnerOverride>('excel');

  const [matchingPhotos, setMatchingPhotos] = useState(false);
  const [photoSummary, setPhotoSummary] = useState('');
  const [rowBusyPhoto, setRowBusyPhoto] = useState<string | null>(null);
  const [unmatchedPhotos, setUnmatchedPhotos] = useState<UnmatchedPhoto[]>([]);

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [rowStates, setRowStates] = useState<Record<string, RowImportState>>({});
  const [importSummary, setImportSummary] = useState('');

  const handleDownloadTemplate = () => {
    downloadBulkTemplateExcel(categories.length > 0 ? categories : ['Kurtis', 'Sarees', 'Lehengas', 'Co-ord Sets', 'Menswear']);
  };

  const cleanupUnmatchedPreviews = (items: UnmatchedPhoto[]) => {
    items.forEach((p) => {
      try {
        URL.revokeObjectURL(p.previewUrl);
      } catch {
        // ignore
      }
    });
  };

  const handleSheetChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParseError('');
    setImportSummary('');
    setPhotoSummary('');
    setUnmappedHeaders([]);
    setRowStates({});
    cleanupUnmatchedPreviews(unmatchedPhotos);
    setUnmatchedPhotos([]);

    try {
      const buf = await file.arrayBuffer();
      const parsed = parseBulkSpreadsheet(buf, {
        defaultCategory: categories[0] || 'Kurtis',
        defaultOwner: 'partner1',
      });
      if (parsed.error) {
        setRows([]);
        setFileName('');
        setParseError(parsed.error);
        return;
      }
      setFileName(file.name);
      setRows(parsed.rows);
      const initialTags: Record<string, string[]> = {};
      parsed.rows.forEach((r) => {
        if (r.colorImageTags?.some(Boolean)) {
          initialTags[r.rowId] = r.colorImageTags;
        }
      });
      setRowPhotoColors(initialTags);
      setUnmappedHeaders(parsed.unmappedHeaders);
    } catch {
      setParseError('Could not read the selected file. Please try again with a valid .xlsx or .csv file.');
    }
  };

  const updateRow = (rowId: string, patch: Partial<BulkProductRow>) => {
    setRows((prev) => prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r)));
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.rowId !== rowId));
    setRowStates((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
  };

  const handleRowPhotoUpload = async (rowId: string, files: File[]) => {
    if (files.length === 0) return;
    const target = rows.find((r) => r.rowId === rowId);
    if (!target) return;
    setRowBusyPhoto(rowId);
    try {
      const { dataUrls, errors } = await compressGalleryImages(files);
      if (dataUrls.length > 0) {
        const detectedColors = files.slice(0, dataUrls.length).map((f) =>
          detectPhotoColorFromFileName(f.name, target.colors, target.colorImageMap)
        );
        updateRow(rowId, {
          imageUrls: [...target.imageUrls, ...dataUrls],
        });
        setRowPhotoColors((prev) => {
          const existing = prev[rowId] || target.imageUrls.map(() => '');
          return {
            ...prev,
            [rowId]: [...existing, ...detectedColors],
          };
        });
      }
      if (errors.length > 0) {
        setPhotoSummary(errors[0]);
      }
    } finally {
      setRowBusyPhoto(null);
    }
  };

  const handleRemoveRowPhoto = (rowId: string, imgIdx: number) => {
    const target = rows.find((r) => r.rowId === rowId);
    if (!target) return;
    updateRow(rowId, {
      imageUrls: target.imageUrls.filter((_, i) => i !== imgIdx),
    });
    setRowPhotoColors((prev) => {
      const existing = prev[rowId] || target.imageUrls.map(() => '');
      return {
        ...prev,
        [rowId]: existing.filter((_, i) => i !== imgIdx),
      };
    });
  };

  const handleChangeRowPhotoColor = (rowId: string, imgIdx: number, color: string) => {
    const target = rows.find((r) => r.rowId === rowId);
    if (!target) return;
    setRowPhotoColors((prev) => {
      const existing = [...(prev[rowId] || target.imageUrls.map(() => ''))];
      while (existing.length < target.imageUrls.length) existing.push('');
      existing[imgIdx] = color;
      return { ...prev, [rowId]: existing };
    });
  };

  const handleBulkPhotosSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || rows.length === 0) return;

    setMatchingPhotos(true);
    setPhotoSummary('');
    try {
      const { matches, unmatchedIndices } = matchBulkPhotosToRows(
        files.map((f) => f.name),
        rows
      );
      let attachedCount = 0;
      const updatedMap = new Map<string, string[]>();
      const updatedColorMap = new Map<string, string[]>();

      for (const [rowId, idxList] of Object.entries(matches)) {
        const row = rows.find((r) => r.rowId === rowId);
        if (!row) continue;
        const rowFiles = idxList.map((i) => files[i]);
        if (rowFiles.length === 0) continue;
        const { dataUrls } = await compressGalleryImages(rowFiles);
        if (dataUrls.length > 0) {
          const detected = rowFiles.slice(0, dataUrls.length).map((f) =>
            detectPhotoColorFromFileName(f.name, row.colors, row.colorImageMap)
          );
          const existingColors = rowPhotoColors[rowId] || row.imageUrls.map(() => '');
          updatedMap.set(rowId, [...row.imageUrls, ...dataUrls]);
          updatedColorMap.set(rowId, [...existingColors, ...detected]);
          attachedCount += dataUrls.length;
        }
      }

      if (updatedMap.size > 0) {
        setRows((prev) =>
          prev.map((r) => (updatedMap.has(r.rowId) ? { ...r, imageUrls: updatedMap.get(r.rowId)! } : r))
        );
        setRowPhotoColors((prev) => {
          const next = { ...prev };
          for (const [rowId, cols] of updatedColorMap.entries()) {
            next[rowId] = cols;
          }
          return next;
        });
      }

      if (unmatchedIndices.length > 0) {
        const newUnmatched: UnmatchedPhoto[] = unmatchedIndices.map((idx) => ({
          id: `unm_${Date.now()}_${idx}`,
          fileName: files[idx].name,
          file: files[idx],
          previewUrl: URL.createObjectURL(files[idx]),
        }));
        setUnmatchedPhotos((prev) => [...prev, ...newUnmatched]);
      }

      setPhotoSummary(
        `Matched ${attachedCount} photo${attachedCount === 1 ? '' : 's'} across ${updatedMap.size} product${updatedMap.size === 1 ? '' : 's'}${
          unmatchedIndices.length > 0
            ? ` · ${unmatchedIndices.length} unmatched photo${unmatchedIndices.length === 1 ? '' : 's'} ready to assign below.`
            : '.'
        }`
      );
    } finally {
      setMatchingPhotos(false);
    }
  };

  const handleAssignUnmatched = async (photo: UnmatchedPhoto, rowId: string) => {
    if (!rowId) return;
    await handleRowPhotoUpload(rowId, [photo.file]);
    try {
      URL.revokeObjectURL(photo.previewUrl);
    } catch {
      // ignore
    }
    setUnmatchedPhotos((prev) => prev.filter((p) => p.id !== photo.id));
  };

  const handleDismissUnmatched = (photo: UnmatchedPhoto) => {
    try {
      URL.revokeObjectURL(photo.previewUrl);
    } catch {
      // ignore
    }
    setUnmatchedPhotos((prev) => prev.filter((p) => p.id !== photo.id));
  };

  const rowEvaluations = rows.map((row) => ({
    row,
    validation: validateBulkRow(row, categories),
  }));

  const readyRows = rowEvaluations.filter(
    (e) =>
      e.validation.errors.length === 0 &&
      e.validation.hasValidImage &&
      rowStates[e.row.rowId]?.status !== 'saved'
  );
  const needsPhotoCount = rowEvaluations.filter(
    (e) => e.validation.errors.length === 0 && !e.validation.hasValidImage
  ).length;
  const errorRowCount = rowEvaluations.filter((e) => e.validation.errors.length > 0).length;

  const handleImportAllReady = async () => {
    if (readyRows.length === 0 || importing) return;
    setImporting(true);
    setImportSummary('');
    setImportProgress({ done: 0, total: readyRows.length });

    let savedCount = 0;
    let failedCount = 0;

    for (let i = 0; i < readyRows.length; i += 1) {
      const { row } = readyRows[i];
      setRowStates((prev) => ({ ...prev, [row.rowId]: { status: 'saving' } }));

      const chosenOwner: 'partner1' | 'partner2' =
        ownerOverride === 'excel' ? row.uploadedByAdminId : ownerOverride;
      const ownerInfo = chosenOwner === 'partner2' ? partner2Info : partner1Info;
      const finalStatus: ProductStatus =
        statusOverride === 'excel' ? row.status : statusOverride;
      const id = slugifyProductId(row.name);
      const variants = buildDefaultVariants(row.sizes, row.colors, row.stock);

      try {
        const res = await saveProductAdmin(
          {
            id,
            sku: row.sku,
            name: row.name,
            category: row.category as ProductCategory,
            description: row.description || row.name,
            fabric: row.fabric,
            fitShape: row.fitShape,
            length: row.length,
            neck: row.neck,
            sleeveLength: row.sleeveLength,
            sleeveStyling: row.sleeveStyling,
            pattern: row.pattern,
            printOrPatternType: row.printOrPatternType,
            netQuantity: row.netQuantity,
            numberOfPockets: row.numberOfPockets,
            occasion: row.occasion,
            hemline: row.hemline,
            brand: row.brand,
            character: row.character,
            genericName: row.genericName,
            countryOfOrigin: row.countryOfOrigin,
            care: row.care,
            packContents: row.packContents,
            dispatchTime: row.dispatchTime,
            maxDeliveryDays: row.maxDeliveryDays,
            deliveryMode: row.deliveryMode,
            deliveryDate: row.deliveryMode === 'manual' ? row.deliveryDate : '',
            returnPolicy: row.returnPolicy,
            sizeChart: row.sizeChart,
            color: row.colors[0] === 'Standard' ? '' : row.colors[0],
            colors: row.colors,
            colorOptions: row.colors.map((c, idx) => ({
              name: c,
              hex: suggestColorHex(c),
              active: true,
              sortOrder: idx,
            })),
            price: row.price,
            mrp: Math.max(row.price, row.mrp),
            stock: row.stock,
            sizes: row.sizes,
            variants,
            manualOutOfStock: false,
            archived: finalStatus === 'hidden',
            status: finalStatus,
            imageUrl: row.imageUrls[0],
            imageUrls: [row.imageUrls[0]],
            uploadedByAdminId: chosenOwner,
            uploadedByName: ownerInfo.name,
            uploadedByPhone: ownerInfo.phone,
            badge: row.badge,
            featured: row.featured,
            active: finalStatus === 'published',
          },
          undefined,
          '',
          true,
          actorUid
        );

        // Save ALL photos (unlimited, with per-colour tags) into the gallery subcollection
        let galleryWarning = '';
        try {
          const colorsForRow = rowPhotoColors[row.rowId] || [];
          const defaultColor = row.colors.length === 1 && row.colors[0] !== 'Standard' ? row.colors[0] : '';
          await saveProductGalleryAdmin(
            id,
            row.imageUrls.map((url, idx) => ({
              color: (colorsForRow[idx] ?? defaultColor).trim(),
              imageUrl: url,
              sortOrder: idx,
            }))
          );
        } catch (galErr) {
          galleryWarning = ` · Photo gallery issue: ${formatFriendlyError(galErr, 'please re-upload extra photos in Edit Product.')}`;
        }

        savedCount += 1;
        setRowStates((prev) => ({
          ...prev,
          [row.rowId]: {
            status: 'saved',
            message: `Saved as ${res.productCode} (${row.imageUrls.length} photo${row.imageUrls.length === 1 ? '' : 's'})${galleryWarning}`,
          },
        }));
      } catch (err) {
        failedCount += 1;
        setRowStates((prev) => ({
          ...prev,
          [row.rowId]: {
            status: 'error',
            message: formatFriendlyError(err, 'Could not save this product row.'),
          },
        }));
      }

      setImportProgress({ done: i + 1, total: readyRows.length });
    }

    // Auto-create any new categories introduced by imported rows (NO image — admin adds image later)
    let createdCats: string[] = [];
    if (savedCount > 0) {
      try {
        const importedCats = readyRows.map((entry) => entry.row.category).filter(Boolean);
        const expectedNew = findNewCategories(importedCats, categories);
        if (expectedNew.length > 0) {
          const catRes = await ensureCategoriesExistAdmin(importedCats, categories, storeConfig);
          createdCats = catRes.created;
          if (catRes.updatedConfig) {
            onStoreConfigChanged(catRes.updatedConfig);
          }
        }
      } catch {
        // Non-fatal: products were already imported successfully
      }
    }

    setImporting(false);
    const catNote =
      createdCats.length > 0
        ? ` Auto-created ${createdCats.length} new categor${createdCats.length === 1 ? 'y' : 'ies'} (${createdCats.join(', ')}) — add photos manually in Admin → Categories.`
        : '';
    setImportSummary(
      `Bulk import finished: ${savedCount} added${failedCount > 0 ? `, ${failedCount} failed` : ''}.${catNote}`
    );
    if (savedCount > 0) {
      await onComplete();
    }
  };

  return (
    <section className="bg-white border border-[#C9A24B] p-4 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E6E2DA]">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#A68232]" />
            <h2 className="font-display text-2xl font-semibold text-[#111111]">
              Bulk Product Upload (.xlsx)
            </h2>
          </div>
          <p className="text-xs text-[#5C564E] mt-1">
            Download the Excel format with all e-commerce product details, fill in your styles, attach photos in bulk or per row, and import directly to Fashion 612.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-[#5C564E] hover:text-[#111111] cursor-pointer"
          aria-label="Close bulk upload"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Step 1 & Step 2 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A68232]">
            Step 1 · Download Excel Format
          </p>
          <p className="text-xs text-[#5C564E]">
            Includes all product highlights (Fabric, Color, Fit/Shape, Length), additional details (Neck, Sleeves, Pattern, Occasion, Hemline, Brand, Generic Name, Country of Origin), delivery dates, and image columns.
          </p>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2D6A4F] text-white text-xs font-semibold hover:bg-[#23543E] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Format ({BULK_TEMPLATE_FILENAME})</span>
          </button>
        </div>

        <div className="bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A68232]">
            Step 2 · Upload Filled Excel / CSV
          </p>
          <p className="text-xs text-[#5C564E]">
            Upload your filled <span className="font-mono">.xlsx</span>, <span className="font-mono">.xls</span>, or <span className="font-mono">.csv</span> file to preview and verify every row before saving.
          </p>
          <input
            ref={sheetInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleSheetChange}
            className="hidden"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => sheetInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-black text-white text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{fileName ? 'Replace Excel File' : 'Upload Filled Excel'}</span>
            </button>
            {fileName && (
              <span className="text-xs text-[#111111] font-medium truncate max-w-[200px]">
                {fileName}
              </span>
            )}
          </div>
        </div>
      </div>

      {parseError && (
        <div className="bg-[#FFF5F5] border border-[#9E2A2B]/40 p-3 flex items-start gap-2 text-xs text-[#9E2A2B]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{parseError}</span>
        </div>
      )}

      {unmappedHeaders.length > 0 && (
        <div className="bg-[#FFF9ED] border border-[#C9A24B]/50 p-3 text-xs text-[#5C564E]">
          Ignored unknown columns: <span className="font-mono text-[#111111]">{unmappedHeaders.join(', ')}</span>
        </div>
      )}

      {rows.length > 0 && (
        <>
          {/* Step 3 — Bulk Photo Upload & Options */}
          <div className="bg-[#FFF9ED] border border-[#C9A24B]/50 p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A68232]">
                  Step 3 · Attach Product Photos (Bulk Auto-Match or Per Row)
                </p>
                <p className="text-xs text-[#5C564E] mt-0.5">
                  Select multiple photos at once. Files named after the product&apos;s <strong>SKU</strong>, <strong>Image Match Key</strong>, or <strong>Name</strong> (e.g. <span className="font-mono">EX-TS-001_1.jpg</span>) auto-attach in HD. Or tap <strong>+ Photo</strong> on any row below.
                </p>
              </div>
              <input
                ref={bulkPhotoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleBulkPhotosSelect}
                className="hidden"
              />
              <button
                type="button"
                disabled={matchingPhotos}
                onClick={() => bulkPhotoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#111111] text-[#DFBE6F] text-xs font-semibold hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer shrink-0 disabled:opacity-60"
              >
                {matchingPhotos ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                <span>{matchingPhotos ? 'Matching Photos...' : 'Bulk Upload & Auto-Match Photos'}</span>
              </button>
            </div>
            {photoSummary && (
              <p className="text-xs font-medium text-[#111111]">{photoSummary}</p>
            )}

            {unmatchedPhotos.length > 0 && (
              <div className="pt-2 border-t border-[#C9A24B]/30 space-y-2">
                <p className="text-[11px] font-semibold text-[#111111]">
                  Unmatched Photos ({unmatchedPhotos.length}) — assign to a product row:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {unmatchedPhotos.map((ph) => (
                    <div key={ph.id} className="bg-white border border-[#E6E2DA] p-2 flex items-center gap-2">
                      <img src={ph.previewUrl} alt="" className="w-10 h-12 object-cover bg-[#F3F1EC] shrink-0" />
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="text-[11px] text-[#111111] truncate">{ph.fileName}</p>
                        <select
                          defaultValue=""
                          onChange={(e) => handleAssignUnmatched(ph, e.target.value)}
                          className="w-full border border-[#E6E2DA] px-1.5 py-1 text-[11px] bg-white"
                        >
                          <option value="">Assign to row...</option>
                          {rows.map((r) => (
                            <option key={r.rowId} value={r.rowId}>
                              Row {r.excelRow}: {r.sku} — {r.name.slice(0, 22)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDismissUnmatched(ph)}
                        className="p-1 text-[#5C564E] hover:text-[#9E2A2B] cursor-pointer"
                        aria-label="Remove unmatched photo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 4 — Import Controls & Summary */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#FAF9F6] border border-[#E6E2DA] p-3.5">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-[#111111]">
                {rows.length} row{rows.length === 1 ? '' : 's'}
              </span>
              <span className="text-[#2D6A4F] font-medium">
                {readyRows.length} ready to import
              </span>
              {needsPhotoCount > 0 && (
                <span className="text-[#A68232] font-medium">
                  {needsPhotoCount} need photo
                </span>
              )}
              {errorRowCount > 0 && (
                <span className="text-[#9E2A2B] font-medium">
                  {errorRowCount} with errors
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={statusOverride}
                onChange={(e) => setStatusOverride(e.target.value as StatusOverride)}
                className="border border-[#E6E2DA] bg-white px-2.5 py-2 text-xs"
                aria-label="Bulk status option"
              >
                <option value="excel">Status: From Excel</option>
                <option value="draft">Save All as Draft</option>
                <option value="published">Publish Ready Rows</option>
              </select>
              <select
                value={ownerOverride}
                onChange={(e) => setOwnerOverride(e.target.value as OwnerOverride)}
                className="border border-[#E6E2DA] bg-white px-2.5 py-2 text-xs"
                aria-label="Bulk owner option"
              >
                <option value="excel">Owner: From Excel</option>
                <option value="partner1">Assign All: {partner1Info.name}</option>
                <option value="partner2">Assign All: {partner2Info.name}</option>
              </select>
              <button
                type="button"
                disabled={importing || readyRows.length === 0}
                onClick={handleImportAllReady}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#C9A24B] text-black text-xs font-semibold hover:bg-[#B08B36] transition-colors cursor-pointer disabled:opacity-50"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>
                  {importing
                    ? `Importing ${importProgress.done}/${importProgress.total}...`
                    : `Import ${readyRows.length} Ready Product${readyRows.length === 1 ? '' : 's'}`}
                </span>
              </button>
            </div>
          </div>

          {importSummary && (
            <div className="bg-[#EEF7F2] border border-[#2D6A4F]/40 p-3 flex items-center gap-2 text-xs font-medium text-[#2D6A4F]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{importSummary}</span>
            </div>
          )}

          {/* Row Preview List */}
          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
            {rowEvaluations.map(({ row, validation }) => {
              const rState = rowStates[row.rowId];
              const isExpanded = expandedRowId === row.rowId;
              const isSaved = rState?.status === 'saved';

              const detailPairs: Array<[string, string]> = (
                [
                  ['Fabric', row.fabric],
                  ['Colours', row.colors.join(', ')],
                  ['Fit / Shape', row.fitShape],
                  ['Length', row.length],
                  ['Neck', row.neck],
                  ['Sleeve Length', row.sleeveLength],
                  ['Sleeve Styling', row.sleeveStyling],
                  ['Pattern', row.pattern],
                  ['Print / Pattern', row.printOrPatternType],
                  ['Net Qty (N)', row.netQuantity],
                  ['Pockets', row.numberOfPockets],
                  ['Occasion', row.occasion],
                  ['Hemline', row.hemline],
                  ['Brand', row.brand],
                  ['Character', row.character],
                  ['Generic Name', row.genericName],
                  ['Origin', row.countryOfOrigin],
                  ['Delivery', row.deliveryMode === 'manual' ? (row.deliveryDate || 'Manual') : (row.maxDeliveryDays ? `Max ${row.maxDeliveryDays}d (Auto)` : 'Store default')],
                ] as Array<[string, string]>
              ).filter(([, v]) => Boolean(v));

              return (
                <div
                  key={row.rowId}
                  className={`border p-3 space-y-2.5 ${
                    isSaved
                      ? 'bg-[#EEF7F2]/60 border-[#2D6A4F]/40'
                      : validation.errors.length > 0
                      ? 'bg-[#FFF5F5]/60 border-[#9E2A2B]/40'
                      : !validation.hasValidImage
                      ? 'bg-[#FFF9ED]/50 border-[#C9A24B]/50'
                      : 'bg-white border-[#E6E2DA]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {/* Thumbnails + Colour Tag + Manual Add Photo (unlimited) */}
                    <div className="flex items-start gap-1.5 shrink-0 flex-wrap max-w-[260px]">
                      {row.imageUrls.map((url, idx) => {
                        const assignableColors = row.colors.filter((c) => c && c.toLowerCase() !== 'standard');
                        const selectedTag = (rowPhotoColors[row.rowId] || [])[idx] || '';
                        return (
                          <div key={`${row.rowId}-img-${idx}`} className="flex flex-col w-14 border border-[#E6E2DA] bg-white overflow-hidden">
                            <div className="relative w-14 h-14 bg-[#F3F1EC]">
                              <img src={url} alt="" className="w-full h-full object-cover object-top" />
                              {!isSaved && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRowPhoto(row.rowId, idx)}
                                  aria-label="Remove photo"
                                  className="absolute top-0 right-0 w-4 h-4 bg-black/75 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                            {!isSaved && assignableColors.length > 0 && (
                              <select
                                value={selectedTag}
                                onChange={(e) => handleChangeRowPhotoColor(row.rowId, idx, e.target.value)}
                                aria-label={`Colour tag for row ${row.excelRow} photo ${idx + 1}`}
                                className="w-full text-[9px] bg-white border-t border-[#E6E2DA] px-0.5 py-0.5 text-[#111111] focus:outline-none"
                              >
                                <option value="">All</option>
                                {assignableColors.map((c) => (
                                  <option key={`${row.rowId}-ct-${idx}-${c}`} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        );
                      })}
                      {!isSaved && (
                        <label className="w-14 h-14 border border-dashed border-[#A68232] bg-[#FAF9F6] flex flex-col items-center justify-center text-[9px] text-[#A68232] cursor-pointer hover:bg-[#FFF9ED]">
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            className="hidden"
                            onChange={(e) => {
                              const picked = Array.from(e.target.files || []);
                              e.target.value = '';
                              handleRowPhotoUpload(row.rowId, picked);
                            }}
                          />
                          {rowBusyPhoto === row.rowId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <ImagePlus className="w-3.5 h-3.5 mb-0.5" />
                              <span>+ Photo</span>
                            </>
                          )}
                        </label>
                      )}
                    </div>

                    {/* Editable core fields */}
                    <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
                      <div className="col-span-2 sm:col-span-2">
                        <label className="block text-[10px] text-[#5C564E] mb-0.5">
                          Row {row.excelRow} · Name {row.isExample ? '(Example)' : ''}
                        </label>
                        <input
                          value={row.name}
                          disabled={isSaved}
                          onChange={(e) =>
                            updateRow(row.rowId, { name: e.target.value, isExample: /^\[example\]/i.test(e.target.value) })
                          }
                          className="w-full border border-[#E6E2DA] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#5C564E] mb-0.5">Category</label>
                        <input
                          value={row.category}
                          disabled={isSaved}
                          onChange={(e) => updateRow(row.rowId, { category: e.target.value })}
                          className="w-full border border-[#E6E2DA] bg-white px-2 py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#5C564E] mb-0.5">Price (₹)</label>
                        <input
                          type="number"
                          value={row.price}
                          disabled={isSaved}
                          onChange={(e) => updateRow(row.rowId, { price: Number(e.target.value) || 0 })}
                          className="w-full border border-[#E6E2DA] bg-white px-2 py-1 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#5C564E] mb-0.5">MRP (₹)</label>
                        <input
                          type="number"
                          value={row.mrp}
                          disabled={isSaved}
                          onChange={(e) => updateRow(row.rowId, { mrp: Number(e.target.value) || 0 })}
                          className="w-full border border-[#E6E2DA] bg-white px-2 py-1 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#5C564E] mb-0.5">Stock</label>
                        <input
                          type="number"
                          value={row.stock}
                          disabled={isSaved}
                          onChange={(e) => updateRow(row.rowId, { stock: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full border border-[#E6E2DA] bg-white px-2 py-1 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                    <p className="mt-1 text-[10px] text-[#7A7267]">
                      Price = customer pays · MRP = crossed-out tag price (MRP ≥ Price)
                    </p>

                    {/* Row actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedRowId(isExpanded ? null : row.rowId)}
                        className="px-2 py-1.5 border border-[#E6E2DA] text-[11px] font-medium text-[#111111] hover:bg-[#F3F1EC] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Details</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                      {!isSaved && (
                        <button
                          type="button"
                          onClick={() => removeRow(row.rowId)}
                          className="p-1.5 border border-[#E6E2DA] text-[#5C564E] hover:text-[#9E2A2B] hover:border-[#9E2A2B] cursor-pointer"
                          aria-label="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Status / errors / warnings line */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-mono text-[#5C564E]">SKU: {row.sku}</span>
                    <span className="text-[#5C564E]">· Sizes: {row.sizes.join(', ')}</span>
                    {rState?.status === 'saved' && (
                      <span className="text-[#2D6A4F] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {rState.message}
                      </span>
                    )}
                    {rState?.status === 'saving' && (
                      <span className="text-[#A68232] font-medium inline-flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" /> Saving...
                      </span>
                    )}
                    {rState?.status === 'error' && (
                      <span className="text-[#9E2A2B] font-medium">{rState.message}</span>
                    )}
                    {!isSaved && validation.errors.map((err, i) => (
                      <span key={`e-${i}`} className="text-[#9E2A2B] font-medium">
                        {err}
                      </span>
                    ))}
                    {!isSaved && validation.warnings.map((w, i) => (
                      <span key={`w-${i}`} className="text-[#A68232]">
                        {w}
                      </span>
                    ))}
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-[#E6E2DA] grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-[11px]">
                      {detailPairs.map(([k, v]) => (
                        <div key={k}>
                          <span className="text-[#5C564E]">{k}: </span>
                          <span className="text-[#111111] font-medium">{v}</span>
                        </div>
                      ))}
                      {row.description && (
                        <div className="col-span-2 sm:col-span-4 text-[#5C564E]">
                          <span className="font-medium text-[#111111]">Description: </span>
                          {row.description}
                        </div>
                      )}
                      {row.imageMatchKey && (
                        <div className="col-span-2 sm:col-span-4 text-[#5C564E]">
                          <span className="font-medium text-[#111111]">Image Match Key: </span>
                          <span className="font-mono">{row.imageMatchKey}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
