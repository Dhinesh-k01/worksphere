import { apiClient } from './api';
import { ApiEnvelope } from './healthService';
import { PaginationMeta } from './roleService';

export type ReimbursementCategory =
  | 'travel'
  | 'food'
  | 'accommodation'
  | 'transport'
  | 'internet'
  | 'office_supplies'
  | 'other';

export type ReimbursementStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'paid';

export type ReimbursementPaymentStatus = 'unpaid' | 'processing' | 'paid';

export interface ReimbursementHistoryEntry {
  _id?: string;
  action: string;
  comment?: string;
  actorUserId?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  actorAt: string;
}

export interface ReimbursementItem {
  _id: string;
  reimbursementId: string;
  employeeId?: {
    _id: string;
    employeeCode?: string;
    firstName: string;
    lastName: string;
    email?: string;
  };
  userId?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  category: ReimbursementCategory;
  projectId?: {
    _id: string;
    projectCode?: string;
    name: string;
  } | null;
  expenseDate: string;
  amount: number;
  currency: string;
  description: string;
  receiptUrl?: string;
  receiptS3Key?: string;
  submittedAt?: string | null;
  status: ReimbursementStatus;
  approverUserId?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  approvedAt?: string | null;
  rejectionReason?: string;
  paymentStatus: ReimbursementPaymentStatus;
  paymentReference?: string;
  paidAt?: string | null;
  paidByUserId?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  approvalHistory: ReimbursementHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ReimbursementSummary {
  totalClaimed: number;
  pendingAmount: number;
  approvedUnpaidAmount: number;
  paidAmount: number;
}

export interface CreateReimbursementPayload {
  category: ReimbursementCategory;
  projectId?: string | null;
  expenseDate: string;
  amount: number;
  currency?: string;
  description: string;
  receiptUrl?: string;
  receiptS3Key?: string;
  submitImmediately?: boolean;
}

export const reimbursementService = {
  async list(params: {
    page?: number;
    limit?: number;
    scope?: 'mine' | 'team';
    status?: ReimbursementStatus | '';
    category?: ReimbursementCategory | '';
    search?: string;
  }): Promise<{ items: ReimbursementItem[]; meta: PaginationMeta }> {
    const cleanParams = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== '' && v !== undefined)
    );
    const res = await apiClient.get<ApiEnvelope<ReimbursementItem[]> & { meta: PaginationMeta }>(
      '/reimbursements',
      {
        params: cleanParams,
      }
    );
    return { items: res.data.data, meta: res.data.meta };
  },

  async summary(scope: 'mine' | 'team' = 'mine'): Promise<ReimbursementSummary> {
    const res = await apiClient.get<ApiEnvelope<ReimbursementSummary>>('/reimbursements/summary', {
      params: { scope },
    });
    return res.data.data;
  },

  async create(payload: CreateReimbursementPayload): Promise<ReimbursementItem> {
    const res = await apiClient.post<ApiEnvelope<ReimbursementItem>>('/reimbursements', payload);
    return res.data.data;
  },

  async submit(id: string): Promise<ReimbursementItem> {
    const res = await apiClient.post<ApiEnvelope<ReimbursementItem>>(
      `/reimbursements/${id}/submit`
    );
    return res.data.data;
  },

  async review(
    id: string,
    payload: { status: 'under_review' | 'approved' | 'rejected'; comment?: string }
  ): Promise<ReimbursementItem> {
    const res = await apiClient.patch<ApiEnvelope<ReimbursementItem>>(
      `/reimbursements/${id}/review`,
      payload
    );
    return res.data.data;
  },

  async markPaid(id: string, paymentReference: string): Promise<ReimbursementItem> {
    const res = await apiClient.post<ApiEnvelope<ReimbursementItem>>(`/reimbursements/${id}/pay`, {
      paymentReference,
    });
    return res.data.data;
  },

  async presignReceiptUpload(payload: {
    fileName: string;
    mimeType: string;
    folder?: string;
  }): Promise<{ uploadUrl: string; s3Key: string; fileUrl: string }> {
    const res = await apiClient.post<
      ApiEnvelope<{ uploadUrl: string; s3Key: string; fileUrl: string }>
    >('/storage/presign-upload', payload);
    return res.data.data;
  },
};
