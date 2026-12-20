import { del, get, patch, post, put } from './api';

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  at: string;
}

export interface NotificationList {
  total: number;
  unread: number;
  page: number;
  pageSize: number;
  items: NotificationItem[];
}

export function fetchNotifications(params: { unread?: boolean; page?: number } = {}) {
  const qs = new URLSearchParams();
  if (params.unread !== undefined) qs.set('unread', String(params.unread));
  if (params.page !== undefined) qs.set('page', String(params.page));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return get<NotificationList>(`/notifications${suffix}`);
}

export function markNotificationsRead(body: { ids: string[] } | { all: true }) {
  return post<{ unread: number }>('/notifications/read', body);
}

export interface KpiEntry {
  value: number;
  previous: number | null;
}

export type DateRangePreset = '7d' | '30d' | '90d' | '180d' | 'custom';

export interface OverviewPayload {
  range: { from: string; to: string };
  kpis: {
    totalJobs: KpiEntry;
    activeJobs: KpiEntry;
    applications: KpiEntry;
    shortlisted: KpiEntry;
    interviews: KpiEntry;
    selected: KpiEntry;
    hires: KpiEntry;
    pending: KpiEntry;
  };
  timeline: { date: string; applications: number }[];
  pipeline: { stage: string; count: number }[];
  byJob: { jobId: string; title: string; applications: number }[];
  interviews: {
    scheduled: number;
    completed: number;
    cancelled: number;
    completionRate: number | null;
  };
  hiringSuccessRate: number | null;
  sources: { applied: number; recruiter: number };
  avgDaysToHire: number | null;
}

export interface ActivityItem {
  at: string;
  kind: string;
  text: string;
  link: string | null;
}

export function buildRangeQuery(params: { range: DateRangePreset; from?: string; to?: string; jobId?: string }): string {
  const qs = new URLSearchParams();
  qs.set('range', params.range);
  if (params.range === 'custom') {
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
  }
  if (params.jobId) qs.set('jobId', params.jobId);
  return qs.toString();
}

export function fetchRecruiterOverview(params: { range: DateRangePreset; from?: string; to?: string; jobId?: string }) {
  return get<OverviewPayload>(`/recruiter/overview?${buildRangeQuery(params)}`);
}

export function fetchRecruiterActivity() {
  return get<{ items: ActivityItem[] }>('/recruiter/activity');
}

export interface MyJobRow {
  id: string;
  title: string;
  status: 'draft' | 'open' | 'paused' | 'closed';
  openings: number;
  createdAt: string;
  deadline: string | null;
  location: string;
  workMode: string;
  employmentType: string;
  metrics: {
    applications: number;
    new: number;
    shortlisted: number;
    interviews: number;
    selected: number;
    hires: number;
  };
}

export function fetchMyJobs(status?: string) {
  const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
  return get<{ items: MyJobRow[] }>(`/recruiter/my-jobs${suffix}`);
}

export interface JobSkillInput {
  skillId: string;
  minLevel: number;
  must: boolean;
}

export interface JobWriteBody {
  title: string;
  roleId: string;
  description: string;
  skills: JobSkillInput[];
  workLanguages: string[];
  openings: number;
  company?: string;
  department?: string;
  category?: string;
  employmentType?: 'full-time' | 'part-time' | 'contract' | 'internship';
  workMode?: 'remote' | 'hybrid' | 'on-site';
  location?: string;
  qualification?: string;
  preferredSkillsText?: string;
  experienceMin?: number;
  experienceMax?: number;
  salaryMin?: number;
  salaryMax?: number;
  deadline?: string;
  requiredDocuments?: string[];
  additional?: string;
  status?: 'draft' | 'open' | 'paused' | 'closed';
}

export interface FullJobDetail {
  id: string;
  title: string;
  roleId: string;
  description: string;
  skills: (JobSkillInput & { name: { en: string; kn?: string; hi?: string; mr?: string } | null })[];
  workLanguages: string[];
  openings: number;
  status: 'draft' | 'open' | 'paused' | 'closed';
  details?: Record<string, unknown>;
}

export const getJobDetail = (id: string) => get<FullJobDetail>(`/recruiter/jobs/${encodeURIComponent(id)}`);
export const createJob = (body: JobWriteBody) => post<FullJobDetail>('/recruiter/jobs', body);
export const updateJob = (id: string, body: Partial<JobWriteBody>) => patch<FullJobDetail>(`/recruiter/jobs/${encodeURIComponent(id)}`, body);
export const duplicateJob = (id: string) => post<FullJobDetail>(`/recruiter/jobs/${encodeURIComponent(id)}/duplicate`);
export const deleteJob = (id: string) => del<{ deleted: boolean }>(`/recruiter/jobs/${encodeURIComponent(id)}`);

export interface ApplicationRow {
  id: string;
  jobId: string;
  jobTitle: string;
  pseudonym: string;
  stage: string;
  consent: 'none' | 'pending' | 'accepted' | 'declined';
  source: 'applied' | 'recruiter';
  fit: number;
  rating: number | null;
  notesCount: number;
  appliedAt: string;
  updatedAt: string;
  reason: string;
  skills: { skillId: string; name: { en: string; kn?: string; hi?: string; mr?: string }; level: number; needed: number }[];
  contact: { name: string; email: string } | null;
}

export interface ApplicationsQuery {
  q?: string;
  jobId?: string;
  stage?: string;
  skill?: string;
  from?: string;
  to?: string;
  minFit?: string;
  maxFit?: string;
  sort?: 'recent' | 'fit' | 'stage';
  page?: number;
  pageSize?: number;
}

