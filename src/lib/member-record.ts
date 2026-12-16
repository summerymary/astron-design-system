import type { Member } from '../types';
import type { DemoRecord } from '../data/workspace';
import {
  memberContactError,
  normalizedBirthDate,
  normalizedMemberPhone,
} from './member-duplicates';
import { clientCard } from './member-search';

export const benefitCategories = [
  'Пенсионер',
  'Ветеран',
  'Многодетная семья',
  'Студент',
  'Другая категория',
];
export const genders = ['Женский', 'Мужской'];

export function memberPhoneMask(input: string) {
  const raw = input.trim();
  if (!raw || !/^\+?[\d\s().−-]*$/.test(raw)) return raw;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  if (raw.startsWith('+') && !raw.startsWith('+7')) return raw;
  const number =
    digits.length === 10 && !raw.startsWith('+') && !raw.includes('(')
      ? digits
      : digits.replace(/^[78]/, '');
  if (number.length > 10) return raw;
  return (
    '+7' +
    (number ? ' (' + number.slice(0, 3) : '') +
    (number.length > 3 ? ') ' + number.slice(3, 6) : '') +
    (number.length > 6 ? '-' + number.slice(6, 8) : '') +
    (number.length > 8 ? '-' + number.slice(8) : '')
  );
}

export function recordDraft(member?: Member) {
  const [surname = '', givenName = '', ...rest] = (member?.fullName || member?.name || '')
    .trim()
    .split(/\s+/);
  return {
    surname: member?.surname ?? surname,
    givenName: member?.givenName ?? givenName,
    patronymic: member?.patronymic ?? rest.join(' '),
    gender: member?.gender === 'Не указан' ? '' : member?.gender || '',
    birthDate: normalizedBirthDate(member?.birthDate || ''),
    phone: member && normalizedMemberPhone(member.phone) ? memberPhoneMask(member.phone) : '',
    email: member?.email || '',
    organization: member?.organization || '',
    companyId: member?.companyId || '',
    category: member?.benefit?.category || '',
    document: member?.benefit?.document || '',
    expires: member?.benefit?.expires || '',
    verified: !!member?.benefit?.verifiedBy,
    photoDataUrl: member?.photoDataUrl || '',
    cardNumber: member?.cardNumber || '',
    tags: member?.tags || '',
  };
}
export type MemberRecordDraft = ReturnType<typeof recordDraft>;
export const recordName = (draft: MemberRecordDraft) =>
  [draft.surname, draft.givenName, draft.patronymic]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');

export function phoneProblem(phone: string) {
  if (!phone) return null;
  if (
    !normalizedMemberPhone(phone) ||
    !/^\+?[\d\s().−-]+$/.test(phone) ||
    (/^(?:\+7|8)/.test(phone) && phone.replace(/\D/g, '').length !== 11)
  )
    return 'Проверьте телефон. Пример номера в России — +7 (999) 123-45-67.';
  return null;
}

export function recordProblem(
  draft: MemberRecordDraft,
  companies: DemoRecord[],
  today: string,
  previous?: Member,
) {
  if (!/\p{L}/u.test(draft.surname)) return 'Укажите фамилию.';
  if (!/\p{L}/u.test(draft.givenName)) return 'Укажите имя.';
  if (!genders.includes(draft.gender)) return 'Выберите пол клиента.';
  const invalidPhone = phoneProblem(draft.phone);
  if (invalidPhone) return invalidPhone;
  const problem = memberContactError({ ...draft, fullName: recordName(draft) });
  if (problem) return problem;
  if (draft.birthDate && draft.birthDate > today)
    return 'Дата рождения не может быть позже текущего дня клуба.';
  if (
    draft.companyId &&
    draft.companyId !== previous?.companyId &&
    !companies.some((c) => c.id === draft.companyId && c.status === 'Активна')
  )
    return 'Выберите действующую компанию.';
  if (draft.category) {
    if (draft.expires && !normalizedBirthDate(draft.expires))
      return 'Проверьте срок действия льготы.';
    if (draft.verified && !draft.document.trim())
      return 'Для подтверждения укажите документ о льготе.';
    if (draft.verified && draft.expires && draft.expires < today && !sameProof(previous, draft))
      return 'Срок действия документа истёк. Проверьте дату или снимите подтверждение.';
  }
  return null;
}

function sameProof(previous: Member | undefined, draft: MemberRecordDraft) {
  return (
    previous?.benefit?.verifiedBy &&
    previous.benefit.document === draft.document.trim() &&
    previous.benefit.category === draft.category &&
    previous.benefit.expires === draft.expires
  );
}

export function benefitStatus(benefit: Member['benefit'], today: string) {
  if (!benefit) return 'Не указана';
  if (benefit.expires && benefit.expires < today) return 'Срок истёк';
  return benefit.verifiedBy && benefit.document ? 'Подтверждена' : 'Ожидает подтверждения';
}

export function memberDetails(
  draft: MemberRecordDraft,
  staff: string,
  today: string,
  previous?: Member,
) {
  const fullName = recordName(draft);
  const proof = sameProof(previous, draft) ? previous?.benefit : undefined;
  return {
    fullName,
    name: fullName,
    surname: draft.surname.trim(),
    givenName: draft.givenName.trim(),
    patronymic: draft.patronymic.trim(),
    gender: draft.gender,
    birthDate: draft.birthDate,
    phone: draft.phone.trim() || 'Не указан',
    email: draft.email.trim(),
    companyId: draft.companyId || undefined,
    organization: draft.organization.trim(),
    tags: draft.tags.trim(),
    photoDataUrl: draft.photoDataUrl || undefined,
    benefit: draft.category
      ? {
          category: draft.category,
          document: draft.document.trim(),
          expires: draft.expires,
          ...(draft.verified
            ? { verifiedBy: proof?.verifiedBy || staff, verifiedOn: proof?.verifiedOn || today }
            : {}),
        }
      : undefined,
  };
}

export function newMember(
  draft: MemberRecordDraft,
  staff: string,
  today: string,
  members: Member[],
  cards: Record<number, string>,
): Member {
  const id = Math.max(1000, ...members.map((m) => m.id)) + 1;
  let number = id + 99000;
  while (members.some((m) => clientCard(m, cards) === String(number))) number++;
  return {
    id,
    ...memberDetails(draft, staff, today),
    // An explicit empty string prevents the legacy card fallback for a corporate first visit.
    cardNumber: draft.companyId ? '' : String(number),
    plan: 'Без абонемента',
    status: 'active',
    joined: today.split('-').reverse().join('.'),
    expires: '',
    visits: 0,
    color: 'sage',
  };
}
