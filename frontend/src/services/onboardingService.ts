import { apiClient } from './api';
import { ApiEnvelope } from './healthService';

export type OnboardingJourney =
  | 'super_admin_director'
  | 'hr'
  | 'project_manager'
  | 'team_leader'
  | 'employee'
  | 'client';

export interface OnboardingChecklistItem {
  id: string;
  title: string;
  description: string;
  whyItMatters: string;
  dependsOn?: string[];
  route: string;
  menuKey?: string;
  optional: boolean;
  completed: boolean;
  count?: number;
  order: number;
}

export interface OnboardingProgressDto {
  onboardingVersion: string;
  journey: OnboardingJourney;
  welcomeScreenCompleted: boolean;
  tourStarted: boolean;
  tourCompleted: boolean;
  tourDismissed: boolean;
  completedSteps: string[];
  currentStep: number;
  lastVisitedAt?: string;
}

export interface OnboardingStatePayload {
  progress: OnboardingProgressDto;
  checklist: OnboardingChecklistItem[];
  completionPercentage: number;
  recommendedNextStep: OnboardingChecklistItem | null;
}

export interface UpdateOnboardingInput {
  welcomeScreenCompleted?: boolean;
  tourStarted?: boolean;
  tourCompleted?: boolean;
  tourDismissed?: boolean;
  completedSteps?: string[];
  currentStep?: number;
  completeStepId?: string;
  resetTour?: boolean;
}

export const onboardingService = {
  async getOnboarding(): Promise<OnboardingStatePayload> {
    const res = await apiClient.get<ApiEnvelope<OnboardingStatePayload>>('/onboarding');
    return res.data.data;
  },

  async updateOnboarding(input: UpdateOnboardingInput): Promise<OnboardingStatePayload> {
    const res = await apiClient.patch<ApiEnvelope<OnboardingStatePayload>>('/onboarding', input);
    return res.data.data;
  },

  async replayTour(): Promise<OnboardingStatePayload> {
    const res = await apiClient.post<ApiEnvelope<OnboardingStatePayload>>('/onboarding/replay');
    return res.data.data;
  },
};
