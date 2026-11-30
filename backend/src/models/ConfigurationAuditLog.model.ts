import { Document, Schema, Types, model } from 'mongoose';

export type HrConfigType =
  | 'leave_policy'
  | 'monthly_accrual'
  | 'holiday_calendar'
  | 'working_days'
  | 'attendance_policy'
  | 'leave_year';

export interface IConfigurationAuditLog extends Document {
  configType: HrConfigType;
  entityId?: Types.ObjectId;
  action: string;
  previousValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  changedByUserId: Types.ObjectId;
  effectiveDate?: Date;
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const configurationAuditLogSchema = new Schema<IConfigurationAuditLog>(
  {
    configType: {
      type: String,
      enum: [
        'leave_policy',
        'monthly_accrual',
        'holiday_calendar',
        'working_days',
        'attendance_policy',
        'leave_year',
      ],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    previousValues: { type: Schema.Types.Mixed },
    newValues: { type: Schema.Types.Mixed },
    changedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    effectiveDate: { type: Date },
    reason: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true, collection: 'configuration_audit_logs' }
);

configurationAuditLogSchema.index({ configType: 1, createdAt: -1 });
configurationAuditLogSchema.index({ changedByUserId: 1, createdAt: -1 });

export const ConfigurationAuditLog = model<IConfigurationAuditLog>(
  'ConfigurationAuditLog',
  configurationAuditLogSchema
);
