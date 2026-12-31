import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
import { ROLES } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCardContent,
  VFCheckbox,
  VFDrawer,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
} from '@vidyafloww/ui';
import {
  Activity,
  Bell,
  Bot,
  Camera,
  CheckCircle2,
  Cloud,
  CreditCard,
  FileSpreadsheet,
  Fingerprint,
  FlaskConical,
  Globe,
  Image,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  PlaySquare,
  Printer,
  QrCode,
  Radio,
  ScanLine,
  Send,
  Settings2,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Video,
  Wallet,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { PaymentSandboxPanel } from './integrations/PaymentSandboxPanel';
import { RazorpayTestCheckoutPanel } from './integrations/RazorpayTestCheckoutPanel';
import type { ChannelStatusPayload } from './communication/types';

type IntegrationCategory =
  | 'all'
  | 'ai'
  | 'payments'
  | 'gps'
  | 'social'
  | 'hardware'
  | 'alerts'
  | 'cloud';

type IntegrationStatusKind = 'connected' | 'configured' | 'ready';

interface IntegrationCatalogItem {
  id: string;
  name: string;
  nameHi: string;
  category: Exclude<IntegrationCategory, 'all'>;
  icon: LucideIcon;
  toneClass: string;
  identifierLabel: string;
  identifierPlaceholder: string;
  endpointLabel?: string;
  endpointPlaceholder?: string;
  channelKey?: 'sms' | 'email' | 'whatsapp';
}

interface CatalogConfigEntry {
  integration_id: string;
  is_configured: boolean;
  key_hint: string;
  secret_hint?: string;
  enabled: boolean;
  provider_mode: 'sandbox' | 'live';
  endpoint_url: string;
  identifier: string;
  last_tested_at?: string | null;
  last_test_status?: string;
  last_test_message?: string;
}

interface TestConnectionResult {
  integration_id: string;
  ok: boolean;
  status: 'connected' | 'failed';
  latency_ms: number;
  message: string;
  checked_at: string;
}

const CATALOG_CATEGORIES: Array<{
  id: IntegrationCategory;
  labelEn: string;
  labelHi: string;
  icon: LucideIcon;
}> = [
  { id: 'all', labelEn: 'All', labelHi: 'सभी', icon: Sparkles },
  { id: 'ai', labelEn: 'AI & Video', labelHi: 'AI व वीडियो', icon: Bot },
  { id: 'payments', labelEn: 'Payments', labelHi: 'भुगतान', icon: CreditCard },
  { id: 'gps', labelEn: 'GPS Fleet', labelHi: 'GPS ट्रैकिंग', icon: MapPin },
  { id: 'social', labelEn: 'Messaging', labelHi: 'चैट व सोशल', icon: Share2 },
  { id: 'hardware', labelEn: 'Biometric', labelHi: 'बायोमेट्रिक', icon: Fingerprint },
  { id: 'alerts', labelEn: 'SMS & Email', labelHi: 'SMS व ईमेल', icon: Bell },
  { id: 'cloud', labelEn: 'Tally & Cloud', labelHi: 'Tally व क्लाउड', icon: Cloud },
];

const INTEGRATIONS_CATALOG: IntegrationCatalogItem[] = [
  {
    id: 'chatgpt',
    name: 'OpenAI',
    nameHi: 'OpenAI',
    category: 'ai',
    icon: Bot,
    toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    identifierLabel: 'Organization ID',
    identifierPlaceholder: 'org-...',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    nameHi: 'Google Gemini',
    category: 'ai',
    icon: Sparkles,
    toneClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    identifierLabel: 'Model / Project ID',
    identifierPlaceholder: 'gemini-2.5-flash',
    endpointLabel: 'API Endpoint',
    endpointPlaceholder: 'https://generativelanguage.googleapis.com',
  },
  {
    id: 'google-meet',
    name: 'Google Meet',
    nameHi: 'Google Meet',
    category: 'ai',
    icon: Video,
    toneClass: 'bg-blue-50 text-blue-700 border-blue-200',
    identifierLabel: 'Workspace Domain',
    identifierPlaceholder: 'school.edu.in',
    endpointLabel: 'Calendar Webhook URL',
    endpointPlaceholder: 'https://meet.google.com',
  },
  {
    id: 'ai-helpdesk',
    name: 'AI Enquiry Bot',
    nameHi: 'AI पूछताछ बॉट',
    category: 'ai',
    icon: MessageSquare,
    toneClass: 'bg-violet-50 text-violet-700 border-violet-200',
    identifierLabel: 'Bot Handle',
    identifierPlaceholder: 'admissions-bot',
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    nameHi: 'Razorpay',
    category: 'payments',
    icon: CreditCard,
    toneClass: 'bg-sky-50 text-sky-700 border-sky-200',
    identifierLabel: 'Merchant Key ID',
    identifierPlaceholder: 'rzp_test_...',
    endpointLabel: 'Webhook URL',
    endpointPlaceholder: 'https://erp.school.in/webhooks/razorpay',
  },
  {
    id: 'upi-qr',
    name: 'UPI QR',
    nameHi: 'UPI QR',
    category: 'payments',
    icon: QrCode,
    toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    identifierLabel: 'Merchant VPA',
    identifierPlaceholder: 'schoolfees@icici',
  },
  {
    id: 'pos-machine',
    name: 'Card POS',
    nameHi: 'कार्ड POS',
    category: 'payments',
    icon: Smartphone,
    toneClass: 'bg-amber-50 text-amber-700 border-amber-200',
    identifierLabel: 'Terminal ID (TID)',
    identifierPlaceholder: 'PL-TID-4021',
  },
  {
    id: 'cashfree-payu',
    name: 'Cashfree / PayU',
    nameHi: 'Cashfree / PayU',
    category: 'payments',
    icon: Wallet,
    toneClass: 'bg-orange-50 text-orange-700 border-orange-200',
    identifierLabel: 'App / Merchant ID',
    identifierPlaceholder: 'CF_APP_1029',
  },
  {
    id: 'campus-wallet',
    name: 'Campus Wallet',
    nameHi: 'कैंपस वॉलेट',
    category: 'payments',
    icon: ScanLine,
    toneClass: 'bg-rose-50 text-rose-700 border-rose-200',
    identifierLabel: 'Counter Prefix',
    identifierPlaceholder: 'CANTEEN-01',
  },
  {
    id: 'gps-ais140',
    name: 'GPS Fleet',
    nameHi: 'GPS फ्लीट',
    category: 'gps',
    icon: Navigation,
    toneClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    identifierLabel: 'Fleet Account ID',
    identifierPlaceholder: 'AIS140-MP04',
    endpointLabel: 'Telemetry Feed URL',
    endpointPlaceholder: 'https://gps.fleetprovider.in/feed',
  },
  {
    id: 'parent-live-map',
    name: 'Parent Bus Map',
    nameHi: 'बस लाइव मैप',
    category: 'gps',
    icon: MapPin,
    toneClass: 'bg-teal-50 text-teal-700 border-teal-200',
    identifierLabel: 'Map Provider Key ID',
    identifierPlaceholder: 'maps-prod-01',
  },
  {
    id: 'geofence-alerts',
    name: 'Geo-Fence',
    nameHi: 'जियो-फेंस',
    category: 'gps',
    icon: Radio,
    toneClass: 'bg-blue-50 text-blue-700 border-blue-200',
    identifierLabel: 'Stop Radius (meters)',
    identifierPlaceholder: '250',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp',
    nameHi: 'WhatsApp',
    category: 'social',
    icon: MessageSquare,
    toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    identifierLabel: 'Phone Number ID',
    identifierPlaceholder: '104829103847',
    endpointLabel: 'Meta Graph Endpoint',
    endpointPlaceholder: 'https://graph.facebook.com/v20.0',
    channelKey: 'whatsapp',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    nameHi: 'Instagram',
    category: 'social',
    icon: Image,
    toneClass: 'bg-pink-50 text-pink-700 border-pink-200',
    identifierLabel: 'Page Handle',
    identifierPlaceholder: '@adarshflowschool',
  },
  {
    id: 'facebook',
    name: 'Facebook Leads',
    nameHi: 'Facebook लीड्स',
    category: 'social',
    icon: Globe,
    toneClass: 'bg-blue-50 text-blue-700 border-blue-200',
    identifierLabel: 'Page ID',
    identifierPlaceholder: 'fb-page-99201',
  },
  {
    id: 'youtube-live',
    name: 'YouTube Live',
    nameHi: 'YouTube लाइव',
    category: 'social',
    icon: PlaySquare,
    toneClass: 'bg-rose-50 text-rose-700 border-rose-200',
    identifierLabel: 'Channel ID',
    identifierPlaceholder: 'UC_school_channel',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    nameHi: 'Telegram',
    category: 'social',
    icon: Send,
    toneClass: 'bg-sky-50 text-sky-700 border-sky-200',
    identifierLabel: 'Channel Username',
    identifierPlaceholder: '@school_notices',
  },
  {
    id: 'biometric-turnstile',
    name: 'Biometric',
    nameHi: 'बायोमेट्रिक',
    category: 'hardware',
    icon: Fingerprint,
    toneClass: 'bg-amber-50 text-amber-700 border-amber-200',
    identifierLabel: 'Device Serial (eSSL/ZK)',
    identifierPlaceholder: 'ESSL-X990-01',
    endpointLabel: 'Push Listener URL',
    endpointPlaceholder: 'http://192.168.1.50:8080/iclock',
  },
  {
    id: 'face-terminal',
    name: 'Face Terminal',
    nameHi: 'फेस टर्मिनल',
    category: 'hardware',
    icon: Camera,
    toneClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    identifierLabel: 'Gate Terminal ID',
    identifierPlaceholder: 'GATE-FACE-01',
  },
  {
    id: 'rfid-gate',
    name: 'RFID Gate',
    nameHi: 'RFID गेट',
    category: 'hardware',
    icon: ShieldCheck,
    toneClass: 'bg-teal-50 text-teal-700 border-teal-200',
    identifierLabel: 'Reader IP / ID',
    identifierPlaceholder: 'RFID-MAIN-01',
  },
  {
    id: 'barcode-thermal',
    name: 'Thermal Printer',
    nameHi: 'थर्मल प्रिंटर',
    category: 'hardware',
    icon: Printer,
    toneClass: 'bg-slate-100 text-slate-700 border-slate-300',
    identifierLabel: 'Printer Queue Name',
    identifierPlaceholder: 'EPSON-TM-80MM',
  },
  {
    id: 'sms-dlt',
    name: 'SMS Gateway',
    nameHi: 'SMS गेटवे',
    category: 'alerts',
    icon: Phone,
    toneClass: 'bg-orange-50 text-orange-700 border-orange-200',
    identifierLabel: 'DLT Sender ID',
    identifierPlaceholder: 'ADFLOW',
    endpointLabel: 'Gateway Endpoint',
    endpointPlaceholder: 'https://api.msg91.com/api/v5',
    channelKey: 'sms',
  },
  {
    id: 'email-smtp',
    name: 'Email SMTP',
    nameHi: 'ईमेल SMTP',
    category: 'alerts',
    icon: Mail,
    toneClass: 'bg-blue-50 text-blue-700 border-blue-200',
    identifierLabel: 'Sender Email',
    identifierPlaceholder: 'noreply@school.edu.in',
    endpointLabel: 'SMTP Host',
    endpointPlaceholder: 'https://smtp.school.edu.in',
    channelKey: 'email',
  },
  {
    id: 'mobile-push',
    name: 'Mobile Push',
    nameHi: 'मोबाइल पुश',
    category: 'alerts',
    icon: Bell,
    toneClass: 'bg-violet-50 text-violet-700 border-violet-200',
    identifierLabel: 'FCM Project ID',
    identifierPlaceholder: 'adarshflow-push',
  },
  {
    id: 'tally-sync',
    name: 'Tally Sync',
    nameHi: 'Tally सिंक',
    category: 'cloud',
    icon: FileSpreadsheet,
    toneClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    identifierLabel: 'Company Ledger Name',
    identifierPlaceholder: 'Adarsh Vidya Mandir FY26',
    endpointLabel: 'Tally XML Server',
    endpointPlaceholder: 'http://localhost:9000',
  },
  {
    id: 'cloud-backup',
    name: 'Cloud Backup',
    nameHi: 'क्लाउड बैकअप',
    category: 'cloud',
    icon: Cloud,
    toneClass: 'bg-sky-50 text-sky-700 border-sky-200',
    identifierLabel: 'Bucket / Drive Folder',
    identifierPlaceholder: 's3://school-backups',
  },
  {
    id: 'digilocker',
    name: 'DigiLocker',
    nameHi: 'DigiLocker',
    category: 'cloud',
    icon: ShieldCheck,
    toneClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    identifierLabel: 'NAD / Issuer ID',
    identifierPlaceholder: 'IN.EDU.SCHOOL01',
  },
];

export default function Integrations() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);

  const currentUser = useGlobalStore((s) => s.currentUser);
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const effectiveRoles = getEffectiveUserRoles(membership, memberships, currentUser?.user_type);
  const isPlatformAdmin = effectiveRoles.some(
    (r) => r === ROLES.PLATFORM_ADMIN || r === ROLES.PLATFORM_EXECUTIVE,
  );
  const canManageIntegrations = effectiveRoles.some(
    (r) =>
      r === ROLES.SCHOOL_ADMIN ||
      r === ROLES.PRINCIPAL ||
      r === ROLES.PLATFORM_ADMIN ||
      r === ROLES.PLATFORM_EXECUTIVE,
  );
  const schoolId = membership?.school_id || currentUser?.active_school_id || '';
  const queryClient = useQueryClient();

  const [category, setCategory] = React.useState<IntegrationCategory>('all');
  const [search, setSearch] = React.useState('');
  const [showDiagnostics, setShowDiagnostics] = React.useState(false);

  // Active drawer item
  const [activeItem, setActiveItem] = React.useState<IntegrationCatalogItem | null>(null);
  const [enabledInput, setEnabledInput] = React.useState(false);
  const [apiKeyInput, setApiKeyInput] = React.useState('');
  const [apiSecretInput, setApiSecretInput] = React.useState('');
  const [providerMode, setProviderMode] = React.useState<'sandbox' | 'live'>('sandbox');
  const [identifierInput, setIdentifierInput] = React.useState('');
  const [endpointInput, setEndpointInput] = React.useState('');
  const [openaiModel, setOpenaiModel] = React.useState('gpt-4o-mini');
  const [openaiTokenCap, setOpenaiTokenCap] = React.useState('100000');
  const [lastTestResult, setLastTestResult] = React.useState<TestConnectionResult | null>(null);

  const catalogConfigQuery = useQuery({
    queryKey: ['school-integrations-catalog', schoolId],
    enabled: Boolean(schoolId) && canManageIntegrations,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get('/api/v1/schools/integrations/catalog/', { signal });
      return (res.data?.items ?? res.data?.data ?? {}) as Record<string, CatalogConfigEntry>;
    },
  });

  const openaiConfigQuery = useQuery({
    queryKey: ['school-openai-config', schoolId],
    enabled: Boolean(schoolId) && canManageIntegrations,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get('/api/v1/schools/integrations/openai/', { signal });
      return (res.data?.config ?? res.data?.data) as {
        is_configured: boolean;
        key_hint: string;
        model_name: string;
        enabled: boolean;
        monthly_token_cap: number;
      };
    },
  });

  const channelStatusQuery = useQuery({
    queryKey: ['integrations-channel-status', schoolId],
    enabled: Boolean(schoolId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<ChannelStatusPayload>('/api/v1/notifications/channel-status/', { signal })).data,
  });

  const openConfigureDrawer = (item: IntegrationCatalogItem) => {
    setActiveItem(item);
    setApiKeyInput('');
    setApiSecretInput('');
    setLastTestResult(null);
    if (item.id === 'chatgpt') {
      const cfg = openaiConfigQuery.data;
      setEnabledInput(Boolean(cfg?.enabled));
      setOpenaiModel(cfg?.model_name || 'gpt-4o-mini');
      setOpenaiTokenCap(String(cfg?.monthly_token_cap ?? 100000));
      setProviderMode('live');
      setIdentifierInput('');
      setEndpointInput('');
      return;
    }
    const cfg = catalogConfigQuery.data?.[item.id];
    setEnabledInput(Boolean(cfg?.enabled));
    setProviderMode(cfg?.provider_mode === 'live' ? 'live' : 'sandbox');
    setIdentifierInput(cfg?.identifier || '');
    setEndpointInput(cfg?.endpoint_url || '');
  };

  const saveConfigMutation = useMutation({
    mutationFn: async (clearKey: boolean) => {
      if (!activeItem) throw new Error('No integration selected');
      if (activeItem.id === 'chatgpt') {
        const payload: Record<string, unknown> = clearKey
          ? { clear_key: true }
          : {
              model_name: openaiModel,
              enabled: enabledInput,
              monthly_token_cap: Math.max(0, Number(openaiTokenCap) || 0),
            };
        if (!clearKey && apiKeyInput.trim()) {
          payload.api_key = apiKeyInput.trim();
        }
        return (await apiClient.put('/api/v1/schools/integrations/openai/', payload)).data;
      }

      const payload: Record<string, unknown> = clearKey
        ? { integration_id: activeItem.id, clear_key: true }
        : {
            integration_id: activeItem.id,
            enabled: enabledInput,
            provider_mode: providerMode,
            identifier: identifierInput.trim(),
            endpoint_url: endpointInput.trim(),
          };
      if (!clearKey && apiKeyInput.trim()) {
        payload.api_key = apiKeyInput.trim();
      }
      if (!clearKey && apiSecretInput.trim()) {
        payload.api_secret = apiSecretInput.trim();
      }
      return (await apiClient.put('/api/v1/schools/integrations/catalog/', payload)).data;
    },
    onSuccess: (_data, clearKey) => {
      setApiKeyInput('');
      setApiSecretInput('');
      if (activeItem?.id === 'chatgpt') {
        queryClient.invalidateQueries({ queryKey: ['school-openai-config', schoolId] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['school-integrations-catalog', schoolId] });
      }
      showToast({ type: 'success', title: clearKey
          ? tr('Credentials cleared.', 'क्रेडेंशियल हटाए गए।')
          : tr('Integration saved.', 'एकीकरण सहेजा गया।') });
    },
    onError: (err) => {
      showToast({ type: 'error', title: err instanceof ApiError ? err.message : tr('Failed to save integration.', 'एकीकरण सहेजा नहीं जा सका।') });
    },
  });

  const testConnectionMutation = useMutation({
    mutationFn: async (target: {
      integration_id: string;
      endpoint_url?: string;
      identifier?: string;
      api_key?: string;
    }) => {
      const res = await apiClient.post('/api/v1/schools/integrations/catalog/test/', target);
      return (res.data?.result ?? res.data?.data) as TestConnectionResult;
    },
    onSuccess: (result) => {
      setLastTestResult(result);
      queryClient.invalidateQueries({ queryKey: ['school-integrations-catalog', schoolId] });
      if (result.ok) {
        showToast({ type: 'success', title: result.message });
      } else {
        showToast({ type: 'error', title: result.message });
      }
    },
    onError: (err) => {
      showToast({ type: 'error', title: err instanceof ApiError ? err.message : tr('Connection test failed.', 'कनेक्शन जांच विफल रही।') });
    },
  });

  const resolveStatus = (item: IntegrationCatalogItem): IntegrationStatusKind => {
    if (item.id === 'chatgpt') {
      const cfg = openaiConfigQuery.data;
      if (cfg?.is_configured && cfg?.enabled) return 'connected';
      if (cfg?.is_configured) return 'configured';
      return 'ready';
    }
    const catCfg = catalogConfigQuery.data?.[item.id];
    if (catCfg?.enabled && catCfg?.is_configured) return 'connected';
    if (catCfg?.is_configured) return 'configured';
    if (item.channelKey && channelStatusQuery.data?.channels?.[item.channelKey]?.ready) {
      return 'connected';
    }
    return 'ready';
  };

  const statusMeta: Record<
    IntegrationStatusKind,
    { label: string; variant: 'success' | 'default' | 'outline' }
  > = {
    connected: { label: tr('Connected', 'कनेक्टेड'), variant: 'success' },
    configured: { label: tr('Configured', 'कॉन्फ़िगर'), variant: 'default' },
    ready: { label: tr('Ready', 'तैयार'), variant: 'outline' },
  };

  const filteredItems = INTEGRATIONS_CATALOG.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return item.name.toLowerCase().includes(q) || item.nameHi.toLowerCase().includes(q);
  });

  const activeCatalogCfg = activeItem && activeItem.id !== 'chatgpt'
    ? catalogConfigQuery.data?.[activeItem.id]
    : undefined;
  const activeIsConfigured =
    activeItem?.id === 'chatgpt'
      ? Boolean(openaiConfigQuery.data?.is_configured)
      : Boolean(activeCatalogCfg?.is_configured);
  const activeKeyHint =
    activeItem?.id === 'chatgpt'
      ? openaiConfigQuery.data?.key_hint || ''
      : activeCatalogCfg?.key_hint || '';

  return (
    <VFPageContainer className="overflow-hidden gap-2 space-y-0">
      <VFPageToolbar className="shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={tr('Search integrations…', 'एकीकरण खोजें…')}
            className="w-60 sm:w-72"
          />
          <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
            {filteredItems.length} {tr('apps', 'ऐप्स')}
          </VFBadge>
        </div>
        {isPlatformAdmin && (
          <VFButton
            size="sm"
            variant={showDiagnostics ? 'primary' : 'outline'}
            leftIcon={<FlaskConical className="h-3.5 w-3.5" />}
            onClick={() => setShowDiagnostics((v) => !v)}
          >
            {showDiagnostics ? tr('Catalog', 'कैटलॉग') : tr('Diagnostics', 'डायग्नोस्टिक्स')}
          </VFButton>
        )}
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-3">
        {isPlatformAdmin && showDiagnostics ? (
          <div className="space-y-3">
            <PaymentSandboxPanel
              schoolId={schoolId}
              membershipId={membership?.id}
              branchId={branch}
              currency="INR"
            />
            <RazorpayTestCheckoutPanel
              schoolId={schoolId}
              membershipId={membership?.id}
              branchId={branch}
              schoolName={membership?.school_name || 'AdarshFlow'}
              currency="INR"
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 flex-wrap">
              {CATALOG_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = category === cat.id;
                return (
                  <VFButton
                    key={cat.id}
                    size="sm"
                    className="h-8"
                    variant={active ? 'primary' : 'outline'}
                    leftIcon={<Icon className="h-3.5 w-3.5" />}
                    onClick={() => setCategory(cat.id)}
                  >
                    {hi ? cat.labelHi : cat.labelEn}
                  </VFButton>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
              {filteredItems.map((item) => {
                const Icon = item.icon;
                const status = resolveStatus(item);
                const meta = statusMeta[status];
                return (
                  <VFCard
                    key={item.id}
                    className="hover:border-primary/40 transition-colors"
                    bodyClassName="p-3 flex flex-col items-center text-center gap-2.5"
                  >
                    <div className="w-full flex items-center justify-end">
                      <VFBadge variant={meta.variant} className="text-[10px] px-1.5 py-0.5">
                        {status === 'connected' && <CheckCircle2 className="h-2.5 w-2.5 mr-1" />}
                        {meta.label}
                      </VFBadge>
                    </div>

                    <div
                      className={`h-14 w-14 rounded-[8px] border flex items-center justify-center shrink-0 ${item.toneClass}`}
                    >
                      <Icon className="h-7 w-7" />
                    </div>

                    <h3 className="text-sm font-bold text-foreground truncate w-full">
                      {hi ? item.nameHi : item.name}
                    </h3>

                    <div className="w-full pt-1.5 border-t border-border/60 flex items-center gap-1.5">
                      <VFButton
                        size="sm"
                        variant={status === 'ready' ? 'primary' : 'outline'}
                        className="h-7 flex-1 text-[11px] px-2 rounded-[4px]"
                        leftIcon={<Settings2 className="h-3 w-3" />}
                        disabled={!canManageIntegrations}
                        onClick={() => openConfigureDrawer(item)}
                      >
                        {tr('Configure', 'सेटअप')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px] rounded-[4px]"
                        title={tr('Test Connection', 'कनेक्शन जांचें')}
                        disabled={!canManageIntegrations || testConnectionMutation.isPending}
                        onClick={() =>
                          testConnectionMutation.mutate({
                            integration_id: item.id,
                          })
                        }
                      >
                        <Activity className="h-3 w-3" />
                      </VFButton>
                    </div>
                  </VFCard>
                );
              })}
            </div>

            {filteredItems.length === 0 && (
              <VFCard>
                <VFCardContent className="p-8 text-center text-xs text-muted-foreground">
                  {tr('No integrations found.', 'कोई एकीकरण नहीं मिला।')}
                </VFCardContent>
              </VFCard>
            )}
          </>
        )}
      </div>

      {/* Unified Integration Config & Test Drawer */}
      <VFDrawer
        isOpen={Boolean(activeItem)}
        onClose={() => setActiveItem(null)}
        title={activeItem ? (hi ? activeItem.nameHi : activeItem.name) : ''}
        description={tr(
          'Secrets are write-only and masked immediately.',
          'कुंजी राइट-ओनली है और तुरंत मास्क की जाती है।',
        )}
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-1.5">
              {activeIsConfigured && (
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px] text-rose-600"
                  isLoading={saveConfigMutation.isPending}
                  onClick={() => saveConfigMutation.mutate(true)}
                >
                  {tr('Clear Key', 'हटाएं')}
                </VFButton>
              )}
              {activeItem && (
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Activity className="h-3.5 w-3.5" />}
                  isLoading={testConnectionMutation.isPending}
                  onClick={() =>
                    testConnectionMutation.mutate({
                      integration_id: activeItem.id,
                      endpoint_url: endpointInput.trim() || undefined,
                      identifier: identifierInput.trim() || undefined,
                      api_key: apiKeyInput.trim() || undefined,
                    })
                  }
                >
                  {tr('Test Connection', 'कनेक्शन जांचें')}
                </VFButton>
              )}
            </div>
            <div className="flex items-center gap-2">
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px]"
                onClick={() => setActiveItem(null)}
              >
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                isLoading={saveConfigMutation.isPending}
                onClick={() => saveConfigMutation.mutate(false)}
              >
                {tr('Save', 'सहेजें')}
              </VFButton>
            </div>
          </div>
        }
      >
        {activeItem && (
          <div className="p-4 space-y-3 text-xs">
            <div className="flex items-center gap-3 p-3 rounded-[4px] border border-border bg-slate-50/70">
              <div
                className={`h-11 w-11 rounded-[6px] border flex items-center justify-center shrink-0 ${activeItem.toneClass}`}
              >
                <activeItem.icon className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm text-foreground">
                  {hi ? activeItem.nameHi : activeItem.name}
                </div>
                <div className="text-[11px] font-mono text-muted-foreground">
                  {activeKeyHint || tr('No secret configured', 'कोई कुंजी सेट नहीं')}
                </div>
              </div>
              <VFBadge variant={activeIsConfigured ? 'success' : 'outline'}>
                {activeIsConfigured ? tr('Configured', 'सेट') : tr('Unset', 'खाली')}
              </VFBadge>
            </div>

            {lastTestResult && (
              <div
                className={`p-2.5 rounded-[4px] border flex items-center gap-2 ${
                  lastTestResult.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {lastTestResult.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-700 shrink-0" />
                )}
                <span className="font-medium flex-1">{lastTestResult.message}</span>
                {lastTestResult.latency_ms > 0 && (
                  <span className="font-mono text-[10px]">{lastTestResult.latency_ms}ms</span>
                )}
              </div>
            )}

            <div className="p-2.5 rounded-[4px] border border-border bg-white">
              <VFCheckbox
                label={tr('Enable Integration', 'एकीकरण सक्षम करें')}
                checked={enabledInput}
                onChange={(e) => setEnabledInput(e.currentTarget.checked)}
              />
            </div>

            <VFInput
              label={tr('API Key / Token (Write-Only)', 'API कुंजी / टोकन (राइट-ओनली)')}
              type="password"
              autoComplete="off"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                activeIsConfigured
                  ? tr('Leave blank to keep existing key', 'मौजूदा कुंजी रखने हेतु खाली छोड़ें')
                  : 'sk-... / key-...'
              }
              className="h-8 rounded-[4px] font-mono bg-white"
            />

            {activeItem.id === 'chatgpt' ? (
              <div className="grid grid-cols-2 gap-2">
                <VFSelect
                  label={tr('Model', 'मॉडल')}
                  value={openaiModel}
                  onChange={(e) => setOpenaiModel(String(e.target.value))}
                  options={[
                    { value: 'gpt-4o-mini', label: 'gpt-4o-mini' },
                    { value: 'gpt-4o', label: 'gpt-4o' },
                    { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
                  ]}
                  className="h-8 rounded-[4px] bg-white"
                />
                <VFInput
                  label={tr('Monthly Token Cap', 'मासिक टोकन सीमा')}
                  type="number"
                  min={0}
                  value={openaiTokenCap}
                  onChange={(e) => setOpenaiTokenCap(String(e.target.value))}
                  className="h-8 rounded-[4px] bg-white"
                />
              </div>
            ) : (
              <>
                <VFInput
                  label={tr('API Secret (Optional, Write-Only)', 'API सीक्रेट (वैकल्पिक, राइट-ओनली)')}
                  type="password"
                  autoComplete="off"
                  value={apiSecretInput}
                  onChange={(e) => setApiSecretInput(e.target.value)}
                  placeholder={activeCatalogCfg?.secret_hint || '••••••'}
                  className="h-8 rounded-[4px] font-mono bg-white"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <VFSelect
                    label={tr('Environment', 'मोड')}
                    value={providerMode}
                    onChange={(e) => setProviderMode(String(e.target.value) === 'live' ? 'live' : 'sandbox')}
                    options={[
                      { value: 'sandbox', label: tr('Sandbox / Test', 'सैंडबॉक्स') },
                      { value: 'live', label: tr('Live / Production', 'लाइव') },
                    ]}
                    className="h-8 rounded-[4px] bg-white"
                  />
                  <VFInput
                    label={activeItem.identifierLabel}
                    value={identifierInput}
                    onChange={(e) => setIdentifierInput(e.target.value)}
                    placeholder={activeItem.identifierPlaceholder}
                    className="h-8 rounded-[4px] font-mono bg-white"
                  />
                </div>
                {activeItem.endpointLabel && (
                  <VFInput
                    label={activeItem.endpointLabel}
                    value={endpointInput}
                    onChange={(e) => setEndpointInput(e.target.value)}
                    placeholder={activeItem.endpointPlaceholder}
                    className="h-8 rounded-[4px] font-mono bg-white"
                  />
                )}
              </>
            )}

            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>
                {tr(
                  'Raw secrets are never stored or returned in API responses.',
                  'कच्ची कुंजी कभी सहेजी या वापस नहीं भेजी जाती।',
                )}
              </span>
            </div>
          </div>
        )}
      </VFDrawer>
    </VFPageContainer>
  );
}
