import { DEMO_DAY, demoStamp, nextDemoNow, resetDemoClock } from './lib/demo-clock';
import { Select } from './components/Select';
import { ThemeSelect } from './components/ThemeSelect';
import { appearanceSearch } from './lib/visual-style';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NewMemberDialog } from './components/NewMemberDialog';
import { findMemberDuplicates } from './lib/member-duplicates';
import { newMember, recordName, recordProblem } from './lib/member-record';
import type { MemberRecordDraft } from './lib/member-record';
import {
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  LayoutDashboard,
  Monitor,
  Plus,
  RotateCcw,
  Smartphone,
  Users,
  X,
  Menu,
  CreditCard,
  MessageSquare,
  Phone,
  Settings2,
  CupSoda,
  Library,
  BriefcaseBusiness,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
  DoorOpen,
  Package,
  ShieldCheck,
  Camera as CameraIcon,
  ClipboardList,
  ChartNoAxesCombined,
  Tags,
  GitBranch,
  CalendarX2,
  BadgeDollarSign,
  Wallet,
  Globe,
  Gift,
  UserRound,
} from 'lucide-react';
import { CountBadge, Button, Modal, StateContent, Toast } from './components/ui';
import { AdminHeader } from './components/AdminHeader';
import { ClubLogo } from './components/ClubLogo';
import { adminSections, initialVisits, memberCards, workstations } from './data/admin';
import type { AdminSectionId } from './data/admin';
import { classes, initialMembers, pages, scenarios } from './data/mock';
import { demoClubs, demoNetworks, demoUsers, roleHomes, roles } from './data/roles';
import { useTheme } from './components/ThemeProvider';
import { useWorkspace } from './components/WorkspaceProvider';
import { cancelMembershipVisit } from './lib/membership-visit-history';
import { SectionsPage } from './pages/SectionsPage';
import { Members } from './pages/Members';
import { AdminOverview } from './pages/AdminOverview';
import { AdminSection } from './pages/AdminSection';
import { ClientProfile } from './pages/ClientProfile';
import { RoleOverview } from './pages/RoleOverview';
import { AccountingHome } from './pages/AccountingHome';
import { BartenderHome, TrainerHome } from './pages/StaffWorkspace';
import { canOpenModule, isManagementRole } from './lib/staff-rules';
import { managementNavigationGroups } from './data/management-navigation';
import { AdminPageLayout } from './components/AdminPageLayout';
import { ScreenLock, screenIsLocked, rememberScreenLock } from './components/ScreenLock';
import type { Device, Member, Page, Scenario, UserRole, Visit, RegisterVisit } from './types';
const navigation = [
  { id: 'overview' as const, label: 'Ресепшен', icon: LayoutDashboard },
  { id: 'members' as const, label: 'Клиенты', icon: Users },
];
const workNavigation = [
  { id: 'companies', label: 'Компании', icon: Building2 },
  { id: 'personal-trainings', label: 'Персональные тренировки', icon: Dumbbell },
  { id: 'gift-cards', label: 'Подарочные карты', icon: Gift },
  { id: 'calls', label: 'Звонки', icon: Phone },
  { id: 'messages', label: 'Сообщения', icon: MessageSquare },
  { id: 'bar', label: 'Бар', icon: CupSoda },
] as const;
const managementNavigation = [
  { id: 'admin-account', label: 'Личный кабинет', icon: UserRound },
  { id: 'employees', label: 'Персонал', icon: BriefcaseBusiness },
  { id: 'shifts', label: 'График смен', icon: CalendarDays },
  { id: 'directories', label: 'Справочники', icon: Library },
  { id: 'service-settings', label: 'Настройки', icon: Settings2 },
] as const;
const managementIcons = {
  companies: Building2,
  'personal-trainings': Dumbbell,
  'gift-cards': Gift,
  shifts: CalendarDays,
  schedule: CalendarDays,
  memberships: CreditCard,
  registration: Check,
  services: CreditCard,
  products: Package,
  cash: CreditCard,
  inventory: Package,
  crm: Users,
  leads: Users,
  requests: Globe,
  segments: Tags,
  pipelines: GitBranch,
  retention: Users,
  'trainer-clients': Dumbbell,
  messages: MessageSquare,
  'external-messages': Globe,
  calls: Phone,
  reviews: MessageSquare,
  notifications: Bell,
  employees: BriefcaseBusiness,
  positions: BriefcaseBusiness,
  absences: CalendarX2,
  payroll: BadgeDollarSign,
  directories: Library,
  clubs: Building2,
  rooms: DoorOpen,
  receptions: Monitor,
  'training-templates': ClipboardList,
  'training-groups': Dumbbell,
  'schedule-calendar': CalendarDays,
  statistics: ChartNoAxesCombined,
  cameras: CameraIcon,
  rbac: Users,
  security: ShieldCheck,
  'event-logs': ClipboardList,
  'service-settings': Settings2,
  settings: Settings2,
};
function initialOptions() {
  const [path, query] = window.location.hash.replace('#/', '').split('?');
  const params = new URLSearchParams(query);
  const role = roles.find((r) => r.id === params.get('role')) ?? roles[0];
  const section = adminSections.find((s) => s.id === params.get('section'))?.id || 'schedule';
  return {
    page:
      path === 'admin-section' &&
      canOpenModule(role.id, section) &&
      (!params.get('section') || adminSections.some((s) => s.id === params.get('section')))
        ? ('admin-section' as Page)
        : path === 'client-profile' && role.canViewMembers
          ? ('client-profile' as Page)
          : pages.some((p) => p.id === path) && (path !== 'members' || role.canViewMembers)
            ? (path as Page)
            : ('overview' as Page),
    role: role.id,
    clientId: Number(params.get('clientId')) || null,
    section,
    recordId: params.get('recordId'),
    sectionMemberId: Number(params.get('memberId')) || null,
    saleTrainerId: params.get('trainerId') || null,
    saleTraining:
      params.get('training') === 'group'
        ? ('group' as const)
        : params.get('training') === 'personal'
          ? ('personal' as const)
          : null,
    device: params.get('device') === 'mobile' ? ('mobile' as Device) : ('desktop' as Device),
    scenario: scenarios.some((s) => s.id === params.get('state'))
      ? (params.get('state') as Scenario)
      : ('default' as Scenario),
  };
}
export function App() {
  const { palette, visualStyle } = useTheme();
  const workspace = useWorkspace();
  const guideHref = `./design-system.html${appearanceSearch(palette.primary, visualStyle)}`;
  const [options] = useState(initialOptions);
  const [page, setPage] = useState<Page>(options.page);
  const [device, setDevice] = useState<Device>(options.device);
  const [scenario, setScenario] = useState<Scenario>(options.scenario);
  const [role, setRole] = useState<UserRole>(options.role);
  const [screenLocked, setScreenLocked] = useState(screenIsLocked);
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [resetVersion, setResetVersion] = useState(0);
  const [visits, setVisits] = useState<Visit[]>(initialVisits);
  const [workstationId, setWorkstationId] = useState('central-01');
  const [adminSection, setAdminSection] = useState<AdminSectionId>(options.section);
  const [recordId, setRecordId] = useState<string | null>(options.recordId);
  const [sectionMember, setSectionMember] = useState<Member | null>(
    initialMembers.find((member) => member.id === options.sectionMemberId) || null,
  );
  const [saleTraining, setSaleTraining] = useState<'group' | 'personal' | null>(
    options.saleTraining,
  );
  const [saleTrainerId, setSaleTrainerId] = useState<string | null>(options.saleTrainerId);
  const [modal, setModal] = useState<'add' | 'reset' | 'club' | null>(null);
  const [workingClubs, setWorkingClubs] = useState<Partial<Record<UserRole, string>>>({});
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(options.clientId);
  const [memberReturnPage, setMemberReturnPage] = useState<Page>('overview');
  const [selectedClass, setSelectedClass] = useState<number | null>(null);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [mobileStateOpen, setMobileStateOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentRef = useRef<HTMLElement>(null);
  const pageBodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    pageBodyRef.current?.scrollTo(0, 0);
  }, [page, adminSection, selectedMemberId]);
  const sidebarNavigationRef = useRef<HTMLDivElement>(null);
  const sectionHistory = useRef<
    {
      page: Page;
      section: AdminSectionId;
      clientId: number | null;
      member: Member | null;
      saleTraining: 'group' | 'personal' | null;
      saleTrainerId: string | null;
    }[]
  >([]);
  const memberCount =
    scenario === 'empty' ? 0 : scenario === 'default' ? members.length : undefined;
  const currentRole = roles.find((r) => r.id === role)!;
  const managingRole = isManagementRole(role);
  const currentUser = demoUsers.find((u) => u.role === role)!;
  const roleHome = roleHomes[role];
  const selectedMember = members.find((m) => m.id === selectedMemberId);
  const currentPage =
    page === 'client-profile'
      ? {
          title: selectedMember?.fullName || selectedMember?.name || 'Карточка клиента',
          caption: 'Сведения о клиенте',
        }
      : page === 'admin-section'
        ? {
            title:
              (adminSection === 'employees' && recordId
                ? workspace.data.employees.find((row) => row.id === recordId)?.name
                : null) || adminSections.find((s) => s.id === adminSection)!.label,
            caption: adminSections.find((s) => s.id === adminSection)!.caption,
          }
        : page === 'overview'
          ? { title: roleHome.title, caption: roleHome.caption }
          : pages.find((p) => p.id === page)!;
  const userInitials = currentUser.name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('');
  const workstation = workstations.find((w) => w.id === workstationId)!;
  const availableClubs = demoClubs.filter(
    (club) => club.networkId === currentUser.networkId && currentUser.clubIds.includes(club.id),
  );
  const workingClub =
    availableClubs.find((club) => club.id === workingClubs[role]) || availableClubs[0];
  const club =
    role === 'administrator'
      ? demoClubs.find((club) => club.id === workstation.clubId)!
      : workingClub;
  const network = demoNetworks.find((n) => n.id === currentUser.networkId)!;
  const visibleNavigation = navigation
    .filter((n) => n.id !== 'members' || (currentRole.canViewMembers && role !== 'administrator'))
    .map((n) =>
      n.id === 'overview'
        ? {
            ...n,
            label: role === 'administrator' ? n.label : 'Моя главная',
          }
        : n,
    );
  const notify = useCallback((message: string) => {
    setToast(message);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setToast(''), 3400);
  }, []);
  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );
  useEffect(() => {
    if (!managingRole) return;
    const menu = sidebarNavigationRef.current;
    if (!menu) return;
    const active = menu?.querySelector<HTMLElement>('button[aria-current="page"]');
    if (!menu || !active) return;
    const activeGroup = active.closest('details');
    if (activeGroup) activeGroup.open = true;
    const bounds = menu.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < bounds.top + 8) menu.scrollTop += item.top - bounds.top - 8;
    else if (item.bottom > bounds.bottom - 8) menu.scrollTop += item.bottom - bounds.bottom + 8;
  }, [managingRole, role, page, adminSection, sidebarCollapsed]);
  const routeKey = `${page}:${role}:${page === 'admin-section' ? `${adminSection}:${recordId || ''}:${sectionMember?.id || ''}:${saleTraining || ''}:${saleTrainerId || ''}` : ''}:${page === 'client-profile' ? selectedMemberId : ''}`;
  const previousRouteKey = useRef(routeKey);
  const navigationRole = useRef(role);
  const navigationMembers = useRef(members);
  navigationMembers.current = members;
  navigationRole.current = role;
  useEffect(() => {
    const hash = `#/${page}?device=${device}&state=${scenario}&role=${role}${page === 'admin-section' ? `&section=${adminSection}${recordId ? `&recordId=${encodeURIComponent(recordId)}` : ''}${sectionMember ? `&memberId=${sectionMember.id}` : ''}${adminSection === 'services' && saleTraining ? `&training=${saleTraining}` : ''}${adminSection === 'services' && saleTrainerId ? `&trainerId=${encodeURIComponent(saleTrainerId)}` : ''}` : ''}${page === 'client-profile' && selectedMemberId ? `&clientId=${selectedMemberId}` : ''}`;
    const entry = window.history.state || {};
    const index = Number(entry.astronIndex) || 0;
    const context = {
      sectionMemberId: page === 'admin-section' ? sectionMember?.id : null,
      memberReturnPage,
    };
    if (window.location.hash !== hash && previousRouteKey.current !== routeKey) {
      window.history.pushState({ ...context, astronIndex: index + 1 }, '', hash);
    } else {
      window.history.replaceState({ ...entry, ...context, astronIndex: index }, '', hash);
    }
    previousRouteKey.current = routeKey;
  }, [
    page,
    device,
    scenario,
    role,
    adminSection,
    selectedMemberId,
    currentPage.title,
    routeKey,
    sectionMember,
    saleTraining,
    saleTrainerId,
  ]);
  useEffect(() => {
    document.title = `${currentPage.title} · Астрон`;
  }, [currentPage.title]);
  useEffect(() => {
    const onHashChange = () => {
      sectionHistory.current = [];
      const next = initialOptions();
      setRole(next.role);
      if (navigationRole.current !== next.role) setSidebarCollapsed(false);
      setPage(next.page);
      setDevice(next.device);
      setScenario(next.scenario);
      setAdminSection(next.section);
      setRecordId(next.recordId);
      setSaleTraining(next.saleTraining);
      setSaleTrainerId(next.saleTrainerId);
      setSectionMember(
        navigationMembers.current.find(
          (member) => member.id === (next.sectionMemberId || window.history.state?.sectionMemberId),
        ) || null,
      );
      setNotificationOpen(false);
      setSelectedMemberId(next.clientId);
      setMemberReturnPage(window.history.state?.memberReturnPage || 'overview');
      setSelectedClass(null);
      setModal(null);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);
  const goTo = (next: Page) => {
    setPage(
      (next === 'members' || next === 'client-profile') && !currentRole.canViewMembers
        ? 'overview'
        : next,
    );
    setNotificationOpen(false);
    contentRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  };
  const changeRole = (next: UserRole) => {
    sectionHistory.current = [];
    setRole(next);
    setSidebarCollapsed(false);
    setPage('overview');
    setScenario('default');
    setNotificationOpen(false);
    setSelectedMemberId(null);
    setSelectedClass(null);
    setModal(null);
    setToast('');
    setSectionMember(null);
    setSaleTraining(null);
    setSaleTrainerId(null);
    contentRef.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  };
  const closeModal = useCallback(() => setModal(null), []);
  const closeClass = useCallback(() => setSelectedClass(null), []);
  const openMember = (member: Member) => {
    if (!currentRole.canViewMembers) return;
    if (page !== 'client-profile') setMemberReturnPage(page);
    setSelectedMemberId(member.id);
    setScenario('default');
    goTo('client-profile');
  };
  const changeWorkingClub = (name: string) => {
    const next = demoClubs.find((item) => item.shortName === name || item.id === name);
    if (!next) return;
    if (role === 'administrator') {
      const workplace = workstations.find((item) => item.clubId === next.id);
      if (workplace) setWorkstationId(workplace.id);
    } else if (currentUser.clubIds.includes(next.id)) {
      setWorkingClubs((previous) => ({ ...previous, [role]: next.id }));
    }
  };
  const openSections = () => {
    setScenario('default');
    goTo('sections');
  };
  const openRegistration = (member?: Member) => openModule('registration', member);
  const openModule = (
    section: AdminSectionId,
    member?: Member,
    targetRecord?: string,
    context?: { saleTraining?: 'group' | 'personal'; saleTrainerId?: string },
  ) => {
    if (!canOpenModule(role, section)) return;
    setRecordId(targetRecord || null);
    if (section === 'members') {
      goTo('members');
      return;
    }
    if (page !== 'admin-section' || adminSection !== section)
      sectionHistory.current.push({
        page,
        section: adminSection,
        clientId: selectedMemberId,
        member: sectionMember,
        saleTraining,
        saleTrainerId,
      });
    setAdminSection(section);
    setSaleTraining(section === 'services' ? context?.saleTraining || null : null);
    setSaleTrainerId(section === 'services' ? context?.saleTrainerId || null : null);
    setSectionMember(member || null);
    setScenario('default');
    goTo('admin-section');
  };
  const openAdminAction = (section: AdminSectionId, member?: Member) => {
    if (!canOpenModule(role, section)) return;
    setRecordId(null);
    if (section === 'registration') {
      openRegistration(member);
      return;
    }
    setSelectedMemberId(null);
    if (section === 'members') {
      goTo('members');
      return;
    }
    if (page !== 'admin-section' || adminSection !== section)
      sectionHistory.current.push({
        page,
        section: adminSection,
        clientId: selectedMemberId,
        member: sectionMember,
        saleTraining,
        saleTrainerId,
      });
    setAdminSection(section);
    setSaleTraining(null);
    setSaleTrainerId(null);
    setSectionMember(member ?? null);
    setScenario('default');
    goTo('admin-section');
  };
  const backFromSection = () => {
    if (page === 'admin-section' && adminSection === 'statistics' && recordId) {
      setRecordId(null);
      return;
    }
    if (Number(window.history.state?.astronIndex) > 0) {
      window.history.back();
      return;
    }
    const previous = sectionHistory.current.pop();
    if (previous) {
      setAdminSection(previous.section);
      setSelectedMemberId(previous.clientId);
      setSectionMember(previous.member);
      setSaleTraining(previous.saleTraining);
      setSaleTrainerId(previous.saleTrainerId);
      goTo(previous.page);
    } else goTo('overview');
  };
  const createVisit: RegisterVisit = (member, kind, passName, passId, context) => {
    if (!canOpenModule(role, 'registration')) return;
    const clockTime = demoStamp(nextDemoNow());
    const time = context?.at || clockTime;
    const visit: Visit = {
      id: context ? `booking-${member.id}-${context.eventId}` : `demo-${crypto.randomUUID()}`,
      memberId: member.id,
      card: member.cardNumber ?? memberCards[member.id] ?? String(member.id + 99000),
      enteredAt: time,
      eventId: context?.eventId,
      trainer: context
        ? workspace.data.events.find((e) => e.id === context.eventId)?.trainer
        : undefined,
      kind,
      plan: passName || member.plan,
      passId,
      clubId: context
        ? demoClubs.find((item) => item.name.split(' · ').at(-1) === context.club)?.id || club.id
        : club.id,
    };
    setVisits((prev) => (prev.some((row) => row.id === visit.id) ? prev : [visit, ...prev]));
    workspace.put('logs', {
      id: `log-${visit.id}`,
      name: 'Регистрация посещения',
      memberId: String(member.id),
      date: time,
      user: currentUser.name,
      service: 'Посещения',
      type: 'Действия',
      request: 'DEMO',
      status: 'Выполнено',
      description: 'Посещение зарегистрировано после явного подтверждения.',
    });
    setMembers((prev) =>
      prev.map((m) =>
        m.id === member.id
          ? { ...m, visits: m.visits + 1, initialPassVisits: m.initialPassVisits ?? m.visits }
          : m,
      ),
    );
    notify(`Посещение зарегистрировано · ${member.name}`);
  };
  const reverseVisit = (member: Member, passId: string, visit: Visit, reason: string) => {
    const actual = members.find((m) => m.id === member.id);
    if (!actual) throw new Error('Клиент не найден.');
    workspace.transact((current) =>
      cancelMembershipVisit(current, {
        member: actual,
        passId,
        visit,
        visits,
        reason,
        stamp: demoStamp(nextDemoNow()),
        canOperate: role === 'administrator' || managingRole,
      }),
    );
    setVisits((current) => current.filter((v) => v.id !== visit.id));
    setMembers((current) =>
      current.map((m) =>
        m.id === member.id
          ? {
              ...m,
              visits: Math.max(0, m.visits - 1),
              initialPassVisits: m.initialPassVisits ?? m.visits,
            }
          : m,
      ),
    );
    notify('Посещение отменено, списание возвращено');
  };
  const addMember = (draft: MemberRecordDraft, reviewed: boolean) => {
    if (!currentRole.canAddMembers) return 'Добавление клиента недоступно в этой роли.';
    const problem = recordProblem(draft, workspace.data.companies, DEMO_DAY);
    if (problem) return problem;
    if (
      findMemberDuplicates(members, { ...draft, fullName: recordName(draft) }).length &&
      !reviewed
    )
      return 'Проверьте существующие карточки перед созданием отдельного клиента.';
    const created = newMember(draft, currentUser.name, DEMO_DAY, members, memberCards);
    setMembers((prev) => [created, ...prev]);
    setModal(null);
    openMember(created);
    notify(
      created.name + (created.photoDataUrl ? ' — клиент добавлен' : ' — клиент добавлен без фото'),
    );
  };
  const reset = () => {
    sectionHistory.current = [];
    workspace.reset();
    resetDemoClock();
    setResetVersion((value) => value + 1);
    setMembers(initialMembers);
    setVisits(initialVisits);
    setScenario('default');
    setModal(null);
    notify('Демоданные восстановлены');
  };
  return (
    <div
      className={`prototype-content${device === 'desktop' ? ' fits-workspace' : ''}${page === 'overview' && device === 'desktop' ? ' fits-home' : ''}`}
      inert={screenLocked}
      aria-hidden={screenLocked || undefined}
    >
      <header className="workspace-toolbar">
        <a
          href="#/overview"
          className="workspace-brand"
          onClick={(e) => {
            e.preventDefault();
            goTo('overview');
          }}
        >
          <span className="workspace-icon">
            <LayoutDashboard size={16} />
          </span>
          <span>
            Макет системы
            <small>Астрон · прототип приложения</small>
          </span>
          <span className="workspace-version">v0.1</span>
        </a>
        <div className="device-switch" aria-label="Версия приложения">
          <button
            aria-label="Десктоп"
            aria-pressed={device === 'desktop'}
            className={device === 'desktop' ? 'selected' : ''}
            onClick={() => setDevice('desktop')}
          >
            <Monitor size={16} />
            <span>Десктоп</span>
          </button>
          <button
            aria-label="Телефон"
            aria-pressed={device === 'mobile'}
            className={device === 'mobile' ? 'selected' : ''}
            onClick={() => setDevice('mobile')}
          >
            <Smartphone size={16} />
            <span>Телефон</span>
          </button>
        </div>
        <div className="workspace-actions">
          <ThemeSelect />
          <a
            className="workspace-guide-link"
            href={guideHref}
            target="_blank"
            rel="noopener"
            aria-label="Открыть дизайн-систему в отдельной вкладке"
          >
            <BookOpen size={16} />
            <span>Дизайн-система</span>
            <ArrowUpRight size={13} />
          </a>
          <label className="role-select role-select-desktop">
            <span>Роль</span>
            <Select
              aria-label="Роль в прототипе"
              value={role}
              onChange={(e) => changeRole(e.target.value as UserRole)}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="scenario-select">
            <span className="scenario-label">Состояние</span>
            <span className={`scenario-dot scenario-${scenario}`} />
            <Select
              aria-label="Состояние экрана"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as Scenario)}
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </label>
          <button
            className="icon-button reset-button"
            title="Сбросить демоданные"
            aria-label="Сбросить демоданные"
            onClick={() => setModal('reset')}
          >
            <RotateCcw size={16} />
          </button>
          <button
            className="icon-button mobile-state-button"
            aria-label="Выбрать состояние"
            aria-expanded={mobileStateOpen}
            onClick={() => setMobileStateOpen(!mobileStateOpen)}
          >
            <SlidersIcon />
          </button>
        </div>
      </header>
      <div className="workspace-role-mobile">
        <label className="role-select">
          <span>Смотреть как</span>
          <Select
            aria-label="Роль в прототипе на телефоне"
            value={role}
            onChange={(e) => changeRole(e.target.value as UserRole)}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </Select>
        </label>
        <span>Демопользователь</span>
      </div>
      {mobileStateOpen && (
        <div className="mobile-state-menu">
          <label>
            Состояние экрана
            <Select
              aria-label="Состояние на телефоне"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as Scenario)}
            >
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </label>
          <Button
            variant="ghost"
            onClick={() => {
              setModal('reset');
              setMobileStateOpen(false);
            }}
          >
            <RotateCcw size={14} />
            Сбросить данные
          </Button>
          <button
            className="icon-button"
            aria-label="Закрыть выбор состояния"
            onClick={() => setMobileStateOpen(false)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className={`preview-stage stage-${device}`}>
        {device === 'mobile' && (
          <div className="device-caption">
            <Smartphone size={13} />
            Мобильная версия<span>390 × 844</span>
          </div>
        )}
        <div
          data-role={role}
          className={`app-shell is-${device}${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}
        >
          <aside
            className={`sidebar ${managingRole ? 'has-management-menu' : ''}`}
            aria-label="Боковое меню"
          >
            <div className="sidebar-head">
              <a
                className="brand"
                title={sidebarCollapsed ? club.name : undefined}
                href="#/overview"
                onClick={(e) => {
                  e.preventDefault();
                  goTo('overview');
                }}
              >
                <ClubLogo brand={club.brand} variant={sidebarCollapsed ? 'compact' : 'wide'} />
              </a>
            </div>
            {role !== 'administrator' && (
              <button
                type="button"
                className="club-switch club-context-button"
                onClick={() => setModal('club')}
                aria-label={`Выбрать клуб: ${club.name}`}
                aria-haspopup="dialog"
                title={`Рабочий клуб: ${club.name}`}
              >
                <ClubLogo brand={club.brand} variant="compact" decorative />
                <span>
                  <strong>{club.name}</strong>
                  <small>{club.city}</small>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </button>
            )}
            <div
              id="workspace-navigation"
              className="sidebar-navigation"
              ref={sidebarNavigationRef}
            >
              {role !== 'administrator' && (
                <span className="nav-label">
                  {currentRole.scope === 'network' ? 'УПРАВЛЕНИЕ СЕТЬЮ' : 'ВАШ КЛУБ'}
                </span>
              )}
              <nav className="side-nav" aria-label="Основная навигация">
                {visibleNavigation.map((n) => (
                  <button
                    key={n.id}
                    title={sidebarCollapsed ? n.label : undefined}
                    aria-label={sidebarCollapsed ? n.label : undefined}
                    aria-current={
                      page === n.id || (n.id === 'members' && page === 'client-profile')
                        ? 'page'
                        : undefined
                    }
                    className={
                      page === n.id || (n.id === 'members' && page === 'client-profile')
                        ? 'active'
                        : ''
                    }
                    onClick={() => goTo(n.id)}
                  >
                    <n.icon size={18} strokeWidth={1.75} />
                    <span className="nav-item-label">{n.label}</span>
                    {n.id === 'members' && memberCount !== undefined && (
                      <span className="nav-count">{memberCount}</span>
                    )}
                  </button>
                ))}
                {role === 'marketer' && (
                  <button
                    onClick={() => openModule('crm')}
                    className={page === 'admin-section' && adminSection === 'crm' ? 'active' : ''}
                    aria-current={
                      page === 'admin-section' && adminSection === 'crm' ? 'page' : undefined
                    }
                    title={sidebarCollapsed ? 'Маркетинг' : undefined}
                    aria-label={sidebarCollapsed ? 'Маркетинг' : undefined}
                  >
                    <Users size={18} />
                    <span className="nav-item-label">Маркетинг</span>
                  </button>
                )}
              </nav>
              {managingRole && (
                <nav className="side-nav management-module-nav" aria-label="Разделы управления">
                  <button
                    className={`management-statistics-link ${page === 'admin-section' && adminSection === 'statistics' ? 'active' : ''}`}
                    title={sidebarCollapsed ? 'Статистика' : undefined}
                    aria-label={sidebarCollapsed ? 'Статистика' : undefined}
                    aria-current={
                      page === 'admin-section' && adminSection === 'statistics' ? 'page' : undefined
                    }
                    onClick={() => openModule('statistics')}
                  >
                    <ChartNoAxesCombined size={18} strokeWidth={1.75} />
                    <span className="nav-item-label">Статистика</span>
                  </button>
                  {managementNavigationGroups.map((group) => (
                    <details
                      className="management-nav-group nav-accordion"
                      data-nav-group={group.label}
                      key={group.label}
                    >
                      <summary
                        className="nav-label ws-nav-separator"
                        aria-label={group.label}
                        title={sidebarCollapsed ? group.label : undefined}
                      >
                        <BookOpen size={18} />
                        <span className="nav-item-label">{group.label}</span>
                      </summary>
                      {group.items
                        .filter((id) => canOpenModule(role, id))
                        .map((id) => {
                          const section = adminSections.find((section) => section.id === id)!;
                          const label = section.label;
                          const Icon =
                            managementIcons[id as keyof typeof managementIcons] || BookOpen;
                          return (
                            <button
                              key={id}
                              title={sidebarCollapsed ? label : undefined}
                              aria-label={sidebarCollapsed ? label : undefined}
                              aria-current={
                                page === 'admin-section' && adminSection === id ? 'page' : undefined
                              }
                              className={
                                page === 'admin-section' && adminSection === id ? 'active' : ''
                              }
                              onClick={() => openModule(id)}
                            >
                              <Icon size={18} strokeWidth={1.75} />
                              <span className="nav-item-label">{label}</span>
                            </button>
                          );
                        })}
                    </details>
                  ))}
                  <button
                    onClick={openSections}
                    aria-current={page === 'sections' ? 'page' : undefined}
                    className={page === 'sections' ? 'active' : ''}
                    title={sidebarCollapsed ? 'Каталог разделов' : undefined}
                    aria-label={sidebarCollapsed ? 'Каталог разделов' : undefined}
                  >
                    <Menu size={18} />
                    <span className="nav-item-label">Каталог разделов</span>
                  </button>
                </nav>
              )}
              {role === 'administrator' && (
                <nav className="side-nav ws-module-nav" aria-label="Рабочие разделы">
                  {workNavigation.map((n) => (
                    <button
                      key={n.id}
                      title={sidebarCollapsed ? n.label : undefined}
                      aria-label={sidebarCollapsed ? n.label : undefined}
                      aria-current={
                        page === 'admin-section' && adminSection === n.id ? 'page' : undefined
                      }
                      className={page === 'admin-section' && adminSection === n.id ? 'active' : ''}
                      onClick={() => openModule(n.id)}
                    >
                      <n.icon size={18} strokeWidth={1.75} />
                      <span className="nav-item-label">{n.label}</span>
                    </button>
                  ))}
                  <span className="nav-label ws-nav-separator">УПРАВЛЕНИЕ</span>
                  {managementNavigation.map((n) => (
                    <button
                      key={n.id}
                      title={sidebarCollapsed ? n.label : undefined}
                      aria-label={sidebarCollapsed ? n.label : undefined}
                      aria-current={
                        page === 'admin-section' && adminSection === n.id ? 'page' : undefined
                      }
                      className={page === 'admin-section' && adminSection === n.id ? 'active' : ''}
                      onClick={() => openModule(n.id)}
                    >
                      <n.icon size={18} strokeWidth={1.75} />
                      <span className="nav-item-label">{n.label}</span>
                    </button>
                  ))}
                  <button
                    onClick={openSections}
                    aria-current={page === 'sections' ? 'page' : undefined}
                    className={page === 'sections' ? 'active' : ''}
                    title={sidebarCollapsed ? 'Все разделы' : undefined}
                    aria-label={sidebarCollapsed ? 'Все разделы' : undefined}
                  >
                    <Menu size={18} />
                    <span className="nav-item-label">Все разделы</span>
                  </button>
                  <button
                    className={`sidebar-cash-link ${page === 'admin-section' && adminSection === 'cash' ? 'active' : ''}`}
                    onClick={() => openModule('cash')}
                    aria-current={
                      page === 'admin-section' && adminSection === 'cash' ? 'page' : undefined
                    }
                    title={sidebarCollapsed ? 'Касса' : undefined}
                    aria-label={sidebarCollapsed ? 'Касса' : undefined}
                  >
                    <Wallet size={18} />
                    <span className="nav-item-label">Касса</span>
                  </button>
                </nav>
              )}
              {(role === 'trainer' ||
                role === 'bartender' ||
                role === 'accountant' ||
                role === 'marketer') && (
                <nav className="side-nav ws-module-nav" aria-label="Рабочие разделы">
                  {(role === 'accountant'
                    ? [
                        { id: 'cash' as const, label: 'Касса', icon: CreditCard },
                        { id: 'statistics' as const, label: 'Отчёты', icon: ChartNoAxesCombined },
                        { id: 'services' as const, label: 'Продажи', icon: CreditCard },
                        {
                          id: 'payroll' as const,
                          label: 'Расчёт зарплаты',
                          icon: BadgeDollarSign,
                        },
                        { id: 'inventory' as const, label: 'Склад ресепшена', icon: Package },
                      ]
                    : role === 'marketer'
                      ? [
                          { id: 'leads' as const, label: 'Заявки', icon: Users },
                          { id: 'pipelines' as const, label: 'Сценарии заявок', icon: GitBranch },
                          { id: 'segments' as const, label: 'Группы клиентов', icon: Tags },
                          {
                            id: 'statistics' as const,
                            label: 'Отчёты',
                            icon: ChartNoAxesCombined,
                          },
                        ]
                      : role === 'trainer'
                        ? [
                            {
                              id: 'schedule' as const,
                              label: 'Моё расписание',
                              icon: CalendarDays,
                            },
                            { id: 'trainer-clients' as const, label: 'Клиенты', icon: Users },
                          ]
                        : [
                            { id: 'bar-catalog' as const, label: 'Каталог бара', icon: CupSoda },
                            { id: 'bar-sales' as const, label: 'Продажи бара', icon: CreditCard },
                          ]
                  ).map((n) => (
                    <button
                      key={n.id}
                      title={sidebarCollapsed ? n.label : undefined}
                      aria-label={sidebarCollapsed ? n.label : undefined}
                      className={page === 'admin-section' && adminSection === n.id ? 'active' : ''}
                      onClick={() => openModule(n.id)}
                    >
                      <n.icon size={18} />
                      <span className="nav-item-label">{n.label}</span>
                    </button>
                  ))}
                </nav>
              )}
            </div>
            <div className="sidebar-bottom">
              <div className="sandbox-card">
                <span>
                  <i />
                  Режим прототипа
                </span>
                <p>Демонстрационные данные хранятся в памяти приложения.</p>
              </div>
              <div
                className="user-block"
                title={sidebarCollapsed ? `${currentUser.name} · ${currentRole.label}` : undefined}
              >
                <span className="user-avatar">{userInitials}</span>
                <span>
                  <strong>{currentUser.name.split(' ')[0]}</strong>
                  <small>{currentRole.label}</small>
                </span>
                <span className="user-online" />
              </div>
              <button
                type="button"
                className="sidebar-toggle"
                aria-label={sidebarCollapsed ? 'Развернуть меню' : 'Свернуть меню'}
                title={sidebarCollapsed ? 'Развернуть меню' : 'Свернуть меню'}
                aria-expanded={!sidebarCollapsed}
                aria-controls="workspace-navigation"
                onClick={() => setSidebarCollapsed((value) => !value)}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
                <span className="sidebar-toggle-label">Свернуть меню</span>
              </button>
            </div>
          </aside>
          <div className="app-workspace">
            <header className={`app-topbar ${role === 'administrator' ? 'admin-topbar' : ''}`}>
              {role === 'administrator' ? (
                <AdminHeader
                  workstationId={workstationId}
                  onWorkstation={(id) => {
                    setWorkstationId(id);
                  }}
                  members={members}
                  onMember={openRegistration}
                  onAction={(id) =>
                    openAdminAction(id, page === 'client-profile' ? selectedMember : undefined)
                  }
                  name={currentUser.name}
                  onAddClient={() => setModal('add')}
                  activeSection={page === 'admin-section' ? adminSection : undefined}
                  onLock={() => {
                    rememberScreenLock(true);
                    setScreenLocked(true);
                  }}
                />
              ) : (
                <>
                  <div className="breadcrumbs">
                    <span className="desktop-breadcrumb">
                      Рабочее пространство
                      <ChevronRight size={12} />
                    </span>
                    <span>{currentPage.title}</span>
                  </div>
                  <a
                    href="#/overview"
                    className="mobile-brand"
                    onClick={(e) => {
                      e.preventDefault();
                      goTo('overview');
                    }}
                  >
                    <ClubLogo brand={club.brand} />
                  </a>
                  <div className="topbar-right">
                    <span className="prototype-label">
                      <i />
                      Прототип
                    </span>
                    <div className="notification-anchor">
                      <button
                        className={`icon-button notification-button ${notificationOpen ? 'selected' : ''}`}
                        aria-label="Уведомления"
                        aria-expanded={notificationOpen}
                        onClick={() => setNotificationOpen(!notificationOpen)}
                      >
                        <Bell size={18} />
                        <i />
                      </button>
                      {notificationOpen && (
                        <>
                          <div
                            className="notification-dismiss"
                            onClick={() => setNotificationOpen(false)}
                          />
                          <div className="notification-popover">
                            <strong>Вы в курсе всего</strong>
                            <p>{roleHome.noteText}</p>
                            <Button
                              variant="secondary"
                              onClick={() =>
                                goTo(currentRole.canViewMembers ? 'members' : 'overview')
                              }
                            >
                              {currentRole.canViewMembers ? 'Открыть клиентов' : 'На мою главную'}
                              <ArrowUpRight size={14} />
                            </Button>
                            <small>Демонстрационное уведомление</small>
                          </div>
                        </>
                      )}
                    </div>
                    <span
                      className="topbar-avatar"
                      title={`${currentUser.name} · ${currentRole.label}`}
                    >
                      {userInitials}
                    </span>
                  </div>
                </>
              )}
            </header>
            <main
              className={`app-content ${page === 'overview' ? 'home-content' : ''} ${page === 'admin-section' && adminSection === 'schedule' ? 'has-calendar' : ''}`}
              ref={contentRef}
              id="main-content"
              key={resetVersion}
            >
              <AdminPageLayout enabled={role === 'administrator'}>
                {page !== 'client-profile' &&
                  !(page === 'overview' && role === 'administrator') && (
                    <div className="page-heading work-page-toolbar">
                      <div className="page-title-group">
                        {page === 'admin-section' && (
                          <button
                            className="page-back icon-button"
                            aria-label="Назад"
                            title="Назад"
                            onClick={backFromSection}
                          >
                            <ArrowLeft size={18} />
                          </button>
                        )}
                        <h1>{currentPage.title}</h1>
                        {page === 'members' && memberCount !== undefined && (
                          <CountBadge>{memberCount}</CountBadge>
                        )}
                      </div>
                      <div className="page-actions">
                        {(page === 'overview' || page === 'members') &&
                          currentRole.canAddMembers &&
                          role !== 'administrator' && (
                            <Button
                              aria-label="Добавить клиента"
                              title="Добавить клиента"
                              onClick={() => setModal('add')}
                            >
                              <Plus size={16} />
                              <span>Добавить клиента</span>
                            </Button>
                          )}
                      </div>
                    </div>
                  )}
                <div
                  className="workspace-page-body"
                  ref={pageBodyRef}
                  role="region"
                  aria-label="Рабочая область страницы"
                  tabIndex={0}
                >
                  {page === 'client-profile' ? (
                    selectedMember ? (
                      <ClientProfile
                        key={selectedMember.id}
                        member={selectedMember}
                        members={members}
                        visits={visits.filter((v) => v.memberId === selectedMember.id)}
                        clubName={club.name}
                        canOperate={role === 'administrator' || managingRole}
                        onCancelVisit={(passId, visit, reason) =>
                          reverseVisit(selectedMember, passId, visit, reason)
                        }
                        canSell={role === 'accountant'}
                        user={currentUser}
                        scenario={scenario}
                        onReset={() => setScenario('default')}
                        onBack={() =>
                          Number(window.history.state?.astronIndex) > 0
                            ? window.history.back()
                            : goTo(memberReturnPage)
                        }
                        backLabel={
                          memberReturnPage === 'admin-section' &&
                          ['messages', 'external-messages'].includes(adminSection)
                            ? 'Вернуться в чат'
                            : 'Назад'
                        }
                        onRegistration={() => openRegistration(selectedMember)}
                        onAction={(id) => openAdminAction(id, selectedMember)}
                        onUpdate={(updated) =>
                          setMembers((previous) =>
                            previous.map((member) => (member.id === updated.id ? updated : member)),
                          )
                        }
                      />
                    ) : (
                      <div className="empty-state">
                        <h1>Клиент не найден</h1>
                        <p>Этой карты нет в демонстрационных данных.</p>
                        <Button onClick={() => goTo('members')}>К списку клиентов</Button>
                      </div>
                    )
                  ) : scenario !== 'default' ? (
                    <StateContent
                      scenario={scenario}
                      onAdd={() =>
                        page === 'admin-section' || page === 'sections'
                          ? setScenario('default')
                          : role === 'administrator' && page === 'overview'
                            ? document
                                .querySelector<HTMLInputElement>(
                                  '.admin-topbar .client-search input',
                                )
                                ?.focus()
                            : currentRole.canAddMembers
                              ? setModal('add')
                              : setScenario('default')
                      }
                      onReset={() => setScenario('default')}
                      emptyState={
                        page === 'overview' && role === 'administrator'
                          ? {
                              title: 'Клиент пока не выбран',
                              description: 'Найдите клиента по карте, ФИО или телефону.',
                              actionLabel: 'Найти клиента',
                            }
                          : page === 'overview' && role !== 'administrator'
                            ? {
                                title: roleHome.emptyTitle,
                                description: roleHome.emptyDescription,
                                actionLabel: currentRole.canAddMembers
                                  ? 'Добавить клиента'
                                  : 'Показать демоданные',
                              }
                            : page === 'sections'
                              ? {
                                  title: 'Разделы пока недоступны',
                                  description: 'Здесь будут разделы выбранной роли.',
                                  actionLabel: 'Показать разделы',
                                }
                              : page === 'admin-section'
                                ? {
                                    title: 'В этом разделе пока нет записей',
                                    description: 'Записи появятся после начала работы с разделом.',
                                    actionLabel: 'Показать демоданные',
                                  }
                                : undefined
                      }
                    />
                  ) : page === 'sections' ? (
                    <SectionsPage role={role} navigate={openModule} />
                  ) : page === 'admin-section' ? (
                    <AdminSection
                      key={`${adminSection}-${currentUser.id}-${club.id}`}
                      section={adminSection}
                      recordId={recordId}
                      saleTraining={saleTraining}
                      saleTrainerId={saleTrainerId}
                      onRecord={setRecordId}
                      member={members.find((m) => m.id === sectionMember?.id) ?? null}
                      members={members}
                      visits={visits}
                      clubName={club.name}
                      onClubChange={changeWorkingClub}
                      employeeName={currentUser.name}
                      user={currentUser}
                      navigate={openModule}
                      screenLocked={screenLocked}
                      onMember={openMember}
                      onImport={
                        currentRole.canAddMembers
                          ? (updated, linked, comment) => {
                              const createdAt = demoStamp(nextDemoNow());
                              workspace.transact((current) => ({
                                ...current,
                                comments: [
                                  ...(current.comments || []),
                                  ...(comment
                                    ? linked.map((m) => ({
                                        id: crypto.randomUUID(),
                                        memberId: String(m.id),
                                        author: currentUser.name,
                                        text: comment,
                                        createdAt,
                                      }))
                                    : []),
                                ],
                                logs: [
                                  ...(current.logs || []),
                                  ...linked.map((m) => ({
                                    id: crypto.randomUUID(),
                                    memberId: String(m.id),
                                    companyId: m.companyId!,
                                    name: 'Привязка сотрудника',
                                    description: 'Импорт сотрудников компании',
                                    user: currentUser.name,
                                    date: createdAt,
                                    status: 'Выполнено',
                                  })),
                                ],
                              }));
                              setMembers(updated);
                            }
                          : undefined
                      }
                      onReverseVisit={
                        role === 'administrator' || managingRole ? reverseVisit : undefined
                      }
                      onRegister={createVisit}
                      onBack={backFromSection}
                    />
                  ) : page === 'overview' ? (
                    role === 'trainer' ? (
                      <TrainerHome
                        visits={visits}
                        user={currentUser}
                        members={members}
                        clubName={club.name}
                        navigate={openModule}
                      />
                    ) : role === 'bartender' ? (
                      <BartenderHome
                        employeeName={currentUser.name}
                        clubName={club.name}
                        navigate={openModule}
                      />
                    ) : role === 'accountant' ? (
                      <AccountingHome navigate={openModule} clubName={club.name} />
                    ) : role !== 'administrator' ? (
                      <RoleOverview user={currentUser} navigate={openModule} />
                    ) : (
                      <AdminOverview key={workstationId} />
                    )
                  ) : (
                    <Members
                      key={members.length}
                      members={members}
                      onMember={openMember}
                      hidePhones={role === 'administrator'}
                    />
                  )}
                </div>
              </AdminPageLayout>
            </main>
            <nav className="mobile-nav" aria-label="Мобильная навигация">
              {visibleNavigation.map((n) => (
                <button
                  key={n.id}
                  className={
                    page === n.id || (n.id === 'members' && page === 'client-profile')
                      ? 'active'
                      : ''
                  }
                  aria-current={
                    page === n.id || (n.id === 'members' && page === 'client-profile')
                      ? 'page'
                      : undefined
                  }
                  onClick={() => goTo(n.id)}
                >
                  <n.icon size={20} strokeWidth={1.75} />
                  <span>{n.id === 'overview' ? 'Главная' : n.label}</span>
                </button>
              ))}
              {(role === 'marketer' || role === 'accountant') && (
                <>
                  <button
                    className={
                      page === 'admin-section' &&
                      adminSection === (role === 'marketer' ? 'crm' : 'cash')
                        ? 'active'
                        : ''
                    }
                    onClick={() => openModule(role === 'marketer' ? 'crm' : 'cash')}
                  >
                    <Users size={20} />
                    <span>{role === 'marketer' ? 'Маркетинг' : 'Касса'}</span>
                  </button>
                  <button
                    className={
                      page === 'admin-section' && adminSection === 'statistics' ? 'active' : ''
                    }
                    onClick={() => openModule('statistics')}
                  >
                    <ChartNoAxesCombined size={20} />
                    <span>Отчёты</span>
                  </button>
                </>
              )}
              {(role === 'trainer' || role === 'bartender') && (
                <>
                  <button
                    className={`${role === 'trainer' ? 'mobile-nav-schedule ' : ''}${
                      page === 'admin-section' &&
                      adminSection === (role === 'trainer' ? 'schedule' : 'bar-catalog')
                        ? 'active'
                        : ''
                    }`}
                    onClick={() => openModule(role === 'trainer' ? 'schedule' : 'bar-catalog')}
                  >
                    {role === 'trainer' ? <CalendarDays size={20} /> : <CupSoda size={20} />}
                    <span>{role === 'trainer' ? 'Расписание' : 'Каталог'}</span>
                  </button>
                  <button
                    className={
                      page === 'admin-section' &&
                      adminSection === (role === 'trainer' ? 'trainer-clients' : 'bar-sales')
                        ? 'active'
                        : ''
                    }
                    onClick={() => openModule(role === 'trainer' ? 'trainer-clients' : 'bar-sales')}
                  >
                    {role === 'trainer' ? <Users size={20} /> : <CreditCard size={20} />}
                    <span>{role === 'trainer' ? 'Клиенты' : 'Продажи'}</span>
                  </button>
                </>
              )}
              {(role === 'administrator' || managingRole) && (
                <>
                  <button
                    className={`mobile-nav-schedule ${
                      page === 'admin-section' && adminSection === 'schedule' ? 'active' : ''
                    }`}
                    onClick={() => openModule('schedule')}
                  >
                    <CalendarDays size={20} />
                    <span>Расписание</span>
                  </button>
                  <button
                    aria-current={page === 'sections' ? 'page' : undefined}
                    className={page === 'sections' ? 'active' : ''}
                    onClick={openSections}
                  >
                    <Menu size={20} />
                    <span>Все разделы</span>
                  </button>
                </>
              )}
            </nav>
          </div>
        </div>
        {device === 'mobile' && (
          <p className="mobile-preview-hint">Мобильный вид тех же экранов.</p>
        )}
      </div>
      {modal === 'club' && (
        <Modal title="Рабочий клуб" subtitle={network.name} onClose={closeModal}>
          <p className="club-context-note">
            {availableClubs.length === 1
              ? 'Для этой роли доступен один клуб.'
              : 'Выберите клуб для расписания и операций. Сводка сети остаётся общей.'}
          </p>
          <div className="club-context-options" role="group" aria-label="Доступные клубы">
            {availableClubs.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={item.id === club.id}
                onClick={() => {
                  setWorkingClubs((previous) => ({ ...previous, [role]: item.id }));
                  setScenario('default');
                  setModal(null);
                }}
              >
                <ClubLogo brand={item.brand} variant="compact" decorative />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.city}</small>
                </span>
                {item.id === club.id && <Check size={18} aria-label="Текущий клуб" />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === 'add' && (
        <NewMemberDialog
          companies={workspace.data.companies}
          staff={currentUser.name}
          members={members}
          hidePhones={role === 'administrator'}
          onClose={closeModal}
          onOpen={(member) => {
            setModal(null);
            openMember(member);
          }}
          onCreate={addMember}
          onUpdate={(updated) => {
            if (!currentRole.canAddMembers || !members.some((member) => member.id === updated.id))
              return 'Обновление клиента недоступно.';
            setMembers((previous) =>
              previous.map((member) => (member.id === updated.id ? updated : member)),
            );
            setModal(null);
            openMember(updated);
            workspace.put('logs', {
              id: `client-update-${crypto.randomUUID()}`,
              name: 'Изменение карточки клиента',
              memberId: String(updated.id),
              user: currentUser.name,
              date: demoStamp(nextDemoNow()),
              status: 'Выполнено',
              description: 'Данные обновлены после проверки совпадения при добавлении клиента.',
            });
            notify('Данные клиента обновлены');
          }}
        />
      )}
      {modal === 'reset' && (
        <Modal
          title="Начать с чистого листа?"
          subtitle="Восстановим исходные демоданные, записи на занятия, задачи и состояние экрана. Изменения в памяти будут сброшены."
          onClose={closeModal}
        >
          <div className="modal-actions">
            <Button variant="secondary" onClick={closeModal}>
              Отмена
            </Button>
            <Button onClick={reset}>
              <RotateCcw size={15} />
              Сбросить данные
            </Button>
          </div>
        </Modal>
      )}
      {selectedClass !== null && (
        <Modal
          title={classes[selectedClass].name}
          subtitle="Групповое занятие · 1 ноября 2026"
          onClose={closeClass}
        >
          <div className="class-detail">
            <div className={`class-detail-icon avatar-${classes[selectedClass].color}`}>
              <Dumbbell size={32} />
            </div>
            <dl>
              <div>
                <dt>Начало</dt>
                <dd>{classes[selectedClass].time}</dd>
              </div>
              <div>
                <dt>Длительность</dt>
                <dd>{classes[selectedClass].duration}</dd>
              </div>
              <div>
                <dt>Тренер</dt>
                <dd>{classes[selectedClass].trainer}</dd>
              </div>
              <div>
                <dt>Зал</dt>
                <dd>{classes[selectedClass].room}</dd>
              </div>
              <div>
                <dt>Записано</dt>
                <dd>
                  {classes[selectedClass].booked} из {classes[selectedClass].capacity}
                </dd>
              </div>
            </dl>
            <div className="inline-success">
              <Check size={16} />
              Занятие в расписании
            </div>
          </div>
        </Modal>
      )}
      {toast && <Toast message={toast} />}
      {screenLocked && (
        <ScreenLock
          name={currentUser.name}
          onUnlock={() => {
            rememberScreenLock(false);
            setScreenLocked(false);
          }}
        />
      )}
    </div>
  );
}
function SlidersIcon() {
  return (
    <>
      <span className="state-menu-icon">
        <span />
        <span />
        <span />
      </span>
    </>
  );
}
