import type { DemoRecord as Row } from '../data/workspace';
import type { DemoUser } from '../types';
import { isManagementRole } from './staff-rules';
import { dayText, moveEvent, overlaps, templateEvent, validateEvent } from './schedule';

type Data = Record<string, Row[]>;
export type Change = { before: Row; after: Row | null };
export type ScheduleAction = 'edit' | 'cancel' | 'delete' | 'time' | 'room';
export const slotLabel = (e: Row) =>
  [
    dayText(e.day, true),
    e.time,
    e.name,
    e.trainer,
    e.room,
    e.status === 'Отменено' ? 'Отменено' : '',
  ]
    .filter(Boolean)
    .join(' · ');
export const scheduleDraftKey = (user: DemoUser, club: string) => user.id + ':' + club;
const same = (a: Row, b: Row) => Object.keys({ ...a, ...b }).every((key) => a[key] === b[key]);

// A return is staged and verified like any other change. A deletion stays final.
export function previousSchedule(data: Data, club: string): Change[] {
  const saved = data['schedule-restores']?.find((row) => row.id === club);
  return saved ? JSON.parse(saved.changes) : [];
}

export function checkSchedule(
  data: Data,
  changes: Change[],
  club: string,
  user: DemoUser,
  at: string,
) {
  if (
    !isManagementRole(user.role) ||
    !data.clubs.some((c) => c.name === club && user.clubIds.includes(c.id))
  )
    throw new Error('Нет доступа к расписанию клуба.');
  const restored = previousSchedule(data, club);
  const byId = new Map(changes.map((c) => [c.before.id, c]));
  if (byId.size !== changes.length) throw new Error('Повтор занятия в черновике.');
  for (const { before, after } of changes) {
    const current = data.events.find((r) => r.id === before.id);
    if (!current || !same(current, before))
      throw new Error(
        'Занятие или список участников изменились. Сбросьте устаревшие правки и проверьте расписание.',
      );
    if (
      current.club !== club ||
      current.kind === 'personal' ||
      current.present ||
      current.status === 'Завершено' ||
      (current.status === 'Отменено' &&
        !restored.some(
          (row) => same(row.before, current) && row.after && after && same(row.after, after),
        )) ||
      current.day + 'T' + current.time <= at
    )
      throw new Error('В черновике доступны только предстоящие групповые занятия без отметок.');
    if (
      after &&
      (after.id !== before.id ||
        after.club !== club ||
        after.kind !== before.kind ||
        after.attendees !== before.attendees ||
        after.reserve !== before.reserve ||
        after.booked !== before.booked ||
        after.present !== before.present ||
        after.day + 'T' + after.time <= at)
    )
      throw new Error('Проверьте время, клуб и участников занятия.');
  }
  const events = data.events.flatMap((event) => {
    const change = byId.get(event.id);
    return !change ? [event] : change.after ? [change.after] : [];
  });
  for (const { after } of changes) {
    if (!after || after.status === 'Отменено') continue;
    const problem = validateEvent(after, events, data.rooms);
    if (problem) throw new Error(slotLabel(after) + ' · ' + problem);
    const attendees = new Set((after.attendees || '').split(',').filter(Boolean));
    if (
      events.some(
        (e) =>
          e.id !== after.id &&
          e.status !== 'Отменено' &&
          overlaps(e, after) &&
          (e.attendees || '').split(',').some((id) => attendees.has(id)),
      )
    )
      throw new Error('У записанного клиента уже есть занятие в это время.');
  }
  return events;
}