export function fetchRecruiterApplications(params: ApplicationsQuery) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  });
  return get<{ total: number; page: number; pageSize: number; items: ApplicationRow[] }>(
    `/recruiter/applications?${qs.toString()}`
  );
}

export interface ApplicationDetail extends ApplicationRow {
  explanation: {
    text: string;
    rows: {
      skillId: string;
      name: { en: string; kn?: string; hi?: string; mr?: string };
      must: boolean;
      required: number;
      level: number;
      state: string;
    }[];
  };
  history: { stage: string; at: string; by?: string; reason?: string }[];
  notes: { text: string; by: string; at: string }[];
  interviews: {
    id: string;
    scheduledAt: string;
    durationMin: number;
    mode: string;
    location: string;
    status: string;
  }[];
  offer: {
    id: string;
    designation: string;
    status: string;
    joiningDate: string;
  } | null;
  messages: {
    id: string;
    subject: string;
    body: string;
    channel: string;
    status: string;
    sentBy: string;
    at: string;
  }[];
}

export const fetchApplicationDetail = (id: string) =>
  get<ApplicationDetail>(`/recruiter/applications/${encodeURIComponent(id)}`);

export const moveApplicationStage = (
  id: string,
  body: { stage: string; reason?: string; confirm?: boolean }
) => patch<ApplicationDetail>(`/recruiter/applications/${encodeURIComponent(id)}/stage`, body);

export const addApplicationNote = (id: string, text: string) =>
  post<ApplicationDetail>(`/recruiter/applications/${encodeURIComponent(id)}/notes`, { text });

export const rateApplication = (id: string, rating: number) =>
  post<ApplicationDetail>(`/recruiter/applications/${encodeURIComponent(id)}/rating`, { rating });

export const bulkApplicationsAction = (body: {
  ids: string[];
  action: 'review' | 'shortlist' | 'reject';
  reason?: string;
  confirm?: boolean;
}) => post<{ results: { id: string; ok: boolean; message?: string }[] }>('/recruiter/applications/bulk', body);

export interface InterviewItem {
  id: string;
  jobId: string;
  jobTitle: string;
  applicationId: string;
  pseudonym: string;
  contact?: { name: string; email: string } | null;
  scheduledAt: string;
  durationMin: number;
  mode: 'online' | 'offline' | 'telephone';
  location: string;
  interviewers: string[];
  instructions: string;
  status: string;
  feedback: { rating: number; recommend: 'yes' | 'maybe' | 'no'; notes: string; by?: string; at?: string } | null;
  history: { action?: string; status?: string; scheduledAt?: string; at: string; by?: string }[];
}

export const fetchRecruiterInterviews = (month: string) =>
  get<{ items: InterviewItem[] }>(`/recruiter/interviews?month=${encodeURIComponent(month)}`);

export interface InterviewWriteBody {
  applicationId: string;
  scheduledAt: string;
  durationMin: number;
  mode: 'online' | 'offline' | 'telephone';
  location: string;
  interviewers: string[];
  instructions: string;
}

export const createInterview = (body: InterviewWriteBody) =>
  post<InterviewItem>('/recruiter/interviews', body);

export const updateInterview = (
  id: string,
  body: Partial<Omit<InterviewWriteBody, 'applicationId'>> & { status?: 'cancelled' }
) => patch<InterviewItem>(`/recruiter/interviews/${encodeURIComponent(id)}`, body);

export const submitInterviewFeedback = (
  id: string,
  body: { rating: number; recommend: 'yes' | 'maybe' | 'no'; notes: string }
) => post<InterviewItem>(`/recruiter/interviews/${encodeURIComponent(id)}/feedback`, body);

export type OfferStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired' | 'withdrawn';

export interface OfferItem {
  id: string;
  applicationId: string;
  jobId: string;
  jobTitle: string;
  pseudonym: string;
  designation: string;
  salary: number;
  currency: string;
  period: 'year' | 'month';
  joiningDate: string;
  validUntil: string | null;
  conditions: string;
  status: OfferStatus;
  sentAt: string | null;
  respondedAt: string | null;
  createdBy: string;
}

export interface OfferWriteBody {
  applicationId: string;
  designation: string;
  salary: number;
  currency: string;
  period: 'year' | 'month';
  joiningDate: string;
  validUntil?: string;
  conditions: string;
}

export const fetchRecruiterOffers = () => get<{ items: OfferItem[] }>('/recruiter/offers');

export const createOffer = (body: OfferWriteBody) => post<OfferItem>('/recruiter/offers', body);

export const triggerOfferAction = (id: string, action: 'send' | 'withdraw') =>
  post<OfferItem>(`/recruiter/offers/${encodeURIComponent(id)}/action`, { action, confirm: true });

export interface LearnerInterviewItem {
  id: string;
  jobTitle: string;
  scheduledAt: string;
  durationMin: number;
  mode: 'online' | 'offline' | 'telephone';
  location: string;
  instructions: string;
  status: string;
}

export interface LearnerOfferItem {
  id: string;
  jobTitle: string;
  company: string;
  designation: string;
  salary: number;
  currency: string;
  period: 'year' | 'month';
  joiningDate: string;
  validUntil: string | null;
  conditions: string;
  status: OfferStatus;
}

export const fetchMyInterviews = () => get<{ items: LearnerInterviewItem[] }>('/interviews/me');

export const fetchMyOffers = () => get<{ items: LearnerOfferItem[] }>('/offers/me');

export const respondToOffer = (id: string, accept: boolean) =>
  post<{ items: LearnerOfferItem[] }>(`/offers/${encodeURIComponent(id)}/respond`, { accept });

export { del, get, patch, post, put };
