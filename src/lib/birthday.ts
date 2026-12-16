import type { DemoRecord } from '../data/workspace';
import { normalizedBirthDate } from './member-duplicates';
type Data = Record<string, DemoRecord[]>;

export function birthdayRule(data: Data): DemoRecord {
  return (
    data.preferences?.find((r) => r.id === 'birthday') || {
      id: 'birthday',
      before: '3',
      after: '3',
      percent: '',
      limit: '1',
      mode: 'exclude',
      plans: '',
    }
  );
}

export function birthdayOffer(
  data: Data,
  memberId: number,
  birthDate: string,
  today: string,
  planId?: string,
) {
  const birth = normalizedBirthDate(birthDate);
  if (!birth || birth > today) return null;
  const rule = birthdayRule(data);
  const year = Number(today.slice(0, 4));
  const anniversary = [year, year + 1, year - 1]
    .map((y) => normalizedBirthDate(y + birth.slice(4)))
    .find((date) => {
      if (!date) return false;
      const days = (Date.parse(date) - Date.parse(today)) / 86400000;
      return days >= -Number(rule.after) && days <= Number(rule.before);
    });
  if (!anniversary) return null;
  const days = (Date.parse(anniversary) - Date.parse(today)) / 86400000;
  const used = (data.ledger || []).filter(
    (r) => r.memberId === String(memberId) && r.birthday === anniversary && r.status === 'Оплачено',
  ).length;
  const remaining = Math.max(0, Number(rule.limit) - used);
  const included = rule.plans.split(',').includes(planId || '-');
  const eligible = planId && (rule.mode === 'include' ? included : !included);
  return {
    anniversary,
    days,
    remaining,
    percent: eligible && remaining && Number(rule.percent) > 0 ? Number(rule.percent) : 0,
  };
}
