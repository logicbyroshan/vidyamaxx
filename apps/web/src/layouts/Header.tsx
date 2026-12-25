import * as React from 'react';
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
} from 'lucide-react';
import { getEffectiveUserRoles, useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { cn, VFBadge } from '@vidyafloww/ui';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import {
  API_ENDPOINTS,
  ROLES,
  formatEffectiveRoleLabels,
  type Role,
} from '@vidyafloww/constants';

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
  } = useGlobalStore();
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const [isSessionMenuOpen, setIsSessionMenuOpen] = React.useState(false);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = React.useState(false);
  const sessionMenuRef = React.useRef<HTMLDivElement>(null);
  const branchMenuRef = React.useRef<HTMLDivElement>(null);
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;
  const effectiveRoles = getEffectiveUserRoles(
    activeMembership,
    memberships,
    currentUser?.user_type,
  );
  const isTeacherOnly = effectiveRoles.length === 1 && effectiveRoles[0] === ROLES.TEACHER;
  const roleLabel = formatEffectiveRoleLabels(effectiveRoles);
  const canUseCopilot = Boolean(
    activeMembership?.school_id &&
    effectiveRoles.some((role) =>
      ([
        ROLES.SCHOOL_ADMIN,
        ROLES.SCHOOL_EXECUTIVE,
        ROLES.PLATFORM_ADMIN,
        ROLES.PLATFORM_EXECUTIVE,
      ] as Role[]).includes(role)
    )
  );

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
    <header className="h-[72px] border-b border-border bg-card flex items-center justify-between gap-3 px-3 sticky top-0 z-20 shrink-0 select-none">
      {/* Left: Sidebar Toggle + Academic Session + Campus Branch */}
      <div className="flex items-center gap-2 min-w-0">
        {/* Sidebar Toggle */}
        <button
          onClick={toggleSidebar}
          aria-expanded={sidebarExpanded}
          aria-label={sidebarExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
          className="text-slate-600 hover:text-slate-900 rounded-[4px] bg-white hover:bg-slate-50 border border-border transition-colors active:scale-95 outline-none cursor-pointer h-9 w-9 aspect-square flex items-center justify-center shadow-xs shrink-0"
          title={sidebarExpanded ? 'Collapse Sidebar' : 'Expand Sidebar'}
        >
          {sidebarExpanded
            ? <PanelLeftClose className="h-4 w-4 transition-transform duration-200" />
            : <PanelLeftOpen className="h-4 w-4 transition-transform duration-200" />}
        </button>

        <div className="h-5 w-px bg-border mx-0.5 shrink-0" />

        {isTeacherOnly ? (
          <div
            className="flex items-center gap-2 px-3 h-9 rounded-[4px] bg-slate-50 border border-border text-foreground shrink-0"
            title={isHindi ? 'वर्तमान एकेडमिक वर्ष' : 'Current Academic Year'}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="text-xs font-bold text-foreground font-mono">
              {activeSession}
            </span>
          </div>
        ) : (
        <div className="relative shrink-0" ref={sessionMenuRef}>
          <button
            onClick={() => setIsSessionMenuOpen(!isSessionMenuOpen)}
            className="flex items-center justify-between gap-2 px-3 h-9 rounded-[4px] bg-white hover:bg-slate-50 border border-border text-foreground shadow-xs transition-colors cursor-pointer outline-none group"
            title={isHindi ? 'एकेडमिक वर्ष बदलें' : 'Switch Academic Year'}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="text-xs font-bold text-foreground font-mono">
              {activeSession}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-200", isSessionMenuOpen && "rotate-180")} />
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
                      <VFBadge variant="default" className="h-5 px-1.5 text-[11px] rounded-[4px]">
                        {isHindi ? 'आर्काइव्ड' : 'Archived'}
                      </VFBadge>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
        )}

        {/* Campus Branch: static read-only label for Teacher-only users (assigned to one campus), switcher for other roles */}
        {branches.length > 0 && activeBranch && (
          isTeacherOnly ? (
            <div
              className="flex items-center gap-2 px-3 h-9 rounded-[4px] bg-slate-50 border border-border text-foreground max-w-[220px]"
              title={activeBranch.name}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="text-xs font-bold truncate">{activeBranch.code} · {activeBranch.city}</span>
            </div>
          ) : (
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
                        <p className="truncate font-semibold text-slate-900">{br.name}</p>
                        <p className="text-[11px] text-slate-600">{br.code} · {br.city}</p>
                      </div>
                      {selected && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          )
        )}
      </div>

      {/* Right: Role Label, AI Copilot, Search & Language */}
      <div className="flex items-center gap-2 shrink-0">
        {effectiveRoles.length > 0 && (
          <VFBadge
            variant="secondary"
            className="h-9 px-2.5 rounded-[4px] border border-border bg-slate-50 text-xs font-bold text-slate-700 shrink-0 hidden md:inline-flex items-center"
            title={roleLabel}
          >
            {roleLabel}
          </VFBadge>
        )}

        {/* VidyaFloww AI Copilot Trigger */}
        {canUseCopilot && <button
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
      </div>
    </header>
  );
}
