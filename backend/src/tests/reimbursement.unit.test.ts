import request from 'supertest';
import app from '../app.js';
import {
  isValidReimbursementTransition,
  summarizeReimbursements,
} from '../services/reimbursement.service.js';
import {
  createReimbursementSchema,
  payReimbursementSchema,
  reviewReimbursementSchema,
} from '../validators/reimbursement.validator.js';

describe('Reimbursement unit tests', () => {

  it('validates reimbursement status transitions', () => {
    expect(isValidReimbursementTransition('draft', 'submitted')).toBe(true);
    expect(isValidReimbursementTransition('submitted', 'under_review')).toBe(true);
    expect(isValidReimbursementTransition('submitted', 'approved')).toBe(true);
    expect(isValidReimbursementTransition('submitted', 'rejected')).toBe(true);
    expect(isValidReimbursementTransition('under_review', 'approved')).toBe(true);
    expect(isValidReimbursementTransition('rejected', 'submitted')).toBe(true);
    expect(isValidReimbursementTransition('approved', 'paid')).toBe(true);

    // Disallowed transitions
    expect(isValidReimbursementTransition('draft', 'approved')).toBe(false);
    expect(isValidReimbursementTransition('draft', 'paid')).toBe(false);
    expect(isValidReimbursementTransition('submitted', 'paid')).toBe(false);
    expect(isValidReimbursementTransition('paid', 'approved')).toBe(false);
  });

  it('summarizes reimbursements accurately by status', () => {
    const result = summarizeReimbursements([
      { amount: 1000, status: 'draft' },
      { amount: 2500, status: 'submitted' },
      { amount: 1500, status: 'under_review' },
      { amount: 3000, status: 'approved' },
      { amount: 4000, status: 'paid' },
      { amount: 900, status: 'rejected' },
    ]);

    expect(result.totalClaimed).toBe(11000);
    expect(result.pendingAmount).toBe(4000);
    expect(result.approvedUnpaidAmount).toBe(3000);
    expect(result.paidAmount).toBe(4000);
  });

  it('validates reimbursement Zod schemas', () => {
    const validCreate = createReimbursementSchema.safeParse({
      category: 'travel',
      expenseDate: '2026-11-20',
      amount: 1450.5,
      description: 'Flight ticket to client site',
      submitImmediately: true,
    });
    expect(validCreate.success).toBe(true);

    const invalidAmount = createReimbursementSchema.safeParse({
      category: 'travel',
      expenseDate: '2026-11-20',
      amount: -10,
      description: 'Invalid negative amount',
    });
    expect(invalidAmount.success).toBe(false);

    const rejectWithoutComment = reviewReimbursementSchema.safeParse({
      status: 'rejected',
      comment: '',
    });
    expect(rejectWithoutComment.success).toBe(false);

    const validApprove = reviewReimbursementSchema.safeParse({
      status: 'approved',
    });
    expect(validApprove.success).toBe(true);

    const invalidPay = payReimbursementSchema.safeParse({
      paymentReference: '',
    });
    expect(invalidPay.success).toBe(false);

    const validPay = payReimbursementSchema.safeParse({
      paymentReference: 'NEFT-20261201-001',
    });
    expect(validPay.success).toBe(true);
  });

  it('requires authentication on reimbursement endpoints', async () => {
    const listRes = await request(app).get('/api/v1/reimbursements');
    expect(listRes.status).toBe(401);

    const summaryRes = await request(app).get('/api/v1/reimbursements/summary');
    expect(summaryRes.status).toBe(401);

    const createRes = await request(app).post('/api/v1/reimbursements').send({
      category: 'food',
      expenseDate: '2026-11-20',
      amount: 500,
      description: 'Team lunch',
    });
    expect(createRes.status).toBe(401);
  });
});
