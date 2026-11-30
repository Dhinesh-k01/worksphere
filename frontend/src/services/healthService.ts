import { apiClient } from './api';

export interface HealthData {
  service: string;
  status: 'UP' | 'DEGRADED' | 'DOWN';
  environment: string;
  uptimeSeconds: number;
  version: string;
  database?: {
    status: 'connected' | 'connecting' | 'disconnected' | 'disconnecting';
  };
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
}

export const fetchHealthStatus = async (): Promise<ApiEnvelope<HealthData>> => {
  const response = await apiClient.get<ApiEnvelope<HealthData>>('/health');
  return response.data;
};
