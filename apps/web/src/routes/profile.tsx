import * as React from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  VFAvatar,
  VFBadge,
  VFButton,
  VFCard,
  VFDialog,
  VFEmptyState,
  VFPageContainer,
  VFPageToolbar,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  GraduationCap,
  IdCard,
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
  getUserTierLabel,
  getUserTypeLabel,
} from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { StaffIdCardPanel } from '../components/profile/StaffIdCardPanel';
import { MySalaryPanel } from '../components/profile/MySalaryPanel';
import {
  formatDisplayDate,
  type MyPayslip,
  type MyStaffProfile,
} from '../components/profile/types';

export const Route = createFileRoute('/profile')({
  component: ProfilePage,
});

type ProfileTab = 'profile' | 'id-card' | 'salary';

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

  const [activeTab, setActiveTab] = React.useState<ProfileTab>('profile');
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [assignedPeriods, setAssignedPeriods] = React.useState<
    Array<{ id: string; class_section_label?: string; subject_name?: string }>
  >([]);
  const [staffProfile, setStaffProfile] = React.useState<MyStaffProfile | null>(null);
  const [payslips, setPayslips] = React.useState<MyPayslip[]>([]);
  const [isLoadingStaffData, setIsLoadingStaffData] = React.useState(false);

  const userType = activeMembership?.user_type || currentUser?.user_type || 'STAFF';
  const isTeacher = userType === 'STAFF';
  const isStaffMember =
    userType === 'STAFF' || userType === 'SCHOOL_ADMIN' || userType === 'SCHOOL_EXECUTIVE';

  React.useEffect(() => {
    document.title = tr('My Profile', 'प्रोफ़ाइल') + ' – VidyaFloww';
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
    'VidyaFloww School';
  const branchName = staffProfile?.branch_name || activeBranch?.name || '';
  const branchCode = staffProfile?.branch_code || activeBranch?.code || '';
  const branchCity = staffProfile?.branch_city || activeBranch?.city || schoolProfile.city || '';

  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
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
            id: 'salary' as ProfileTab,
            label: tr('My Salary', 'मेरा वेतन'),
            icon: <Wallet className="h-3.5 w-3.5" />,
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
          'Safely signed out of VidyaFlow.',
          'VidyaFlow से सफलतापूर्वक साइन आउट हो गए।'
        ),
        type: 'info',
      });
      navigate({ to: '/login' });
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border/80 bg-slate-100 p-0.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap',
                  active
                    ? 'bg-white text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === 'salary' && payslips.length > 0 && (
                  <span className="ml-0.5 rounded-[3px] bg-slate-100 px-1.5 py-0.2 text-[10px] font-mono text-foreground">
                    {payslips.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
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
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">
                    {tr('Display Language', 'भाषा चुनें')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleLanguageChange('en')}
                      className={cn(
                        'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                        lang === 'en'
                          ? 'bg-orange-50 border-orange-300 text-orange-800'
                          : 'bg-white border-border text-muted-foreground hover:bg-slate-50'
                      )}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLanguageChange('hi')}
                      className={cn(
                        'h-9 rounded-[4px] border text-xs font-bold transition-colors cursor-pointer',
                        lang === 'hi'
                          ? 'bg-orange-50 border-orange-300 text-orange-800'
                          : 'bg-white border-border text-muted-foreground hover:bg-slate-50'
                      )}
                    >
                      हिन्दी
                    </button>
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
                bodyClassName="p-4"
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
                bodyClassName="p-4 space-y-3"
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
    </VFPageContainer>
  );
}
