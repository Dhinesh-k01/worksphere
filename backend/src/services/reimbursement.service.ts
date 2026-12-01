import { Types } from 'mongoose';
import { PERMISSIONS } from '../config/permissions.js';
import { Employee, Project, Reimbursement } from '../models/index.js';
import { ReimbursementCategory, ReimbursementStatus } from '../models/Reimbursement.model.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { reimbursementRepository } from '../repositories/reimbursement.repository.js';
import { AuthenticatedUser } from '../types/auth.types.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/regex.js';
import { accessService } from './access.service.js';
import { RequestMeta } from './auth.service.js';
import { eventsRecorderService } from './eventsRecorder.service.js';
import { notificationService } from './notification.service.js';

const ALLOWED_TRANSITIONS: Record<ReimbursementStatus, ReimbursementStatus[]> = {
  draft: ['submitted'],
  submitted: ['under_review', 'approved', 'rejected'],
  under_review: ['approved', 'rejected'],
  approved: ['paid'],
  rejected: ['submitted'],
  paid: [],
};

export const isValidReimbursementTransition = (
  from: ReimbursementStatus,
  to: ReimbursementStatus
): boolean => ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;

export const summarizeReimbursements = (
  items: Array<{ amount: number; status: ReimbursementStatus }>
) => {
  let totalClaimed = 0;
  let pendingAmount = 0;
  let approvedUnpaidAmount = 0;
  let paidAmount = 0;

  for (const item of items) {
    const amt = item.amount || 0;
    if (item.status !== 'draft' && item.status !== 'rejected') {
      totalClaimed += amt;
    }
    if (item.status === 'submitted' || item.status === 'under_review') {
      pendingAmount += amt;
    } else if (item.status === 'approved') {
      approvedUnpaidAmount += amt;
    } else if (item.status === 'paid') {
      paidAmount += amt;
    }
  }
  return { totalClaimed, pendingAmount, approvedUnpaidAmount, paidAmount };
};

const POPULATE_REIMBURSEMENT = [
  { path: 'employeeId', select: 'firstName lastName employeeCode email reportingManagerId' },
  { path: 'projectId', select: 'name code' },
  { path: 'approverUserId', select: 'firstName lastName email' },
  { path: 'paidByUserId', select: 'firstName lastName email' },
  { path: 'approvalHistory.actorUserId', select: 'firstName lastName email' },
];

export class ReimbursementService {
  private async generateNextId(): Promise<string> {
    const latest = await reimbursementRepository.findLatestId();
    if (!latest) return 'RMB-0001';
    const match = /^RMB-(\d+)$/.exec(latest);
    const nextNum = match ? parseInt(match[1], 10) + 1 : 1;
    return `RMB-${String(nextNum).padStart(4, '0')}`;
  }

  private canViewTeam(actor: AuthenticatedUser): boolean {
    return (
      accessService.hasPermission(actor, PERMISSIONS.REIMBURSEMENT_READ_TEAM) ||
      accessService.hasPermission(actor, PERMISSIONS.REIMBURSEMENT_APPROVE) ||
      accessService.hasPermission(actor, PERMISSIONS.REIMBURSEMENT_PAY)
    );
  }

  async list(
    actor: AuthenticatedUser,
    pagination: PaginationOptions,
    filters: {
      scope?: 'mine' | 'team';
      status?: ReimbursementStatus;
      category?: ReimbursementCategory;
      projectId?: string;
      employeeId?: string;
    } = {}
  ) {
    const query: Record<string, unknown> = {};
    if (filters.scope === 'team' && this.canViewTeam(actor)) {
      if (filters.employeeId) query.employeeId = new Types.ObjectId(filters.employeeId);
    } else {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) query._id = { $in: [] };
      else query.employeeId = new Types.ObjectId(empId);
    }

