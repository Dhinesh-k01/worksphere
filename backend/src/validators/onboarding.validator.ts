import { z } from 'zod';

export const updateOnboardingSchema = z.object({
  welcomeScreenCompleted: z.boolean().optional(),
  tourStarted: z.boolean().optional(),
  tourCompleted: z.boolean().optional(),
  tourDismissed: z.boolean().optional(),
  currentStep: z.number().int().min(0).max(100).optional(),
  completedStepId: z.string().trim().min(1).max(100).optional(),
  onboardingVersion: z.number().int().min(1).max(100).optional(),
});

export type UpdateOnboardingInput = z.infer<typeof updateOnboardingSchema>;
