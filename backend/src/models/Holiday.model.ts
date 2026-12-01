import { Document, Schema, Types, model } from 'mongoose';

export type HolidayType =
  | 'public'
  | 'national'
  | 'festival'
  | 'company'
  | 'optional'
  | 'regional';

export interface IHoliday extends Document {
  name: string;
  date: Date;
  dateKey: string;
  year: number;
  type: HolidayType;
  description?: string;
  applicableDepartments: Types.ObjectId[];
  locations: string[];
  isPaid: boolean;
  isOptional: boolean;
  status: 'active' | 'inactive';
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const holidaySchema = new Schema<IHoliday>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    date: { type: Date, required: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    year: { type: Number, required: true },
    type: {
      type: String,
      enum: ['public', 'national', 'festival', 'company', 'optional', 'regional'],
      default: 'company',
    },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    applicableDepartments: [{ type: Schema.Types.ObjectId, ref: 'Department' }],
    locations: { type: [String], default: [] },
    isPaid: { type: Boolean, default: true },
    isOptional: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'holidays' }
);

holidaySchema.index({ dateKey: 1, name: 1 }, { unique: true });
holidaySchema.index({ year: 1, dateKey: 1 });
holidaySchema.index({ status: 1, year: 1 });

export const Holiday = model<IHoliday>('Holiday', holidaySchema);
