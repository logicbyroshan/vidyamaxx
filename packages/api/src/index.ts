export {
  apiClient,
  clearSessionTokens,
  createApiClient,
  extractApiList,
  getAuthToken,
  getTenantHeaders,
  isSupportSessionActive,
  registerAuthFailureHandler,
  refreshAccessToken,
  setAuthToken,
  setSupportSessionActive,
  setTenantHeaders,
} from './client';
export { ApiError } from './errors';
export type { ApiClientConfig, ApiErrorResponse, ApiResponse, PaginatedResponse } from './types';
