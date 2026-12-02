import { Request, Response } from 'express';
import { onboardingService } from '../services/onboarding.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getOnboarding = asyncHandler(async (req: Request, res: Response) => {
  const data = await onboardingService.getOnboardingState(req.user!);
  res.status(200).json(ApiResponse.success(data, 'Onboarding state fetched'));
});

export const updateOnboarding = asyncHandler(async (req: Request, res: Response) => {
  const data = await onboardingService.updateOnboardingState(req.user!, req.body);
  res.status(200).json(ApiResponse.success(data, 'Onboarding progress updated'));
});

export const replayOnboardingTour = asyncHandler(async (req: Request, res: Response) => {
  const data = await onboardingService.replayTour(req.user!);
  res.status(200).json(ApiResponse.success(data, 'Onboarding tour restarted'));
});
