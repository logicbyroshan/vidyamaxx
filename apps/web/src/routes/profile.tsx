import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCard,
  VFDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFPageContainer,
  VFPageToolbar,
  VFTabs,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  Edit3,
  GraduationCap,
  IdCard,
  KeyRound,
  Languages,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserCircle2,
  Wallet,
} from 'lucide-react';
import { apiClient, extractApiList, getAuthToken } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  ROLES,
  getEffectiveRoles,
  getUserTierLabel,
  getUserTypeLabel,
} from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { StaffIdCardPanel } from '../components/profile/StaffIdCardPanel';
import { MySalaryPanel } from '../components/profile/MySalaryPanel';
import { MyAttendancePanel } from '../components/profile/MyAttendancePanel';
import {
  formatDisplayDate,
  type MyPayslip,
  type MyStaffProfile,
} from '../components/profile/types';

export const Route = createFileRoute('/profile')({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
    ...(typeof search.tab === 'string' ? { tab: search.tab } : {}),
  }),
  component: ProfilePage,
});

type ProfileTab = 'profile' | 'id-card' | 'attendance' | 'salary';

function ProfilePage() {
  const {
    currentUser,
    activeMembership,
    memberships,
    branches,
    activeBranchId,
    activeSession,
    schoolProfile,
    switchActiveMembership,
    clearAuthSession,
    setLanguage,
    addNotification,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const navigate = useNavigate();

  const { tab: searchTab } = Route.useSearch();
  const [activeTab, setActiveTab] = React.useState<ProfileTab>(() =>
    searchTab === 'attendance' || searchTab === 'id-card' || searchTab === 'salary' ? searchTab : 'profile'
  );
  React.useEffect(() => {
    if (searchTab === 'attendance' || searchTab === 'id-card' || searchTab === 'salary' || searchTab === 'profile') {
      setActiveTab(searchTab);
    }
  }, [searchTab]);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [isPasswordOpen, setIsPasswordOpen] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [isSavingProfile, setIsSavingProfile] = React.useState(false);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [isSavingPassword, setIsSavingPassword] = React.useState(false);
  const [profileFormError, setProfileFormError] = React.useState<string | null>(null);
  const [passwordFormError, setPasswordFormError] = React.useState<string | null>(null);
  const [assignedPeriods, setAssignedPeriods] = React.useState<
    Array<{ id: string; class_section_label?: string; subject_name?: string }>
  >([]);
  const [staffProfile, setStaffProfile] = React.useState<MyStaffProfile | null>(null);
  const [payslips, setPayslips] = React.useState<MyPayslip[]>([]);
  const [isLoadingStaffData, setIsLoadingStaffData] = React.useState(false);

  const effectiveRoles = getEffectiveRoles(activeMembership, memberships);
  const userType = activeMembership?.user_type || currentUser?.user_type || ROLES.TEACHER;
  const isTeacher =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER)
      : userType === ROLES.TEACHER;
  const isStaffMember =
    effectiveRoles.length > 0
      ? effectiveRoles.includes(ROLES.TEACHER) ||
        effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
        effectiveRoles.includes(ROLES.PRINCIPAL) ||
        effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE)
      : userType === ROLES.TEACHER ||
        userType === ROLES.SCHOOL_ADMIN ||
        userType === ROLES.PRINCIPAL ||
        userType === ROLES.SCHOOL_EXECUTIVE;

  React.useEffect(() => {
    document.title = tr('My Profile', 'प्रोफ़ाइल') + ' – AdarshFlow';
  }, [isHindi]);

  const loadMyStaffData = React.useCallback(async () => {
    if (!isStaffMember || !activeMembership?.school_id) {
      setStaffProfile(null);
      setPayslips([]);
      return;
    }
    setIsLoadingStaffData(true);
    try {
      const res = await apiClient.get<{
        staff_profile?: MyStaffProfile | null;
        payslips?: MyPayslip[];
        data?: { staff_profile?: MyStaffProfile | null; payslips?: MyPayslip[] };
      }>(API_ENDPOINTS.STAFF.MY_PROFILE);
      const payload = res.data?.data ?? res.data;
      setStaffProfile(payload?.staff_profile ?? null);
      setPayslips(Array.isArray(payload?.payslips) ? payload.payslips : []);
    } catch {
      setStaffProfile(null);
      setPayslips([]);
    } finally {
      setIsLoadingStaffData(false);
    }
  }, [isStaffMember, activeMembership?.school_id]);

  React.useEffect(() => {
    void loadMyStaffData();
  }, [loadMyStaffData]);

  React.useEffect(() => {
    if (!isTeacher || !activeMembership?.school_id) {
      setAssignedPeriods([]);
      return;
    }
    let active = true;
    apiClient
      .get(API_ENDPOINTS.TIMETABLE.ENTRIES)
      .then((res) => {
        if (!active) return;
        setAssignedPeriods(
          extractApiList<{ id: string; class_section_label?: string; subject_name?: string }>(res)
        );
      })
      .catch(() => {
        if (active) setAssignedPeriods([]);
      });
    return () => {
      active = false;
    };
  }, [isTeacher, activeMembership?.school_id]);

  const assignedClasses = React.useMemo(
    () =>
      Array.from(
        new Set(
          assignedPeriods
            .map((p) => (p.class_section_label || '').trim())
            .filter(Boolean)
        )
      ),
    [assignedPeriods]
  );
  const assignedSubjects = React.useMemo(
    () =>
      Array.from(
        new Set(
          assignedPeriods
            .map((p) => (p.subject_name || '').trim())
            .filter(Boolean)
        )
      ),
    [assignedPeriods]
  );

  const displayName = staffProfile?.full_name || currentUser?.full_name || 'Authenticated User';
  const roleLabel = getUserTypeLabel(userType);
  const tierLabel = getUserTierLabel(userType);
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const schoolName =
    staffProfile?.school_name ||
    activeMembership?.school_name ||
    activeMembership?.tenant_name ||
    schoolProfile.name ||
    'AdarshFlow School';
  const branchName = staffProfile?.branch_name || activeBranch?.name || '';
  const branchCode = staffProfile?.branch_code || activeBranch?.code || '';
  const branchCity = staffProfile?.branch_city || activeBranch?.city || schoolProfile.city || '';

  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'profile',
      label: tr('Profile', 'प्रोफ़ाइल'),
      icon: <UserCircle2 className="h-3.5 w-3.5" />,
    },
    ...(isStaffMember
      ? [
          {
            id: 'id-card' as ProfileTab,
            label: tr('Staff ID Card', 'स्टाफ़ आईडी कार्ड'),
            icon: <IdCard className="h-3.5 w-3.5" />,
          },
          {
            id: 'attendance' as ProfileTab,
            label: tr('My Attendance', 'मेरी उपस्थिति'),
            icon: <UserCheck className="h-3.5 w-3.5" />,
          },
          {
            id: 'salary' as ProfileTab,
            label: tr('My Salary', 'मेरा वेतन'),
            icon: <Wallet className="h-3.5 w-3.5" />,
            badge: payslips.length > 0 ? payslips.length : undefined,
          },
        ]
      : []),
  ];

  const handleLanguageChange = (nextLang: 'en' | 'hi') => {
    if (nextLang === lang) return;
    setLanguage(nextLang);
    if (getAuthToken()) {
      apiClient.patch(API_ENDPOINTS.AUTH.ME, { preferences: { language: nextLang } }).catch(() => {});
    }
    addNotification({
      title: nextLang === 'hi' ? 'भाषा बदली गई' : 'Language Updated',
      description:
        nextLang === 'hi'
          ? 'प्लेटफ़ॉर्म भाषा हिन्दी सेट की गई।'
          : 'Platform language set to English.',
      type: 'info',
    });
  };

  const handleSwitchRole = (membershipId: string) => {
    const next = memberships.find((m) => m.id === membershipId);
    if (!next || next.id === activeMembership?.id) return;
    switchActiveMembership(next.id);
    addNotification({
      title: tr('Role Switched', 'भूमिका बदली गई'),
      description: isHindi
        ? `अब ${getUserTypeLabel(next.user_type)} के रूप में सक्रिय।`
        : `Now viewing workspace as ${getUserTypeLabel(next.user_type)}.`,
      type: 'info',
    });
    window.location.assign('/');
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await apiClient.post(API_ENDPOINTS.AUTH.LOGOUT);
    } catch {
      // Proceed to clear local session even if token already expired
    } finally {
      clearAuthSession();
      setIsLoggingOut(false);
      setIsLogoutModalOpen(false);
      addNotification({
        title: tr('Signed Out', 'साइन आउट किया गया'),
        description: tr(
          'Safely signed out of AdarshFlow.',
          'AdarshFlow से सफलतापूर्वक साइन आउट हो गए।'
        ),
        type: 'info',
      });
      navigate({ to: '/login' });
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <VFTabs
          variant="pills"
          activeTabId={activeTab}
          onTabChange={(id) => setActiveTab(id as ProfileTab)}
          items={tabs}
        />
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Edit3 className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditName(currentUser?.full_name || '');
              setEditPhone(currentUser?.phone || '');
              setProfileFormError(null);
              setIsEditOpen(true);
            }}
          >
            {tr('Edit Profile', 'प्रोफ़ाइल संपादित करें')}
          </VFButton>
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<KeyRound className="h-3.5 w-3.5" />}
            onClick={() => {
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              setPasswordFormError(null);
              setIsPasswordOpen(true);
            }}
          >
            {tr('Change Password', 'पासवर्ड बदलें')}
          </VFButton>
          {isStaffMember && (
            <VFButton
              variant="outline"
              size="sm"
              className="h-8 rounded-[4px]"
              disabled={isLoadingStaffData}
              leftIcon={<RefreshCw className={cn('h-3.5 w-3.5', isLoadingStaffData && 'animate-spin')} />}
              onClick={() => void loadMyStaffData()}
            >
              {tr('Refresh', 'रिफ़्रेश')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pb-2">
            {/* Identity Card */}
            <VFCard
              className="lg:col-span-2 rounded-[4px] border-border/80 bg-card shadow-xs"
              bodyClassName="p-5 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <VFAvatar
                    src={staffProfile?.avatar_url || undefined}
                    fallback={displayName}
                    className="h-16 w-16 text-xl font-black rounded-[4px] bg-orange-50 text-orange-700 border border-orange-200 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <h2 className="text-lg font-black text-foreground truncate">{displayName}</h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <VFBadge variant="warning" className="rounded-[3px] text-[11px] font-bold">
                        {staffProfile?.designation_title || roleLabel}
                      </VFBadge>
                      <VFBadge variant="outline" className="rounded-[3px] text-[11px]">
                        {tierLabel}
                      </VFBadge>
                      {staffProfile?.employee_code && (
                        <VFBadge variant="secondary" className="rounded-[3px] text-[11px] font-mono">
                          {staffProfile.employee_code}
                        </VFBadge>
                      )}
                      {currentUser?.is_verified && (
                        <VFBadge variant="success" className="rounded-[3px] text-[11px]">
                          <UserCheck className="h-3 w-3 mr-1" />
                          {tr('Verified', 'सत्यापित')}
                        </VFBadge>
                      )}
                    </div>
                  </div>
                </div>

                {isStaffMember && (
                  <VFButton
                    variant="outline"
                    size="sm"
                    className="rounded-[4px] font-bold"
                    leftIcon={<IdCard className="h-3.5 w-3.5" />}
                    onClick={() => setActiveTab('id-card')}
                  >
                    {tr('View Staff ID', 'स्टाफ़ आईडी देखें')}
                  </VFButton>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-border">
                {currentUser?.erp_id && (
                  <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('ERP ID', 'ईआरपी आईडी')}
                    </p>
                    <p className="text-xs font-semibold text-foreground font-mono">{currentUser.erp_id}</p>
                  </div>
                )}
                {currentUser?.username && (
                  <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Username', 'यूज़रनेम')}
                    </p>
                    <p className="text-xs font-semibold text-foreground font-mono">{currentUser.username}</p>
                  </div>
                )}
                <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5" />
                    {tr('Email', 'ईमेल')}
                  </p>
                  <p className="text-xs font-semibold text-foreground break-all">
                    {staffProfile?.email || currentUser?.email || '—'}
                  </p>
                </div>

                <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" />
                    {tr('Phone', 'फ़ोन')}
                  </p>
                  <p className="text-xs font-semibold text-foreground font-mono">
                    {staffProfile?.phone || currentUser?.phone || '—'}
                  </p>
                </div>

                <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5" />
                    {tr('School & Campus', 'संस्थान व शाखा')}
                  </p>
                  <p className="text-xs font-semibold text-foreground truncate">
                    {schoolName}
                    {branchCode ? ` · ${branchCode}` : ''}
                  </p>
                </div>

                <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Active Session', 'सक्रिय सत्र')}
                  </p>
                  <p className="text-xs font-bold text-emerald-700 font-mono">{activeSession}</p>
                </div>

                {isStaffMember && (
                  <>
                    <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {tr('Qualification', 'योग्यता')}
                      </p>
                      <p className="text-xs font-semibold text-foreground truncate">
                        {staffProfile?.qualification || '—'}
                      </p>
                    </div>

                    <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {tr('Joining Date', 'नियुक्ति तिथि')}
                      </p>
                      <p className="text-xs font-semibold text-foreground">
                        {formatDisplayDate(staffProfile?.joining_date, lang)}
                      </p>
                    </div>
                  </>
                )}
              </div>

              {staffProfile && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Department', 'विभाग')}
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {staffProfile.department_name || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Experience', 'अनुभव')}
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {staffProfile.experience_years
                        ? `${staffProfile.experience_years} ${tr('Years', 'वर्ष')}`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Staff Room / Desk', 'कक्ष संख्या')}
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {staffProfile.room_number || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Class Mentor', 'कक्षा अध्यापक')}
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {staffProfile.class_mentor_label || '—'}
                    </p>
                  </div>
                </div>
              )}
            </VFCard>

            {/* Language & Session Card */}
            <VFCard
              title={
                <span className="flex items-center gap-2">
                  <Languages className="h-4 w-4 text-primary" />
                  {tr('Preferences & Session', 'प्राथमिकताएं व सत्र')}
                </span>
              }
              className="rounded-[4px] border-border/80 bg-card shadow-xs"
              bodyClassName="p-4 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {tr('Display Language', 'भाषा चुनें')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <VFButton
                      type="button"
                      size="sm"
                      variant={lang === 'en' ? 'primary' : 'outline'}
                      onClick={() => handleLanguageChange('en')}
                    >
                      English
                    </VFButton>
                    <VFButton
                      type="button"
                      size="sm"
                      variant={lang === 'hi' ? 'primary' : 'outline'}
                      onClick={() => handleLanguageChange('hi')}
                    >
                      हिन्दी
                    </VFButton>
                  </div>
                </div>

                {isStaffMember && (
                  <div className="space-y-2 pt-3 border-t border-border">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Quick Records', 'त्वरित अभिलेख')}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('id-card')}
                        className="p-2.5 rounded-[4px] border border-border bg-slate-50/70 hover:bg-slate-100 transition-colors flex items-center justify-between text-xs font-semibold text-foreground cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <IdCard className="h-3.5 w-3.5 text-primary" />
                          {tr('Digital Staff ID Card', 'डिजिटल स्टाफ़ आईडी कार्ड')}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {staffProfile?.employee_code || 'PDF'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('salary')}
                        className="p-2.5 rounded-[4px] border border-border bg-slate-50/70 hover:bg-slate-100 transition-colors flex items-center justify-between text-xs font-semibold text-foreground cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Wallet className="h-3.5 w-3.5 text-primary" />
                          {tr('My Salary & Payslips', 'मेरा वेतन एवं वेतन पर्ची')}
                        </span>
                        <span className="text-[11px] text-muted-foreground font-mono">
                          {payslips.length}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-border space-y-2">
                <p className="text-xs text-muted-foreground">
                  {tr(
                    'End your active session safely on this device.',
                    'इस डिवाइस से अपना सत्र समाप्त करने के लिए साइन आउट करें।'
                  )}
                </p>
                <VFButton
                  variant="danger"
                  size="sm"
                  className="w-full rounded-[4px] font-bold"
                  leftIcon={<LogOut className="h-3.5 w-3.5" />}
                  onClick={() => setIsLogoutModalOpen(true)}
                >
                  {t('action.signOut')}
                </VFButton>
              </div>
            </VFCard>

            {/* Assigned Classes & Subjects (Teacher scope summary) */}
            {isTeacher && (
              <VFCard
                title={
                  <span className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-primary" />
                    {tr('Assigned Classes & Subjects', 'निर्धारित कक्षाएँ एवं विषय')}
                  </span>
                }
                className="lg:col-span-3 rounded-[4px] border-border/80 bg-card shadow-xs"
                bodyClassName="p-2.5"
              >
                {assignedClasses.length === 0 && assignedSubjects.length === 0 ? (
                  <VFEmptyState
                    compact
                    icon={<BookOpen className="h-4 w-4" />}
                    title={tr('No classes assigned yet', 'कोई कक्षा निर्धारित नहीं')}
                    description={tr(
                      'Classes and subjects assigned to you by the School Admin will appear here.',
                      'स्कूल एडमिन द्वारा टाइमटेबल आवंटित करने पर आपकी कक्षाएँ यहाँ दिखेंगी।'
                    )}
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {tr('Classes', 'कक्षाएँ')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {assignedClasses.map((cls) => (
                          <VFBadge key={cls} variant="primary" className="rounded-[4px] text-xs">
                            Class {cls}
                          </VFBadge>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {tr('Subjects', 'विषय')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {assignedSubjects.map((subj) => (
                          <VFBadge key={subj} variant="secondary" className="rounded-[4px] text-xs">
                            {subj}
                          </VFBadge>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </VFCard>
            )}

            {/* Switch Role — ONLY rendered when user holds more than 1 permitted role */}
            {memberships.length > 1 && (
              <VFCard
                title={
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    {tr('Switch Workspace Role', 'अनुमत भूमिका बदलें')}
                  </span>
                }
                className="lg:col-span-3 rounded-[4px] border-border/80 bg-card shadow-xs"
                bodyClassName="p-2.5 space-y-2"
              >
                <p className="text-xs text-muted-foreground">
                  {tr(
                    'Your account has permission for the roles below. Switch roles when assigned tasks outside your current workspace.',
                    'आपके खाते को निम्न भूमिकाओं की अनुमति दी गई है। अतिरिक्त कार्य करने के लिए अपनी भूमिका चुनें।'
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {memberships.map((m) => {
                    const isActive = m.id === activeMembership?.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSwitchRole(m.id)}
                        className={cn(
                          'p-3 rounded-[4px] border text-left transition-colors flex items-center justify-between gap-3 cursor-pointer',
                          isActive
                            ? 'bg-orange-50 border-orange-300 shadow-xs'
                            : 'bg-white border-border hover:bg-slate-50'
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-black text-foreground truncate">
                            {getUserTypeLabel(m.user_type)}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                            {m.school_name || m.tenant_name}
                          </p>
                        </div>
                        {isActive && (
                          <span className="h-6 w-6 rounded-[4px] bg-orange-100 border border-orange-300 text-orange-700 flex items-center justify-center shrink-0">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </VFCard>
            )}
          </div>
        )}

        {activeTab === 'id-card' && isStaffMember && (
          <div className="pb-2">
            <StaffIdCardPanel
              profile={staffProfile}
              fallbackName={displayName}
              fallbackRole={roleLabel}
              fallbackEmail={currentUser?.email || ''}
              fallbackPhone={currentUser?.phone || ''}
              schoolName={schoolName}
              branchName={branchName}
              branchCode={branchCode}
              branchCity={branchCity}
              activeSession={activeSession}
              classTeacherLabel={staffProfile?.class_mentor_label || ''}
              lang={lang}
            />
          </div>
        )}

        {activeTab === 'attendance' && isStaffMember && (
          <div className="pb-2">
            <MyAttendancePanel lang={lang} />
          </div>
        )}

        {activeTab === 'salary' && isStaffMember && (
          <div className="pb-2">
            <MySalaryPanel
              profile={staffProfile}
              payslips={payslips}
              isLoading={isLoadingStaffData}
              lang={lang}
            />
          </div>
        )}
      </div>

      {/* Logout Confirmation Dialog */}
      <VFDialog
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        title={t('action.signOut') + '?'}
        description={tr(
          'Are you sure you want to sign out? You can sign back in anytime with your institutional credentials.',
          'क्या आप लॉग आउट करना चाहते हैं? आप अपने क्रेडेंशियल्स से कभी भी वापस साइन इन कर सकते हैं।'
        )}
        className="max-w-md"
        footerActions={
          <div className="flex items-center justify-end gap-2.5 w-full">
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => setIsLogoutModalOpen(false)}
              className="rounded-[4px]"
            >
              {t('action.cancel')}
            </VFButton>
            <VFButton
              variant="danger"
              size="sm"
              disabled={isLoggingOut}
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              className="rounded-[4px] font-bold"
              onClick={() => void handleConfirmLogout()}
            >
              {isLoggingOut ? tr('Signing out...', 'साइन आउट हो रहा है...') : t('action.signOut')}
            </VFButton>
          </div>
        }
      >
        <div className="p-3.5 rounded-[4px] bg-slate-50 border border-border text-xs text-muted-foreground space-y-1">
          <p>
            {tr('User:', 'उपयोगकर्ता:')}{' '}
            <strong className="text-foreground">{displayName}</strong> ({roleLabel} · {tierLabel})
          </p>
          <p>
            {tr('Academic Year:', 'एकेडमिक वर्ष:')}{' '}
            <strong className="text-emerald-700 font-mono">{activeSession}</strong>
          </p>
        </div>
      </VFDialog>

      <VFDrawer
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title={tr('Edit Profile', 'प्रोफ़ाइल संपादित करें')}
        description={tr('Update your display name and contact phone number.', 'अपना नाम और संपर्क फ़ोन नंबर अपडेट करें।')}
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setIsEditOpen(false)}>
              {t('action.cancel')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              isLoading={isSavingProfile}
              onClick={async () => {
                if (!editName.trim()) {
                  setProfileFormError(tr('Full name is required.', 'पूरा नाम आवश्यक है।'));
                  return;
                }
                setProfileFormError(null);
                setIsSavingProfile(true);
                try {
                  const res = await apiClient.patch<{ user?: { full_name?: string; phone?: string } }>(
                    API_ENDPOINTS.AUTH.ME,
                    { full_name: editName.trim(), phone: editPhone.trim() },
                  );
                  const state = useGlobalStore.getState();
                  if (state.currentUser) {
                    state.setAuthSession({
                      user: {
                        ...state.currentUser,
                        full_name: res.data?.user?.full_name || editName.trim(),
                        phone: res.data?.user?.phone ?? editPhone.trim(),
                      },
                      activeMembership: state.activeMembership,
                      memberships: state.memberships,
                      responsibilities: state.responsibilities,
                    });
                  }
                  setIsEditOpen(false);
                  addNotification({
                    title: tr('Profile Updated', 'प्रोफ़ाइल अपडेट हो गई'),
                    description: tr('Your account details have been saved.', 'आपका विवरण सहेजा गया।'),
                    type: 'success',
                  });
                } catch {
                  setProfileFormError(tr('Could not update profile. Please try again.', 'प्रोफ़ाइल अपडेट नहीं हो सकी।'));
                } finally {
                  setIsSavingProfile(false);
                }
              }}
            >
              {tr('Save Changes', 'बदलाव सहेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-3 p-1">
          {profileFormError && (
            <div className="p-2.5 rounded-[4px] border border-rose-300 bg-rose-50 text-xs font-medium text-rose-800">
              {profileFormError}
            </div>
          )}
          <VFInput
            label={tr('Full Name *', 'पूरा नाम *')}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder={tr('Enter full name', 'पूरा नाम दर्ज करें')}
          />
          <VFInput
            label={tr('Phone Number', 'फ़ोन नंबर')}
            value={editPhone}
            onChange={(e) => setEditPhone(e.target.value)}
            placeholder="+91 98765 43210"
          />
        </div>
      </VFDrawer>

      <VFDrawer
        isOpen={isPasswordOpen}
        onClose={() => setIsPasswordOpen(false)}
        title={tr('Change Password', 'पासवर्ड बदलें')}
        description={tr('Choose a strong password of at least 8 characters.', 'कम से कम 8 अक्षरों का मजबूत पासवर्ड चुनें।')}
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setIsPasswordOpen(false)}>
              {t('action.cancel')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              isLoading={isSavingPassword}
              onClick={async () => {
                if (!currentPassword || !newPassword) {
                  setPasswordFormError(tr('All password fields are required.', 'सभी पासवर्ड फ़ील्ड आवश्यक हैं।'));
                  return;
                }
                if (newPassword !== confirmPassword) {
                  setPasswordFormError(tr('New passwords do not match.', 'नए पासवर्ड मेल नहीं खाते।'));
                  return;
                }
                setPasswordFormError(null);
                setIsSavingPassword(true);
                try {
                  await apiClient.post('/auth/password/change/', {
                    current_password: currentPassword,
                    new_password: newPassword,
                  });
                  setIsPasswordOpen(false);
                  addNotification({
                    title: tr('Password Changed', 'पासवर्ड बदल गया'),
                    description: tr('Your account password has been updated.', 'आपका पासवर्ड सफलतापूर्वक बदल गया।'),
                    type: 'success',
                  });
                } catch (err: unknown) {
                  const message = err instanceof Error ? err.message : tr('Password change failed.', 'पासवर्ड बदला नहीं जा सका।');
                  setPasswordFormError(message);
                } finally {
                  setIsSavingPassword(false);
                }
              }}
            >
              {tr('Update Password', 'पासवर्ड अपडेट करें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-3 p-1">
          {passwordFormError && (
            <div className="p-2.5 rounded-[4px] border border-rose-300 bg-rose-50 text-xs font-medium text-rose-800">
              {passwordFormError}
            </div>
          )}
          <VFInput
            type="password"
            label={tr('Current Password *', 'वर्तमान पासवर्ड *')}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
          <VFInput
            type="password"
            label={tr('New Password *', 'नया पासवर्ड *')}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />
          <VFInput
            type="password"
            label={tr('Confirm New Password *', 'नए पासवर्ड की पुष्टि करें *')}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
        </div>
      </VFDrawer>
    </VFPageContainer>
  );
}
