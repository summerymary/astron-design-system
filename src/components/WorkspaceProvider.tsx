import { useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createWorkspaceData } from '../data/workspace';
import type { DemoRecord } from '../data/workspace';
import { WorkspaceContext as Context } from '../lib/workspace-context';
import { reserveSeatNotification } from '../lib/schedule-attendance';
import { trainingVisit } from '../lib/training-visit';
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(createWorkspaceData);
  const current = useRef(data);
  const update = (change: (previous: typeof data) => typeof data) => {
    const previous = current.current;
    const updated = change(previous);
    const alerts: DemoRecord[] = [];
    if (previous.events !== updated.events) {
      const byId = new Map(previous.events.map((e) => [e.id, e]));
      for (const event of updated.events) {
        const old = byId.get(event.id);
        if (old === event || event.kind !== 'personal' || !event.trainerId) continue;
        const cancelled = event.status === 'Отменено' && old?.status !== 'Отменено';
        if (!cancelled && old?.memberId === event.memberId) continue;
        const removed = cancelled || !event.memberId;
        if (!event.memberId && !old?.memberId) continue;
        alerts.push({
          id: demoId('trainer-notice'),
          trainerId: event.trainerId,
          memberId: event.memberId || old!.memberId,
          eventId: event.id,
          name: removed ? 'Отмена персональной тренировки' : 'Новая персональная запись',
          day: event.day,
          time: event.time,
          club: event.club,
        });
      }
    }
    current.current = alerts.length
      ? { ...updated, 'trainer-notices': [...alerts, ...(updated['trainer-notices'] || [])] }
      : updated;
    setData(current.current);
  };
  const [barOpen, setBarOpen] = useState(false);
  const put = (collection: string, record: DemoRecord) =>
    update((previous) => {
      const notice =
        collection === 'events'
          ? reserveSeatNotification(
              previous.events.find((row) => row.id === record.id),
              record,
              (previous.notifications || []).filter(
                (row) => row.eventId === record.id && row.type === 'Резерв',
              ).length + 1,
            )
          : null;
      return {
        ...previous,
        [collection]: previous[collection]?.some((row) => row.id === record.id)
          ? previous[collection].map((row) => (row.id === record.id ? record : row))
          : [...(previous[collection] ?? []), record],
        ...(notice ? { notifications: [...(previous.notifications || []), notice] } : {}),
      };
    });
  const remove = (collection: string, id: string) =>
    update((previous) => ({
      ...previous,
      [collection]: previous[collection].filter((row) => row.id !== id),
    }));
  return (
    <Context.Provider
      value={{
        data,
        put,
        transact: update,
        remove,
        registerTrainingVisit: (request) => {
          const result = trainingVisit(current.current, request);
          update(() => result.data);
          return result;
        },
        barOpen,
        setBarOpen,
        reset: () => {
          update(() => createWorkspaceData());
          setBarOpen(false);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error('WorkspaceProvider is required');
  return value;
}
export function demoId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}
