import type { ChallengeItem, IntegritySignals, Project, SignedReport } from 'shared';
import { get, post } from './api';
import type { Lang } from './auth';

export interface PracticeRunResult {
  passed: number;
  total: number;
  failed: number;
}

export interface NextItemResponse {
  done: boolean;
  item: ChallengeItem | null;
}

export interface SubmitAttemptPayload {
  code?: string;
  answer?: string;
  explanation?: {
    text: string;
    lang: Lang;
    inputMode: 'voice' | 'typed';
  };
  signals?: IntegritySignals;
  deviceReport?: SignedReport;
}

export interface SubmitAttemptResponse {
  attemptId: string;
  resultReady: boolean;
  hasNext: boolean;
  correct?: boolean;
  testsPassed?: number | null;
  testsTotal?: number | null;
  spotCheckId?: string;
}

export const startAssessment = (skillId: string) =>
  post<{ assessmentId: string; item: ChallengeItem }>('/assessments', { skillId });

export const fetchNextAssessmentItem = (assessmentId: string) =>
  get<NextItemResponse>(`/assessments/${encodeURIComponent(assessmentId)}/next`);

export const runPracticeTests = (attemptId: string, code: string) =>
  post<PracticeRunResult>(`/attempts/${encodeURIComponent(attemptId)}/run`, { code });

export const submitAttempt = (attemptId: string, payload: SubmitAttemptPayload) =>
  post<SubmitAttemptResponse>(
    `/attempts/${encodeURIComponent(attemptId)}/submit`,
    payload
  );

export const submitProjectRepo = (repoUrl: string) =>
  post<Project>('/projects', { repoUrl });

export const rescanProjectRepo = (projectId: string) =>
  post<Project>(`/projects/${encodeURIComponent(projectId)}/rescan`);

export const getProject = (projectId: string) => get<Project>(`/projects/${encodeURIComponent(projectId)}`);

export const startLiveChange = (projectId: string) =>
  post<{ task: string; starterCode: string; deadline: string }>(`/projects/${encodeURIComponent(projectId)}/live-change/start`);

export const submitLiveChange = (projectId: string, code: string, signals?: IntegritySignals) =>
  post<{ passed: number; total: number; inTime: boolean }>(`/projects/${encodeURIComponent(projectId)}/live-change/submit`, { code, ...(signals && { signals }) });

export const skipProjectQuestion = (projectId: string, questionN: number) =>
  post<Project>(`/projects/${encodeURIComponent(projectId)}/answers`, { questionN, skip: true });

export const submitProjectAnswer = (
  projectId: string,
  questionN: number,
  answer: { text: string; lang: Lang; inputMode: 'voice' | 'typed' }
) => post<Project>(`/projects/${encodeURIComponent(projectId)}/answers`, { questionN, answer });

export interface SpotCheckAnswerResult {
  status: 'pending' | 'passed' | 'failed';
  ticks: { criterion: string; met: 'yes' | 'partial' | 'no' }[];
  message: string;
}

export const answerSpotCheck = (
  id: string,
  explanation: { text: string; lang: Lang; inputMode: 'voice' | 'typed' }
) => post<SpotCheckAnswerResult>(`/spot-checks/${encodeURIComponent(id)}/answer`, { explanation });
