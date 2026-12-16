import { useState } from 'react';
import { X } from 'lucide-react';
import type { DemoUser, Member } from '../types';
import { cancelBooking } from '../lib/booking-cancellation';
import { demoStamp, registrationNow } from '../lib/demo-clock';
import { dayText, eventTime } from '../lib/schedule';
import { clientName } from '../lib/client-display';
import { Button, ConfirmDialog } from './ui';
import { useWorkspace } from './WorkspaceProvider';

export function CancelBookingButton({
  eventId,
  user,
  member,
  onCancelled,
}: {
  eventId: string;
  user: DemoUser;
  member: Member;
  onCancelled: () => void;
}) {
  const { data, put } = useWorkspace();
  const [open, setOpen] = useState(false);
  const event = data.events.find((e) => e.id === eventId);
  const check = () => cancelBooking(data, eventId, member, user, demoStamp(registrationNow()));
  if (!event || !check()) return null;
  return (
    <>
      <Button variant="danger-ghost" onClick={() => setOpen(true)}>
        <X size={16} />
        Отменить запись
      </Button>
      {open && (
        <ConfirmDialog
          title="Отменить запись клиента?"
          subject={
            clientName(member) +
            ' · ' +
            event.name +
            ' · ' +
            dayText(event.day, true) +
            ' · ' +
            eventTime(event) +
            ' · ' +
            event.trainer
          }
          description={
            event.kind === 'personal'
              ? 'Персональная тренировка будет отменена. Посещения и баланс сохранятся.'
              : 'Из списка уберём только этого клиента. Занятие и записи остальных участников сохранятся.'
          }
          confirmLabel="Да, отменить запись"
          cancelLabel="Оставить запись"
          onClose={() => setOpen(false)}
          onConfirm={() => {
            const next = check();
            setOpen(false);
            if (next) {
              put('events', next);
              onCancelled();
            }
          }}
        />
      )}
    </>
  );
}