    if (filters.status) query.status = filters.status;
    if (filters.category) query.category = filters.category;
    if (filters.projectId) query.projectId = new Types.ObjectId(filters.projectId);

    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      query.$or = [
        { reimbursementId: { $regex: rx, $options: 'i' } },
        { description: { $regex: rx, $options: 'i' } },
      ];
    }

    return reimbursementRepository.findPaginated(query, pagination, {
      populate: POPULATE_REIMBURSEMENT,
    });
  }

  async getSummary(actor: AuthenticatedUser, scope: 'mine' | 'team' = 'mine') {
    const match: Record<string, unknown> = {};
    if (scope !== 'team' || !this.canViewTeam(actor)) {
      const empId = await accessService.resolveEmployeeId(actor);
      if (!empId) return summarizeReimbursements([]);
      match.employeeId = new Types.ObjectId(empId);
    }
    const items = await Reimbursement.find(match).select('amount status').lean();
    return summarizeReimbursements(items);
  }

  async create(
    input: {
      category: ReimbursementCategory;
      projectId?: string | null;
      expenseDate: Date;
      amount: number;
      currency?: string;
      description: string;
      receiptUrl?: string;
      receiptS3Key?: string;
      submitImmediately?: boolean;
    },
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const empId = await accessService.resolveEmployeeId(actor);
    if (!empId) {
      throw new ApiError(400, 'Your user account is not linked to an employee profile');
    }
    if (input.projectId) {
      const projExists = await Project.exists({ _id: input.projectId });
      if (!projExists) throw new ApiError(404, 'Referenced project not found');
    }

    const reimbursementId = await this.generateNextId();
    const submitNow = input.submitImmediately ?? true;
    const status: ReimbursementStatus = submitNow ? 'submitted' : 'draft';
    const now = new Date();

    const created = await reimbursementRepository.create({
      reimbursementId,
      employeeId: new Types.ObjectId(empId) as unknown as never,
      userId: new Types.ObjectId(actor.userId) as unknown as never,
      category: input.category,
      projectId: input.projectId ? (new Types.ObjectId(input.projectId) as unknown as never) : null,
      expenseDate: input.expenseDate,
      amount: input.amount,
      currency: input.currency?.toUpperCase() ?? 'INR',
      description: input.description.trim(),
      receiptUrl: input.receiptUrl?.trim() ?? '',
      receiptS3Key: input.receiptS3Key?.trim() ?? '',
      submittedAt: submitNow ? now : null,
      status,
      paymentStatus: 'unpaid',
      approvalHistory: [
        {
          action: submitNow ? 'submitted' : 'created',
          comment: submitNow ? 'Submitted expense claim' : 'Saved as draft',
          actorUserId: new Types.ObjectId(actor.userId),
          actorAt: now,
        },
      ],
    });

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: submitNow ? 'reimbursement.submit' : 'reimbursement.draft_create',
      entityType: 'Reimbursement',
      entityId: created._id as never,
      metadata: { reimbursementId, amount: input.amount, category: input.category },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (submitNow) {
      await this.notifyManagerAndRecordEvent(
        empId,
        reimbursementId,
        String(created._id),
        input.amount,
        input.currency ?? 'INR',
        actor
      );
    }

    return reimbursementRepository.findById(String(created._id), {
      populate: POPULATE_REIMBURSEMENT,
    });
  }

  private async notifyManagerAndRecordEvent(
    empId: string,
    reimbursementId: string,
    entityId: string,
    amount: number,
    currency: string,
    actor: AuthenticatedUser
  ) {
    await eventsRecorderService.recordEvent({
      eventType: 'reimbursement_submitted',
      actorUserId: actor.userId,
      relatedEmployeeId: empId,
      entityType: 'Reimbursement',
      entityId,
      description: `Submitted reimbursement ${reimbursementId} (${currency} ${amount})`,
    });

    const emp = await Employee.findById(empId, { reportingManagerId: 1 }).lean();
    if (emp?.reportingManagerId) {
      const map = await accessService.employeeIdsToUserIds([String(emp.reportingManagerId)]);
      const mgrUserId = map.get(String(emp.reportingManagerId));
      if (mgrUserId) {
        await notificationService.notifyUser({
          recipientUserId: mgrUserId,
          title: `Reimbursement Submitted: ${reimbursementId}`,
          message: `${actor.firstName} ${actor.lastName} submitted an expense claim of ${currency} ${amount}.`,
          type: 'system',
          entityType: 'Reimbursement',
          entityId,
          actionUrl: '/reimbursements',
          actionLabel: 'Review Claim',
        });
      }
    }
  }

  async submit(id: string, actor: AuthenticatedUser, meta: RequestMeta) {
    const doc = await Reimbursement.findById(id);
    if (!doc) throw new ApiError(404, 'Reimbursement not found');
    const empId = await accessService.resolveEmployeeId(actor);
    if (!empId || String(doc.employeeId) !== empId) {
      throw new ApiError(403, 'You can only submit your own reimbursements');
    }
    if (!isValidReimbursementTransition(doc.status, 'submitted')) {
      throw new ApiError(400, `Cannot submit a reimbursement with status "${doc.status}"`);
    }

    doc.status = 'submitted';
    doc.submittedAt = new Date();
    doc.rejectionReason = '';
    doc.approvalHistory.unshift({
      action: 'submitted',
      comment: 'Submitted for approval',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await doc.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'reimbursement.submit',
      entityType: 'Reimbursement',
      entityId: id as unknown as never,
      metadata: { reimbursementId: doc.reimbursementId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await this.notifyManagerAndRecordEvent(
      empId,
      doc.reimbursementId,
      id,
      doc.amount,
      doc.currency,
      actor
    );

    return reimbursementRepository.findById(id, { populate: POPULATE_REIMBURSEMENT });
  }

  async review(
    id: string,
    status: 'under_review' | 'approved' | 'rejected',
    comment: string | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const doc = await Reimbursement.findById(id);
    if (!doc) throw new ApiError(404, 'Reimbursement not found');
    if (!isValidReimbursementTransition(doc.status, status)) {
      throw new ApiError(400, `Invalid status transition from "${doc.status}" to "${status}"`);
    }

    doc.status = status;
    if (status === 'approved') {
      doc.approverUserId = new Types.ObjectId(actor.userId);
      doc.approvedAt = new Date();
      // Never auto-mark approved expenses as paid!
      doc.paymentStatus = 'unpaid';
    } else if (status === 'rejected') {
      doc.approverUserId = new Types.ObjectId(actor.userId);
      doc.rejectionReason = comment?.trim() ?? '';
    }

    doc.approvalHistory.unshift({
      action: status,
      comment: comment?.trim() ?? '',
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await doc.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: `reimbursement.${status}`,
      entityType: 'Reimbursement',
      entityId: id as unknown as never,
      metadata: { reimbursementId: doc.reimbursementId, comment: comment ?? '' },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await notificationService.notifyUser({
      recipientUserId: String(doc.userId),
      title: `Reimbursement ${status.replace(/_/g, ' ')}: ${doc.reimbursementId}`,
      message: `Your expense claim (${doc.currency} ${doc.amount}) is now ${status.replace(/_/g, ' ')}.`,
      type: 'system',
      entityType: 'Reimbursement',
      entityId: id,
      actionUrl: '/reimbursements',
      actionLabel: 'View Claim',
    });

    return reimbursementRepository.findById(id, { populate: POPULATE_REIMBURSEMENT });
  }

  async markPaid(
    id: string,
    paymentReference: string,
    actor: AuthenticatedUser,
    meta: RequestMeta
  ) {
    const doc = await Reimbursement.findById(id);
    if (!doc) throw new ApiError(404, 'Reimbursement not found');
    if (doc.status !== 'approved') {
      throw new ApiError(400, 'Only approved reimbursements can be marked as paid');
    }

    doc.status = 'paid';
    doc.paymentStatus = 'paid';
    doc.paymentReference = paymentReference.trim();
    doc.paidAt = new Date();
    doc.paidByUserId = new Types.ObjectId(actor.userId);
    doc.approvalHistory.unshift({
      action: 'paid',
      comment: `Paid (Ref: ${paymentReference.trim()})`,
      actorUserId: new Types.ObjectId(actor.userId),
      actorAt: new Date(),
    });
    await doc.save();

    await auditLogRepository.create({
      actorUserId: actor.userId as unknown as never,
      action: 'reimbursement.paid',
      entityType: 'Reimbursement',
      entityId: id as unknown as never,
      metadata: { reimbursementId: doc.reimbursementId, paymentReference: paymentReference.trim() },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await notificationService.notifyUser({
      recipientUserId: String(doc.userId),
      title: `Reimbursement Paid: ${doc.reimbursementId}`,
      message: `Your expense claim (${doc.currency} ${doc.amount}) has been paid. Ref: ${paymentReference.trim()}`,
      type: 'system',
      entityType: 'Reimbursement',
      entityId: id,
      actionUrl: '/reimbursements',
      actionLabel: 'View Receipt',
    });

    return reimbursementRepository.findById(id, { populate: POPULATE_REIMBURSEMENT });
  }
}

export const reimbursementService = new ReimbursementService();
