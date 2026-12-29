/**
 * @vidyafloww/api
 *
 * Typed HTTP client for the VidyaFloww backend API.
 */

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
} from './src/client';
export { ApiError } from './src/errors';
export type { ApiResponse, PaginatedResponse, ApiClientConfig, ApiErrorResponse } from './src/types';
