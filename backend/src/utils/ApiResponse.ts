import { PaginatedResult, PaginationMeta } from '../types/pagination.types.js';

export interface ApiResponsePayload<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
  timestamp: string;
}

export class ApiResponse {
  static success<T>(data: T, message = 'Success'): ApiResponsePayload<T> {
    return {
      success: true,
      message,
      data,
      timestamp: new Date().toISOString(),
    };
  }

  static paginated<T>(
    result: PaginatedResult<T>,
    message = 'Success'
  ): ApiResponsePayload<T[]> {
    return {
      success: true,
      message,
      data: result.items,
      meta: result.meta,
      timestamp: new Date().toISOString(),
    };
  }
}
