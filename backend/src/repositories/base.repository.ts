import {
  ClientSession,
  Document,
  Model,
  PopulateOptions,
  QueryFilter,
  UpdateQuery,
} from 'mongoose';
import { PaginatedResult, PaginationOptions } from '../types/pagination.types.js';

export interface FindManyOptions {
  projection?: Record<string, 0 | 1>;
  sort?: Record<string, 1 | -1>;
  populate?: string | string[] | PopulateOptions | PopulateOptions[];
  session?: ClientSession;
}

export class BaseRepository<T extends Document> {
  constructor(protected readonly model: Model<T>) {}

  async findById(
    id: string,
    options?: FindManyOptions
  ): Promise<Record<string, unknown> | null> {
    let query = this.model.findById(id, options?.projection);
    if (options?.populate) {
      query = query.populate(options.populate as PopulateOptions);
    }
    if (options?.session) {
      query = query.session(options.session);
    }
    return query.lean<Record<string, unknown>>().exec();
  }

  async findOne(
    filter: QueryFilter<T>,
    options?: FindManyOptions
  ): Promise<Record<string, unknown> | null> {
    let query = this.model.findOne(filter, options?.projection);
    if (options?.populate) {
      query = query.populate(options.populate as PopulateOptions);
    }
    if (options?.session) {
      query = query.session(options.session);
    }
    return query.lean<Record<string, unknown>>().exec();
  }

  async findMany(
    filter: QueryFilter<T> = {},
    options?: FindManyOptions
  ): Promise<Record<string, unknown>[]> {
    let query = this.model.find(filter, options?.projection);
    if (options?.sort) {
      query = query.sort(options.sort);
    }
    if (options?.populate) {
      query = query.populate(options.populate as PopulateOptions);
    }
    if (options?.session) {
      query = query.session(options.session);
    }
    return query.lean<Record<string, unknown>[]>().exec();
  }

  async findPaginated(
    filter: QueryFilter<T>,
    pagination: PaginationOptions,
    options?: Omit<FindManyOptions, 'sort'>
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const { page, limit, sortBy, sortOrder } = pagination;
    const skip = (page - 1) * limit;
    const sort: Record<string, 1 | -1> = {
      [sortBy]: sortOrder === 'asc' ? 1 : -1,
    };

    let dataQuery = this.model
      .find(filter, options?.projection)
      .sort(sort)
      .skip(skip)
      .limit(limit);

    if (options?.populate) {
      dataQuery = dataQuery.populate(options.populate as PopulateOptions);
    }
    if (options?.session) {
      dataQuery = dataQuery.session(options.session);
    }

    const countQuery = this.model.countDocuments(filter);
    if (options?.session) {
      countQuery.session(options.session);
    }

    const [items, totalItems] = await Promise.all([
      dataQuery.lean<Record<string, unknown>[]>().exec(),
      countQuery.exec(),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async create(data: Partial<T>, session?: ClientSession): Promise<T> {
    const doc = new this.model(data);
    return doc.save({ session });
  }

  async updateById(
    id: string,
    update: UpdateQuery<T>,
    session?: ClientSession
  ): Promise<Record<string, unknown> | null> {
    return this.model
      .findByIdAndUpdate(id, update, {
        returnDocument: 'after',
        runValidators: true,
        session,
      })
      .lean<Record<string, unknown>>()
      .exec();
  }

  async deleteById(id: string, session?: ClientSession): Promise<boolean> {
    const deleted = await this.model.findByIdAndDelete(id, { session }).exec();
    return Boolean(deleted);
  }

  async exists(filter: QueryFilter<T>): Promise<boolean> {
    const doc = await this.model.exists(filter);
    return Boolean(doc);
  }

  async count(filter: QueryFilter<T> = {}): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }
}
