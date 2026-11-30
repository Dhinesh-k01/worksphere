import { Document, Schema, Types, model } from 'mongoose';

export type AttendanceStatus = 'present' | 'late' | 'half_day' | 'absent';

export interface IAttendance extends Document {
  employeeId: Types.ObjectId;
  dateKey: string;
  checkInAt: Date;
  checkOutAt?: Date;
  workingMinutes: number;
  status: AttendanceStatus;
  isLate: boolean;
  lateMinutes: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<IAttendance>(
  {
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    checkInAt: {
      type: Date,
      required: true,
    },
    checkOutAt: {
      type: Date,
    },
    workingMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ['present', 'late', 'half_day', 'absent'],
      default: 'present',
    },
    isLate: {
      type: Boolean,
      default: false,
    },
    lateMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: 'attendance',
  }
);

attendanceSchema.index({ employeeId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ dateKey: 1, status: 1 });
attendanceSchema.index({ employeeId: 1, checkInAt: -1 });

export const Attendance = model<IAttendance>('Attendance', attendanceSchema);
