import { ClientCommunicationType, ClientStatus, ClientType, IClientAddress, IClientTaxInfo } from '../models/Client.model.js';
import { AuditLog, Employee, Project } from '../models/index.js';
import { auditLogRepository } from '../repositories/auditLog.repository.js';
import { clientRepository } from '../repositories/client.repository.js';
import { employeeRepository } from '../repositories/employee.repository.js';
import { PaginationOptions } from '../types/pagination.types.js';
import { ApiError } from '../utils/ApiError.js';
import { normalizeAndValidatePhone } from '../utils/phone.js';
import { escapeRegex } from '../utils/regex.js';
import { RequestMeta } from './auth.service.js';

export interface ClientListFilters {
  status?: ClientStatus;
  clientType?: ClientType;
  industry?: string;
  accountManagerId?: string;
  isActive?: boolean;
}

export interface CreateClientInput {
  clientId?: string;
  companyName: string;
  clientType?: ClientType;
  primaryContactPerson: string;
  contactEmail: string;
  phoneCountryCode?: string;
  phoneNumber: string;
  alternateContact?: {
    name?: string;
    email?: string;
    phoneCountryCode?: string;
    phoneNumber?: string;
  };
  billingAddress?: IClientAddress;
  registeredAddress?: IClientAddress;
  taxInfo?: IClientTaxInfo;
  website?: string;
  industry?: string;
  accountManagerId?: string | null;
  status?: ClientStatus;
  notes?: string;
}

const POPULATE_CLIENT = [
  { path: 'accountManagerId', select: 'firstName lastName employeeCode email designation' },
  { path: 'communicationHistory.createdBy', select: 'firstName lastName email' },
  { path: 'documents.uploadedBy', select: 'firstName lastName email' },
];

