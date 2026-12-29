import {
  apiClient,
  clearSessionTokens,
  refreshAccessToken,
  setAuthToken,
  setSupportSessionActive,
} from '@vidyafloww/api';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';

interface RedeemResponse {
  access_token: string;
  grant_id: string;
  access_ends_at: string;
  target: {
    id: string;
    full_name: string;
    erp_id: string;
  };
}

export async function startSupportSession(payload: RedeemResponse): Promise<void> {
  clearSessionTokens();
  setAuthToken(payload.access_token);
  setSupportSessionActive(true);

  const meRes = await apiClient.get(API_ENDPOINTS.AUTH.ME);
  const me = meRes.data;
  const activeMem = me.active_membership ?? me.memberships?.[0] ?? null;

  useGlobalStore.getState().setSupportSession({
    grantId: payload.grant_id,
    targetName: payload.target.full_name,
    targetErpId: payload.target.erp_id,
    endsAt: payload.access_ends_at,
  });
  useGlobalStore.getState().setAuthSession({
    user: me.user,
    activeMembership: activeMem,
    memberships: me.memberships ?? [],
    responsibilities: me.responsibilities ?? [],
    teacherModules: Array.isArray(me.teacher_modules) ? me.teacher_modules : null,
    classScope: me.class_scope ?? null,
  });
}

export async function endSupportSession(callBackend = true): Promise<'restored' | 'logged_out'> {
  if (callBackend) {
    try {
      await apiClient.post('/support/access/end/');
    } catch {
      // Session may already be expired or revoked — still restore staff session cleanly.
    }
  }

  useGlobalStore.getState().setSupportSession(null);
  clearSessionTokens();

  const refreshed = await refreshAccessToken(apiClient);
  if (!refreshed) {
    useGlobalStore.getState().clearAuthSession();
    return 'logged_out';
  }

  const meRes = await apiClient.get(API_ENDPOINTS.AUTH.ME);
  const me = meRes.data;
  const activeMem = me.active_membership ?? me.memberships?.[0] ?? null;
  useGlobalStore.getState().setAuthSession({
    user: me.user,
    activeMembership: activeMem,
    memberships: me.memberships ?? [],
    responsibilities: me.responsibilities ?? [],
    teacherModules: Array.isArray(me.teacher_modules) ? me.teacher_modules : null,
    classScope: me.class_scope ?? null,
  });
  return 'restored';
}
