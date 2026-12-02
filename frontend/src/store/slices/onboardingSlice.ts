import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  OnboardingChecklistItem,
  OnboardingProgressDto,
  onboardingService,
  OnboardingStatePayload,
  UpdateOnboardingInput,
} from '../../services/onboardingService';

interface OnboardingState {
  progress: OnboardingProgressDto | null;
  checklist: OnboardingChecklistItem[];
  completionPercentage: number;
  recommendedNextStep: OnboardingChecklistItem | null;
  loading: boolean;
  loaded: boolean;
  saving: boolean;
  error: string | null;
  activeTourOpen: boolean;
  tourStepIndex: number;
  checklistDrawerOpen: boolean;
}

const initialState: OnboardingState = {
  progress: null,
  checklist: [],
  completionPercentage: 0,
  recommendedNextStep: null,
  loading: false,
  loaded: false,
  saving: false,
  error: null,
  activeTourOpen: false,
  tourStepIndex: 0,
  checklistDrawerOpen: false,
};

export const fetchOnboarding = createAsyncThunk<OnboardingStatePayload>(
  'onboarding/fetch',
  async () => onboardingService.getOnboarding()
);

export const updateOnboarding = createAsyncThunk<
  OnboardingStatePayload,
  UpdateOnboardingInput
>('onboarding/update', async (input) => onboardingService.updateOnboarding(input));

export const replayOnboarding = createAsyncThunk<OnboardingStatePayload>(
  'onboarding/replay',
  async () => onboardingService.replayTour()
);

const applyPayload = (state: OnboardingState, payload: OnboardingStatePayload) => {
  state.progress = payload.progress;
  state.checklist = payload.checklist;
  state.completionPercentage = payload.completionPercentage;
  state.recommendedNextStep = payload.recommendedNextStep;
  state.loaded = true;
};

const onboardingSlice = createSlice({
  name: 'onboarding',
  initialState,
  reducers: {
    setActiveTourOpen(state, action: PayloadAction<boolean>) {
      state.activeTourOpen = action.payload;
    },
    setTourStepIndex(state, action: PayloadAction<number>) {
      state.tourStepIndex = Math.max(0, action.payload);
    },
    setChecklistDrawerOpen(state, action: PayloadAction<boolean>) {
      state.checklistDrawerOpen = action.payload;
    },
    resetOnboardingClientState() {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchOnboarding.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchOnboarding.fulfilled, (state, action) => {
        state.loading = false;
        applyPayload(state, action.payload);
        if (
          action.payload.progress.tourStarted &&
          !action.payload.progress.tourCompleted &&
          !action.payload.progress.tourDismissed
        ) {
          state.tourStepIndex = action.payload.progress.currentStep || 0;
        }
      })
      .addCase(fetchOnboarding.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message || 'Failed to load onboarding state';
      })
      .addCase(updateOnboarding.pending, (state) => {
        state.saving = true;
      })
      .addCase(updateOnboarding.fulfilled, (state, action) => {
        state.saving = false;
        applyPayload(state, action.payload);
      })
      .addCase(updateOnboarding.rejected, (state) => {
        state.saving = false;
      })
      .addCase(replayOnboarding.pending, (state) => {
        state.saving = true;
      })
      .addCase(replayOnboarding.fulfilled, (state, action) => {
        state.saving = false;
        applyPayload(state, action.payload);
        state.tourStepIndex = 0;
        state.activeTourOpen = true;
      })
      .addCase(replayOnboarding.rejected, (state) => {
        state.saving = false;
      });
  },
});

export const {
  setActiveTourOpen,
  setTourStepIndex,
  setChecklistDrawerOpen,
  resetOnboardingClientState,
} = onboardingSlice.actions;

export default onboardingSlice.reducer;
