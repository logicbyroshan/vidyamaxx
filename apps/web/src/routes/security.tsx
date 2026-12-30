import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFCard,
  VFButton,
  VFBadge,
  VFCheckbox,
  VFConfirmDialog,
  VFInput,
  VFTable,
  VFTableHead,
  VFTableHeaderCell,
  VFTableBody,
  VFTableRow,
  VFTableCell,
  VFTabs,
} from '@vidyafloww/ui';
import {
  ArrowLeft,
  CheckCircle2,
  Shield,
  Users,
  Sliders,
  Save,
  UserCog,
} from 'lucide-react';
import { useGlobalStore, getEffectiveUserRoles } from '../stores/globalStore';
import { ROLES } from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import { AccountOperationsPanel } from '../components/permissions/AccountOperationsPanel';
import { ExecutiveControlPanel } from '../components/permissions/ExecutiveControlPanel';

export const Route = createFileRoute('/security')({
  component: SecurityManagementPage,
});

interface RolePermission {
  key: string;
  moduleEn: string;
  moduleHi: string;
  demo: boolean;
  platformAdmin: boolean;
  platformExecutive: boolean;
  schoolAdmin: boolean;
  schoolExecutive: boolean;
  teacher: boolean;
  student: boolean;
  parent: boolean;
}

const DEFAULT_PERMISSIONS: RolePermission[] = [
  {
    key: 'students',
    moduleEn: 'Student Directory & Dossiers',
    moduleHi: 'छात्र निर्देशिका व डोजियर',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: true,
    teacher: true,
    student: false,
    parent: false,
  },
  {
    key: 'admissions',
    moduleEn: 'Admissions Intake Pipeline',
    moduleHi: 'प्रवेश प्रक्रिया पाइपलाइन',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: true,
    teacher: false,
    student: false,
    parent: false,
  },
  {
    key: 'attendance',
    moduleEn: 'Daily Attendance & Bio-Logs',
    moduleHi: 'दैनिक उपस्थिति व बायो-लॉग्स',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: true,
    teacher: true,
    student: true,
    parent: true,
  },
  {
    key: 'timetable',
    moduleEn: 'Timetable Schedules & Proxy Allocation',
    moduleHi: 'समय-सारणी व प्रॉक्सी आवंटन',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: false,
    teacher: true,
    student: true,
    parent: true,
  },
  {
    key: 'examinations',
    moduleEn: 'Examination Marks & Grade Moderation',
    moduleHi: 'परीक्षा अंक व ग्रेड मॉडरेशन',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: false,
    teacher: true,
    student: true,
    parent: false,
  },
  {
    key: 'finance',
    moduleEn: 'Fee Collections, Receipts & Accounting',
    moduleHi: 'शुल्क संग्रह, रसीदें व लेखांकन',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: true,
    teacher: false,
    student: true,
    parent: true,
  },
  {
    key: 'staff_hr',
    moduleEn: 'Faculty Workload, HR & Payroll',
    moduleHi: 'शिक्षक कार्यभार, एचआर व पेरोल',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: true,
    schoolExecutive: true,
    teacher: false,
    student: false,
    parent: false,
  },
  {
    key: 'security_settings',
    moduleEn: 'Institutional Settings, Licensing & Security',
    moduleHi: 'संस्थागत सेटिंग्स, लाइसेंस व सुरक्षा',
    demo: true,
    platformAdmin: true,
    platformExecutive: true,
    schoolAdmin: false,
    schoolExecutive: false,
    teacher: false,
    student: false,
    parent: false,
  },
];

