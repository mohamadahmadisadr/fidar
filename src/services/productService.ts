import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from './firebaseApp';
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
  const items: ServiceProductItem[] = [];
  const collectionsToTry = ['categories', 'products', 'services'];

  for (const colName of collectionsToTry) {
    try {
      const colRef = collection(db, colName);
      const snapshot = await getDocs(colRef);

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const categoryNameEn = data.en || data.nameEn || data.titleEn || data.category || 'Products';

        if (Array.isArray(data.items) && data.items.length > 0) {
          data.items.forEach((subItem: any, index: number) => {
            const subTitleEn = subItem.en || subItem.nameEn || subItem.titleEn || subItem.title || subItem.name || `Item ${index + 1}`;
            const subTitleDe = subItem.de || subItem.nameDe || subItem.titleDe || subTitleEn;

            const subImage = subItem.image || subItem.imageUrl || subItem.img || '';

            const descEn = subItem.descEn || subItem.descriptionEn || subItem.desc || subItem.description || subItem.details || '';
            const descDe = subItem.descDe || subItem.descriptionDe || subItem.desc || subItem.description || subItem.details || descEn;

            let featuresEn: string[] = [];
            if (Array.isArray(subItem.features) && subItem.features.length > 0) {
              featuresEn = subItem.features.map((f: any) => typeof f === 'string' ? f : (f.en || f.de || String(f)));
            }

            let featuresDe: string[] = [];
            if (Array.isArray(subItem.featuresDe) && subItem.featuresDe.length > 0) {
              featuresDe = subItem.featuresDe.map((f: any) => typeof f === 'string' ? f : (f.de || f.en || String(f)));
            } else {
              featuresDe = featuresEn;
            }

            items.push({
              id: `${docSnap.id}-${index}`,
              titleEn: subTitleEn,
              titleDe: subTitleDe,
              category: categoryNameEn,
              descEn,
              descDe,
              featuresEn,
              featuresDe,
              icon: getIconForCategory(categoryNameEn),
              imageUrl: subImage,
              rawData: subItem,
              sourceCollection: colName,
              sourceDocId: docSnap.id,
              sourceItemIndex: index,
              createdAt: subItem.createdAt,
              updatedAt: subItem.updatedAt,
            });
          });
        } else if (colName !== 'categories' && (data.titleEn || data.titleDe || data.nameEn || data.name || data.title)) {
          items.push({
            ...normalizeServiceDoc(docSnap.id, data),
            sourceCollection: colName,
            sourceDocId: docSnap.id,
          });
        }
      });
    } catch (err) {
      console.error(`Firestore fetch error on collection ${colName}:`, err);
    }
  }

  // Sort newest items first (by updatedAt / createdAt / timestamp in ID)
  items.sort((a, b) => {
    const parseTime = (item: ServiceProductItem): number => {
      if (typeof item.updatedAt === 'number') return item.updatedAt;
      if (typeof item.createdAt === 'number') return item.createdAt;
      if (typeof item.updatedAt === 'string') {
        const t = new Date(item.updatedAt).getTime();
        if (!isNaN(t)) return t;
      }
      if (typeof item.createdAt === 'string') {
        const t = new Date(item.createdAt).getTime();
        if (!isNaN(t)) return t;
      }
      const match = item.id.match(/prod_(\d+)/);
      if (match) return Number(match[1]);
      return 0;
    };
    return parseTime(b) - parseTime(a);
  });

  return deduplicateProducts(items);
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

/**
 * Merge an edit into an existing `items[]` sub-item.
 *
 * Sub-items are legacy-shaped: the reader in `fetchServicesFromFirestore` picks
 * the first key that exists from an alias chain (title prefers `en`, features
 * prefer `features`, ...). Writing only the canonical key therefore leaves a
 * higher-priority stale alias in place and the edit appears to do nothing, so
 * every alias for a field is written with the new value.
 */
function toSubItemPayload(existing: Record<string, any>, payload: ReturnType<typeof toProductPayload>) {
  const merged: Record<string, any> = { ...existing };

  const setAll = (keys: string[], value: any) => {
    for (const key of keys) merged[key] = value;
  };

  // Title — reader precedence: en > nameEn > titleEn > title > name
  setAll(['en', 'nameEn', 'titleEn', 'title', 'name'], payload.titleEn);
  // German title — reader precedence: de > nameDe > titleDe
  setAll(['de', 'nameDe', 'titleDe'], payload.titleDe);

  // Descriptions — `desc`/`description`/`details` are shared legacy fallbacks,
  // so anchor them to the English copy and set the language-specific keys.
  setAll(['descEn', 'descriptionEn', 'desc', 'description', 'details'], payload.descEn);
  setAll(['descDe', 'descriptionDe'], payload.descDe);

  // Features — reader precedence: features (English), featuresDe
  setAll(['features', 'featuresEn'], payload.featuresEn);
  setAll(['featuresDe'], payload.featuresDe);

  // Image — reader precedence: image > imageUrl > img
  setAll(['image', 'imageUrl', 'img'], payload.imageUrl);

  merged.icon = payload.icon;

  return merged;
}

