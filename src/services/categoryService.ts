import { apiRequest } from './apiClient';
import { FirestoreCategory } from '../types/category';

export function getIconForCategory(catName: string): string {
  const lower = catName.toLowerCase();
  if (lower.includes('alloy') || lower.includes('metal')) return 'Cpu';
  if (lower.includes('ceramic')) return 'Layers';
  if (lower.includes('electric') || lower.includes('electron')) return 'Cpu';
  if (lower.includes('machine') || lower.includes('equipment')) return 'Truck';
  if (lower.includes('magnet')) return 'Cpu';
  if (lower.includes('heating')) return 'Wrench';
  return 'Globe';
}

export function normalizeCategoryDoc(docId: string, data: Record<string, any>, sourceCollection = 'categories'): FirestoreCategory {
  const getStr = (val: any): string => {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
      return val.en || val.de || val.german || val.english || val.title || val.name || '';
    }
    return String(val);
  };

  const nameEn = getStr(data.en || data.nameEn || data.name_en || data.titleEn || data.title_en || (data.name && typeof data.name === 'object' ? data.name.en : '') || data.name || data.title || data.label || docId);
  const nameDe = getStr(data.de || data.nameDe || data.name_de || data.titleDe || data.title_de || (data.name && typeof data.name === 'object' ? data.name.de : '') || (data.name && typeof data.name === 'string' ? data.name : '') || nameEn);
  const icon = typeof data.icon === 'string' ? data.icon : getIconForCategory(nameEn || nameDe);

  return {
    id: docId,
    nameEn,
    nameDe,
    icon,
    rawData: data,
    sourceCollection,
  };
}

export async function fetchCategoriesFromFirestore(): Promise<FirestoreCategory[]> {
  try {
    return await apiRequest<FirestoreCategory[]>('/categories');
  } catch (err) {
    console.error('Error fetching categories from API:', err);
    return [];
  }
}

export async function saveCategoryToFirestore(category: Partial<FirestoreCategory>): Promise<void> {
  await apiRequest('/categories', {
    method: 'POST',
    body: JSON.stringify(category),
  });
}

export async function deleteCategoryFromFirestore(
  category: Pick<FirestoreCategory, 'id' | 'sourceCollection'> | string,
): Promise<void> {
  const categoryId = typeof category === 'string' ? category : category.id;
  await apiRequest(`/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
  });
}
