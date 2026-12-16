import type { DemoRecord } from '../data/workspace';
import type { Member } from '../types';
import { findMemberDuplicates, normalizedBirthDate } from './member-duplicates';
import {
  memberPhoneMask,
  newMember,
  recordDraft,
  recordName,
  recordProblem,
} from './member-record';

const headings = [
  'Фамилия',
  'Имя',
  'Отчество',
  'Пол',
  'Дата рождения',
  'Телефон',
  'Электронная почта',
];
export function employeeCsv(staff: Member[]) {
  const rows = staff.map((member) => {
    const d = recordDraft(member);
    return [d.surname, d.givenName, d.patronymic, d.gender, d.birthDate, d.phone, d.email];
  });
  return (
    '\uFEFF' +
    [headings, ...rows]
      .map((row) =>
        row
          .map((value) => {
            const text = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
            return '"' + text.replaceAll('"', '""') + '"';
          })
          .join(';'),
      )
      .join('\r\n') +
    '\r\n'
  );
}

function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"') {
      if (quoted && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === ';' || c === '\n')) {
      row.push(cell.trim().replace(/^'(?=[=+@-])/, ''));
      cell = '';
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  if (quoted || rows[0]?.join(';') !== headings.join(';'))
    throw new Error('Проверьте заголовки и разделитель «;» по шаблону CSV.');
  if (rows.length < 2) throw new Error('Нет строк с сотрудниками.');
  return rows.slice(1);
}

export function previewEmployees(
  text: string,
  company: DemoRecord,
  members: Member[],
  today: string,
) {
  if (company.status !== 'Активна') throw new Error('Компания в архиве.');
  const seen: Member[] = [];
  return csvRows(text).map((cells, i) => {
    const [surname, givenName, patronymic, gender, birth, phone, email] = cells;
    const draft = {
      ...recordDraft(),
      surname,
      givenName,
      patronymic,
      gender,
      birthDate: normalizedBirthDate(birth || '') || birth,
      phone: memberPhoneMask(phone || ''),
      email,
      companyId: company.id,
    };
    if (cells.length !== headings.length)
      throw new Error('Строка ' + (i + 2) + '. Нужно семь столбцов по шаблону.');
    const name = recordName(draft);
    const contact = { ...draft, fullName: name };
    const issue =
      recordProblem(draft, [company], today) ||
      (email && !/^[^\s@]+@[^\s@]+$/.test(email) ? 'Проверьте почту.' : '') ||
      (findMemberDuplicates(seen, contact).length ||
      seen.some(
        (m) =>
          m.fullName === name &&
          m.birthDate === draft.birthDate &&
          m.phone === (draft.phone || 'Не указан'),
      )
        ? 'Повтор в файле'
        : '');
    if (!issue)
      seen.push({
        ...contact,
        id: i,
        name,
        phone: draft.phone || 'Не указан',
        plan: '',
        status: 'active',
        joined: '',
        expires: '',
        visits: 0,
        color: '',
      });
    const matches = findMemberDuplicates(members, contact).map((m) => m.member);
    const candidates = members.filter(
      (m) =>
        matches.includes(m) ||
        (m.fullName || m.name).toLocaleLowerCase('ru').replaceAll('ё', 'е') ===
          name.toLocaleLowerCase('ru').replaceAll('ё', 'е'),
    );
    return { id: String(i + 2), name, draft, issue, candidates };
  });
}
export function importEmployees(
  text: string,
  company: DemoRecord,
  members: Member[],
  today: string,
  staff: string,
  cards: Record<number, string>,
  choices: Record<string, string>,
) {
  const rows = previewEmployees(text, company, members, today);
  const updated = [...members],
    linked: Member[] = [];
  for (const row of rows) {
    const choice = choices[row.id] ?? (row.candidates.length ? 'skip' : 'new');
    if (row.issue || choice === 'skip') continue;
    if (choice === 'new') {
      const created = newMember(row.draft, staff, today, updated, cards);
      updated.unshift(created);
      linked.push(created);
    } else {
      const existing = row.candidates.find((m) => String(m.id) === choice);
      if (
        !existing ||
        existing.archived ||
        existing.companyId ||
        linked.some((m) => m.id === existing.id)
      )
        throw new Error('Строка ' + row.id + '. Проверьте выбор клиента и привязку к компании.');
      const member = { ...existing, companyId: company.id };
      updated[updated.indexOf(existing)] = member;
      linked.push(member);
    }
  }
  if (!linked.length) throw new Error('Выберите хотя бы одного сотрудника для привязки.');
  return { updated, linked };
}
