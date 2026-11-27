import React from 'react';
import { Heart } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { computeEffectivePrice, formatPkr, type Product } from '../../types/ecommerce';
import { ResilientImage } from './ResilientImage';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { navigate, promotions, wishlistIds, toggleWishlist, settings } = useStore();
  const isWishlisted = wishlistIds.includes(product.id);
  const pricing = computeEffectivePrice(product, promotions);
  const outOfStock = product.availabilityStatus === 'Out of Stock' || product.totalStock <= 0;

  return (
    <article className="group flex flex-col bg-white border border-zinc-200/80 rounded-lg overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] bg-[#F2F0EC] overflow-hidden">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.slug}`)}
          className="block w-full h-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#111111]"
          aria-label={`View ${product.name}`}
        >
          <ResilientImage
            src={product.images[0]}
            alt={`${product.name} — ${product.categoryName || 'MK wears'}`}
            fallbackLabel={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => void toggleWishlist(product.id)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={isWishlisted}
          className="absolute top-2.5 right-2.5 w-10 h-10 rounded-full bg-white/90 backdrop-blur-sm border border-zinc-200 flex items-center justify-center text-zinc-700 hover:text-[#111111] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? 'fill-red-600 text-red-600' : ''}`}
            aria-hidden="true"
          />
        </button>

        {outOfStock ? (
          <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 text-xs font-medium bg-zinc-900/90 text-white rounded">
            Out of Stock
          </span>
        ) : pricing.discountPercent > 0 ? (
          <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 text-xs font-medium bg-[#065F46] text-white rounded tabular-nums">
            -{pricing.discountPercent}%
          </span>
        ) : null}
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-2">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500">
            <span className="uppercase tracking-wider truncate">
              {product.categoryName || 'Wearables'}
            </span>
            {product.availabilityStatus === 'Low Stock' && !outOfStock && (
              <span className="text-amber-700 font-medium whitespace-nowrap">Low Stock</span>
            )}
          </div>
          <h3 className="mt-1 text-base font-semibold text-[#111111] leading-snug line-clamp-2">
            <button
              type="button"
              onClick={() => navigate(`/product/${product.slug}`)}
              className="text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111111] rounded"
            >
              {product.name}
            </button>
          </h3>
        </div>

        <div className="pt-1 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-[15px] font-semibold text-[#111111]">
              {formatPkr(pricing.finalPricePkr, settings.currency)}
            </span>
            {pricing.discountPercent > 0 && (
              <span className="text-xs text-zinc-500 line-through">
                {formatPkr(pricing.originalPricePkr, settings.currency)}
              </span>
            )}
          </div>
          {typeof product.averageRating === 'number' && product.averageRating > 0 && (
            <span className="text-xs text-zinc-600 tabular-nums whitespace-nowrap">
              ★ {product.averageRating.toFixed(1)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
