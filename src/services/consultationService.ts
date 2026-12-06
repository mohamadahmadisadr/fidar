import { apiRequest } from './apiClient';
import { ConsultationRecord } from '../types/consultation';

export async function submitConsultationRequest(data: Omit<ConsultationRecord, 'status' | 'createdAt'>): Promise<string> {
  const res = await apiRequest<{ id: string }>('/consultations', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.id;
}

export async function fetchRecentConsultations(): Promise<ConsultationRecord[]> {
  try {
    return await apiRequest<ConsultationRecord[]>('/consultations');
  } catch (err) {
    console.error('Error fetching consultations from API:', err);
    return [];
  }
}

export async function deleteConsultationInFirestore(id: string): Promise<void> {
  await apiRequest(`/consultations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function updateConsultationStatusInFirestore(id: string, status: string): Promise<void> {
  await apiRequest(`/consultations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
