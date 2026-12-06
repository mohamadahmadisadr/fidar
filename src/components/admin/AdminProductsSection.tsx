import React from 'react';
import { Wrench, Plus, Trash2, Edit3, RefreshCw, Sparkles } from 'lucide-react';
import { ServiceProductItem, FirestoreCategory } from '../../types';

interface AdminProductsSectionProps {
  products: ServiceProductItem[];
  filteredProducts: ServiceProductItem[];
  categories: FirestoreCategory[];
  isSaving: boolean;
  isLoading?: boolean;
  recentlySavedProductId?: string | null;
  productCategoryFilter: string;
  setProductCategoryFilter: (filter: string) => void;
  onEditProduct: (product: Partial<ServiceProductItem>) => void;
  onDeleteProduct: (product: ServiceProductItem) => void;
  onRefresh?: () => void;
}

export const AdminProductsSection: React.FC<AdminProductsSectionProps> = ({
  products,
  filteredProducts,
  categories,
  isSaving,
  isLoading = false,
  recentlySavedProductId,
  productCategoryFilter,
  setProductCategoryFilter,
  onEditProduct,
  onDeleteProduct,
  onRefresh,
}) => {
  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-3xl border border-[#E5E7EB] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-[#FDB813]/20 rounded-2xl text-[#002B66]">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-[#1A1A1A]">Products & Services Catalog</h3>
            <p className="text-xs text-slate-500">
              Showing {filteredProducts.length} of {products.length} products • Real-time Firestore sync
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap">
          {/* Category Filter */}
          <select
            value={productCategoryFilter}
            onChange={(e) => setProductCategoryFilter(e.target.value)}
            className="p-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none bg-white"
          >
            <option value="all">All Categories ({products.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.nameEn}>{c.nameEn}</option>
            ))}
          </select>

          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isSaving || isLoading}
              className="p-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh and sync catalog from Firestore"
            >
              <RefreshCw className={`w-4 h-4 text-[#002B66] ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Sync DB</span>
            </button>
          )}

          <button
            onClick={() => {
              const defaultCat = (productCategoryFilter !== 'all' && productCategoryFilter)
                ? productCategoryFilter
                : (categories[0]?.nameEn || 'Ferrous and Non-ferrous alloys');
              onEditProduct({
                titleEn: '',
                titleDe: '',
                category: defaultCat,
                descEn: '',
                descDe: '',
                featuresEn: [],
                featuresDe: [],
                icon: 'Globe',
                imageUrl: '',
              });
            }}
            disabled={isSaving}
            className="px-5 py-3 bg-[#002B66] text-white rounded-xl font-bold text-xs hover:bg-[#001D47] flex items-center gap-2 cursor-pointer shadow-md shrink-0 active:scale-95 transition-transform disabled:opacity-50"
          >
            <Plus className="w-4 h-4 text-[#FDB813]" />
            <span>Create New Product</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredProducts.length === 0 && (
        <div className="bg-white border border-[#E5E7EB] rounded-3xl p-12 text-center space-y-4">
          <p className="text-slate-500 text-sm font-medium">No products match your current filter or search criteria.</p>
          <button
            onClick={() => setProductCategoryFilter('all')}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl transition-colors"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Products Grid Table */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredProducts.map((prod) => {
          const isJustSaved = prod.id === recentlySavedProductId;
          return (
            <div
              key={prod.id}
              className={`bg-white border p-5 rounded-3xl space-y-4 flex flex-col justify-between shadow-sm transition-all ${
                isJustSaved
                  ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-50/10'
                  : 'border-[#E5E7EB] hover:border-[#002B66]'
              }`}
            >
              <div className="space-y-3">
                {prod.imageUrl ? (
                  <div className="w-full h-40 rounded-2xl overflow-hidden bg-slate-100 border border-[#E5E7EB]">
                    <img src={prod.imageUrl} alt={prod.titleEn} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="w-full h-28 rounded-2xl bg-slate-50 border border-dashed flex items-center justify-center text-slate-400 text-xs font-medium">
                    No Image Provided
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-md bg-[#002B66]/10 text-[#002B66]">
                    {prod.category}
                  </span>
                  {isJustSaved && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black flex items-center gap-1 shadow-sm animate-pulse">
                      <Sparkles className="w-3 h-3" />
                      <span>Just Saved</span>
                    </span>
                  )}
                </div>

                <div>
                  <h4 className="font-bold text-base text-[#1A1A1A]">{prod.titleEn || prod.titleDe || 'Untitled Product'}</h4>
                  {prod.titleDe && prod.titleDe !== prod.titleEn && (
                    <p className="text-xs text-slate-500 font-medium">🇩🇪 {prod.titleDe}</p>
                  )}
                </div>

                {(prod.descEn || prod.descDe) && (
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed font-medium">
                    {prod.descEn || prod.descDe}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E5E7EB] flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-mono">ID: {prod.id}</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onEditProduct(prod)}
                    disabled={isSaving}
                    className="p-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-[#002B66] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    title="Edit Product"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onDeleteProduct(prod)}
                    disabled={isSaving}
                    className="p-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    title="Delete Product"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
