import { Document, Schema, Types, model } from 'mongoose';

export type OnboardingJourney =
  | 'super_admin_director'
  | 'hr'
  | 'project_manager'
  | 'team_leader'
  | 'employee'
  | 'client';

export interface IOnboardingProgress extends Document {
  userId: Types.ObjectId;
  onboardingVersion: number;
  journey: OnboardingJourney;
  welcomeScreenCompleted: boolean;
  tourStarted: boolean;
  tourCompleted: boolean;
  tourDismissed: boolean;
  completedSteps: string[];
  currentStep: number;
  checklistProgress: Record<string, boolean>;
  lastVisitedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const onboardingProgressSchema = new Schema<IOnboardingProgress>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    onboardingVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    journey: {
      type: String,
      enum: [
        'super_admin_director',
        'hr',
        'project_manager',
        'team_leader',
        'employee',
        'client',
      ],
      required: true,
    },
    welcomeScreenCompleted: {
      type: Boolean,
      default: false,
    },
    tourStarted: {
      type: Boolean,
      default: false,
    },
    tourCompleted: {
      type: Boolean,
      default: false,
    },
    tourDismissed: {
      type: Boolean,
      default: false,
    },
    completedSteps: {
      type: [String],
      default: [],
    },
    currentStep: {
      type: Number,
      default: 0,
      min: 0,
    },
    checklistProgress: {
      type: Schema.Types.Mixed,
      default: {},
    },
    lastVisitedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    collection: 'onboarding_progress',
  }
);

onboardingProgressSchema.index({ journey: 1 });

export const OnboardingProgress = model<IOnboardingProgress>(
  'OnboardingProgress',
  onboardingProgressSchema
);