/** The category name a parent document represents, using the reader's precedence. */
function parentCategoryName(data: Record<string, any>): string {
  return data.en || data.nameEn || data.titleEn || data.category || '';
}

const sameCategory = (a: string, b: string) =>
  a.toLowerCase().trim() === b.toLowerCase().trim();

/** Find the `categories` document representing a category name, if one exists. */
async function findCategoryDocByName(name: string) {
  const snapshot = await getDocs(collection(db, 'categories'));
  for (const docSnap of snapshot.docs) {
    if (sameCategory(parentCategoryName(docSnap.data()), name)) return docSnap;
  }
  return null;
}

export async function saveProductToFirestore(item: Partial<ServiceProductItem>): Promise<string> {
  const payload = toProductPayload(item);

  // Item lives inside a parent document's `items` array: update that element in
  // place instead of creating a new top-level doc (which would duplicate it).
  if (item.sourceDocId && typeof item.sourceItemIndex === 'number') {
    const parentRef = doc(db, item.sourceCollection || 'categories', item.sourceDocId);
    const parentSnap = await getDoc(parentRef);

    if (parentSnap.exists()) {
      const parentData = parentSnap.data();
      const currentItems = Array.isArray(parentData.items) ? [...parentData.items] : [];

      if (item.sourceItemIndex < currentItems.length) {
        const existing = currentItems[item.sourceItemIndex];
        const updated = toSubItemPayload(existing, payload);

        // A sub-item's category is derived from its parent document, so a
        // category change means moving the item to a different parent.
        if (sameCategory(parentCategoryName(parentData), payload.category)) {
          currentItems[item.sourceItemIndex] = updated;
          await updateDoc(parentRef, { items: currentItems });
          return item.id || `${item.sourceDocId}-${item.sourceItemIndex}`;
        }

        const targetDoc = await findCategoryDocByName(payload.category);

        // Detach from the old parent first so a failure can't duplicate it.
        currentItems.splice(item.sourceItemIndex, 1);
        await updateDoc(parentRef, { items: currentItems });

        if (targetDoc) {
          const targetData = targetDoc.data();
          const targetItems = Array.isArray(targetData.items) ? [...targetData.items] : [];
          targetItems.push(updated);
          await updateDoc(targetDoc.ref, { items: targetItems });
          return `${targetDoc.id}-${targetItems.length - 1}`;
        }
        // No category document to move into: fall through to a standalone doc.
      }
    }
  }

  // Standalone product document. An item detached from an `items[]` array has a
  // synthetic composite id ("<docId>-<index>") that must not become a real doc
  // id, so it gets a fresh one. Otherwise write back to the doc it came from,
  // in its own collection, so it is updated rather than copied into `products`.
  const cameFromArray = typeof item.sourceItemIndex === 'number';
  const prodId = (!cameFromArray && item.id) || `prod_${Date.now()}`;
  const targetCollection = (!cameFromArray && item.sourceCollection) || 'products';
  await setDoc(doc(db, targetCollection, prodId), payload);
  return prodId;
}

export async function deleteProductFromFirestore(item: ServiceProductItem | string): Promise<void> {
  const prodId = typeof item === 'string' ? item : item.id;
  const source = typeof item === 'string' ? null : item;

  // Item lives inside a parent document's `items` array: splice it out there.
  if (source?.sourceDocId && typeof source.sourceItemIndex === 'number') {
    const parentRef = doc(db, source.sourceCollection || 'categories', source.sourceDocId);
    const parentSnap = await getDoc(parentRef);

    if (parentSnap.exists()) {
      const parentData = parentSnap.data();
      const currentItems = Array.isArray(parentData.items) ? [...parentData.items] : [];

      if (source.sourceItemIndex < currentItems.length) {
        currentItems.splice(source.sourceItemIndex, 1);
        await updateDoc(parentRef, { items: currentItems });
        return;
      }
    }
  }

  try {
    await deleteDoc(doc(db, 'products', prodId));
  } catch (err) {
    console.error('Error deleting from products collection:', err);
  }
  try {
    await deleteDoc(doc(db, 'services', prodId));
  } catch (err) {
    // ignore
  }

  // If this product was superseding an older duplicate, also clean up the duplicate
  const legacyId = Object.entries(LEGACY_DUPLICATE_ID_MAP).find(([, target]) => target === prodId)?.[0];
  if (legacyId) {
    try {
      await deleteDoc(doc(db, 'products', legacyId));
    } catch {
      // ignore
    }
  }
}

/**
 * Clean up legacy duplicate documents in Firestore using authenticated admin session.
 */
export async function cleanupLegacyDuplicatesFromFirestore(): Promise<number> {
  let cleanedCount = 0;
  for (const legacyId of Object.keys(LEGACY_DUPLICATE_ID_MAP)) {
    try {
      const snap = await getDoc(doc(db, 'products', legacyId));
      if (snap.exists()) {
        await deleteDoc(doc(db, 'products', legacyId));
        cleanedCount++;
      }
    } catch {
      // Silent error if insufficient permissions or already removed
    }
  }
  return cleanedCount;
}

