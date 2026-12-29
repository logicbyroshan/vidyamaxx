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
  VFTextarea,
} from '@vidyafloww/ui';
import {
  ArrowRight,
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
  Printer,
  QrCode,
  Radio,
  ScanLine,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  PlaySquare,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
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

type IntegrationAvailability = 'active' | 'available' | 'managed' | 'coming_soon';

interface IntegrationCatalogItem {
  id: string;
  name: string;
  nameHi: string;
  category: Exclude<IntegrationCategory, 'all'>;
  icon: LucideIcon;
  summary: string;
  summaryHi: string;
  highlights: string[];
  availability: IntegrationAvailability;
  channelKey?: 'sms' | 'email' | 'whatsapp';
}

const CATALOG_CATEGORIES: Array<{
  id: IntegrationCategory;
  labelEn: string;
  labelHi: string;
  icon: LucideIcon;
}> = [
  { id: 'all', labelEn: 'All', labelHi: 'सभी', icon: Sparkles },
  { id: 'ai', labelEn: 'AI & Assistants', labelHi: 'AI व सहायक', icon: Bot },
  { id: 'payments', labelEn: 'Payments & POS', labelHi: 'भुगतान व POS मशीन', icon: CreditCard },
  { id: 'gps', labelEn: 'GPS & Fleet', labelHi: 'GPS व बस ट्रैकिंग', icon: MapPin },
  { id: 'social', labelEn: 'Social & Messaging', labelHi: 'सोशल मीडिया व चैट', icon: Share2 },
  { id: 'hardware', labelEn: 'Biometrics & Hardware', labelHi: 'बायोमेट्रिक व हार्डवेयर', icon: Fingerprint },
  { id: 'alerts', labelEn: 'SMS, Email & Push', labelHi: 'SMS, ईमेल व पुश', icon: Bell },
  { id: 'cloud', labelEn: 'Cloud & Accounting', labelHi: 'क्लाउड व अकाउंटिंग', icon: Cloud },
];

const INTEGRATIONS_CATALOG: IntegrationCatalogItem[] = [
  // AI & Assistants
  {
    id: 'chatgpt',
    name: 'ChatGPT / OpenAI Assistant',
    nameHi: 'ChatGPT / OpenAI सहायक',
    category: 'ai',
    icon: Bot,
    summary: 'Draft lesson plans, circular notices, question papers, and parent replies faster with AI.',
    summaryHi: 'पाठ योजना, नोटिस, प्रश्नपत्र और अभिभावक संदेश AI की मदद से तेज़ी से तैयार करें।',
    highlights: ['Question paper drafting', 'Notice & circular writing', 'Smart summaries'],
    availability: 'managed',
  },
  {
    id: 'gemini',
    name: 'Google Gemini AI',
    nameHi: 'Google Gemini AI',
    category: 'ai',
    icon: Sparkles,
    summary: 'Bilingual English/Hindi assistance for teachers, exam analytics, and report-card remarks.',
    summaryHi: 'शिक्षकों के लिए द्विभाषी AI सहायता और रिपोर्ट कार्ड टिप्पणियाँ।',
    highlights: ['Hindi & English support', 'Report remarks', 'Performance insights'],
    availability: 'managed',
  },
  {
    id: 'ai-helpdesk',
    name: 'AI Parent Enquiry Bot',
    nameHi: 'AI अभिभावक पूछताछ बॉट',
    category: 'ai',
    icon: MessageSquare,
    summary: 'Answer common admission, fee deadline, and bus timing questions automatically 24/7.',
    summaryHi: 'प्रवेश, फीस और बस समय से जुड़े सामान्य प्रश्नों का स्वचालित उत्तर।',
    highlights: ['Admission FAQs', 'Fee & holiday lookup', 'Handover to office'],
    availability: 'coming_soon',
  },

  // Payments & POS Machines
  {
    id: 'razorpay',
    name: 'Razorpay Payment Gateway',
    nameHi: 'Razorpay पेमेंट गेटवे',
    category: 'payments',
    icon: CreditCard,
    summary: 'Collect online tuition, transport, and exam fees with instant receipts and auto reconciliation.',
    summaryHi: 'ऑनलाइन फीस संग्रह, तुरंत रसीद और स्वचालित मिलान।',
    highlights: ['UPI, cards & netbanking', 'Instant receipts', 'Webhook reconciliation'],
    availability: 'available',
  },
  {
    id: 'pos-machine',
    name: 'Card POS / Payment Machine',
    nameHi: 'कार्ड POS / पेमेंट मशीन',
    category: 'payments',
    icon: Smartphone,
    summary: 'Connect Pine Labs, Paytm EDC, or PhonePe SmartBox terminals directly to the fee counter.',
    summaryHi: 'फीस काउंटर पर Pine Labs, Paytm EDC या PhonePe मशीन जोड़ें।',
    highlights: ['Tap & swipe cards', 'Auto-post to ledger', 'Counter settlement log'],
    availability: 'managed',
  },
  {
    id: 'upi-qr',
    name: 'Dynamic UPI QR Counter',
    nameHi: 'डायनेमिक UPI QR काउंटर',
    category: 'payments',
    icon: QrCode,
    summary: 'Generate student-specific QR codes for exact invoice amounts with zero manual entry.',
    summaryHi: 'प्रत्येक छात्र की फीस राशि के लिए सटीक UPI QR कोड।',
    highlights: ['Zero mismatch', 'Printed on fee slips', 'Instant confirmation'],
    availability: 'available',
  },
  {
    id: 'cashfree-payu',
    name: 'Cashfree / PayU Gateway',
    nameHi: 'Cashfree / PayU गेटवे',
    category: 'payments',
    icon: Wallet,
    summary: 'Alternative multi-bank payment gateway for institutions preferring split settlements or EMI.',
    summaryHi: 'वैकल्पिक ऑनलाइन पेमेंट गेटवे और स्प्लिट सेटलमेंट सपोर्ट।',
    highlights: ['Fee EMI options', 'Automated refunds', 'Bank settlement'],
    availability: 'managed',
  },
  {
    id: 'campus-wallet',
    name: 'RFID Cashless Campus Wallet',
    nameHi: 'RFID कैशलेस कैंपस वॉलेट',
    category: 'payments',
    icon: ScanLine,
    summary: 'Prepaid student ID wallets for canteen, stationery store, and library fine payments.',
    summaryHi: 'कैंटीन, स्टेशनरी और लाइब्रेरी जुर्माने के लिए प्रीपेड छात्र वॉलेट।',
    highlights: ['Parent top-up', 'Daily spend limits', 'Zero cash handling'],
    availability: 'coming_soon',
  },

  // GPS & Fleet Tracking
  {
    id: 'gps-ais140',
    name: 'AIS-140 Bus GPS Hardware',
    nameHi: 'AIS-140 बस GPS ट्रैकर',
    category: 'gps',
    icon: Navigation,
    summary: 'Stream real-time school bus location, speed, and ignition status straight from vehicle trackers.',
    summaryHi: 'स्कूल बसों की लाइव लोकेशन, गति और इग्निशन स्थिति ट्रैक करें।',
    highlights: ['AIS-140 & OBD-II ready', 'Overspeed alerts', 'Route replay'],
    availability: 'managed',
  },
  {
    id: 'parent-live-map',
    name: 'Live Parent Bus Tracking Map',
    nameHi: 'अभिभावक लाइव बस मैप',
    category: 'gps',
    icon: MapPin,
    summary: 'Show parents the live location and ETA of their child’s school bus during pickup and drop-off.',
    summaryHi: 'अभिभावकों को बच्चे की बस की लाइव स्थिति और ETA दिखाएँ।',
    highlights: ['Route-specific visibility', 'ETA notifications', 'Privacy-scoped access'],
    availability: 'available',
  },
  {
    id: 'geofence-alerts',
    name: 'Geo-Fence Stop Alerts',
    nameHi: 'जियो-फेंस स्टॉप अलर्ट',
    category: 'gps',
    icon: Radio,
    summary: 'Automatically notify parents when the school bus enters the pickup zone or reaches campus.',
    summaryHi: 'बस स्टॉप या स्कूल पहुँचने पर अभिभावकों को स्वतः सूचना भेजें।',
    highlights: ['Custom stop radius', 'Delay broadcast', 'Trip logs'],
    availability: 'managed',
  },

  // Social Media & Messaging
  {
    id: 'whatsapp',
    name: 'WhatsApp Business API',
    nameHi: 'WhatsApp बिज़नेस API',
    category: 'social',
    icon: MessageSquare,
    summary: 'Send verified fee reminders, absentee alerts, circulars, and report cards on WhatsApp.',
    summaryHi: 'शुल्क रिमाइंडर, अनुपस्थिति अलर्ट और रिपोर्ट कार्ड सीधे WhatsApp पर भेजें।',
    highlights: ['Official templates', 'Delivery receipts', 'Opt-in consent log'],
    availability: 'available',
    channelKey: 'whatsapp',
  },
  {
    id: 'instagram',
    name: 'Instagram Page Sync',
    nameHi: 'Instagram पेज सिंक',
    category: 'social',
    icon: Image,
    summary: 'Showcase school events, achievements, and admission campaigns straight to your Instagram page.',
    summaryHi: 'स्कूल कार्यक्रम, उपलब्धियाँ और प्रवेश अभियान Instagram पर साझा करें।',
    highlights: ['Event highlights', 'Achievement posts', 'Enquiry link tracking'],
    availability: 'managed',
  },
  {
    id: 'facebook',
    name: 'Facebook Page & Lead Ads',
    nameHi: 'Facebook पेज व लीड ऐड्स',
    category: 'social',
    icon: Globe,
    summary: 'Capture admission enquiries from Facebook Lead Ads straight into the Admissions pipeline.',
    summaryHi: 'Facebook विज्ञापनों से आई प्रवेश पूछताछ सीधे एडमिशन सूची में पाएँ।',
    highlights: ['Auto-import leads', 'Campaign attribution', 'Follow-up reminders'],
    availability: 'managed',
  },
  {
    id: 'youtube-live',
    name: 'YouTube Live & Recorded Classes',
    nameHi: 'YouTube लाइव व रिकॉर्डेड क्लास',
    category: 'social',
    icon: PlaySquare,
    summary: 'Embed unlisted live classes, annual day streams, and recorded lectures inside Teaching Hub.',
    summaryHi: 'ऑनलाइन क्लास और स्कूल कार्यक्रम के वीडियो सीधे ERP में जोड़ें।',
    highlights: ['Unlisted streams', 'Class-wise archive', 'Zero video hosting cost'],
    availability: 'available',
  },
  {
    id: 'telegram',
    name: 'Telegram Broadcast Channel',
    nameHi: 'Telegram ब्रॉडकास्ट चैनल',
    category: 'social',
    icon: Send,
    summary: 'Instant zero-cost circular and homework broadcasts for large parent communities.',
    summaryHi: 'अभिभावकों के लिए तेज़ और नि:शुल्क नोटिस व होमवर्क प्रसारण।',
    highlights: ['Unlimited members', 'File attachments', 'Instant push'],
    availability: 'managed',
  },

  // Biometrics & Hardware
  {
    id: 'biometric-turnstile',
    name: 'Biometric Fingerprint Machine',
    nameHi: 'बायोमेट्रिक फिंगरप्रिंट मशीन',
    category: 'hardware',
    icon: Fingerprint,
    summary: 'Sync eSSL, ZKTeco, or Realtime attendance punches directly into student & staff registers.',
    summaryHi: 'eSSL, ZKTeco मशीनों से छात्र व स्टाफ उपस्थिति सीधे सिंक करें।',
    highlights: ['eSSL & ZKTeco ready', 'Auto late marking', 'Instant parent alert'],
    availability: 'available',
  },
  {
    id: 'face-terminal',
    name: 'Face Recognition Terminal',
    nameHi: 'फेस रिकग्निशन टर्मिनल',
    category: 'hardware',
    icon: Camera,
    summary: 'Touchless entrance attendance with anti-spoofing and real-time gate entry logs.',
    summaryHi: 'गेट पर बिना स्पर्श वाली तेज़ उपस्थिति और लाइव एंट्री लॉग।',
    highlights: ['Touchless check-in', 'Gate photo log', 'Multi-gate support'],
    availability: 'managed',
  },
  {
    id: 'rfid-gate',
    name: 'RFID Smart Card Gate Reader',
    nameHi: 'RFID स्मार्ट कार्ड गेट रीडर',
    category: 'hardware',
    icon: ShieldCheck,
    summary: 'Tap student/staff ID cards at school and hostel gates for fast daily roll call.',
    summaryHi: 'स्कूल और हॉस्टल गेट पर ID कार्ड टैप कर तुरंत उपस्थिति दर्ज करें।',
    highlights: ['Fast rush-hour scan', 'Hostel gate passes', 'Visitor check-in'],
    availability: 'managed',
  },
  {
    id: 'barcode-thermal',
    name: 'Barcode & Thermal Receipt Printer',
    nameHi: 'बारकोड व थर्मल रसीद प्रिंटर',
    category: 'hardware',
    icon: Printer,
    summary: 'USB barcode scanners for library book circulation and 80mm thermal printers for fee desks.',
    summaryHi: 'पुस्तकालय बारकोड स्कैनर और फीस काउंटर के लिए थर्मल रसीद प्रिंटर।',
    highlights: ['Library issue/return', '80mm fee receipts', 'ID label printing'],
    availability: 'available',
  },

  // Alerts & Email
  {
    id: 'sms-dlt',
    name: 'SMS Gateway (DLT / MSG91)',
    nameHi: 'SMS गेटवे (DLT / MSG91)',
    category: 'alerts',
    icon: Phone,
    summary: 'TRAI DLT-compliant SMS alerts for attendance, exam results, OTPs, and urgent notices.',
    summaryHi: 'उपस्थिति, परिणाम, OTP और ज़रूरी सूचनाओं के लिए DLT SMS सेवा।',
    highlights: ['DLT template safe', 'High-priority OTP', 'Regional Hindi SMS'],
    availability: 'available',
    channelKey: 'sms',
  },
  {
    id: 'email-smtp',
    name: 'Transactional Email (SMTP / SES)',
    nameHi: 'ईमेल सेवा (SMTP / SES)',
    category: 'alerts',
    icon: Mail,
    summary: 'Send branded school emails for fee invoices, payslips, admission offers, and newsletters.',
    summaryHi: 'फीस बिल, पेस्लिप और प्रवेश सूचनाओं के लिए ब्रांडेड ईमेल।',
    highlights: ['Custom school sender', 'PDF attachments', 'Bounce tracking'],
    availability: 'available',
    channelKey: 'email',
  },
  {
    id: 'mobile-push',
    name: 'Mobile App Push Notifications',
    nameHi: 'मोबाइल ऐप पुश नोटिफिकेशन',
    category: 'alerts',
    icon: Bell,
    summary: 'Instant notifications on parent, teacher, and student phones for live updates.',
    summaryHi: 'अभिभावक, शिक्षक और छात्र के फोन पर तुरंत अलर्ट।',
    highlights: ['Free instant delivery', 'Targeted by class', 'Read tracking'],
    availability: 'coming_soon',
  },

  // Cloud & Accounting
  {
    id: 'tally-sync',
    name: 'Tally Prime Export & Sync',
    nameHi: 'Tally Prime एक्सपोर्ट व सिंक',
    category: 'cloud',
    icon: FileSpreadsheet,
    summary: 'Export voucher journals, fee receipts, and payroll ledgers cleanly for your CA and Tally.',
    summaryHi: 'CA और Tally के लिए जर्नल वाउचर, फीस और वेतन लेजर एक्सपोर्ट।',
    highlights: ['XML / Excel export', 'Chart of accounts map', 'Audit-ready vouchers'],
    availability: 'managed',
  },
  {
    id: 'cloud-backup',
    name: 'Google Drive / S3 Backup',
    nameHi: 'Google Drive / S3 बैकअप',
    category: 'cloud',
    icon: Cloud,
    summary: 'Automated encrypted backups of student documents, certificates, and school databases.',
    summaryHi: 'छात्र दस्तावेज़ों और स्कूल डेटाबेस का सुरक्षित स्वचालित बैकअप।',
    highlights: ['Daily snapshots', 'Offsite retention', 'One-click restore'],
    availability: 'available',
  },
  {
    id: 'digilocker',
    name: 'DigiLocker & APAAR Ready',
    nameHi: 'DigiLocker व APAAR तैयारी',
    category: 'cloud',
    icon: ShieldCheck,
    summary: 'Prepare verified digital transfer certificates, marksheets, and APAAR student IDs.',
    summaryHi: 'डिजिटल TC, मार्कशीट और APAAR छात्र आईडी की तैयारी।',
    highlights: ['QR verification', 'APAAR ID fields', 'Compliance exports'],
    availability: 'coming_soon',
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
  const canManageOpenAI = effectiveRoles.some(
    (r) =>
      r === ROLES.SCHOOL_ADMIN ||
      r === ROLES.PLATFORM_ADMIN ||
      r === ROLES.PLATFORM_EXECUTIVE,
  );
  const schoolId = membership?.school_id || currentUser?.active_school_id || '';
  const queryClient = useQueryClient();

  const [category, setCategory] = React.useState<IntegrationCategory>('all');
  const [search, setSearch] = React.useState('');
  const [showDiagnostics, setShowDiagnostics] = React.useState(false);

  // OpenAI synthetic local config drawer state
  const [openaiDrawerOpen, setOpenaiDrawerOpen] = React.useState(false);
  const [openaiApiKeyInput, setOpenaiApiKeyInput] = React.useState('');
  const [openaiModel, setOpenaiModel] = React.useState('gpt-4o-mini');
  const [openaiEnabled, setOpenaiEnabled] = React.useState(false);
  const [openaiTokenCap, setOpenaiTokenCap] = React.useState('100000');

  const openaiConfigQuery = useQuery({
    queryKey: ['school-openai-config', schoolId],
    enabled: Boolean(schoolId) && canManageOpenAI,
    queryFn: async ({ signal }) => {
      const res = await apiClient.get('/api/v1/schools/integrations/openai/', { signal });
      return (res.data?.config ?? res.data?.data) as {
        is_configured: boolean;
        key_hint: string;
        model_name: string;
        enabled: boolean;
        monthly_token_cap: number;
        updated_by_name?: string;
        updated_at?: string | null;
      };
    },
  });

  React.useEffect(() => {
    if (openaiConfigQuery.data) {
      setOpenaiModel(openaiConfigQuery.data.model_name || 'gpt-4o-mini');
      setOpenaiEnabled(Boolean(openaiConfigQuery.data.enabled));
      setOpenaiTokenCap(String(openaiConfigQuery.data.monthly_token_cap ?? 100000));
    }
  }, [openaiConfigQuery.data]);

  const saveOpenaiMutation = useMutation({
    mutationFn: async (clearKey: boolean) => {
      const payload: Record<string, unknown> = clearKey
        ? { clear_key: true }
        : {
            model_name: openaiModel,
            enabled: openaiEnabled,
            monthly_token_cap: Math.max(0, Number(openaiTokenCap) || 0),
          };
      if (!clearKey && openaiApiKeyInput.trim()) {
        payload.api_key = openaiApiKeyInput.trim();
      }
      const res = await apiClient.put('/api/v1/schools/integrations/openai/', payload);
      return res.data;
    },
    onSuccess: (_data, clearKey) => {
      setOpenaiApiKeyInput('');
      queryClient.invalidateQueries({ queryKey: ['school-openai-config', schoolId] });
      toast.success(
        clearKey
          ? tr('OpenAI key cleared (synthetic local config).', 'OpenAI कुंजी हटाई गई।')
          : tr('OpenAI configuration saved (masked metadata only).', 'OpenAI कॉन्फ़िगरेशन सहेजा गया।'),
      );
      setOpenaiDrawerOpen(false);
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : tr('Failed to update OpenAI setup.', 'OpenAI सेटअप अपडेट नहीं हो सका।'),
      );
    },
  });

  // Request setup drawer state
  const [requestItem, setRequestItem] = React.useState<IntegrationCatalogItem | null>(null);
  const [contactNote, setContactNote] = React.useState('');
  const [vendorName, setVendorName] = React.useState('');

  // Read-only server channel readiness (gracefully ignored if unavailable)
  const channelStatusQuery = useQuery({
    queryKey: ['integrations-channel-status', schoolId],
    enabled: Boolean(schoolId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<ChannelStatusPayload>('/api/v1/notifications/channel-status/', { signal })).data,
  });

  const requestMutation = useMutation({
    mutationFn: async () => {
      if (!requestItem) throw new Error('No integration selected');
      const details = [
        `Requested integration: ${requestItem.name}`,
        vendorName.trim() ? `Preferred provider / hardware model: ${vendorName.trim()}` : '',
        contactNote.trim()
          ? `Notes: ${contactNote.trim()}`
          : 'Please contact us to enable and configure this integration for our school.',
      ]
        .filter(Boolean)
        .join('\n\n');
      return (
        await apiClient.post('/support/tickets/', {
          subject: `Integration setup: ${requestItem.name}`,
          category: 'integration',
          priority: 'normal',
          description: details,
          page_url: '/integrations',
        })
      ).data as { ticket_number: string };
    },
    onSuccess: (res) => {
      toast.success(
        tr(
          `Setup request ${res.ticket_number} sent to our team. Track it in Help & Support.`,
          `सेटअप अनुरोध ${res.ticket_number} हमारी टीम को भेज दिया गया है।`,
        ),
      );
      setRequestItem(null);
      setContactNote('');
      setVendorName('');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : tr('Could not send request.', 'अनुरोध भेजा नहीं जा सका।'),
      );
    },
  });

  const resolveStatus = (item: IntegrationCatalogItem): IntegrationAvailability => {
    if (item.id === 'chatgpt' && openaiConfigQuery.data?.is_configured && openaiConfigQuery.data?.enabled) {
      return 'active';
    }
    if (item.channelKey) {
      const ch = channelStatusQuery.data?.channels?.[item.channelKey];
      if (ch?.ready) return 'active';
    }
    return item.availability;
  };

  const statusMeta: Record<IntegrationAvailability, { label: string; variant: 'success' | 'outline' | 'warning' | 'default' }> = {
    active: { label: tr('Active', 'सक्रिय'), variant: 'success' },
    available: { label: tr('Ready to enable', 'चालू करने हेतु उपलब्ध'), variant: 'default' },
    managed: { label: tr('Managed setup', 'टीम द्वारा सेटअप'), variant: 'outline' },
    coming_soon: { label: tr('Coming soon', 'जल्द आ रहा है'), variant: 'warning' },
  };

  const filteredItems = INTEGRATIONS_CATALOG.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.nameHi.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      item.highlights.some((h) => h.toLowerCase().includes(q))
    );
  });

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onChange={setSearch}
            onSearch={setSearch}
            placeholder={tr('Search AI, payment machines, GPS, social media…', 'AI, पेमेंट मशीन, GPS, सोशल मीडिया खोजें…')}
            className="w-64 sm:w-80"
          />
          <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
            {filteredItems.length} {tr('integrations', 'एकीकरण')}
          </VFBadge>
        </div>
        {isPlatformAdmin && (
          <VFButton
            size="sm"
            variant={showDiagnostics ? 'primary' : 'outline'}
            leftIcon={<FlaskConical className="h-3.5 w-3.5" />}
            onClick={() => setShowDiagnostics((v) => !v)}
          >
            {showDiagnostics ? tr('Back to Catalog', 'कैटलॉग देखें') : tr('Platform Diagnostics', 'डायग्नोस्टिक्स')}
          </VFButton>
        )}
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        {isPlatformAdmin && showDiagnostics ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[4px] border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <span>
                {tr(
                  'Platform-only diagnostics view. School users see only the Integrations Catalog cards and request setup via Help & Support.',
                  'यह तकनीकी व्यू केवल प्लेटफ़ॉर्म एडमिन के लिए है।',
                )}
              </span>
            </div>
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
            <div className="flex items-center justify-between gap-3 flex-wrap rounded-[4px] border border-border bg-muted/20 px-4 py-3">
              <div className="space-y-0.5">
                <h2 className="text-sm font-black text-foreground">
                  {tr('Integrations & Add-Ons Marketplace', 'एकीकरण व ऐड-ऑन कैटलॉग')}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {tr(
                    'Explore what you can connect with AdarshFlow — AI tools, payment machines, GPS trackers, social media, and biometrics. Every setup is configured safely by our team.',
                    'देखें आप AdarshFlow से क्या-क्या जोड़ सकते हैं — AI, पेमेंट मशीन, GPS, सोशल मीडिया व बायोमेट्रिक। सभी सेटअप हमारी टीम द्वारा सुरक्षित रूप से किए जाते हैं।',
                  )}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 bg-white border border-border px-2.5 py-1.5 rounded-[4px]">
                <Lock className="h-3.5 w-3.5 text-primary" />
                {tr('Managed setup by our team', 'सुरक्षित टीम-प्रबंधित सेटअप')}
              </div>
            </div>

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

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {filteredItems.map((item) => {
                const Icon = item.icon;
                const status = resolveStatus(item);
                const meta = statusMeta[status];
                return (
                  <VFCard
                    key={item.id}
                    className="h-full flex flex-col hover:border-primary/40 transition-colors"
                    bodyClassName="p-4 flex flex-col flex-1 gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-10 w-10 shrink-0 rounded-[4px] border border-border bg-muted/40 text-primary flex items-center justify-center">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground leading-snug">
                            {hi ? item.nameHi : item.name}
                          </h3>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            {hi
                              ? CATALOG_CATEGORIES.find((c) => c.id === item.category)?.labelHi
                              : CATALOG_CATEGORIES.find((c) => c.id === item.category)?.labelEn}
                          </span>
                        </div>
                      </div>
                      <VFBadge variant={meta.variant} className="shrink-0 text-[10px]">
                        {status === 'active' && <CheckCircle2 className="h-3 w-3 mr-1" />}
                        {meta.label}
                      </VFBadge>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed flex-1">
                      {hi ? item.summaryHi : item.summary}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {item.highlights.map((tag) => (
                        <span
                          key={tag}
                          className="text-[10.5px] font-medium px-2 py-0.5 rounded-[3px] border border-border bg-muted/25 text-slate-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        {status === 'active'
                          ? tr('Connected by our team', 'हमारी टीम द्वारा जोड़ा गया')
                          : status === 'coming_soon'
                            ? tr('Register early interest', 'पूर्व रुचि दर्ज करें')
                            : tr('Configured by our team', 'टीम द्वारा सेटअप उपलब्ध')}
                      </span>
                      {item.id === 'chatgpt' && canManageOpenAI ? (
                        <VFButton
                          size="sm"
                          variant={openaiConfigQuery.data?.is_configured ? 'outline' : 'primary'}
                          className="h-8 rounded-[4px]"
                          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setOpenaiApiKeyInput('');
                            setOpenaiDrawerOpen(true);
                          }}
                        >
                          {openaiConfigQuery.data?.is_configured
                            ? tr(`Configured (${openaiConfigQuery.data.key_hint})`, `कॉन्फ़िगर (${openaiConfigQuery.data.key_hint})`)
                            : tr('Configure Key', 'कुंजी कॉन्फ़िगर करें')}
                        </VFButton>
                      ) : (
                        <VFButton
                          size="sm"
                          variant={status === 'active' ? 'outline' : 'primary'}
                          rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setRequestItem(item);
                            setContactNote('');
                            setVendorName('');
                          }}
                        >
                          {status === 'active'
                            ? tr('Need help?', 'मदद चाहिए?')
                            : status === 'coming_soon'
                              ? tr('Notify me', 'सूचित करें')
                              : tr('Request setup', 'सेटअप माँगें')}
                        </VFButton>
                      )}
                    </div>
                  </VFCard>
                );
              })}
            </div>

            {filteredItems.length === 0 && (
              <VFCard>
                <VFCardContent className="p-8 text-center text-xs text-muted-foreground">
                  {tr('No integrations match your search.', 'आपकी खोज से कोई एकीकरण नहीं मिला।')}
                </VFCardContent>
              </VFCard>
            )}
          </>
        )}
      </div>

      {/* Request Integration Setup Drawer -> sends a real Help & Support ticket */}
      <VFDrawer
        isOpen={Boolean(requestItem)}
        onClose={() => setRequestItem(null)}
        title={requestItem ? tr(`Request: ${requestItem.name}`, `अनुरोध: ${requestItem.nameHi}`) : ''}
        description={tr(
          'This creates a support ticket so our engineering team can configure this integration safely for your school.',
          'यह आपकी ओर से हमारी टीम को एक सहायता टिकट भेजेगा ताकि वे सुरक्षित रूप से सेटअप कर सकें।',
        )}
        footerActions={
          <>
            <VFButton size="sm" variant="outline" onClick={() => setRequestItem(null)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={requestMutation.isPending}
              onClick={() => requestMutation.mutate()}
            >
              {tr('Send Request', 'अनुरोध भेजें')}
            </VFButton>
          </>
        }
      >
        {requestItem && (
          <div className="p-4 space-y-3.5">
            <div className="rounded-[4px] border border-border bg-muted/20 p-3 text-xs text-muted-foreground leading-relaxed">
              {hi ? requestItem.summaryHi : requestItem.summary}
            </div>
            <VFInput
              label={tr('Preferred provider / hardware model (optional)', 'पसंदीदा प्रदाता या मशीन मॉडल (वैकल्पिक)')}
              placeholder={tr('e.g. Pine Labs, eSSL X990, AIS-140 device', 'जैसे: Pine Labs, eSSL X990')}
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
            />
            <VFTextarea
              label={tr('Anything else we should know? (optional)', 'कोई अन्य विवरण (वैकल्पिक)')}
              rows={4}
              placeholder={tr('Number of buses, counters, branches, or timeline…', 'बसों, काउंटरों या शाखाओं की संख्या…')}
              value={contactNote}
              onChange={(e) => setContactNote(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              {tr(
                'Please never paste API keys or passwords here. Our team will contact you securely.',
                'कृपया यहाँ कोई API कुंजी या पासवर्ड न लिखें। हमारी टीम आपसे सुरक्षित रूप से संपर्क करेगी।',
              )}
            </p>
          </div>
        )}
      </VFDrawer>

      {/* Synthetic Local OpenAI Key Setup Drawer */}
      <VFDrawer
        isOpen={openaiDrawerOpen}
        onClose={() => setOpenaiDrawerOpen(false)}
        title={tr('OpenAI Key Setup (Local Config)', 'OpenAI कुंजी सेटअप (स्थानीय कॉन्फ़िगरेशन)')}
        description={tr(
          'Write-only key input: only a masked last-4 preview and non-reversible fingerprint are stored locally. Raw secrets are never returned or logged.',
          'केवल राइट-ओनली कुंजी इनपुट: केवल अंतिम 4 अक्षरों का मास्क प्रीव्यू सहेजा जाता है।',
        )}
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            {openaiConfigQuery.data?.is_configured ? (
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px] text-rose-600"
                isLoading={saveOpenaiMutation.isPending}
                onClick={() => saveOpenaiMutation.mutate(true)}
              >
                {tr('Clear Key', 'कुंजी हटाएं')}
              </VFButton>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => setOpenaiDrawerOpen(false)}>
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                isLoading={saveOpenaiMutation.isPending}
                onClick={() => saveOpenaiMutation.mutate(false)}
              >
                {tr('Save Config', 'कॉन्फ़िगरेशन सहेजें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <div className="p-4 space-y-3 text-xs">
          <div className="rounded-[4px] border border-border bg-slate-50/70 p-3 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('1. Credentials & Key Hint', '1. क्रेडेंशियल एवं कुंजी संकेत')}
            </div>
            <div className="rounded-[4px] border border-border bg-white p-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-foreground">
                  {openaiConfigQuery.data?.is_configured
                    ? tr('Key Configured', 'कुंजी कॉन्फ़िगर की गई')
                    : tr('Not Configured', 'कॉन्फ़िगर नहीं है')}
                </div>
                <div className="text-[11px] text-muted-foreground font-mono">
                  {openaiConfigQuery.data?.key_hint || tr('No masked preview yet', 'कोई प्रीव्यू नहीं')}
                </div>
              </div>
              <VFBadge variant={openaiConfigQuery.data?.is_configured ? 'success' : 'secondary'} className="rounded-[2px]">
                {openaiConfigQuery.data?.is_configured ? tr('Configured', 'सेट') : tr('Unset', 'खाली')}
              </VFBadge>
            </div>

            <VFInput
              label={tr('OpenAI API Key (Write-Only)', 'OpenAI API कुंजी (राइट-ओनली)')}
              type="password"
              autoComplete="off"
              value={openaiApiKeyInput}
              onChange={(e) => setOpenaiApiKeyInput(e.target.value)}
              placeholder={
                openaiConfigQuery.data?.is_configured
                  ? tr('Leave blank to keep existing key, or paste new sk-…', 'मौजूदा कुंजी रखने के लिए खाली छोड़ें')
                  : 'sk-...'
              }
              className="h-8 rounded-[4px] font-mono bg-white"
            />
          </div>

          <div className="rounded-[4px] border border-border bg-slate-50/70 p-3 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('2. Model & Monthly Quota', '2. मॉडल एवं मासिक सीमा')}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <VFSelect
                label={tr('Default Model', 'डिफ़ॉल्ट मॉडल')}
                value={openaiModel}
                onChange={(val) => setOpenaiModel(String(val))}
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
          </div>

          <div className="rounded-[4px] border border-border bg-slate-50/70 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('3. Activation', '3. सक्रियण')}
            </div>
            <div className="p-2 rounded-[4px] border border-border bg-white">
              <VFCheckbox
                label={tr('Enable AI Assistant for School', 'स्कूल के लिए AI सहायक सक्षम करें')}
                checked={openaiEnabled}
                onChange={(e) => setOpenaiEnabled(e.currentTarget.checked)}
              />
            </div>
          </div>
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}
