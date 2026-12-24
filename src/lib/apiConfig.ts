export const SUBJECT_CONFIG = {
  subjectId: 'arabic-prep3',
  studentAlias: 'Aser',
  examLanguage: 'ar',
  totalMarks: 40,
  examDurationMinutes: 150,
  examDateISO: '2027-01-16T09:00:00+02:00',
  appTitle: 'Project Aser: Prep 3 Arabic — اللغة العربية',
} as const;

export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.ai.studio') || host.endsWith('.run.app')) {
      return '';
    }
    if (configured) return configured.replace(/\/+$/, '');
    if (host.endsWith('github.io')) return 'https://cinderella-science.vercel.app';
  }
  return configured.replace(/\/+$/, '');
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalized}` : normalized;
}

export function assetUrl(relPath: string): string {
  const base = (import.meta.env.BASE_URL || './').replace(/\/+$/, '');
  const cleanRel = relPath.replace(/^\/+/, '');
  return `${base}/${cleanRel}`;
}

export function getDaysToExam(now = new Date()): number {
  const target = new Date(SUBJECT_CONFIG.examDateISO);
  const diffMs = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}