function applySavedRoleMatrix(savedMatrix: unknown): RolePermission[] {
  if (!Array.isArray(savedMatrix)) return DEFAULT_PERMISSIONS;
  const byKey = new Map<string, Record<string, unknown>>();
  for (const item of savedMatrix) {
    if (item && typeof item === 'object' && 'key' in item && typeof item.key === 'string') {
      byKey.set(item.key, item as Record<string, unknown>);
    }
  }
  return DEFAULT_PERMISSIONS.map((row) => {
    const saved = byKey.get(row.key);
    if (!saved) return row;
    return {
      ...row,
      schoolAdmin: typeof saved.schoolAdmin === 'boolean' ? saved.schoolAdmin : row.schoolAdmin,
      schoolExecutive: typeof saved.schoolExecutive === 'boolean' ? saved.schoolExecutive : row.schoolExecutive,
      teacher: typeof saved.teacher === 'boolean' ? saved.teacher : row.teacher,
      student: typeof saved.student === 'boolean' ? saved.student : row.student,
      parent: typeof saved.parent === 'boolean' ? saved.parent : row.parent,
    };
  });
}

function SecurityManagementPage() {
  const { addNotification, activeMembership, memberships, currentUser } = useGlobalStore();
  const effectiveRoles = getEffectiveUserRoles(activeMembership, memberships, currentUser?.user_type);
  const isPlatformRole =
    effectiveRoles.includes(ROLES.PLATFORM_ADMIN) ||
    effectiveRoles.includes(ROLES.PLATFORM_EXECUTIVE);
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = React.useCallback((en: string, hi: string) => (isHindi ? hi : en), [isHindi]);
  React.useEffect(() => {
    document.title = (isPlatformRole ? tr('Security & Roles', 'सिक्योरिटी & रोल्स') : tr('Executive Control', 'एग्ज़ीक्यूटिव नियंत्रण')) + ' – AdarshFlow';
  }, [tr, isPlatformRole]);
  const [securityTab, setSecurityTab] = React.useState<'executives' | 'permissions' | 'accounts'>(
    isPlatformRole ? 'permissions' : 'executives'
  );

  // Permission Matrix State
  const [permissions, setPermissions] = React.useState<RolePermission[]>(DEFAULT_PERMISSIONS);
  const [isSavingMatrix, setIsSavingMatrix] = React.useState(false);

  // Security Policies State
  const [twoFactorEnforced, setTwoFactorEnforced] = React.useState(true);
  const [sessionTimeout, setSessionTimeout] = React.useState(30);
  const [whitelistSubnet, setWhitelistSubnet] = React.useState('');
  const [savedPolicySnapshot, setSavedPolicySnapshot] = React.useState({
    twoFactorEnforced: true,
    sessionTimeout: 30,
    whitelistSubnet: '',
  });
  const [isEditingPolicies, setIsEditingPolicies] = React.useState(false);
  const [pendingRevokeId, setPendingRevokeId] = React.useState<string | null>(null);
  const [isRevoking, setIsRevoking] = React.useState(false);
  const [liveResponsibilities, setLiveResponsibilities] = React.useState<
    Array<{ id: string; work_division: string; actions: string[]; staff_name?: string; notes?: string; is_active?: boolean }>
  >([]);

  const loadSecurityData = React.useCallback(async () => {
    if (!getAuthToken() || !isPlatformRole) return;
    const [polRes, respRes] = await Promise.allSettled([
      apiClient.get('/permissions/policies/'),
      apiClient.get('/permissions/responsibilities/'),
    ]);
    if (polRes.status === 'fulfilled') {
      const p = polRes.value.data?.policy;
      if (p) {
        const nextTwoFactor = Boolean(p.two_factor_enforced);
        const nextTimeout = Number(p.session_timeout_minutes) || 30;
        const nextSubnet = Array.isArray(p.ip_whitelist_cidrs) ? p.ip_whitelist_cidrs.join(', ') : '';
        setTwoFactorEnforced(nextTwoFactor);
        setSessionTimeout(nextTimeout);
        setWhitelistSubnet(nextSubnet);
        setSavedPolicySnapshot({
          twoFactorEnforced: nextTwoFactor,
          sessionTimeout: nextTimeout,
          whitelistSubnet: nextSubnet,
        });
        if (p.role_matrix) {
          setPermissions(applySavedRoleMatrix(p.role_matrix));
        }
      }
    }
    if (polRes.status === 'rejected') {
      addNotification({
        title: isHindi ? 'सुरक्षा नीति लोड नहीं हुई' : 'Failed to Load Security Policy',
        description: polRes.reason instanceof Error ? polRes.reason.message : undefined,
        type: 'error',
      });
    }
    if (respRes.status === 'fulfilled') {
      const rows = respRes.value.data?.results ?? [];
      if (Array.isArray(rows)) {
        setLiveResponsibilities(rows.filter((r: { is_active?: boolean }) => r.is_active !== false));
      }
    } else if (respRes.status === 'rejected') {
      addNotification({
        title: isHindi ? 'ज़िम्मेदारियाँ लोड नहीं हुईं' : 'Failed to Load Responsibilities',
        description: respRes.reason instanceof Error ? respRes.reason.message : undefined,
        type: 'error',
      });
    }
  }, [addNotification, isHindi, isPlatformRole]);

  React.useEffect(() => {
    loadSecurityData();
  }, [loadSecurityData]);

  const handleRevokeResponsibility = async (id: string) => {
    setIsRevoking(true);
    try {
      await apiClient.delete(`/permissions/responsibilities/${id}/`);
      setLiveResponsibilities((prev) => prev.filter((r) => r.id !== id));
      setPendingRevokeId(null);
      addNotification({
        title: tr('Responsibility Revoked', 'दायित्व निरस्त किया गया'),
        description: tr('Scoped staff responsibility revoked & audited.', 'सीमित स्टाफ दायित्व निरस्त व ऑडिट किया गया।'),
        type: 'warning',
      });
    } catch (err) {
      addNotification({
        title: tr('Revoke Failed', 'निरस्त करने में विफल'),
        description: err instanceof Error ? err.message : tr('Unable to revoke.', 'निरस्त करने में असमर्थ।'),
        type: 'error',
      });
    } finally {
      setIsRevoking(false);
    }
  };

  type ConfigurableRoleKey = 'schoolAdmin' | 'schoolExecutive' | 'teacher' | 'student' | 'parent';

  const handleTogglePermission = (moduleIndex: number, roleKey: ConfigurableRoleKey) => {
    setPermissions((prev) => {
      const next = [...prev];
      next[moduleIndex] = {
        ...next[moduleIndex],
        [roleKey]: !next[moduleIndex][roleKey],
      };
      return next;
    });
    addNotification({
      title: tr('Permission Modified', 'अनुमति संशोधित हुई'),
      description: tr(
        `Updated module preference for role [${roleKey}]. Click Save Changes to persist.`,
        `भूमिका [${roleKey}] की मॉड्यूल प्राथमिकता अपडेट हुई। सहेजने के लिए परिवर्तन सहेजें पर क्लिक करें।`
      ),
      type: 'info',
    });
  };

  const handleSaveMatrix = async () => {
    setIsSavingMatrix(true);
    try {
      await apiClient.put('/permissions/policies/', {
        two_factor_enforced: twoFactorEnforced,
        session_timeout_minutes: sessionTimeout,
        ip_whitelist_cidrs: whitelistSubnet
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        role_matrix: permissions.map(({ key, schoolAdmin, schoolExecutive, teacher, student, parent }) => ({
          key,
          schoolAdmin,
          schoolExecutive,
          teacher,
          student,
          parent,
        })),
      });
      addNotification({
        title: tr('Permission Matrix Saved', 'अनुमति मैट्रिक्स सहेजा गया'),
        description: tr(
          'Institutional role matrix preferences persisted to backend security policy.',
          'संस्थागत भूमिका मैट्रिक्स प्राथमिकताएँ बैकएंड सुरक्षा नीति में सहेजी गईं।'
        ),
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: tr('Save Failed', 'सहेजने में विफल'),
        description: err instanceof Error ? err.message : tr('Unable to save role matrix.', 'रोल मैट्रिक्स सहेजने में असमर्थ।'),
        type: 'error',
      });
    } finally {
      setIsSavingMatrix(false);
    }
  };

  const handleSavePolicies = async () => {
    try {
      await apiClient.patch('/permissions/policies/', {
        two_factor_enforced: twoFactorEnforced,
        session_timeout_minutes: sessionTimeout,
        ip_whitelist_cidrs: whitelistSubnet
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setSavedPolicySnapshot({ twoFactorEnforced, sessionTimeout, whitelistSubnet });
      setIsEditingPolicies(false);
      addNotification({
        title: tr('Security Policies Saved', 'सुरक्षा नीतियाँ सहेजी गईं'),
        description: tr(
          'Network perimeter parameters and timeout policies persisted to backend.',
          'नेटवर्क परिधि पैरामीटर और सत्र टाइमआउट नीतियाँ बैकएंड में सहेजी गईं।'
        ),
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: tr('Save Failed', 'सहेजने में विफल'),
        description: err instanceof Error ? err.message : tr('Unable to persist security policy.', 'सुरक्षा नीति सहेजने में असमर्थ।'),
        type: 'error',
      });
    }
  };

  return (
    <VFPageContainer>
      {/* 1. Sleek Header Toolbar Box */}
      <VFPageToolbar>
        {/* Left: Back to Settings (Platform only) + Tabs */}
        <div className="flex items-center gap-2 flex-wrap">
          {isPlatformRole && (
            <Link to="/settings">
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 px-2.5 text-xs font-bold rounded-[4px]"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}
              >
                {isHindi ? 'सेटिंग्स' : 'Settings'}
              </VFButton>
            </Link>
          )}
          <VFTabs
            variant="pills"
            activeTabId={securityTab}
            onTabChange={(id) => setSecurityTab(id as 'executives' | 'permissions' | 'accounts')}
            items={[
              {
                id: 'executives',
                label: tr('Executive Control', 'एग्ज़ीक्यूटिव नियंत्रण'),
                icon: <Shield className="h-3.5 w-3.5" />,
              },
              ...(isPlatformRole
                ? [
                    {
                      id: 'permissions',
                      label: tr('Permissions & Delegation', 'अनुमतियाँ व प्रतिनिधिमंडल'),
                      icon: <Users className="h-3.5 w-3.5" />,
                    },
                    {
                      id: 'accounts',
                      label: tr('Roles & Accounts', 'भूमिकाएँ व खाते'),
                      icon: <UserCog className="h-3.5 w-3.5" />,
                    },
                  ]
                : []),
            ]}
          />
        </div>

        {/* Right Actions */}
        {isPlatformRole && securityTab === 'permissions' && (
          <div className="flex items-center gap-2 shrink-0">
            <VFButton
              size="sm"
              onClick={() => void handleSaveMatrix()}
              isLoading={isSavingMatrix}
              disabled={isSavingMatrix}
              className="h-8 px-3.5 text-xs font-bold rounded-[4px] shadow-xs"
              leftIcon={<Save className="h-3.5 w-3.5" />}
            >
              {t('action.saveChanges')}
            </VFButton>
          </div>
        )}
      </VFPageToolbar>

      {securityTab === 'executives' || !isPlatformRole ? (
        <ExecutiveControlPanel />
      ) : securityTab === 'accounts' ? (
        <AccountOperationsPanel />
      ) : (
        <>

      {/* 3. Role-Based Module Permission Matrix */}
      <VFCard
        title={
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-[4px] bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/30">
              <Users className="h-3.5 w-3.5" />
            </div>
            <span>{tr('Enterprise 8-Role Authorization Matrix', 'एंटरप्राइज 8-भूमिका ऑथराइजेशन मैट्रिक्स')}</span>
          </div>
        }
        description={tr(
          'Platform Tier (PLATFORM_ADMIN / PLATFORM_EXECUTIVE) and Demo showcase access (DEMO — all modules) are code-enforced (read-only). Toggle school/teacher/portal preferences and click Save Changes; per-teacher division permissions are additionally enforced by Scoped Staff Responsibilities below.',
          'प्लेटफ़ॉर्म टियर (PLATFORM_ADMIN / PLATFORM_EXECUTIVE) और डेमो एक्सेस (DEMO — सभी मॉड्यूल) कोड द्वारा नियंत्रित हैं (केवल पढ़ने योग्य)। स्कूल/शिक्षक/पोर्टल प्राथमिकताएँ टॉगल कर सहेजें; प्रत्येक शिक्षक की डिवीजन अनुमतियाँ नीचे स्कोप्ड दायित्वों द्वारा भी लागू होती हैं।'
        )}
        className="bg-slate-50 border-border/90"
        bodyClassName="p-0 overflow-hidden"
      >
        <VFTable containerClassName="border-0 rounded-none">
          <VFTableHead className="bg-white">
            <VFTableRow>
              <VFTableHeaderCell sticky={false}>{tr('Core Portal Module', 'ERP मॉड्यूल्स')}</VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('Platform Admin', 'प्लेटफ़ॉर्म एडमिन')}</span>
                  <span className="text-[9px] text-muted-foreground font-mono">PLATFORM_ADMIN · {tr('locked', 'लॉक्ड')}</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('Platform Exec', 'प्लेटफ़ॉर्म एक्स.')}</span>
                  <span className="text-[9px] text-muted-foreground font-mono">PLATFORM_EXECUTIVE · {tr('locked', 'लॉक्ड')}</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('School Admin', 'स्कूल एडमिन')}</span>
                  <span className="text-[9px] text-primary font-mono font-bold">SCHOOL_ADMIN</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('School Exec', 'स्कूल एक्स.')}</span>
                  <span className="text-[9px] text-amber-700 font-mono">SCHOOL_EXECUTIVE</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('Teacher', 'शिक्षक')}</span>
                  <span className="text-[9px] text-purple-700 font-mono">TEACHER</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('Student', 'छात्र')}</span>
                  <span className="text-[9px] text-sky-700 font-mono">STUDENT</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('Parent', 'अभिभावक')}</span>
                  <span className="text-[9px] text-blue-700 font-mono">PARENT</span>
                </div>
              </VFTableHeaderCell>
              <VFTableHeaderCell sticky={false} align="center">
                <div className="flex flex-col items-center leading-tight">
                  <span>{tr('Demo', 'डेमो')}</span>
                  <span className="text-[9px] text-emerald-700 font-mono">DEMO · {tr('locked', 'लॉक्ड')}</span>
                </div>
              </VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {permissions.map((row, idx) => (
              <VFTableRow key={row.key} className="hover:bg-slate-100">
                <VFTableCell className="font-bold text-foreground">
                  {isHindi ? row.moduleHi : row.moduleEn}
                </VFTableCell>

                {/* PLATFORM_ADMIN (code-enforced read-only) */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    disabled
                    className="h-5 w-5 rounded-[3px] bg-emerald-500/20 text-emerald-700 border border-emerald-500/40 inline-flex items-center justify-center cursor-not-allowed"
                    title={tr('PLATFORM_ADMIN privileges are code-enforced (immutable root governance).', 'PLATFORM_ADMIN अधिकार कोड द्वारा नियंत्रित हैं।')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </button>
                </VFTableCell>

                {/* PLATFORM_EXECUTIVE (code-enforced read-only) */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    disabled
                    className="h-5 w-5 rounded-[3px] bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 inline-flex items-center justify-center cursor-not-allowed"
                    title={tr('PLATFORM_EXECUTIVE tier permissions are code-enforced.', 'PLATFORM_EXECUTIVE टियर अनुमतियाँ कोड द्वारा नियंत्रित हैं।')}
                  >
                    {row.platformExecutive && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>

                {/* SCHOOL_ADMIN */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    onClick={() => handleTogglePermission(idx, 'schoolAdmin')}
                    className={`h-5 w-5 rounded-[3px] border inline-flex items-center justify-center cursor-pointer transition-colors ${
                      row.schoolAdmin
                        ? 'bg-primary/20 text-primary border-primary/40'
                        : 'bg-white text-muted-foreground/40 border-border/60 hover:border-border'
                    }`}
                  >
                    {row.schoolAdmin && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>

                {/* SCHOOL_EXECUTIVE */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    onClick={() => handleTogglePermission(idx, 'schoolExecutive')}
                    className={`h-5 w-5 rounded-[3px] border inline-flex items-center justify-center cursor-pointer transition-colors ${
                      row.schoolExecutive
                        ? 'bg-amber-500/20 text-amber-700 border-amber-500/40'
                        : 'bg-white text-muted-foreground/40 border-border/60 hover:border-border'
                    }`}
                  >
                    {row.schoolExecutive && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>

                {/* TEACHER */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    onClick={() => handleTogglePermission(idx, 'teacher')}
                    className={`h-5 w-5 rounded-[3px] border inline-flex items-center justify-center cursor-pointer transition-colors ${
                      row.teacher
                        ? 'bg-purple-500/20 text-purple-700 border-purple-500/40'
                        : 'bg-white text-muted-foreground/40 border-border/60 hover:border-border'
                    }`}
                  >
                    {row.teacher && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>

                {/* STUDENT */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    onClick={() => handleTogglePermission(idx, 'student')}
                    className={`h-5 w-5 rounded-[3px] border inline-flex items-center justify-center cursor-pointer transition-colors ${
                      row.student
                        ? 'bg-sky-500/20 text-sky-700 border-sky-500/40'
                        : 'bg-white text-muted-foreground/40 border-border/60 hover:border-border'
                    }`}
                  >
                    {row.student && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>

                {/* PARENT */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    onClick={() => handleTogglePermission(idx, 'parent')}
                    className={`h-5 w-5 rounded-[3px] border inline-flex items-center justify-center cursor-pointer transition-colors ${
                      row.parent
                        ? 'bg-blue-500/20 text-blue-700 border-blue-500/40'
                        : 'bg-white text-muted-foreground/40 border-border/60 hover:border-border'
                    }`}
                  >
                    {row.parent && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>

                {/* DEMO (code-enforced all-modules showcase) */}
                <VFTableCell align="center">
                  <button
                    type="button"
                    disabled
                    className="h-5 w-5 rounded-[3px] bg-emerald-500/20 text-emerald-700 border border-emerald-500/40 inline-flex items-center justify-center cursor-not-allowed"
                    title={tr('DEMO grants code-enforced interactive access across all modules.', 'DEMO सभी मॉड्यूल में कोड-नियंत्रित पूर्ण पहुँच प्रदान करता है।')}
                  >
                    {row.demo && <CheckCircle2 className="h-3.5 w-3.5" />}
                  </button>
                </VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>

      {/* 4. Network Perimeter & Session Governance */}
      <VFCard
        title={
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-[4px] bg-blue-500/15 text-blue-700 flex items-center justify-center shrink-0 border border-blue-500/30">
              <Sliders className="h-3.5 w-3.5" />
            </div>
            <span>{tr('Network Perimeter & Session Governance', 'नेटवर्क परिधि व सत्र सुरक्षा शासन')}</span>
          </div>
        }
        description={tr(
          'Enforce two-factor authentication, customize session auto-timeout, and configure IP CIDR whitelist.',
          'दो-चरणीय प्रमाणीकरण लागू करें, सत्र ऑटो-टाइमआउट तय करें और IP CIDR व्हाइटलिस्ट कॉन्फ़िगर करें।'
        )}
        actions={
          <div className="flex items-center gap-2">
            {isEditingPolicies && (
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => {
                  setTwoFactorEnforced(savedPolicySnapshot.twoFactorEnforced);
                  setSessionTimeout(savedPolicySnapshot.sessionTimeout);
                  setWhitelistSubnet(savedPolicySnapshot.whitelistSubnet);
                  setIsEditingPolicies(false);
                }}
                className="h-8 px-3 text-xs rounded-[4px]"
              >
                {t('action.cancel')}
              </VFButton>
            )}
            <VFButton
              size="sm"
              variant={isEditingPolicies ? 'primary' : 'outline'}
              onClick={() => {
                if (isEditingPolicies) {
                  void handleSavePolicies();
                } else {
                  setIsEditingPolicies(true);
                }
              }}
              className="h-8 px-3 text-xs rounded-[4px]"
            >
              {isEditingPolicies
                ? tr('Save Parameters', 'पैरामीटर सहेजें')
                : tr('Edit Security Parameters', 'सुरक्षा पैरामीटर संपादित करें')}
            </VFButton>
          </div>
        }
        className="bg-slate-50 border-border/90"
        bodyClassName="p-2"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {/* 2FA Policy */}
          <div className="p-2 rounded-[4px] bg-white border border-border/80 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                {tr('Two-Factor Authentication (2FA)', 'दो-चरणीय प्रमाणीकरण (2FA)')}
              </label>
              <VFBadge variant={twoFactorEnforced ? 'success' : 'outline'} className="text-[10px] font-bold">
                {twoFactorEnforced ? tr('Active', 'सक्रिय') : tr('Disabled', 'निष्क्रिय')}
              </VFBadge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {tr(
                'Mandatory for Platform Administrators, Department Heads, and Bursar Accounts on new device logins.',
                'नए डिवाइस लॉगिन पर प्लेटफ़ॉर्म एडमिन, विभागाध्यक्षों और लेखा खातों के लिए अनिवार्य।'
              )}
            </p>
            {isEditingPolicies && (
              <div className="pt-2">
                <VFCheckbox
                  label={tr('Enforce 2FA globally', 'सभी के लिए 2FA लागू करें')}
                  checked={twoFactorEnforced}
                  onChange={(e) => setTwoFactorEnforced(e.target.checked)}
                />
              </div>
            )}
          </div>

          {/* Inactivity Auto-Logout */}
          <div className="p-2 rounded-[4px] bg-white border border-border/80 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                {tr('Inactivity Session Timeout', 'निष्क्रियता सत्र टाइमआउट')}
              </label>
              <span className="font-mono font-bold text-primary text-xs">
                {sessionTimeout} {tr('Minutes', 'मिनट')}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {tr(
                'Automatically terminates idle browser sessions to prevent unauthorized physical terminal access.',
                'अनधिकृत टर्मिनल एक्सेस रोकने के लिए निष्क्रिय ब्राउज़र सत्र को स्वतः समाप्त करता है।'
              )}
            </p>
            {isEditingPolicies && (
              <div className="pt-1">
                <input
                  type="range"
                  min="5"
                  max="120"
                  step="5"
                  value={sessionTimeout}
                  onChange={(e) => setSessionTimeout(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 rounded-[2px] appearance-none cursor-pointer accent-primary"
                />
                <div className="flex justify-between text-[10px] text-muted-foreground font-mono mt-1">
                  <span>5m</span>
                  <span>30m</span>
                  <span>60m</span>
                  <span>120m</span>
                </div>
              </div>
            )}
          </div>

          {/* IP Whitelisting Subnet */}
          <div className="p-2 rounded-[4px] bg-white border border-border/80 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground">
                {tr('Campus IP Whitelist Subnet', 'कैंपस IP व्हाइटलिस्ट सबनेट')}
              </label>
              <VFBadge variant={whitelistSubnet.trim() ? 'warning' : 'outline'} className="text-[10px] font-mono">
                {whitelistSubnet.trim() ? tr('Restricted', 'सीमित') : tr('Unrestricted', 'असीमित')}
              </VFBadge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {tr(
                'Restricts financial fee disbursement and master grade publishing to registered institutional static IPs.',
                'वित्तीय शुल्क वितरण और मुख्य ग्रेड प्रकाशन को पंजीकृत संस्थागत स्टैटिक IP तक सीमित करता है।'
              )}
            </p>
            {isEditingPolicies ? (
              <VFInput
                value={whitelistSubnet}
                onChange={(e) => setWhitelistSubnet(e.target.value)}
                placeholder={tr('e.g. 103.21.244.0/24 (leave blank for any IP)', 'जैसे 103.21.244.0/24 (किसी भी IP के लिए खाली छोड़ें)')}
                className="h-8 text-xs font-mono"
              />
            ) : (
              <code className="px-2.5 py-1 rounded-[3px] bg-slate-50 border border-border/60 text-foreground font-mono text-xs block">
                {whitelistSubnet.trim() || tr('Unrestricted (Any IP)', 'असीमित (कोई भी IP)')}
              </code>
            )}
          </div>
        </div>
      </VFCard>

      {/* 5. Active Scoped Staff Responsibilities (Live RBAC Assignments) */}
      <VFCard
        title={tr('Scoped Staff Responsibilities', 'स्कोप्ड स्टाफ दायित्व')}
        description={tr('Live division-level access grants persisted in backend RBAC.', 'बैकएंड RBAC में सहेजे गए लाइव डिवीजन-स्तरीय एक्सेस अनुदान।')}
        className="bg-slate-50 border-border/90"
        bodyClassName="p-2"
      >
        {liveResponsibilities.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {tr('No scoped staff responsibility assignments found.', 'कोई स्कोप्ड स्टाफ दायित्व असाइनमेंट नहीं मिला।')}
          </p>
        ) : (
          <div className="divide-y divide-border/60 border border-border/70 rounded-[4px] bg-white">
            {liveResponsibilities.map((resp) => (
              <div key={resp.id} className="p-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-foreground truncate">
                    {resp.staff_name || tr('Staff Member', 'स्टाफ सदस्य')} · <span className="text-primary font-mono">{resp.work_division}</span>
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {tr('Actions', 'कार्य')}: {resp.actions.join(', ')}{resp.notes ? ` · ${resp.notes}` : ''}
                  </p>
                </div>
                <VFButton
                  size="sm"
                  variant="danger"
                  onClick={() => setPendingRevokeId(resp.id)}
                  className="shrink-0"
                >
                  {tr('Revoke', 'निरस्त करें')}
                </VFButton>
              </div>
            ))}
          </div>
        )}
      </VFCard>

      <VFConfirmDialog
        variant="danger"
        isOpen={Boolean(pendingRevokeId)}
        onClose={() => {
          if (!isRevoking) setPendingRevokeId(null);
        }}
        onConfirm={() => {
          if (pendingRevokeId) void handleRevokeResponsibility(pendingRevokeId);
        }}
        title={tr('Revoke Scoped Responsibility', 'स्कोप्ड दायित्व निरस्त करें')}
        description={(() => {
          const target = liveResponsibilities.find((r) => r.id === pendingRevokeId);
          return target
            ? tr(
                `Revoke ${target.work_division} access for ${target.staff_name || 'Staff Member'}?`,
                `क्या आप ${target.staff_name || 'स्टाफ सदस्य'} के लिए ${target.work_division} एक्सेस निरस्त करना चाहते हैं?`
              )
            : tr('Revoke this scoped staff responsibility?', 'क्या आप यह स्कोप्ड स्टाफ दायित्व निरस्त करना चाहते हैं?');
        })()}
        confirmLabel={tr('Confirm Revoke', 'निरस्त करने की पुष्टि करें')}
        cancelLabel={t('action.cancel')}
        isLoading={isRevoking}
      />
        </>
      )}
    </VFPageContainer>
  );
}
