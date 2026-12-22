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
  VFPageHeader,
  cn,
} from '@vidyafloww/ui';
import {
  BookOpen,
  Building2,
  Check,
  Languages,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { apiClient, extractApiList, getAuthToken } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  getUserTierLabel,
  getUserTypeLabel,
} from '@vidyafloww/constants';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

export const Route = createFileRoute('/profile')({
  component: ProfilePage,
});

function ProfilePage() {
  const {
    currentUser,
    activeMembership,
    memberships,
    branches,
    activeBranchId,
    activeSession,
    switchActiveMembership,
    clearAuthSession,
    setLanguage,
    addNotification,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const navigate = useNavigate();

  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [assignedPeriods, setAssignedPeriods] = React.useState<
    Array<{ id: string; class_section_label?: string; subject_name?: string }>
  >([]);

  const userType = activeMembership?.user_type || currentUser?.user_type || 'STAFF';
  const isTeacher = userType === 'STAFF';

  React.useEffect(() => {
    document.title = (isHindi ? 'प्रोफ़ाइल' : 'My Profile') + ' – VidyaFloww';
  }, [isHindi]);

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
  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = getUserTypeLabel(userType);
  const tierLabel = getUserTierLabel(userType);
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;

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
      title: isHindi ? 'भूमिका बदली गई' : 'Role Switched',
      description: isHindi
        ? `अब ${getUserTypeLabel(next.user_type)} के रूप में सक्रिय।`
        : `Now viewing workspace as ${getUserTypeLabel(next.user_type)}.`,
      type: 'info',
    });
    navigate({ to: '/' });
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
        title: isHindi ? 'साइन आउट किया गया' : 'Signed Out',
        description: isHindi
          ? 'VidyaFlow से सफलतापूर्वक साइन आउट हो गए।'
          : 'Safely signed out of VidyaFlow.',
        type: 'info',
      });
      navigate({ to: '/login' });
    }
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageHeader
        className="shrink-0 pb-1"
        title={isHindi ? 'मेरी प्रोफ़ाइल' : 'My Profile'}
        description={
          isHindi
            ? 'खाता विवरण, भाषा प्राथमिकता, भूमिका नियंत्रण और सत्र सुरक्षा।'
            : 'Account details, language preference, assigned roles, and session control.'
        }
      />

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        <div className="max-w-4xl grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Identity Card */}
          <VFCard className="lg:col-span-2 rounded-[4px] border-border/80 bg-card shadow-xs" bodyClassName="p-5 space-y-5">
            <div className="flex items-center gap-4">
              <VFAvatar
                fallback={displayName}
                className="h-16 w-16 text-xl font-black rounded-[4px] bg-orange-50 text-orange-700 border border-orange-200 shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <h2 className="text-lg font-black text-foreground truncate">{displayName}</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <VFBadge variant="warning" className="rounded-[3px] text-[11px] font-bold">
                    {roleLabel}
                  </VFBadge>
                  <VFBadge variant="outline" className="rounded-[3px] text-[11px]">
                    {tierLabel}
                  </VFBadge>
                  {currentUser?.is_verified && (
                    <VFBadge variant="success" className="rounded-[3px] text-[11px]">
                      <UserCheck className="h-3 w-3 mr-1" />
                      {isHindi ? 'सत्यापित' : 'Verified'}
                    </VFBadge>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
              <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  {isHindi ? 'ईमेल' : 'Email'}
                </p>
                <p className="text-xs font-semibold text-foreground break-all">
                  {currentUser?.email || '—'}
                </p>
              </div>

              <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  {isHindi ? 'फ़ोन' : 'Phone'}
                </p>
                <p className="text-xs font-semibold text-foreground font-mono">
                  {currentUser?.phone || '—'}
                </p>
              </div>

              <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" />
                  {isHindi ? 'संस्थान व शाखा' : 'School & Campus'}
                </p>
                <p className="text-xs font-semibold text-foreground truncate">
                  {activeMembership?.school_name || activeMembership?.tenant_name || '—'}
                  {activeBranch ? ` · ${activeBranch.code}` : ''}
                </p>
              </div>

              <div className="p-3 rounded-[4px] border border-border bg-slate-50/70 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {isHindi ? 'सक्रिय सत्र' : 'Active Session'}
                </p>
                <p className="text-xs font-bold text-emerald-700 font-mono">{activeSession}</p>
              </div>
            </div>
          </VFCard>

          {/* Language & Session Card */}
          <VFCard
            title={
              <span className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-primary" />
                {isHindi ? 'प्राथमिकताएं व सत्र' : 'Preferences & Session'}
              </span>
            }
            className="rounded-[4px] border-border/80 bg-card shadow-xs"
            bodyClassName="p-4 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">
                {isHindi ? 'भाषा चुनें' : 'Display Language'}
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

            <div className="pt-4 border-t border-border space-y-2">
              <p className="text-xs text-muted-foreground">
                {isHindi
                  ? 'इस डिवाइस से अपना सत्र समाप्त करने के लिए साइन आउट करें।'
                  : 'End your active session safely on this device.'}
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
                  {isHindi ? 'निर्धारित कक्षाएँ एवं विषय' : 'Assigned Classes & Subjects'}
                </span>
              }
              className="lg:col-span-3 rounded-[4px] border-border/80 bg-card shadow-xs"
              bodyClassName="p-4"
            >
              {assignedClasses.length === 0 && assignedSubjects.length === 0 ? (
                <VFEmptyState
                  compact
                  icon={<BookOpen className="h-4 w-4" />}
                  title={isHindi ? 'कोई कक्षा निर्धारित नहीं' : 'No classes assigned yet'}
                  description={
                    isHindi
                      ? 'स्कूल एडमिन द्वारा टाइमटेबल आवंटित करने पर आपकी कक्षाएँ यहाँ दिखेंगी।'
                      : 'Classes and subjects assigned to you by the School Admin will appear here.'
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      {isHindi ? 'कक्षाएँ' : 'Classes'}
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
                      {isHindi ? 'विषय' : 'Subjects'}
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
                  {isHindi ? 'अनुमत भूमिका बदलें' : 'Switch Workspace Role'}
                </span>
              }
              className="lg:col-span-3 rounded-[4px] border-border/80 bg-card shadow-xs"
              bodyClassName="p-4 space-y-3"
            >
              <p className="text-xs text-muted-foreground">
                {isHindi
                  ? 'आपके खाते को निम्न भूमिकाओं की अनुमति दी गई है। अतिरिक्त कार्य करने के लिए अपनी भूमिका चुनें।'
                  : 'Your account has permission for the roles below. Switch roles when assigned tasks outside your current workspace.'}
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
      </div>

      {/* Logout Confirmation Dialog */}
      <VFDialog
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        title={t('action.signOut') + '?'}
        description={
          isHindi
            ? 'क्या आप लॉग आउट करना चाहते हैं? आप अपने क्रेडेंशियल्स से कभी भी वापस साइन इन कर सकते हैं।'
            : 'Are you sure you want to sign out? You can sign back in anytime with your institutional credentials.'
        }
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
              {isLoggingOut ? (isHindi ? 'साइन आउट हो रहा है...' : 'Signing out...') : t('action.signOut')}
            </VFButton>
          </div>
        }
      >
        <div className="p-3.5 rounded-[4px] bg-slate-50 border border-border text-xs text-muted-foreground space-y-1">
          <p>
            {isHindi ? 'उपयोगकर्ता:' : 'User:'}{' '}
            <strong className="text-foreground">{displayName}</strong> ({roleLabel} · {tierLabel})
          </p>
          <p>
            {isHindi ? 'एकेडमिक वर्ष:' : 'Academic Year:'}{' '}
            <strong className="text-emerald-700 font-mono">{activeSession}</strong>
          </p>
        </div>
      </VFDialog>
    </VFPageContainer>
  );
}
