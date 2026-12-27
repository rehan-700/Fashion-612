import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  ChevronUp,
  Copy,
  Heart,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Ruler,
  Share2,
  ShoppingBag,
  Star,
  Truck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Product, ProductGalleryImage, Review, StorePublicConfig } from '../types';
import {
  buildWhatsAppProductUrl,
  calculateDiscountPercent,
  computeProductDeliveryInfo,
  formatIndianPhoneDisplay,
  formatINR,
  isValidIndianPincode,
  parseSizeChartRows,
  resolveLivePartnerContact,
} from '../utils/commerce';
import {
  getProductColors,
  getVariantAvailableStock,
  isLowStock,
} from '../utils/inventory';
import {
  createProductReview,
  fetchProductGallery,
  fetchProductReviews,
  formatOrderDate,
} from '../services/store';

interface ProductDetailModalProps {
  product: Product | null;
  mode?: 'modal' | 'page';
  relatedProducts?: Product[];
  storeConfig: StorePublicConfig;
  user: User | null;
  isWishlisted: boolean;
  onClose: () => void;
  onSelectRelated?: (product: Product) => void;
  onAddToBag: (product: Product, size: string, color?: string, quantity?: number) => void;
  onBuyNow: (product: Product, size: string, color?: string, quantity?: number) => void;
  onToggleWishlist: (productId: string) => void;
  onRequireLogin: () => void;
}

