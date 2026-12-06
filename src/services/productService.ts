import { apiRequest } from './apiClient';
import { ServiceProductItem } from '../types/product';
import { getIconForCategory } from './categoryService';

export function normalizeServiceDoc(docId: string, data: Record<string, any>): ServiceProductItem {
  const getStr = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
      return val.en || val.de || val.german || val.english || val.title || val.name || val.text || '';
    }
    return String(val);
  };

  const titleEn = getStr(data.en || data.titleEn || data.title_en || data.nameEn || data.name_en || (data.title && typeof data.title === 'object' ? data.title.en : '') || (data.name && typeof data.name === 'object' ? data.name.en : '') || data.title || data.name);
  const titleDe = getStr(data.de || data.titleDe || data.title_de || data.nameDe || data.name_de || (data.title && typeof data.title === 'object' ? data.title.de : '') || (data.name && typeof data.name === 'object' ? data.name.de : '') || titleEn);

  const rawCat = data.category || data.categoryName || data.category_name || data.categoryId || data.category_id || data.type || '';
  const category = getStr(rawCat);

  const descEn = getStr(data.descEn || data.desc_en || data.descriptionEn || data.description_en || (data.description && typeof data.description === 'object' ? data.description.en : '') || (data.desc && typeof data.desc === 'object' ? data.desc.en : '') || data.desc || data.description || data.details || data.text || '');
  const descDe = getStr(data.descDe || data.desc_de || data.descriptionDe || data.description_de || (data.description && typeof data.description === 'object' ? data.description.de : '') || (data.desc && typeof data.desc === 'object' ? data.desc.de : '') || data.desc || data.description || data.details || data.text || '') || descEn;

  const parseFeatures = (val: any): string[] => {
    if (!val) return [];
    if (Array.isArray(val)) {
      return val.map(v => getStr(v)).filter(Boolean);
    }
    if (typeof val === 'string' && val.trim().length > 0) return [val];
    if (typeof val === 'object') {
      const arr = val.en || val.de || Object.values(val);
      if (Array.isArray(arr)) return arr.map(v => getStr(v)).filter(Boolean);
    }
    return [];
  };

  const featuresEn = parseFeatures(data.featuresEn || data.features_en || data.features || data.specs || data.bullets);
  const featuresDe = parseFeatures(data.featuresDe || data.features_de);

  const icon = typeof data.icon === 'string' ? data.icon : getIconForCategory(category || titleEn);
  const imageUrl = getStr(data.image || data.imageUrl || data.image_url || data.img);
  const createdAt = data.createdAt || (docId.startsWith('prod_') ? Number(docId.replace('prod_', '')) : undefined);
  const updatedAt = data.updatedAt;

  return {
    id: docId,
    titleDe: titleDe || titleEn || docId,
    titleEn: titleEn || titleDe || docId,
    category,
    descDe,
    descEn,
    featuresDe: featuresDe.length ? featuresDe : featuresEn,
    featuresEn,
    icon,
    imageUrl,
    rawData: data,
    createdAt,
    updatedAt,
  };
}

// Map of legacy redundant product documents that were superseded by more complete entries
export const LEGACY_DUPLICATE_ID_MAP: Record<string, string> = {
  'prod_1785662029725': 'prod_1785663264790', // Aluminium
  'prod_1785662092782': 'prod_1785663285863', // Carbon steels
  'prod_1785662147614': 'prod_1785663303654', // Copper alloys
  'prod_1785662181637': 'prod_1785663409493', // Stainless steels
  'prod_1785662215452': 'prod_1785663388934', // Pure Metals
  'prod_1785662254700': 'prod_1785663323815', // Molybdenum
  'prod_1785662292405': 'prod_1785663348512', // Brazing alloys
  'prod_1785662331724': 'prod_1785663369047', // Nickel alloys
  'prod_1785662356405': 'prod_1785663427318', // Titanium alloys
  'prod_1785662392853': 'prod_1785663443836', // Tungsten alloys
};