const csvCell = (val: unknown): string => {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

export class ClientService {
  private async generateNextClientId(): Promise<string> {
    const latest = await clientRepository.findLatestClientCode();
    if (!latest) return 'CLT-0001';
    const match = /^CLT-(\d+)$/.exec(latest);
    const nextNum = match ? parseInt(match[1], 10) + 1 : 1;
    return `CLT-${String(nextNum).padStart(4, '0')}`;
  }

  private buildListFilter(pagination: PaginationOptions, filters: ClientListFilters) {
    const filter: Record<string, unknown> = {};
    if (filters.status) filter.status = filters.status;
    if (filters.clientType) filter.clientType = filters.clientType;
    if (filters.industry) filter.industry = { $regex: escapeRegex(filters.industry), $options: 'i' };
    if (filters.accountManagerId) filter.accountManagerId = filters.accountManagerId;
    if (filters.isActive !== undefined) filter.isActive = filters.isActive;

    if (pagination.search) {
      const rx = escapeRegex(pagination.search);
      filter.$or = [
        { clientId: { $regex: rx, $options: 'i' } },
        { companyName: { $regex: rx, $options: 'i' } },
        { primaryContactPerson: { $regex: rx, $options: 'i' } },
        { contactEmail: { $regex: rx, $options: 'i' } },
        { industry: { $regex: rx, $options: 'i' } },
      ];
    }
    return filter;
  }

  async listClients(pagination: PaginationOptions, filters: ClientListFilters = {}) {
    const filter = this.buildListFilter(pagination, filters);
    return clientRepository.findPaginated(filter, pagination, {
      populate: { path: 'accountManagerId', select: 'firstName lastName employeeCode email designation' },
    });
  }

  async exportClientsCsv(pagination: PaginationOptions, filters: ClientListFilters = {}): Promise<string> {
    const filter = this.buildListFilter(pagination, filters);
    const result = await clientRepository.findPaginated(
      filter,
      { ...pagination, page: 1, limit: 1000 },
      { populate: { path: 'accountManagerId', select: 'firstName lastName employeeCode' } }
    );

    const headers = [
      'Client ID',
      'Company Name',
      'Client Type',
      'Primary Contact',
      'Contact Email',
      'Phone',
      'Industry',
      'Account Manager',
      'GST Number',
      'Status',
      'Active',
      'Created At',
    ];

    const rows = result.items.map((raw) => {
      const c = raw as unknown as {
        clientId: string;
        companyName: string;
        clientType: string;
        primaryContactPerson: string;
        contactEmail: string;
        phoneE164: string;
        industry?: string;
        taxInfo?: IClientTaxInfo;
        status: string;
        isActive: boolean;
        createdAt?: Date | string;
        accountManagerId?: { firstName?: string; lastName?: string; employeeCode?: string } | null;
      };
      const mgr = c.accountManagerId;
      const mgrLabel = mgr && mgr.firstName ? `${mgr.firstName} ${mgr.lastName ?? ''} (${mgr.employeeCode ?? ''})`.trim() : '';
      return [
        csvCell(c.clientId),
        csvCell(c.companyName),
        csvCell(c.clientType),
        csvCell(c.primaryContactPerson),
        csvCell(c.contactEmail),
        csvCell(c.phoneE164),
        csvCell(c.industry ?? ''),
        csvCell(mgrLabel),
        csvCell(c.taxInfo?.gstNumber ?? ''),
        csvCell(c.status),
        csvCell(c.isActive ? 'Yes' : 'No'),
        csvCell(c.createdAt ? new Date(c.createdAt).toISOString().slice(0, 10) : ''),
      ].join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  }

  async getClientById(id: string) {
    const client = await clientRepository.findById(id, { populate: POPULATE_CLIENT });
    if (!client) {
      throw new ApiError(404, 'Client not found');
    }
    return client;
  }

  async createClient(input: CreateClientInput, actorUserId: string, meta: RequestMeta) {
    const normalizedCompany = input.companyName.trim().toLowerCase();
    const existingByName = await clientRepository.findByNormalizedCompanyName(input.companyName);
    if (existingByName) {
      throw new ApiError(409, 'A client with this company name already exists');
    }

    const clientId = input.clientId ? input.clientId.trim().toUpperCase() : await this.generateNextClientId();
    const existingByCode = await clientRepository.findByClientId(clientId);
    if (existingByCode) {
      throw new ApiError(409, `Client ID "${clientId}" is already in use`);
    }

    const primaryPhone = normalizeAndValidatePhone(input.phoneCountryCode, input.phoneNumber);

    let normalizedAltContact = input.alternateContact
      ? {
          name: input.alternateContact.name?.trim() ?? '',
          email: input.alternateContact.email?.trim().toLowerCase() ?? '',
          phoneCountryCode: input.alternateContact.phoneCountryCode?.trim() || '+91',
          phoneNumber: '',
          phoneE164: '',
        }
      : undefined;

    if (input.alternateContact?.phoneNumber?.trim()) {
      const altPhone = normalizeAndValidatePhone(
        input.alternateContact.phoneCountryCode,
        input.alternateContact.phoneNumber
      );
      normalizedAltContact = {
        name: normalizedAltContact?.name ?? '',
        email: normalizedAltContact?.email ?? '',
        phoneCountryCode: altPhone.countryCode,
        phoneNumber: altPhone.mobileNumber,
        phoneE164: altPhone.phoneE164,
      };
    }

    if (input.accountManagerId) {
      const mgr = await employeeRepository.findById(input.accountManagerId);
      if (!mgr) {
        throw new ApiError(404, 'Assigned account manager employee not found');
      }
    }

    const status: ClientStatus = input.status ?? 'active';
    const isActive = status !== 'inactive' && status !== 'archived';

    const created = await clientRepository.create({
      clientId,
      companyName: input.companyName.trim(),
      companyNameNormalized: normalizedCompany,
      clientType: input.clientType ?? 'enterprise',
      primaryContactPerson: input.primaryContactPerson.trim(),
      contactEmail: input.contactEmail.trim().toLowerCase(),
      phoneCountryCode: primaryPhone.countryCode,
      phoneNumber: primaryPhone.mobileNumber,
      phoneE164: primaryPhone.phoneE164,
      alternateContact: normalizedAltContact,
      billingAddress: input.billingAddress,
      registeredAddress: input.registeredAddress,
      taxInfo: input.taxInfo,
      website: input.website?.trim() ?? '',
      industry: input.industry?.trim() ?? '',
      accountManagerId: (input.accountManagerId ?? null) as unknown as never,
      status,
      isActive,
      notes: input.notes?.trim() ?? '',
      createdBy: actorUserId as unknown as never,
      updatedBy: actorUserId as unknown as never,
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'client.create',
      entityType: 'Client',
      entityId: created._id as never,
      metadata: { clientId: created.clientId, companyName: created.companyName, status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getClientById(String(created._id));
  }

  async updateClient(
    id: string,
    input: Partial<CreateClientInput>,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await clientRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Client not found');
    }

    const updatePayload: Record<string, unknown> = {
      updatedBy: actorUserId,
    };

    if (input.companyName !== undefined) {
      const normalized = input.companyName.trim().toLowerCase();
      const dup = await clientRepository.findOne({
        companyNameNormalized: normalized,
        _id: { $ne: id as unknown as never },
      });
      if (dup) {
        throw new ApiError(409, 'Another client with this company name already exists');
      }
      updatePayload.companyName = input.companyName.trim();
      updatePayload.companyNameNormalized = normalized;
    }

    if (input.clientId !== undefined) {
      const code = input.clientId.trim().toUpperCase();
      const dup = await clientRepository.findOne({
        clientId: code,
        _id: { $ne: id as unknown as never },
      });
      if (dup) {
        throw new ApiError(409, `Client ID "${code}" is already in use`);
      }
      updatePayload.clientId = code;
    }

    if (input.phoneNumber !== undefined || input.phoneCountryCode !== undefined) {
      const phone = normalizeAndValidatePhone(
        input.phoneCountryCode ?? String(existing.phoneCountryCode ?? '+91'),
        input.phoneNumber ?? String(existing.phoneNumber ?? '')
      );
      updatePayload.phoneCountryCode = phone.countryCode;
      updatePayload.phoneNumber = phone.mobileNumber;
      updatePayload.phoneE164 = phone.phoneE164;
    }

    if (input.alternateContact !== undefined) {
      const alt = input.alternateContact;
      let phoneData = {
        countryCode: alt.phoneCountryCode?.trim() || '+91',
        mobileNumber: '',
        phoneE164: '',
      };
      if (alt.phoneNumber?.trim()) {
        phoneData = normalizeAndValidatePhone(alt.phoneCountryCode, alt.phoneNumber);
      }
      updatePayload.alternateContact = {
        name: alt.name?.trim() ?? '',
        email: alt.email?.trim().toLowerCase() ?? '',
        phoneCountryCode: phoneData.countryCode,
        phoneNumber: phoneData.mobileNumber,
        phoneE164: phoneData.phoneE164,
      };
    }

    if (input.accountManagerId !== undefined) {
      if (input.accountManagerId) {
        const existsMgr = await Employee.exists({ _id: input.accountManagerId });
        if (!existsMgr) {
          throw new ApiError(404, 'Assigned account manager employee not found');
        }
      }
      updatePayload.accountManagerId = input.accountManagerId;
    }

    if (input.clientType !== undefined) updatePayload.clientType = input.clientType;
    if (input.primaryContactPerson !== undefined) {
      updatePayload.primaryContactPerson = input.primaryContactPerson.trim();
    }
    if (input.contactEmail !== undefined) {
      updatePayload.contactEmail = input.contactEmail.trim().toLowerCase();
    }
    if (input.billingAddress !== undefined) updatePayload.billingAddress = input.billingAddress;
    if (input.registeredAddress !== undefined) updatePayload.registeredAddress = input.registeredAddress;
    if (input.taxInfo !== undefined) updatePayload.taxInfo = input.taxInfo;
    if (input.website !== undefined) updatePayload.website = input.website.trim();
    if (input.industry !== undefined) updatePayload.industry = input.industry.trim();
    if (input.notes !== undefined) updatePayload.notes = input.notes.trim();
    if (input.status !== undefined) {
      updatePayload.status = input.status;
      updatePayload.isActive = input.status !== 'inactive' && input.status !== 'archived';
    }

    await clientRepository.updateById(id, { $set: updatePayload });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'client.update',
      entityType: 'Client',
      entityId: id as unknown as never,
      metadata: { updatedFields: Object.keys(updatePayload) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getClientById(id);
  }

  async updateClientStatus(
    id: string,
    status: ClientStatus,
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await clientRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Client not found');
    }

    const isActive = status !== 'inactive' && status !== 'archived';
    await clientRepository.updateById(id, {
      $set: { status, isActive, updatedBy: actorUserId },
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'client.status_update',
      entityType: 'Client',
      entityId: id as unknown as never,
      metadata: { previousStatus: existing.status, newStatus: status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getClientById(id);
  }

  async addCommunicationNote(
    id: string,
    input: { type: ClientCommunicationType; summary: string; details?: string },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await clientRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Client not found');
    }

    await clientRepository.updateById(id, {
      $push: {
        communicationHistory: {
          $each: [
            {
              type: input.type,
              summary: input.summary.trim(),
              details: input.details?.trim() ?? '',
              createdBy: actorUserId,
              createdAt: new Date(),
            },
          ],
          $position: 0,
        },
      },
      $set: { updatedBy: actorUserId },
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'client.note_added',
      entityType: 'Client',
      entityId: id as unknown as never,
      metadata: { type: input.type, summary: input.summary.trim() },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getClientById(id);
  }

  async addDocument(
    id: string,
    input: { name: string; url: string; mimeType?: string; sizeBytes?: number },
    actorUserId: string,
    meta: RequestMeta
  ) {
    const existing = await clientRepository.findById(id);
    if (!existing) {
      throw new ApiError(404, 'Client not found');
    }

    await clientRepository.updateById(id, {
      $push: {
        documents: {
          $each: [
            {
              name: input.name.trim(),
              url: input.url.trim(),
              mimeType: input.mimeType?.trim() || 'application/octet-stream',
              sizeBytes: input.sizeBytes,
              uploadedBy: actorUserId,
              uploadedAt: new Date(),
            },
          ],
          $position: 0,
        },
      },
      $set: { updatedBy: actorUserId },
    });

    await auditLogRepository.create({
      actorUserId: actorUserId as unknown as never,
      action: 'client.document_added',
      entityType: 'Client',
      entityId: id as unknown as never,
      metadata: { name: input.name.trim() },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return this.getClientById(id);
  }

  async getClientProjects(id: string) {
    const exists = await clientRepository.exists({ _id: id });
    if (!exists) {
      throw new ApiError(404, 'Client not found');
    }
    return Project.find({ clientId: id } as Record<string, unknown>)
      .select('name code status priority progress completedTaskCount totalTaskCount startDate endDate managerId')
      .populate('managerId', 'firstName lastName employeeCode')
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  async getClientHistory(id: string) {
    const exists = await clientRepository.exists({ _id: id });
    if (!exists) {
      throw new ApiError(404, 'Client not found');
    }
    return AuditLog.find({ entityType: 'Client', entityId: id })
      .populate('actorUserId', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();
  }
}

export const clientService = new ClientService();
