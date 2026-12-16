import type { DemoRecord } from '../data/workspace';
import type { DemoUser, Member } from '../types';
import { changeAttendance, changeReserve, rosterIds } from './schedule-attendance';
import { canCancelEvent, isManagementRole } from './staff-rules';

export function cancelBooking(
  data: Record<string, DemoRecord[]>,
  eventId: string,
  member: Member,
  user: DemoUser,
  at: string,
): DemoRecord | null {
  const event = data.events.find((r) => r.id === eventId);
  const id = String(member.id);
  if (
    !event ||
    !(user.role === 'administrator' || isManagementRole(user.role)) ||
    !data.clubs.some((c) => c.name === event.club && user.clubIds.includes(c.id)) ||
    ['Завершено', 'Отменено'].includes(event.status) ||
    event.day + 'T' + event.time <= at ||
    rosterIds(event.present).includes(id) ||
    data['visit-bookings']?.some((r) => r.memberId === id && r.eventId === eventId)
  )
    return null;
  if (event.kind === 'personal') {
    if (event.memberId !== id || !canCancelEvent(event, user, at, event.club)) return null;
    return { ...event, status: 'Отменено' };
  }
  const inReserve = rosterIds(event.reserve).includes(id);
  const next = inReserve
    ? changeReserve(event, member, 'leave')
    : changeAttendance(event, member, 'remove');
  return typeof next === 'string' ? null : next;
}
