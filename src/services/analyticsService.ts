import { apiRequest } from './apiClient';
import { AnalyticsStats } from '../types/analytics';

export async function trackPageView(lang: string = 'en'): Promise<void> {
  if (typeof window === 'undefined') return;

  if (sessionStorage.getItem('fidar_session_tracked') === 'true') {
    return;
  }
  sessionStorage.setItem('fidar_session_tracked', 'true');

  try {
    await apiRequest('/analytics/pageview', {
      method: 'POST',
      body: JSON.stringify({ lang }),
    });
  } catch (err) {
    console.error('Error tracking page view:', err);
  }
}

export async function fetchAnalyticsStatsFromFirestore(): Promise<AnalyticsStats> {
  try {
    return await apiRequest<AnalyticsStats>('/analytics/stats');
  } catch (err) {
    console.error('Error fetching analytics stats:', err);
  }
  return {
    totalVisits: 0,
    todayVisits: 0,
    monthVisits: 0,
    lastVisitedDate: '',
    lastVisitedMonth: '',
    visitsByLang: { en: 0, de: 0 },
  };
}