function normalizeText(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function areCategoriesRelated(catA?: string, catB?: string): boolean {
  const normA = normalizeText(catA || '');
  const normB = normalizeText(catB || '');
  if (!normA || !normB) return false;
  if (normA === normB) return true;
  if (normA.includes(normB) || normB.includes(normA)) return true;
  return false;
}

export function areProductsDuplicate(a: ServiceProductItem, b: ServiceProductItem): boolean {
  if (a.id === b.id) return true;

  if (LEGACY_DUPLICATE_ID_MAP[a.id] === b.id || LEGACY_DUPLICATE_ID_MAP[b.id] === a.id) {
    return true;
  }

  const sameCat = areCategoriesRelated(a.category, b.category);

  // Exact matching non-empty image (data URL or external URL with significant length)
  if (sameCat && a.imageUrl && b.imageUrl && a.imageUrl.length > 50 && a.imageUrl === b.imageUrl) {
    return true;
  }

  // Exact matching title (English or German) within same category family
  if (sameCat) {
    const titleEnA = normalizeText(a.titleEn);
    const titleEnB = normalizeText(b.titleEn);
    if (titleEnA && titleEnB && titleEnA === titleEnB) return true;

    const titleDeA = normalizeText(a.titleDe);
    const titleDeB = normalizeText(b.titleDe);
    if (titleDeA && titleDeB && titleDeA === titleDeB) return true;
  }

  return false;
}

export function getItemQualityScore(item: ServiceProductItem): number {
  let score = 0;
  if (LEGACY_DUPLICATE_ID_MAP[item.id]) {
    score -= 1000;
  }
  const descLen = (item.descEn || '').length + (item.descDe || '').length;
  if (descLen > 0 && normalizeText(item.descEn) !== normalizeText(item.titleEn)) {
    score += descLen;
  }
  const featCount = (item.featuresEn || []).length + (item.featuresDe || []).length;
  score += featCount * 20;
  if (item.imageUrl) score += 50;
  if (typeof item.updatedAt === 'number') score += item.updatedAt / 1e12;
  if (typeof item.createdAt === 'number') score += item.createdAt / 1e12;
  return score;
}

export function deduplicateProducts(items: ServiceProductItem[]): ServiceProductItem[] {
  const result: ServiceProductItem[] = [];

  for (const item of items) {
    let dupIndex = -1;
    for (let i = 0; i < result.length; i++) {
      if (areProductsDuplicate(item, result[i])) {
        dupIndex = i;
        break;
      }
    }

    if (dupIndex === -1) {
      result.push(item);
    } else {
      const existing = result[dupIndex];
      const existingScore = getItemQualityScore(existing);
      const newScore = getItemQualityScore(item);
      if (newScore > existingScore) {
        result[dupIndex] = item;
      }
    }
  }

  return result;
}

export async function fetchServicesFromFirestore(): Promise<ServiceProductItem[]> {
  try {
    const items = await apiRequest<ServiceProductItem[]>('/products');
    return deduplicateProducts(items.map((item) => normalizeServiceDoc(item.id, item)));
  } catch (err) {
    console.error('Error fetching products from API:', err);
    return [];
  }
}

function toProductPayload(item: Partial<ServiceProductItem>) {
  const titleEn = (item.titleEn || item.titleDe || '').trim();
  const titleDe = (item.titleDe || item.titleEn || '').trim();
  const descEn = (item.descEn || item.descDe || '').trim();
  const descDe = (item.descDe || item.descEn || '').trim();
  const featuresEn = item.featuresEn && item.featuresEn.length > 0 ? item.featuresEn : (item.featuresDe || []);
  const featuresDe = item.featuresDe && item.featuresDe.length > 0 ? item.featuresDe : (item.featuresEn || []);

  const now = Date.now();
  const createdAt = item.createdAt || (item.id?.startsWith('prod_') ? Number(item.id.replace('prod_', '')) : now);

  return {
    titleEn,
    titleDe,
    en: titleEn,
    de: titleDe,
    nameEn: titleEn,
    nameDe: titleDe,
    category: item.category || 'General',
    descEn,
    descDe,
    featuresEn,
    featuresDe,
    icon: item.icon || 'Globe',
    imageUrl: item.imageUrl || '',
    createdAt,
    updatedAt: now,
  };
}

export async function saveProductToFirestore(item: Partial<ServiceProductItem>): Promise<string> {
  const payload = toProductPayload(item);
  const res = await apiRequest<{ id: string }>('/products', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      id: item.id,
    }),
  });
  return res.id;
}

export async function deleteProductFromFirestore(item: ServiceProductItem | string): Promise<void> {
  const prodId = typeof item === 'string' ? item : item.id;
  await apiRequest(`/products/${encodeURIComponent(prodId)}`, {
    method: 'DELETE',
  });
}

export async function cleanupLegacyDuplicatesFromFirestore(): Promise<number> {
  return 0;
}

