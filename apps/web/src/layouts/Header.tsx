import * as React from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Search,
  Calendar,
  ChevronDown,
  Check,
  PanelLeftClose,
  PanelLeftOpen,
  Languages,
  Sparkles,
  Building2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { cn, VFDialog, VFButton, VFSelect } from '@vidyafloww/ui';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import { API_ENDPOINTS, getUserTierLabel, getUserTypeLabel } from '@vidyafloww/constants';

interface HeaderProps {
  onSearchClick: () => void;
}

export function Header({ onSearchClick }: HeaderProps) {
  const {
    activeSession,
    setActiveSession,
    academicSessions,
    academicSessionRecords,
    branches,
    activeBranchId,
    setActiveBranch,
    sidebarExpanded,
    toggleSidebar,
    setLanguage,
    addNotification,
    toggleAIDrawer,
    isAIDrawerOpen,
    currentUser,
    activeMembership,
    memberships,
    switchActiveMembership,
    clearAuthSession,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi';
  const navigate = useNavigate();
  const [isSessionMenuOpen, setIsSessionMenuOpen] = React.useState(false);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = React.useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const sessionMenuRef = React.useRef<HTMLDivElement>(null);
  const branchMenuRef = React.useRef<HTMLDivElement>(null);
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const userType = activeMembership?.user_type || currentUser?.user_type || 'STAFF';
  const displayName = currentUser?.full_name || 'Authenticated User';
  const roleLabel = getUserTypeLabel(userType);
  const tierLabel = getUserTierLabel(userType);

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
        description: isHindi ? 'VidyaFlow से सफलतापूर्वक साइन आउट हो गए।' : 'Safely signed out of VidyaFlow.',
        type: 'info',
      });
      navigate({ to: '/login' });
    }
  };

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sessionMenuRef.current && !sessionMenuRef.current.contains(event.target as Node)) {
        setIsSessionMenuOpen(false);
      }
      if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
        setIsBranchMenuOpen(false);
      }
    };
    if (isSessionMenuOpen || isBranchMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSessionMenuOpen, isBranchMenuOpen]);

  return (
    <header className="h-[72px] border-b border-border bg-card flex items-center justify-between px-2.5 sm:px-3 sticky top-0 z-20 shrink-0 select-none">
      {/* Left: Sidebar Toggle + Academic Session Dropdown */}
      <div className="flex items-center gap-2.5">
        {/* Sidebar Toggle — same square box as Search/Notification buttons */}
        <button
          onClick={toggleSidebar}
          aria-expanded={sidebarExpanded}
          aria-label={sidebarExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
          className="text-slate-600 hover:text-slate-900 rounded-[4px] bg-white hover:bg-slate-50 border border-border transition-all duration-200 active:scale-95 outline-none cursor-pointer h-9 w-9 aspect-square flex items-center justify-center shadow-xs shrink-0"
          title={sidebarExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
        >
          {sidebarExpanded
            ? <PanelLeftClose className="h-4 w-4 transition-transform duration-200" />
            : <PanelLeftOpen className="h-4 w-4 transition-transform duration-200" />}
        </button>

        <div className="relative" ref={sessionMenuRef}>
          <button
            onClick={() => setIsSessionMenuOpen(!isSessionMenuOpen)}
            className="flex items-center justify-between gap-2 px-3 h-9 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-foreground shadow-xs transition-all cursor-pointer outline-none group"
            title={isHindi ? 'एकेडमिक वर्ष बदलें' : 'Switch Academic Year'}
          >
            <Calendar className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-slate-900 transition-colors" />
            <span className="text-sm font-bold text-foreground font-mono">
              {activeSession}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ml-0.5", isSessionMenuOpen && "rotate-180")} />
          </button>

          {/* Custom Animated Dropdown Menu */}
          {isSessionMenuOpen && (
            <div className="absolute left-0 mt-2 w-56 rounded-[4px] border border-border bg-white shadow-xl p-1.5 z-50 animate-scale-in space-y-1">
              <div className="px-2.5 py-1.5 border-b border-border/60 mb-1">
                <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                  {isHindi ? 'एकेडमिक वर्ष चुनें' : 'Academic Year'}
                </span>
              </div>
              {academicSessions.map((session) => {
                const isCurrent = session === activeSession;
                const rec = academicSessionRecords.find((r) => r.code === session);
                const isCurrentAY = rec ? rec.is_current : session === '2026-2027';
                return (
                  <button
                    key={session}
                    onClick={() => {
                      setActiveSession(session);
                      setIsSessionMenuOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between w-full px-2.5 py-1.5 rounded-[4px] text-sm transition-all cursor-pointer text-left font-semibold outline-none",
                      isCurrent
                        ? "bg-slate-100 text-foreground border border-border font-bold"
                        : "text-muted-foreground hover:text-foreground hover:bg-slate-50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-4 flex items-center justify-center shrink-0">
                        {isCurrent ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                        )}
                      </div>
                      <span className="font-mono text-xs">{session}</span>
                    </div>
                    {!isCurrentAY && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                        {isHindi ? 'आर्काइव्ड' : 'Archived'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Multi-Branch Campus Switcher (sets X-Branch-ID tenant header) */}
        {branches.length > 0 && activeBranch && (
          <div className="relative" ref={branchMenuRef}>
            <button
              onClick={() => setIsBranchMenuOpen(!isBranchMenuOpen)}
              className="flex items-center gap-2 px-3 h-9 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-foreground shadow-xs transition-all cursor-pointer outline-none max-w-[220px]"
              title="Switch Campus / Branch"
            >
              <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="text-xs font-bold truncate">{activeBranch.code} · {activeBranch.city}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 shrink-0", isBranchMenuOpen && "rotate-180")} />
            </button>
            {isBranchMenuOpen && (
              <div className="absolute left-0 mt-2 w-72 rounded-[4px] border border-border bg-white shadow-xl p-1.5 z-50 space-y-1">
                <div className="px-2.5 py-1.5 border-b border-border/60 mb-1">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
                    Campus Branch
                  </span>
                </div>
                {branches.map((br) => {
                  const selected = br.id === activeBranch.id;
                  return (
                    <button
                      key={br.id}
                      onClick={() => {
                        setActiveBranch(br.id);
                        setIsBranchMenuOpen(false);
                        addNotification({
                          title: 'Campus Switched',
                          description: `Now scoped to ${br.name} (${br.code}).`,
                          type: 'info',
                        });
                      }}
                      className={cn(
                        "flex items-center justify-between w-full px-2.5 py-1.5 rounded-[4px] text-xs transition-all cursor-pointer text-left",
                        selected ? "bg-slate-100 text-foreground border border-border font-bold" : "text-muted-foreground hover:text-foreground hover:bg-slate-50"
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{br.name}</p>
                        <p className="text-[10px] text-muted-foreground">{br.code} · {br.city}</p>
                      </div>
                      {selected && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Role Switcher (shown when user holds multiple roles, e.g. Teacher <-> Executive) */}
        {memberships.length > 1 && activeMembership && (
          <VFSelect
            size="sm"
            wrapperClassName="w-auto min-w-[148px]"
            className="h-9"
            leftIcon={<ShieldCheck className="h-3.5 w-3.5 text-primary" />}
            value={activeMembership.id}
            onChange={(e) => {
              const nextId = String(e.target.value);
              const next = memberships.find((m) => m.id === nextId);
              if (!next || next.id === activeMembership.id) return;
              switchActiveMembership(next.id);
              addNotification({
                title: isHindi ? 'भूमिका बदली गई' : 'Role Switched',
                description: isHindi
                  ? `अब ${getUserTypeLabel(next.user_type)} के रूप में सक्रिय।`
                  : `Now viewing workspace as ${getUserTypeLabel(next.user_type)}.`,
                type: 'info',
              });
              navigate({ to: '/' });
            }}
            options={memberships.map((m) => {
              const hasMultiSchools = new Set(memberships.map((x) => x.school_id)).size > 1;
              const schoolSuffix = hasMultiSchools && m.school_code ? ` · ${m.school_code}` : '';
              return {
                label: `${getUserTypeLabel(m.user_type)}${schoolSuffix}`,
                value: m.id,
              };
            })}
          />
        )}
      </div>

      {/* Right: AI Copilot, Search, Language & Notifications */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* VidyaFloww AI Copilot Trigger */}
        {activeMembership?.school_id && ['SCHOOL_ADMIN', 'SCHOOL_EXECUTIVE', 'SUPER_ADMIN', 'SUPER_EXECUTIVE'].includes(userType) && <button
          onClick={toggleAIDrawer}
          type="button"
          className={cn(
            "relative rounded-[4px] border transition-colors outline-none cursor-pointer h-9 w-9 aspect-square flex items-center justify-center shadow-xs group",
            isAIDrawerOpen
              ? "bg-orange-50 text-primary border-orange-300"
              : "bg-white hover:bg-orange-50/60 text-slate-600 hover:text-primary border-border"
          )}
          title={isHindi ? "विद्याफ्लो AI को-पायलट (Shift+K)" : "VidyaFloww AI Copilot (Shift+K)"}
          aria-label="VidyaFloww AI Copilot"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-primary transition-colors" />
        </button>}

        {/* Square Search Button Beside Notifications */}
        <button
          onClick={onSearchClick}
          className="relative text-slate-600 hover:text-slate-900 rounded-[4px] bg-white hover:bg-slate-50 border border-border transition-colors outline-none cursor-pointer h-9 w-9 aspect-square flex items-center justify-center shadow-xs group"
          title={isHindi ? "सर्च करें... (Ctrl+K)" : "Search students, faculty, records... (⌘K / Ctrl+K)"}
        >
          <Search className="h-4 w-4 text-slate-500 group-hover:text-slate-900 transition-colors" />
        </button>

        {/* Language Switch Button — Compact icon-only button */}
        <button
          onClick={() => {
            const nextLang = isHindi ? 'en' : 'hi';
            setLanguage(nextLang);
            if (getAuthToken()) {
              apiClient.patch(API_ENDPOINTS.AUTH.ME, { preferences: { language: nextLang } }).catch(() => {});
            }
            addNotification({
              title: nextLang === 'hi' ? 'लैंग्वेज चेंज की गई' : 'Language Changed',
              description: nextLang === 'hi' ? 'प्लेटफॉर्म लैंग्वेज हिन्दी (Hinglish) सेट की गई।' : 'Platform language set to English (Mukta).',
              type: 'info',
            });
          }}
          className="relative text-slate-600 hover:text-slate-900 rounded-[4px] bg-white hover:bg-slate-50 border border-border transition-colors outline-none cursor-pointer h-9 w-9 aspect-square flex items-center justify-center shadow-xs group"
          title={isHindi ? "Switch to English" : "Switch to हिन्दी"}
          aria-label={isHindi ? "Switch to English" : "Switch to Hindi"}
        >
          <Languages className="h-4 w-4 text-slate-500 group-hover:text-slate-900 transition-colors" />
        </button>

        {/* Sign Out Button (outside Sidebar profile) */}
        <button
          type="button"
          onClick={() => setIsLogoutModalOpen(true)}
          className="relative text-slate-600 hover:text-rose-600 rounded-[4px] bg-white hover:bg-rose-50 border border-border hover:border-rose-200 transition-colors outline-none cursor-pointer h-9 w-9 aspect-square flex items-center justify-center shadow-xs group"
          title={isHindi ? 'साइन आउट करें' : 'Sign Out'}
          aria-label={isHindi ? 'साइन आउट करें' : 'Sign Out'}
        >
          <LogOut className="h-4 w-4 text-slate-500 group-hover:text-rose-600 transition-colors" />
        </button>
      </div>

      {/* Logout Confirmation Dialog */}
      <VFDialog
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        title={t('action.signOut') + '?'}
        description={isHindi ? 'क्या आप लॉग आउट करना चाहते हैं? आप अपने क्रेडेंशियल्स से कभी भी वापस साइन इन कर सकते हैं।' : 'Are you sure you want to sign out? You can sign back in anytime with your institutional credentials.'}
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
              onClick={handleConfirmLogout}
            >
              {isLoggingOut ? (isHindi ? 'साइन आउट हो रहा है...' : 'Signing out...') : t('action.signOut')}
            </VFButton>
          </div>
        }
      >
        <div className="p-3.5 rounded-[4px] bg-slate-50 border border-border text-xs text-muted-foreground space-y-1">
          <p>{isHindi ? 'उपयोगकर्ता:' : 'User:'} <strong className="text-foreground">{displayName}</strong> ({roleLabel} · {tierLabel})</p>
          <p>{isHindi ? 'एकेडमिक वर्ष:' : 'Academic Year:'} <strong className="text-emerald-700 font-mono">{activeSession}</strong></p>
        </div>
      </VFDialog>
    </header>
  );
}
