import { Heart, Star } from 'lucide-react';
import { useState } from 'react';
import { Product } from '../types';
import { calculateDiscountPercent, formatINR } from '../utils/commerce';
import { optimizeCloudinaryUrl } from '../utils/cloudinary';
import {
  getActiveColorOptions,
  getColorThumbnail,
  getProductAvailableStock,
  isLightSwatchHex,
  isLowStock,
} from '../utils/inventory';

interface ProductCardProps {
  product: Product;
  offerBadgeText?: string;
  isWishlisted: boolean;
  maintenanceActive?: boolean;
  onSelect: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({
  product,
  offerBadgeText,
  isWishlisted,
  maintenanceActive = false,
  onSelect,
  onToggleWishlist,
  onQuickAdd,
}: ProductCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const discountPct = calculateDiscountPercent(product.mrp, product.price);
  const availableStock = getProductAvailableStock(product);
  const outOfStock = availableStock <= 0;
  const lowStock = isLowStock(availableStock);
  const activeColors = getActiveColorOptions(product);
  const defaultColor = activeColors[0]?.name || 'Standard';
  const cardImageUrl = optimizeCloudinaryUrl(getColorThumbnail(product, defaultColor), {
    width: 500,
  });
  const ratingVal = product.ratingAvg ?? 0;
  const ratingCount = product.ratingCount ?? 0;
  const publicCode = product.productCode || product.sku;

  return (
    <article className="group flex flex-col h-full bg-white border border-[#EAE5DC] hover:border-[#C9A24B] transition-colors overflow-hidden">
      <div className="relative aspect-[3/4] w-full bg-[#F3F1EC] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="block w-full h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B]"
          aria-label={`View ${product.name}`}
        >
          {!imgFailed ? (
            <img
              src={cardImageUrl}
              alt={product.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-[#F3F1EC] to-[#E6E2DA]">
              <span className="font-display text-lg text-[#111111] mb-1">
                Fashion 612
              </span>
              <span className="text-[11px] text-[#5C564E]">{product.name}</span>
            </div>
          )}
        </button>

        {/* Top-left out of stock overlay label */}
        {outOfStock && (
          <span className="absolute top-2 left-2 bg-black/85 text-white text-[10px] font-semibold px-2 py-0.5 uppercase tracking-wider">
            Out of Stock
          </span>
        )}

        {/* Top-right circular wishlist button */}
        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/95 shadow-sm flex items-center justify-center text-[#111111] hover:bg-black hover:text-[#DFBE6F] transition-colors cursor-pointer"
          aria-label={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Save ${product.name} to wishlist`
          }
        >
          <Heart
            className="w-4 h-4"
            fill={isWishlisted ? '#C9A24B' : 'none'}
            stroke={isWishlisted ? '#C9A24B' : 'currentColor'}
          />
        </button>

        {/* Desktop hover quick-add */}
        {!outOfStock && !maintenanceActive && (
          <button
            type="button"
            onClick={() => onQuickAdd(product)}
            className="hidden sm:block absolute inset-x-0 bottom-0 py-2 bg-black/90 text-white text-xs font-medium opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 hover:bg-[#C9A24B] hover:text-black transition-all duration-200 cursor-pointer"
          >
            Quick Add · {product.sizes[0]}
          </button>
        )}
      </div>

      {/* Compact shopping-app metadata */}
      <div className="flex flex-col flex-1 p-2.5 sm:p-3">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="text-left text-xs sm:text-[13px] text-[#3B3630] leading-snug mb-1 hover:text-[#A68232] transition-colors line-clamp-1 cursor-pointer"
        >
          {product.name}
        </button>

        <div className="flex items-center justify-between gap-2 text-[10px] text-[#787168] font-mono mb-1">
          <span className="truncate">{publicCode}</span>
          {activeColors.length > 1 && (
            <span className="inline-flex items-center gap-1 font-sans shrink-0">
              <span className="inline-flex items-center -space-x-1" aria-hidden="true">
                {activeColors.slice(0, 4).map((opt) => (
                  <span
                    key={opt.name}
                    title={opt.name}
                    className={`w-2.5 h-2.5 rounded-full border ${
                      isLightSwatchHex(opt.hex) ? 'border-[#BDB5A8]' : 'border-white'
                    }`}
                    style={{ backgroundColor: opt.hex }}
                  />
                ))}
              </span>
              <span>{activeColors.length} colours</span>
            </span>
          )}
        </div>

        <div className="flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5 tabular-nums">
          <span className="text-[15px] sm:text-base font-bold text-[#111111]">
            {formatINR(product.price)}
          </span>
          {product.mrp > product.price && (
            <span className="text-[11px] sm:text-xs text-[#787168] line-through">
              {formatINR(product.mrp)}
            </span>
          )}
          {discountPct > 0 && (
            <span className="text-[11px] sm:text-xs font-semibold text-[#A68232]">
              {discountPct}% off
            </span>
          )}
        </div>

        {offerBadgeText && !outOfStock && !lowStock && (
          <p className="text-[11px] text-[#2D6A4F] font-medium mt-1 truncate">
            {offerBadgeText}
          </p>
        )}

        {lowStock && (
          <p className="text-[11px] text-[#A68232] font-semibold mt-1">
            Only {availableStock} left
          </p>
        )}

        {outOfStock && (
          <p className="text-[11px] text-[#9E2A2B] font-medium mt-1">
            Out of Stock
          </p>
        )}

        <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-[11px]">
          {ratingCount > 0 && ratingVal > 0 ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#2D6A4F] text-white font-semibold leading-none">
                <span>{ratingVal.toFixed(1)}</span>
                <Star className="w-2.5 h-2.5 fill-current" />
              </span>
              <span className="text-[#787168]">({ratingCount})</span>
            </span>
          ) : (
            <span className="text-[#787168] truncate">
              {product.badge || 'New'}
            </span>
          )}

          <span className="text-[10px] text-[#787168] truncate">
            {product.category}
          </span>
        </div>
      </div>
    </article>
  );
}
