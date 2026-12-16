export type Page = 'sections' | 'overview' | 'members' | 'admin-section' | 'client-profile';
export type Scenario = 'default' | 'empty' | 'loading' | 'error';
export type Device = 'desktop' | 'mobile';
export type MemberStatus = 'active' | 'expiring' | 'paused';
export type VisitKind = 'gym' | 'group' | 'personal' | 'online';
export type RegisterVisit = (
  member: Member,
  kind: VisitKind,
  passName?: string,
  passId?: string,
  context?: { at: string; club: string; eventId: string },
) => void;
export interface Visit {
  id: string;
  eventId?: string;
  trainer?: string;
  memberId: number;
  passId?: string;
  card: string;
  enteredAt: string;
  kind: VisitKind;
  plan: string;
  clubId: string;
}
export type UserRole =
  | 'administrator'
  | 'trainer'
  | 'bartender'
  | 'club-director'
  | 'network-director'
  | 'marketer'
  | 'accountant'
  | 'fitness-director'
  | 'operations-director'
  | 'sysadmin';

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  networkId: string;
  clubIds: string[];
}

export interface RoleDefinition {
  id: UserRole;
  label: string;
  scope: 'club' | 'network';
  canViewMembers: boolean;
  canAddMembers: boolean;
}

export interface StatsTrendGraphic {
  kind: 'trend';
  points: readonly { label: string; value: number }[];
  domain: 'zero' | 'extent';
  description: string;
}
export type StatsGraphic =
  | StatsTrendGraphic
  | {
      kind: 'network';
      nodes: readonly { id: string; label: string; x: number; y: number }[];
      links: readonly (readonly [string, string])[];
      description: string;
    };

export interface RoleHomeData {
  title: string;
  caption: string;
  summaryTitle: string;
  summaryText: string;
  metrics: { label: string; value: string; detail: string; graphic?: StatsGraphic }[];
  itemsTitle: string;
  itemsCaption: string;
  items: { id: string; title: string; subtitle: string; time: string; status: string }[];
  noteTitle: string;
  noteText: string;
  emptyTitle: string;
  emptyDescription: string;
}
export interface Member {
  id: number;
  cardNumber?: string;
  name: string;
  fullName?: string;
  surname?: string;
  givenName?: string;
  patronymic?: string;
  companyId?: string;
  benefit?: {
    category: string;
    document: string;
    expires: string;
    verifiedBy?: string;
    verifiedOn?: string;
  };
  photoIndex?: number;
  photoDataUrl?: string;
  birthDate?: string;
  gender?: string;
  organization?: string;
  email: string;
  phone: string;
  plan: string;
  status: MemberStatus;
  joined: string;
  expires: string;
  visits: number;
  initialPassVisits?: number;
  color: string;
  archived?: boolean;
  tags?: string;
}
