import React, { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Trash2, Edit3, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { uploadImageFile } from '../../services/storageService';
import { formatPkr, type Category, type Product, type ProductVariation } from '../../types/ecommerce';
import { ResilientImage } from '../../components/ui/ResilientImage';

export const ProductsModule: React.FC = () => {
  const { products, categories, settings, showToast } = useStore();
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [originalPricePkr, setOriginalPricePkr] = useState(5000);
  const [salePricePkr, setSalePricePkr] = useState(4200);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [imagesText, setImagesText] = useState('');
  const [variations, setVariations] = useState<ProductVariation[]>([
    { size: 'M', color: 'Charcoal', stock: 10 },
    { size: 'L', color: 'Charcoal', stock: 10 },
  ]);
  const [featured, setFeatured] = useState(true);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setName('');
    setSku(`MKW-${Math.floor(100 + Math.random() * 900)}`);
    setCategoryId(categories[0]?.id || 'cat_hoodies_knitwear');
    setDescription('');
    setOriginalPricePkr(5000);
    setSalePricePkr(4200);
    setLowStockThreshold(5);
    setImagesText('/src/assets/images/product_oversized_hoodie_1795793268976.jpg');
    setVariations([
      { size: 'S', color: 'Charcoal', stock: 8 },
      { size: 'M', color: 'Charcoal', stock: 12 },
      { size: 'L', color: 'Charcoal', stock: 10 },
    ]);
    setFeatured(true);
    setIsNewArrival(true);
    setIsBestSeller(false);
    setActive(true);
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setCategoryId(p.categoryId);
    setDescription(p.description || '');
    setOriginalPricePkr(p.originalPricePkr);
    setSalePricePkr(p.salePricePkr);
    setLowStockThreshold(p.lowStockThreshold ?? 5);
    setImagesText((p.images || []).join('\n'));
    setVariations(p.variations || []);
    setFeatured(Boolean(p.featured));
    setIsNewArrival(Boolean(p.isNewArrival));
    setIsBestSeller(Boolean(p.isBestSeller));
    setActive(p.active);
    setFormOpen(true);
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, 'products');
      setImagesText((prev) => (prev ? `${prev}\n${url}` : url));
      showToast('Product photo uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim() || variations.length === 0) {
      showToast('Name, SKU, and at least one variation are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const id = editing?.id || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const cat = categories.find((c) => c.id === categoryId);
      const images = imagesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const totalStock = variations.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0);
      const sizes = Array.from(new Set(variations.map((v) => v.size)));
      const colors = Array.from(new Set(variations.map((v) => v.color)));
      const availabilityStatus: Product['availabilityStatus'] =
        totalStock <= 0
          ? 'Out of Stock'
          : totalStock <= lowStockThreshold
          ? 'Low Stock'
          : 'In Stock';
      const discountPercent =
        originalPricePkr > salePricePkr
          ? Math.round(((originalPricePkr - salePricePkr) / originalPricePkr) * 100)
          : 0;

      const payload: Record<string, unknown> = {
        id,
        name: name.trim(),
        slug,
        sku: sku.trim().toUpperCase(),
        description: description.trim(),
        categoryId,
        categoryName: cat?.name || 'Wearables',
        originalPricePkr: Number(originalPricePkr),
        salePricePkr: Number(salePricePkr),
        discountPercent,
        images,
        sizes,
        colors,
        variations,
        totalStock,
        lowStockThreshold: Number(lowStockThreshold),
        availabilityStatus,
        averageRating: editing?.averageRating ?? 0,
        reviewCount: editing?.reviewCount ?? 0,
        soldCount: editing?.soldCount ?? 0,
        featured,
        isNewArrival,
        isBestSeller,
        active,
        updatedAt: serverTimestamp(),
      };

      if (editing) {
        await updateDoc(doc(db, 'products', id), payload);
        showToast('Product updated.', 'success');
      } else {
        await setDoc(doc(db, 'products', id), { ...payload, createdAt: serverTimestamp() });
        showToast('Product created.', 'success');
      }
      setFormOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">Products</h2>
          <p className="text-xs text-zinc-500">Manage SKUs, PKR pricing, imagery, and variation matrices.</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
        >
          <Plus className="w-4 h-4" />
          <span>Add Product</span>
        </button>
      </div>

      {formOpen && (
        <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <h3 className="font-semibold text-sm">{editing ? `Edit: ${editing.name}` : 'New Product'}</h3>
            <button type="button" onClick={() => setFormOpen(false)} className="text-xs text-zinc-500 hover:text-[#111111]">
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Product Name *</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">SKU *</label>
              <input type="text" required value={sku} onChange={(e) => setSku(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Category *</label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Original Price ({settings.currency})</label>
              <input type="number" min={0} required value={originalPricePkr} onChange={(e) => setOriginalPricePkr(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Sale Price ({settings.currency})</label>
              <input type="number" min={0} required value={salePricePkr} onChange={(e) => setSalePricePkr(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Low Stock Threshold</label>
              <input type="number" min={1} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(Number(e.target.value))} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg tabular-nums" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-700">Image URLs (one per line)</label>
              <label className="inline-flex items-center gap-1 text-xs font-medium text-[#065F46] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Photo</span>
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleUploadProductImage(e)} />
              </label>
            </div>
            <textarea rows={2} value={imagesText} onChange={(e) => setImagesText(e.target.value)} className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-zinc-700">Size / Color Variation Matrix</p>
              <button
                type="button"
                onClick={() => setVariations((v) => [...v, { size: 'XL', color: 'Charcoal', stock: 5 }])}
                className="text-xs font-semibold text-[#065F46] hover:underline"
              >
                + Add Variation
              </button>
            </div>
            <div className="space-y-2">
              {variations.map((v, idx) => (
                <div key={idx} className="grid grid-cols-4 gap-2 items-center">
                  <input
                    type="text"
                    value={v.size}
                    onChange={(e) => setVariations((prev) => prev.map((x, i) => (i === idx ? { ...x, size: e.target.value } : x)))}
                    placeholder="Size"
                    className="px-2.5 py-1.5 text-xs border border-zinc-300 rounded"
                  />
                  <input
                    type="text"
                    value={v.color}
                    onChange={(e) => setVariations((prev) => prev.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)))}
                    placeholder="Color"
                    className="px-2.5 py-1.5 text-xs border border-zinc-300 rounded"
                  />
                  <input
                    type="number"
                    min={0}
                    value={v.stock}
                    onChange={(e) => setVariations((prev) => prev.map((x, i) => (i === idx ? { ...x, stock: Number(e.target.value) } : x)))}
                    placeholder="Stock"
                    className="px-2.5 py-1.5 text-xs border border-zinc-300 rounded tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setVariations((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs text-red-600 hover:underline justify-self-start"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} /> Featured</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} /> New Arrival</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} /> Best Seller</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active</label>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="px-5 py-2.5 text-xs font-semibold bg-[#111111] text-white rounded-lg">
              {saving ? 'Saving...' : 'Save Product'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 uppercase">
            <tr>
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">SKU</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4 text-right">Sale Price</th>
              <th className="py-3 px-4 text-right">Stock</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-zinc-50">
                <td className="py-3 px-4 flex items-center gap-3">
                  <ResilientImage src={p.images[0]} alt={p.name} className="w-10 h-10 rounded object-cover shrink-0" />
                  <span className="font-semibold text-[#111111]">{p.name}</span>
                </td>
                <td className="py-3 px-4 font-mono text-zinc-600">{p.sku}</td>
                <td className="py-3 px-4 text-zinc-600">{p.categoryName}</td>
                <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatPkr(p.salePricePkr, settings.currency)}</td>
                <td className="py-3 px-4 text-right tabular-nums">{p.totalStock}</td>
                <td className="py-3 px-4">{p.availabilityStatus}</td>
                <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                  <button type="button" onClick={() => openEdit(p)} className="p-1.5 text-zinc-600 hover:text-[#111111]" aria-label={`Edit ${p.name}`}>
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm(`Delete ${p.name}?`)) return;
                      await deleteDoc(doc(db, 'products', p.id));
                      showToast('Product deleted.', 'info');
                    }}
                    className="p-1.5 text-zinc-500 hover:text-red-600"
                    aria-label={`Delete ${p.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const CategoriesModule: React.FC = () => {
  const { categories, showToast } = useStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = editingId || `cat_${Date.now()}`;
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    try {
      if (editingId) {
        await updateDoc(doc(db, 'categories', id), {
          name: name.trim(),
          slug,
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          sortOrder: Number(sortOrder),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'categories', id), {
          id,
          name: name.trim(),
          slug,
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          sortOrder: Number(sortOrder),
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setName('');
      setDescription('');
      setImageUrl('');
      setEditingId(null);
      showToast('Category saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'categories');
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl font-bold">Categories</h2>
      <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-zinc-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Category Name *</label>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
          <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Image URL</label>
          <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
        </div>
        <button type="submit" className="py-2.5 px-4 text-xs font-semibold bg-[#111111] text-white rounded-lg">
          {editingId ? 'Update Category' : 'Add Category'}
        </button>
      </form>

      <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100">
        {categories.map((cat: Category) => (
          <div key={cat.id} className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ResilientImage src={cat.imageUrl} alt={cat.name} className="w-12 h-12 rounded object-cover" />
              <div>
                <p className="text-sm font-semibold text-[#111111]">{cat.name}</p>
                <p className="text-xs text-zinc-500">{cat.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                onClick={async () => {
                  await updateDoc(doc(db, 'categories', cat.id), {
                    active: !cat.active,
                    updatedAt: serverTimestamp(),
                  });
                }}
                className={`px-2.5 py-1 rounded font-medium ${cat.active ? 'bg-emerald-50 text-[#065F46]' : 'bg-zinc-100 text-zinc-500'}`}
              >
                {cat.active ? 'Active' : 'Hidden'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingId(cat.id);
                  setName(cat.name);
                  setDescription(cat.description || '');
                  setImageUrl(cat.imageUrl || '');
                  setSortOrder(cat.sortOrder);
                }}
                className="underline text-zinc-700"
              >
                Edit
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const InventoryModule: React.FC = () => {
  const { products, showToast } = useStore();

  const updateVariationStock = async (product: Product, varIdx: number, nextStock: number) => {
    const cleanStock = Math.max(0, Math.floor(nextStock));
    const variations = product.variations.map((v, i) =>
      i === varIdx ? { ...v, stock: cleanStock } : v
    );
    const totalStock = variations.reduce((s, v) => s + Number(v.stock || 0), 0);
    const threshold = product.lowStockThreshold ?? 5;
    const availabilityStatus: Product['availabilityStatus'] =
      totalStock <= 0 ? 'Out of Stock' : totalStock <= threshold ? 'Low Stock' : 'In Stock';

    try {
      await updateDoc(doc(db, 'products', product.id), {
        variations,
        totalStock,
        availabilityStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated ${product.name} stock.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${product.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Inventory & Stock Matrix</h2>
        <p className="text-xs text-zinc-500">Adjust variation-level stock counts and monitor low-stock thresholds.</p>
      </div>
      <div className="space-y-4">
        {products.map((prod) => (
          <div key={prod.id} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#111111]">{prod.name}</h3>
                <p className="text-xs text-zinc-500 font-mono">SKU: {prod.sku} · Total: {prod.totalStock}</p>
              </div>
              <span
                className={`px-2.5 py-1 text-xs font-semibold rounded ${
                  prod.availabilityStatus === 'Out of Stock'
                    ? 'bg-red-50 text-red-700'
                    : prod.availabilityStatus === 'Low Stock'
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-emerald-50 text-[#065F46]'
                }`}
              >
                {prod.availabilityStatus}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {prod.variations.map((v, idx) => (
                <div key={`${v.size}_${v.color}`} className="flex items-center justify-between gap-2 p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs">
                  <span className="font-medium">{v.size} · {v.color}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void updateVariationStock(prod, idx, v.stock - 1)}
                      className="w-7 h-7 bg-white border border-zinc-300 rounded font-bold"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono font-semibold tabular-nums">{v.stock}</span>
                    <button
                      type="button"
                      onClick={() => void updateVariationStock(prod, idx, v.stock + 1)}
                      className="w-7 h-7 bg-white border border-zinc-300 rounded font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