export function ProductDetailModal({
  product,
  mode = 'modal',
  relatedProducts = [],
  storeConfig,
  user,
  isWishlisted,
  onClose,
  onSelectRelated,
  onAddToBag,
  onBuyNow,
  onToggleWishlist,
  onRequireLogin,
}: ProductDetailModalProps) {
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [pin, setPin] = useState('');
  const [pinStatus, setPinStatus] = useState<'idle' | 'ok' | 'invalid'>('idle');
  const [addedFlash, setAddedFlash] = useState(false);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [failedIndices, setFailedIndices] = useState<Record<number, boolean>>({});

  const [galleryDocs, setGalleryDocs] = useState<ProductGalleryImage[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [specsCopied, setSpecsCopied] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [showAdditionalDetails, setShowAdditionalDetails] = useState(true);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!product) return;
    setSelectedSize(product.sizes[0] || 'Free Size');
    setSelectedColor(getProductColors(product)[0] || 'Standard');
    setQuantity(1);
    setZoomed(false);
    setPinStatus('idle');
    setAddedFlash(false);
    setActiveImgIdx(0);
    setFailedIndices({});
    setShowSizeGuide(false);
    setReviewError('');
    setReviewComment('');
    setGalleryDocs([]);

    let active = true;
    fetchProductReviews(product.id).then((list) => {
      if (active) setReviews(list);
    });
    fetchProductGallery(product.id).then((items) => {
      if (active) setGalleryDocs(items);
    });
    return () => {
      active = false;
    };
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const colors = getProductColors(product);
  const chosenSize = selectedSize || product.sizes[0] || 'Free Size';
  const chosenColor = selectedColor || colors[0] || 'Standard';

  // Strictly isolate photos per selected colour when gallery subcollection docs exist
  const chosenColorLower = chosenColor.trim().toLowerCase();
  const isGeneralTag = (c: string) => {
    const lc = (c || '').trim().toLowerCase();
    return lc === '' || lc === 'standard' || lc === 'all' || lc === 'general';
  };
  const colorSpecificUrls = galleryDocs
    .filter((d) => (d.color || '').trim().toLowerCase() === chosenColorLower)
    .map((d) => d.imageUrl)
    .filter(Boolean);
  const generalUrls = galleryDocs
    .filter((d) => isGeneralTag(d.color))
    .map((d) => d.imageUrl)
    .filter(Boolean);

  const legacyGallery =
    Array.isArray(product.imageUrls) && product.imageUrls.length > 0
      ? product.imageUrls
      : [product.imageUrl];

  const gallery =
    colorSpecificUrls.length > 0
      ? colorSpecificUrls
      : galleryDocs.length > 0
      ? generalUrls.length > 0
        ? generalUrls
        : [product.imageUrl]
      : legacyGallery;

  const safeIdx = Math.min(activeImgIdx, Math.max(0, gallery.length - 1));
  const currentImg = gallery[safeIdx] || product.imageUrl;
  const variantStock = getVariantAvailableStock(product, chosenSize, chosenColor);
  const outOfStock = variantStock <= 0;
  const lowStock = isLowStock(variantStock);
  const maxQty = Math.max(1, Math.min(10, variantStock));

  const liveContact = resolveLivePartnerContact(
    storeConfig,
    product.uploadedByAdminId,
    product.uploadedByName,
    product.uploadedByPhone
  );
  const productWaUrl = buildWhatsAppProductUrl(
    liveContact.phone,
    product.name,
    product.price,
    chosenSize
  );
  const contactLabel = liveContact.name && product.uploadedByAdminId
    ? `Ask ${liveContact.name} on WhatsApp`
    : 'Ask a Question on WhatsApp';

  const discountPct = calculateDiscountPercent(product.mrp, product.price);
  const publicCode = product.productCode || product.sku;
  const deliveryEstimate = computeProductDeliveryInfo(product);
  const formattedPartnerPhone = formatIndianPhoneDisplay(liveContact.phone);

  const handleAdd = () => {
    if (outOfStock) return;
    onAddToBag(product, chosenSize, chosenColor, Math.min(quantity, maxQty));
    setAddedFlash(true);
    window.setTimeout(() => setAddedFlash(false), 1200);
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    onBuyNow(product, chosenSize, chosenColor, Math.min(quantity, maxQty));
  };

  const handleCheckPin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinStatus(isValidIndianPincode(pin) ? 'ok' : 'invalid');
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (reviewComment.trim().length < 3) {
      setReviewError('Please write at least 3 characters.');
      return;
    }
    setSubmittingReview(true);
    setReviewError('');
    try {
      await createProductReview(
        product.id,
        user,
        user.displayName || 'Fashion 612 Buyer',
        reviewRating,
        reviewComment
      );
      const updated = await fetchProductReviews(product.id);
      setReviews(updated);
      setReviewComment('');
      setReviewRating(5);
    } catch {
      setReviewError('Could not save your review right now. Please try again.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const customSizeChart = parseSizeChartRows(product.sizeChart);
  const displayColor =
    chosenColor && chosenColor !== 'Standard'
      ? chosenColor
      : product.color?.trim() || '';

  const highlightItems: Array<{ label: string; value: string }> = [
    ...(product.fabric?.trim() ? [{ label: 'Fabric', value: product.fabric.trim() }] : []),
    ...(displayColor ? [{ label: 'Color', value: displayColor }] : []),
    ...(product.fitShape?.trim() ? [{ label: 'Fit/Shape', value: product.fitShape.trim() }] : []),
    ...(product.length?.trim() ? [{ label: 'Length', value: product.length.trim() }] : []),
  ];

  const additionalDetailItems: Array<{ label: string; value: string; mono?: boolean }> = [
    ...(product.neck?.trim() ? [{ label: 'Neck', value: product.neck.trim() }] : []),
    ...(product.sleeveLength?.trim() ? [{ label: 'Sleeve Length', value: product.sleeveLength.trim() }] : []),
    ...(product.sleeveStyling?.trim() ? [{ label: 'Sleeve Styling', value: product.sleeveStyling.trim() }] : []),
    ...(product.pattern?.trim() ? [{ label: 'Pattern', value: product.pattern.trim() }] : []),
    ...(product.printOrPatternType?.trim() ? [{ label: 'Print Or Pattern Type', value: product.printOrPatternType.trim() }] : []),
    ...(product.netQuantity?.trim() ? [{ label: 'Net Quantity (N)', value: product.netQuantity.trim() }] : []),
    ...(product.numberOfPockets?.trim() ? [{ label: 'Number of Pockets', value: product.numberOfPockets.trim() }] : []),
    ...(product.occasion?.trim() ? [{ label: 'Occasion', value: product.occasion.trim() }] : []),
    ...(product.hemline?.trim() ? [{ label: 'Hemline', value: product.hemline.trim() }] : []),
    ...(product.brand?.trim() ? [{ label: 'Brand', value: product.brand.trim() }] : []),
    ...(product.character?.trim() ? [{ label: 'Character', value: product.character.trim() }] : []),
    ...(product.genericName?.trim() ? [{ label: 'Generic Name', value: product.genericName.trim() }] : []),
    ...(product.countryOfOrigin?.trim() ? [{ label: 'Country of Origin', value: product.countryOfOrigin.trim() }] : []),
    { label: 'Product Code', value: publicCode, mono: true },
    ...(product.care?.trim() ? [{ label: 'Care', value: product.care.trim() }] : []),
    ...(product.packContents?.trim() ? [{ label: 'Pack Contains', value: product.packContents.trim() }] : []),
    ...(product.dispatchTime?.trim() ? [{ label: 'Dispatch Time', value: product.dispatchTime.trim() }] : []),
  ];

  const handleCopySpecs = async () => {
    const lines = [
      `${product.name} (${publicCode})`,
      `Price: ${formatINR(product.price)}`,
      ...highlightItems.map((i) => `${i.label}: ${i.value}`),
      ...additionalDetailItems.filter((i) => i.label !== 'Product Code').map((i) => `${i.label}: ${i.value}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setSpecsCopied(true);
      window.setTimeout(() => setSpecsCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = `${product.name} — Fashion 612`;
    const shareText = `Check out ${product.name} for ${formatINR(product.price)} on Fashion 612`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
        return;
      }
    } catch {
      // user cancelled or share unavailable — fall through to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const isPage = mode === 'page';

  const cardInner = (
    <div
      className={
        isPage
          ? 'bg-[#FAF9F6] w-full max-w-6xl mx-auto border border-[#E6E2DA] shadow-sm flex flex-col pb-20 sm:pb-0'
          : 'animate-modal-in relative bg-[#FAF9F6] w-full max-w-4xl h-[96vh] sm:h-auto sm:max-h-[90vh] shadow-2xl flex flex-col overflow-hidden'
      }
    >
      {/* Top breadcrumb / back bar */}
      <div className="shrink-0 z-20 bg-white border-b border-[#E6E2DA] px-3 sm:px-5 h-12 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 py-1.5 pr-3 text-sm font-medium text-[#111111] hover:text-[#A68232] transition-colors cursor-pointer shrink-0"
          aria-label="Go back to store"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>{isPage ? 'Back to Shop' : 'Back'}</span>
        </button>

        <span className="text-xs font-medium text-[#5C564E] truncate">
          {product.category} / {product.name}
        </span>

        {!isPage ? (
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 -mr-1.5 flex items-center justify-center text-[#111111] hover:bg-black hover:text-[#DFBE6F] transition-colors cursor-pointer shrink-0"
            aria-label="Close product details"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <span className="w-9 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Product content */}
      <div className={isPage ? '' : 'flex-1 overflow-y-auto overscroll-contain'}>
        <div className="grid grid-cols-1 md:grid-cols-2">
            {/* Left: Full Uncropped Multi-Photo Gallery with Zoom & Swipe */}
            <div className="bg-white flex flex-col border-b md:border-b-0 md:border-r border-[#E6E2DA]">
              <div
                className="w-full h-[330px] sm:h-[460px] md:h-[520px] bg-white relative overflow-hidden flex items-center justify-center touch-pan-y"
                onTouchStart={(e) => {
                  touchStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartX.current === null || gallery.length <= 1) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                  const dx = endX - touchStartX.current;
                  touchStartX.current = null;
                  if (Math.abs(dx) < 40) return;
                  setZoomed(false);
                  if (dx < 0) {
                    setActiveImgIdx((i) => (i + 1) % gallery.length);
                  } else {
                    setActiveImgIdx((i) => (i - 1 + gallery.length) % gallery.length);
                  }
                }}
              >
                {!failedIndices[safeIdx] ? (
                  <img
                    src={currentImg}
                    alt={`${product.name} photo ${safeIdx + 1}`}
                    referrerPolicy="no-referrer"
                    onClick={() => setZoomed((z) => !z)}
                    onError={() =>
                      setFailedIndices((prev) => ({ ...prev, [safeIdx]: true }))
                    }
                    className={`w-full h-full object-contain object-center transition-transform duration-300 cursor-zoom-in select-none ${
                      zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#F3F1EC]">
                    <span className="font-display text-2xl text-[#111111]">
                      Fashion 612
                    </span>
                    <span className="text-xs text-[#5C564E] mt-1">{product.name}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  aria-label={zoomed ? 'Zoom out photo' : 'Zoom in photo'}
                  className="absolute top-2.5 right-2.5 w-8 h-8 bg-black/60 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                >
                  {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                </button>

                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomed(false);
                        setActiveImgIdx((i) => (i - 1 + gallery.length) % gallery.length);
                      }}
                      aria-label="Previous photo"
                      className="hidden sm:flex absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 bg-black/55 text-white items-center justify-center hover:bg-black cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setZoomed(false);
                        setActiveImgIdx((i) => (i + 1) % gallery.length);
                      }}
                      aria-label="Next photo"
                      className="hidden sm:flex absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 bg-black/55 text-white items-center justify-center hover:bg-black cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <span className="absolute bottom-2.5 right-2.5 bg-black/65 text-white text-[10px] font-medium px-2 py-0.5 tabular-nums">
                      {safeIdx + 1} / {gallery.length}
                    </span>
                  </>
                )}
              </div>

              {/* Clean pagination dots under main photo */}
              {gallery.length > 1 && (
                <div className="flex items-center justify-center gap-1.5 py-2 bg-white">
                  {gallery.map((_, idx) => (
                    <button
                      key={`${product.id}-dot-${idx}`}
                      type="button"
                      onClick={() => {
                        setZoomed(false);
                        setActiveImgIdx(idx);
                      }}
                      aria-label={`Show photo ${idx + 1}`}
                      className={`h-1.5 transition-all cursor-pointer rounded-full ${
                        idx === safeIdx ? 'w-5 bg-[#C9A24B]' : 'w-1.5 bg-[#D6D0C5] hover:bg-[#9E9589]'
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* Thumbnails strip (uncropped object-contain) */}
              {gallery.length > 1 && (
                <div className="flex gap-1.5 sm:gap-2 overflow-x-auto px-3 pb-2.5 pt-0.5 bg-white">
                  {gallery.map((imgUrl, idx) => (
                    <button
                      key={`${product.id}-thumb-${idx}`}
                      type="button"
                      onClick={() => {
                        setZoomed(false);
                        setActiveImgIdx(idx);
                      }}
                      aria-label={`View photo ${idx + 1}`}
                      className={`w-11 h-12 sm:w-14 sm:h-16 shrink-0 overflow-hidden bg-white border-2 cursor-pointer transition-colors ${
                        idx === safeIdx
                          ? 'border-[#C9A24B]'
                          : 'border-[#E6E2DA] opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain object-center"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Contiguous Purchase Module */}
            <div className="px-4 pt-3 pb-4 sm:p-8 flex flex-col">
              {/* Colour Swatch Thumbnail Strip right at top (like Similar Products) when multiple colours exist */}
              {colors.length > 1 && (
                <div className="mb-4 pb-3.5 border-b border-[#E6E2DA]">
                  <span className="block text-xs font-semibold text-[#111111] mb-2">
                    {colors.length} Colours · <span className="font-normal text-[#5C564E]">{chosenColor}</span>
                  </span>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {colors.map((c) => {
                      const active = chosenColor === c;
                      const cLower = c.trim().toLowerCase();
                      const cPhotos = galleryDocs.filter(
                        (d) => (d.color || '').trim().toLowerCase() === cLower
                      );
                      const cThumb = cPhotos[0]?.imageUrl;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setSelectedColor(c);
                            setActiveImgIdx(0);
                            setZoomed(false);
                            setFailedIndices({});
                            setQuantity(1);
                          }}
                          className={`shrink-0 flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                            cThumb ? 'w-[58px]' : ''
                          }`}
                        >
                          {cThumb ? (
                            <span
                              className={`w-[58px] h-[70px] bg-white border-2 overflow-hidden flex items-center justify-center ${
                                active ? 'border-[#C9A24B]' : 'border-[#E6E2DA] hover:border-[#111111]'
                              }`}
                            >
                              <img
                                src={cThumb}
                                alt={c}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-contain object-center"
                              />
                            </span>
                          ) : (
                            <span
                              className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                                active
                                  ? 'bg-black text-[#DFBE6F] border-black'
                                  : 'bg-white text-[#111111] border-[#E6E2DA] hover:border-[#111111]'
                              }`}
                            >
                              {c}
                            </span>
                          )}
                          {cThumb && (
                            <span
                              className={`text-[10px] leading-tight text-center truncate w-full ${
                                active ? 'font-semibold text-[#111111]' : 'text-[#5C564E]'
                              }`}
                            >
                              {c}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Title row with Wishlist & Share stacked icon+label buttons on the right */}
              <div className="flex items-start justify-between gap-3 mb-1.5">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-[#5C564E] mb-1">
                    <span>{product.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-medium text-[#111111]" title="Permanent Fashion 612 Product Code">
                      {publicCode}
                    </span>
                    {avgRating && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#111111] font-medium tabular-nums">
                          <Star className="w-3 h-3 fill-[#C9A24B] text-[#C9A24B]" />
                          {avgRating}
                        </span>
                      </>
                    )}
                  </div>
                  {isPage ? (
                    <h1
                      id="pdp-title"
                      className="text-[17px] sm:font-display sm:text-3xl font-semibold text-[#111111] leading-snug text-balance"
                    >
                      {product.name}
                    </h1>
                  ) : (
                    <h2
                      id="pdp-title"
                      className="text-[17px] sm:font-display sm:text-2xl font-semibold text-[#111111] leading-snug text-balance"
                    >
                      {product.name}
                    </h2>
                  )}
                </div>

                {/* Wishlist & Share stacked icon + label buttons (matching screenshot) */}
                <div className="flex items-start gap-3 shrink-0 pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    className="flex flex-col items-center justify-center gap-0.5 min-w-[44px] text-[#111111] hover:text-[#A68232] transition-colors cursor-pointer"
                    aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                  >
                    <Heart
                      className="w-5 h-5"
                      fill={isWishlisted ? '#C9A24B' : 'none'}
                      stroke={isWishlisted ? '#C9A24B' : '#111111'}
                    />
                    <span className={`text-[10px] font-medium ${isWishlisted ? 'text-[#A68232]' : 'text-[#5C564E]'}`}>
                      {isWishlisted ? 'Saved' : 'Wishlist'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="flex flex-col items-center justify-center gap-0.5 min-w-[40px] text-[#111111] hover:text-[#A68232] transition-colors cursor-pointer"
                    aria-label="Share product"
                  >
                    <Share2 className="w-5 h-5" />
                    <span className="text-[10px] font-medium text-[#5C564E]">
                      {shareCopied ? 'Copied' : 'Share'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Price Row */}
              <div className="flex items-baseline gap-2 tabular-nums pb-4 border-b border-[#E6E2DA] mb-4">
                <span className="text-2xl font-bold text-[#111111]">
                  {formatINR(product.price)}
                </span>
                {product.mrp > product.price && (
                  <span className="text-sm text-[#787168] line-through">
                    {formatINR(product.mrp)}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="text-sm font-semibold text-[#A68232]">
                    {discountPct}% off
                  </span>
                )}
              </div>

              {/* Size Selector with variant stock */}
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-semibold tracking-wide uppercase text-[#111111]">
                    Select Size
                  </span>
                  {customSizeChart && (
                    <button
                      type="button"
                      onClick={() => setShowSizeGuide((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-[#A68232] hover:underline cursor-pointer"
                    >
                      <Ruler className="w-3.5 h-3.5" />
                      <span>{showSizeGuide ? 'Hide Size Chart' : 'Size Chart'}</span>
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(product.sizes || ['Free Size']).map((size) => {
                    const active = selectedSize === size;
                    const sizeAvail = getVariantAvailableStock(product, size, chosenColor);
                    const sizeOos = sizeAvail <= 0;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setSelectedSize(size);
                          setQuantity(1);
                        }}
                        className={`min-w-[48px] px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? sizeOos
                              ? 'bg-[#9E2A2B] text-white border-[#9E2A2B]'
                              : 'bg-black text-white border-black'
                            : sizeOos
                            ? 'bg-[#F3F1EC] text-[#787168] border-[#E6E2DA] line-through'
                            : 'bg-white text-[#111111] border-[#E6E2DA] hover:border-[#111111]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
                <p
                  className={`text-xs mt-2 font-medium tabular-nums ${
                    outOfStock ? 'text-[#9E2A2B]' : lowStock ? 'text-[#A68232]' : 'text-[#2D6A4F]'
                  }`}
                >
                  {outOfStock
                    ? 'This size / colour combination is currently Out of Stock.'
                    : lowStock
                    ? `Only ${variantStock} left in stock for ${chosenSize}.`
                    : `${variantStock} available for ${chosenSize}`}
                </p>
                {showSizeGuide && customSizeChart && (
                  <div className="mt-3 p-3 bg-[#F3F1EC] text-xs text-[#5C564E] overflow-x-auto">
                    <table className="w-full text-left tabular-nums">
                      <thead>
                        <tr className="border-b border-[#E6E2DA] text-[#111111]">
                          {customSizeChart.headers.map((h, hi) => (
                            <th key={`sh-${hi}`} className="py-1 pr-3 font-medium whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {customSizeChart.rows.map((row, ri) => (
                          <tr key={`sr-${ri}`} className="border-b border-[#E6E2DA]/50 last:border-b-0">
                            {row.map((cell, ci) => (
                              <td key={`sc-${ri}-${ci}`} className="py-1 pr-3 whitespace-nowrap">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Quantity Selector */}
              {!outOfStock && (
                <div className="flex items-center gap-3 mb-5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#111111]">
                    Quantity
                  </span>
                  <div className="inline-flex items-center border border-[#E6E2DA] bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-8 h-8 flex items-center justify-center hover:bg-[#F3F1EC] cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      className="w-8 h-8 flex items-center justify-center hover:bg-[#F3F1EC] cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Desktop Primary Actions: Add to Bag + Buy Now */}
              <div className="hidden sm:flex items-center gap-3 mb-4">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAdd}
                  className={`flex-1 py-3 px-4 text-sm font-semibold border flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    outOfStock
                      ? 'bg-[#E6E2DA] text-[#5C564E] border-[#E6E2DA] cursor-not-allowed'
                      : addedFlash
                      ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
                      : 'bg-white text-[#111111] border-[#111111] hover:bg-black hover:text-white'
                  }`}
                >
                  {addedFlash ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Added to Bag</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4 shrink-0" />
                      <span>{outOfStock ? 'Sold Out' : 'Add to Bag'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleBuyNow}
                  className={`flex-1 py-3 px-4 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    outOfStock
                      ? 'bg-[#E6E2DA] text-[#5C564E] cursor-not-allowed'
                      : 'bg-[#C9A24B] text-black hover:bg-[#B08B36]'
                  }`}
                >
                  <ChevronsRight className="w-4 h-4 shrink-0" />
                  <span>{outOfStock ? 'Sold Out' : 'Buy Now'}</span>
                </button>
              </div>

              <p className="text-sm text-[#5C564E] leading-relaxed mt-1 mb-4">
                {product.description}
              </p>

              {productWaUrl && (
                <a
                  href={productWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 border border-[#111111]/20 bg-white text-[#111111] text-xs font-medium flex items-center justify-center gap-2 hover:border-[#C9A24B] hover:text-[#A68232] transition-colors mb-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{contactLabel}</span>
                </a>
              )}

              {product.uploadedByAdminId && (
                <p className="text-[11px] text-[#5C564E] text-center mb-5">
                  Managed by <span className="font-medium text-[#111111]">{liveContact.name}</span>
                  {formattedPartnerPhone ? ` · ${formattedPartnerPhone}` : ''}
                </p>
              )}

              {/* Product Highlights (2-column grid with Copy) & Additional Details */}
              <div className="py-4 border-y border-[#E6E2DA] space-y-4 mb-4">
                {highlightItems.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="text-sm font-semibold text-[#111111]">
                        Product Highlights
                      </h3>
                      <button
                        type="button"
                        onClick={handleCopySpecs}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider uppercase text-[#A68232] hover:text-[#111111] transition-colors cursor-pointer"
                      >
                        {specsCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs">
                      {highlightItems.map((item) => (
                        <div key={item.label}>
                          <dt className="text-[#5C564E] mb-0.5">{item.label}</dt>
                          <dd className="font-medium text-[#111111]">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                <div className={highlightItems.length > 0 ? 'pt-3 border-t border-[#E6E2DA]/80' : ''}>
                  <button
                    type="button"
                    onClick={() => setShowAdditionalDetails((v) => !v)}
                    className="w-full flex items-center justify-between text-left cursor-pointer"
                    aria-expanded={showAdditionalDetails}
                  >
                    <h3 className="text-sm font-semibold text-[#111111]">
                      Additional Details
                    </h3>
                    {showAdditionalDetails ? (
                      <ChevronUp className="w-4 h-4 text-[#5C564E]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#5C564E]" />
                    )}
                  </button>
                  {showAdditionalDetails && (
                    <dl className="mt-3 space-y-2.5 text-xs">
                      {additionalDetailItems.map((item) => (
                        <div key={item.label} className="grid grid-cols-12 gap-2">
                          <dt className="col-span-5 text-[#5C564E]">{item.label}</dt>
                          <dd className={`col-span-7 ${item.mono ? 'font-mono' : ''} font-medium text-[#111111] break-words`}>
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </div>

              {deliveryEstimate && (
                <div className="flex items-start gap-2.5 bg-[#FFF9ED] border border-[#C9A24B]/40 p-3 text-xs text-[#3B3630] mb-3">
                  <Truck className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#111111]">{deliveryEstimate.headline}</p>
                    <p className="text-[11px] text-[#5C564E] mt-0.5">{deliveryEstimate.subline}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2.5 bg-[#F3F1EC] p-3 text-xs text-[#3B3630] mb-5">
                <RotateCcw className="w-4 h-4 text-[#A68232] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#111111]">Delivery &amp; Returns</p>
                  <p className="text-[11px] text-[#5C564E] mt-0.5">
                    {product.returnPolicy?.trim()
                      ? product.returnPolicy.trim()
                      : 'Delivery across India · Cash on Delivery available · 7-day size exchange assistance on unused items with tags.'}
                  </p>
                </div>
              </div>

              {/* PIN Delivery Check */}
              <form onSubmit={handleCheckPin} className="mb-6">
                <label
                  htmlFor="pin-check-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#111111] mb-2"
                >
                  <Truck className="w-3.5 h-3.5 text-[#A68232]" />
                  <span>Check Delivery PIN Code</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="pin-check-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => {
                      setPin(e.target.value.replace(/\D/g, ''));
                      setPinStatus('idle');
                    }}
                    placeholder="Enter 6-digit PIN code"
                    className="flex-1 bg-white border border-[#E6E2DA] px-3 py-2 text-sm text-[#111111] focus:outline-none focus:border-[#111111] tabular-nums"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#111111] text-white text-xs font-medium hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Check
                  </button>
                </div>
                {pinStatus === 'ok' && (
                  <p className="text-xs text-[#2D6A4F] mt-1.5">
                    Delivery available to {pin}. {deliveryEstimate ? `${deliveryEstimate.headline} · ` : 'Estimated arrival in 4–7 business days · '}Cash on Delivery Available.
                  </p>
                )}
                {pinStatus === 'invalid' && (
                  <p className="text-xs text-[#9E2A2B] mt-1.5">
                    Please enter a valid 6-digit Indian PIN code.
                  </p>
                )}
              </form>

              {/* Customer Reviews */}
              <div className="pt-5 border-t border-[#E6E2DA]">
                <h3 className="text-xs font-semibold tracking-wider uppercase text-[#111111] mb-3">
                  Customer Reviews ({reviews.length})
                </h3>

                {reviews.length === 0 ? (
                  <p className="text-xs text-[#5C564E] mb-4">
                    No written reviews yet. Be the first to share your experience.
                  </p>
                ) : (
                  <ul className="space-y-3 mb-5">
                    {reviews.map((rev) => (
                      <li key={rev.id} className="pb-3 border-b border-[#E6E2DA]/70 last:border-b-0">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-semibold text-[#111111]">
                            {rev.authorName}
                          </span>
                          <span className="text-[11px] text-[#5C564E]">
                            {formatOrderDate(rev.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 mb-1" aria-label={`${rev.rating} out of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3 h-3 ${
                                n <= rev.rating
                                  ? 'fill-[#C9A24B] text-[#C9A24B]'
                                  : 'text-[#E6E2DA]'
                              }`}
                            />
                          ))}
                        </div>
                        <p className="text-xs text-[#5C564E] leading-relaxed">{rev.comment}</p>
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleSubmitReview} className="space-y-2.5 bg-[#F3F1EC] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#111111]">Write a review</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setReviewRating(n)}
                          className="p-0.5 cursor-pointer"
                          aria-label={`Rate ${n} stars`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              n <= reviewRating
                                ? 'fill-[#C9A24B] text-[#C9A24B]'
                                : 'text-[#5C564E]/40'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    rows={2}
                    maxLength={600}
                    placeholder={user ? 'Share fit, fabric quality, and delivery notes...' : 'Sign in to post a review...'}
                    className="w-full bg-white border border-[#E6E2DA] px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111] resize-none"
                  />
                  {reviewError && <p className="text-xs text-[#9E2A2B]">{reviewError}</p>}
                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="px-4 py-1.5 bg-[#111111] text-white text-xs font-medium hover:bg-[#C9A24B] hover:text-black transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {user ? (submittingReview ? 'Posting...' : 'Post Review') : 'Sign In to Review'}
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Related Products */}
          {relatedProducts.length > 0 && (
            <div className="border-t border-[#E6E2DA] bg-white p-5 sm:p-6">
              <h3 className="font-display text-xl text-[#111111] mb-3">
                You May Also Like
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {relatedProducts.slice(0, 4).map((rp) => (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => onSelectRelated?.(rp)}
                    className="text-left group cursor-pointer border border-[#EAE5DC] hover:border-[#C9A24B] overflow-hidden bg-[#FAF9F6]"
                  >
                    <div className="aspect-[3/4] bg-white overflow-hidden">
                      <img
                        src={rp.imageUrl}
                        alt={rp.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain object-center group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-2">
                      <p className="text-[11px] font-medium text-[#111111] line-clamp-1">
                        {rp.name}
                      </p>
                      <p className="text-xs font-semibold text-[#A68232] tabular-nums">
                        {formatINR(rp.price)}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

      {/* Fixed Mobile Bottom Action Bar: Add to Bag + Buy Now (exact layout matching reference) */}
      <div
        className={`sm:hidden ${
          isPage
            ? 'fixed bottom-0 inset-x-0 z-40 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]'
            : 'shrink-0'
        } bg-white border-t border-[#E6E2DA] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center gap-2.5`}
      >
        <button
          type="button"
          disabled={outOfStock}
          onClick={handleAdd}
          className={`flex-1 h-11 text-sm font-semibold border flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            outOfStock
              ? 'bg-[#E6E2DA] text-[#5C564E] border-[#E6E2DA]'
              : addedFlash
              ? 'bg-[#2D6A4F] text-white border-[#2D6A4F]'
              : 'bg-white text-[#111111] border-[#111111]'
          }`}
        >
          {addedFlash ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>Added</span>
            </>
          ) : (
            <>
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>{outOfStock ? 'Sold Out' : 'Add to Bag'}</span>
            </>
          )}
        </button>
        <button
          type="button"
          disabled={outOfStock}
          onClick={handleBuyNow}
          className={`flex-1 h-11 text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            outOfStock
              ? 'bg-[#E6E2DA] text-[#5C564E]'
              : 'bg-[#C9A24B] text-black hover:bg-[#B08B36]'
          }`}
        >
          <ChevronsRight className="w-4 h-4 shrink-0" />
          <span>{outOfStock ? 'Sold Out' : 'Buy Now'}</span>
        </button>
      </div>
    </div>
  );

  if (isPage) {
    return (
      <section className="max-w-7xl mx-auto px-0 sm:px-6 lg:px-8 py-0 sm:py-8">
        {cardInner}
      </section>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {cardInner}
    </div>
  );
}