export function amendSchedule(
  data: Data,
  changes: Change[],
  request: {
    id: string;
    action: ScheduleAction;
    otherId: string;
    scope: 'one' | 'range' | 'future';
    through: string;
    time: string;
    trainer: string;
    room: string;
    template: string;
  },
  club: string,
  user: DemoUser,
  at: string,
) {
  const events = checkSchedule(data, changes, club, user, at);
  const event = events.find((e) => e.id === request.id);
  if (!event) throw new Error('Выберите занятие.');
  const next = new Map(changes.map((c) => [c.before.id, c]));
  const apply = (source: Row, target: Row | null) => {
    const original = next.get(source.id)?.before || source;
    if (target && same(original, target)) next.delete(source.id);
    else next.set(source.id, { before: original, after: target });
  };
  if (request.action === 'room' || request.action === 'time') {
    const other = events.find((e) => e.id === request.otherId && e.id !== event.id);
    if (!other) throw new Error('Выберите второе занятие.');
    const swap = (a: Row, b: Row) =>
      moveEvent(
        a,
        {
          day: request.action === 'time' ? b.day : a.day,
          time: request.action === 'time' ? b.time : a.time,
          room: request.action === 'room' ? b.room : a.room,
          club,
        },
        data.rooms,
      );
    if (
      request.action === 'time'
        ? event.time === other.time && event.day === other.day
        : event.room === other.room
    )
      throw new Error('Выберите разные значения для обмена.');
    apply(event, swap(event, other));
    apply(other, swap(other, event));
  } else {
    if (request.scope === 'range' && (!request.through || request.through < event.day))
      throw new Error('Проверьте последнюю дату периода.');
    const rows =
      request.scope === 'one'
        ? [event]
        : events.filter(
            (e) =>
              e.club === club &&
              e.kind !== 'personal' &&
              e.name === event.name &&
              e.trainer === event.trainer &&
              e.time === event.time &&
              e.day >= event.day &&
              (request.scope === 'future' || e.day <= request.through) &&
              !['Отменено', 'Завершено'].includes(e.status),
          );
    for (const current of rows) {
      if (request.action === 'delete') apply(current, null);
      else if (request.action === 'cancel') apply(current, { ...current, status: 'Отменено' });
      else {
        const template = data['training-templates'].find(
          (r) => r.id === request.template && r.status === 'Активен',
        );
        if (request.template && !template) throw new Error('Выберите активную тренировку.');
        const replacement = template
          ? templateEvent(
              template,
              { ...current, room: request.room || current.room, keepRoom: 'true' },
              data.rooms,
              current.trainer,
            )
          : current;
        if (template && !current.keepRoom) delete replacement.keepRoom;
        const changed: Row = { ...replacement, trainer: request.trainer || current.trainer };
        if (changed.trainer !== current.trainer)
          changed.trainerId =
            data['trainer-profiles'].find((t) => t.name === changed.trainer)?.id || '';
        const room = request.room || current.room;
        const target = { day: current.day, club, time: request.time || current.time, room };
        apply(
          current,
          !template && room === current.room
            ? { ...changed, ...target }
            : moveEvent(changed, target, data.rooms),
        );
      }
    }
  }
  const result = [...next.values()];
  checkSchedule(data, result, club, user, at);
  return result;
}

export function publishSchedule(
  data: Data,
  changes: Change[],
  club: string,
  user: DemoUser,
  at: string,
  batch: string,
) {
  if (!changes.length) throw new Error('В черновике нет изменений.');
  const events = checkSchedule(data, changes, club, user, at);
  const notes = changes.map(({ before, after }) => ({
    id: batch + ':' + before.id,
    name: after
      ? after.status === 'Отменено'
        ? 'Отмена занятия'
        : 'Изменение расписания'
      : 'Удаление занятия',
    status: 'Новое',
    unread: 'true',
    type: 'Расписание',
    section: 'schedule',
    eventId: before.id,
    club,
    time: at,
    text: slotLabel(before) + ' → ' + (after ? slotLabel(after) : 'удалено'),
    recipients: [
      ...new Set(
        [before.attendees, before.reserve, before.trainer, after?.trainer]
          .flatMap((value) => (value || '').split(','))
          .filter(Boolean),
      ),
    ].join(','),
  }));
  const returns = changes.flatMap(({ before, after }) =>
    after ? [{ before: after, after: before }] : [],
  );
  return {
    ...data,
    events,
    'schedule-restores': [
      ...(data['schedule-restores'] || []).filter((row) => row.id !== club),
      { id: club, changes: JSON.stringify(returns) },
    ],
    notifications: [...(data.notifications || []), ...notes],
    'schedule-drafts': (data['schedule-drafts'] || []).filter(
      (r) => r.id !== scheduleDraftKey(user, club),
    ),
  };
}
