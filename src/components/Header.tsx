import {
  ChevronRight,
  Heart,
  MapPin,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { AppView } from '../types';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  activeView: AppView;
  cartCount: number;
  wishlistCount: number;
  isSignedIn: boolean;
  isAdmin: boolean;
  userFirstName?: string;
  greetingPrefix: string;
  searchPlaceholder: string;
  searchQuery: string;
  deliveryLabel: string;
  announcement?: string;
  onNavigate: (view: AppView) => void;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenDelivery: () => void;
  onSearchChange: (q: string) => void;
  onJumpToCatalog: () => void;
  onJumpToStory: () => void;
}

export function Header({
  activeView,
  cartCount,
  wishlistCount,
  isSignedIn,
  isAdmin,
  userFirstName,
  greetingPrefix,
  searchPlaceholder,
  searchQuery,
  deliveryLabel,
  announcement,
  onNavigate,
  onOpenCart,
  onOpenWishlist,
  onOpenDelivery,
  onSearchChange,
  onJumpToCatalog,
  onJumpToStory,
}: HeaderProps) {
  const greetingText = userFirstName
    ? `${greetingPrefix}, ${userFirstName}`
    : greetingPrefix;

  return (
    <>
      <header className="sticky top-0 z-40 bg-black text-white border-b border-white/10">
        {announcement && (
          <div className="hidden sm:block bg-[#111111] border-b border-white/10 px-4 py-1 text-center text-[11px] tracking-wide text-[#DFBE6F] truncate">
            {announcement}
          </div>
        )}

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[68px] flex items-center justify-between gap-2 sm:gap-6">
          {/* Left: exact uploaded logo + subtle greeting */}
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('store')}
              className="flex items-center bg-black focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A24B] cursor-pointer shrink-0"
              aria-label="Fashion 612 Home"
            >
              <BrandLogo variant="header" />
            </button>

            <span className="inline-block sm:hidden text-xs font-medium text-white/85 truncate max-w-[96px]">
              {greetingText}
            </span>
          </div>

          {/* Center: desktop single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium text-white/80"
          >
            <button
              type="button"
              onClick={onJumpToCatalog}
              className={`hover:text-[#DFBE6F] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeView === 'store'
                  ? 'text-white border-b border-[#C9A24B]'
                  : 'border-b border-transparent'
              }`}
            >
              Shop
            </button>
            <button
              type="button"
              onClick={onJumpToStory}
              className="hover:text-[#DFBE6F] transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b border-transparent pb-0.5"
            >
              Our Story
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className={`hover:text-[#DFBE6F] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                activeView === 'track'
                  ? 'text-white border-b border-[#C9A24B]'
                  : 'border-b border-transparent'
              }`}
            >
              My Orders
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`hover:text-[#DFBE6F] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                  activeView === 'admin'
                    ? 'text-[#DFBE6F] border-b border-[#C9A24B]'
                    : 'text-[#C9A24B] border-b border-transparent'
                }`}
              >
                Admin
              </button>
            )}
          </nav>

          {/* Right: Greeting (desktop), Wishlist, Account, Bag */}
          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <span className="hidden lg:inline-block text-xs text-white/70 mr-1.5 truncate max-w-[130px]">
              {greetingText}
            </span>

            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="md:hidden px-2 py-1 text-[11px] font-semibold text-black bg-[#C9A24B] whitespace-nowrap shrink-0 cursor-pointer mr-1"
              >
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWishlist}
              className="relative p-2 text-white/85 hover:text-[#DFBE6F] transition-colors cursor-pointer"
              aria-label={`Wishlist with ${wishlistCount} items`}
            >
              <Heart className="w-[19px] h-[19px]" />
              {wishlistCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#C9A24B] text-black text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate(isSignedIn ? 'account' : 'login')}
              className="p-2 text-white/85 hover:text-[#DFBE6F] transition-colors cursor-pointer"
              aria-label={isSignedIn ? 'Customer account' : 'Sign in or Sign up'}
            >
              <User className="w-[19px] h-[19px]" />
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="relative flex items-center gap-1 p-2 text-white hover:text-[#DFBE6F] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              aria-label={`Shopping bag with ${cartCount} items`}
            >
              <ShoppingBag className="w-[19px] h-[19px]" />
              <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#C9A24B] text-black text-[10px] font-bold flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky shopping app search bar & delivery strip on storefront */}
      {activeView === 'store' && (
        <div className="bg-white border-b border-[#E6E2DA]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 pb-2">
            <div className="flex items-center gap-2.5 bg-[#FAF9F6] border border-[#DCD6CC] focus-within:border-[#111111] px-3 py-2 sm:py-2.5 rounded-lg transition-colors">
              <Search className="w-4 h-4 text-[#5C564E] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search Fashion 612 catalog"
                className="flex-1 bg-transparent text-xs sm:text-sm text-[#111111] placeholder:text-[#787168] focus:outline-none min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="p-0.5 text-[#5C564E] hover:text-[#111111] cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-2.5">
            <button
              type="button"
              onClick={onOpenDelivery}
              className="w-full flex items-center gap-1.5 text-left text-xs text-[#111111] hover:text-[#A68232] transition-colors cursor-pointer py-0.5"
            >
              <MapPin className="w-3.5 h-3.5 text-[#A68232] shrink-0" />
              <span className="truncate font-medium">{deliveryLabel}</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#5C564E] shrink-0" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
