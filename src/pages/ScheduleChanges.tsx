import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { DemoUser } from '../types';
import type { Change, ScheduleAction } from '../lib/schedule-changes';
import {
  amendSchedule,
  checkSchedule,
  previousSchedule,
  publishSchedule,
  scheduleDraftKey,
  slotLabel,
} from '../lib/schedule-changes';
import { demoStamp, registrationNow } from '../lib/demo-clock';
import { Button, ConfirmDialog, Modal } from '../components/ui';
import { Field } from '../components/Field';
import { Select } from '../components/Select';
import { Notice, DataTable } from '../components/WorkspaceUI';
import { useWorkspace, demoId } from '../components/WorkspaceProvider';

export function ScheduleChanges({
  club,
  user,
  trainers,
  day,
  onClose,
  onSaved,
}: {
  club: string;
  user: DemoUser;
  trainers: string[];
  day: string;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const { data, put, transact } = useWorkspace();
  const key = scheduleDraftKey(user, club);
  const stored = data['schedule-drafts']?.find((d) => d.id === key);
  const changes: Change[] = stored ? JSON.parse(stored.changes) : [];
  const at = demoStamp(registrationNow());
  const previous = previousSchedule(data, club);
  const events = data.events
    .flatMap((e) => {
      const change = changes.find((c) => c.before.id === e.id);
      return !change ? [e] : change.after ? [change.after] : [];
    })
    .filter(
      (e) =>
        e.club === club &&
        e.kind !== 'personal' &&
        !e.present &&
        !['Отменено', 'Завершено'].includes(e.status) &&
        e.day + 'T' + e.time > at,
    )
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
  const [id, setId] = useState(events.find((e) => e.day === day)?.id || events[0]?.id || '');
  const current = events.find((e) => e.id === id);
  const [action, setAction] = useState<ScheduleAction>('edit');
  const [scope, setScope] = useState<'one' | 'range' | 'future'>('one');
  const [through, setThrough] = useState(day);
  const [time, setTime] = useState('');
  const [trainer, setTrainer] = useState('');
  const [room, setRoom] = useState('');
  const [template, setTemplate] = useState('');
  const [otherId, setOtherId] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  const [discard, setDiscard] = useState(false);
  const swap = action === 'time' || action === 'room';
  const reset = () => {
    setScope('one');
    setTime('');
    setRoom('');
    setTrainer('');
    setTemplate('');
    setOtherId('');
    setError('');
  };
  const save = (rows: Change[]) =>
    put('schedule-drafts', { id: key, changes: JSON.stringify(rows) });
  const stage = () => {
    try {
      const rows = amendSchedule(
        data,
        changes,
        { id, action, otherId, scope, through, time, trainer, room, template },
        club,
        user,
        at,
      );
      if (JSON.stringify(rows) === JSON.stringify(changes))
        throw new Error('Сначала измените параметры занятия.');
      save(rows);
      reset();
      setId('');
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const revise = (rows: Change[]) => {
    try {
      checkSchedule(data, rows, club, user, demoStamp(registrationNow()));
      save(rows);
      reset();
      setId('');
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const publish = () => {
    try {
      transact((live) =>
        publishSchedule(live, changes, club, user, demoStamp(registrationNow()), demoId('batch')),
      );
      onSaved(
        'Расписание обновлено. Изменено занятий — ' +
          changes.length +
          '. Уведомления созданы в прототипе.',
      );
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <>
      <Modal
        size="wide"
        title={review ? 'Проверить изменения' : 'Черновик расписания'}
        subtitle={club + ' · групповые занятия'}
        onClose={onClose}
      >
        <div className="modal-scroll-body ws-stack">
          {!review && (
            <>
              <Notice>
                До подтверждения правки видны только в этом окне. При закрытии черновик сохраняется
                до перезагрузки страницы.
              </Notice>
              {!changes.length && !!previous.length && (
                <div className="ws-actions">
                  <Button variant="secondary" onClick={() => revise(previous)}>
                    Вернуть прежнее расписание
                  </Button>
                  <span className="ws-muted">
                    В черновик попадут замены, переносы и временные отмены последней публикации
                    клуба. Удалённые занятия не восстанавливаются.
                  </span>
                </div>
              )}
              <Field label="Занятие">
                <Select
                  searchable
                  value={current?.id || ''}
                  onChange={(e) => {
                    setId(e.target.value);
                    reset();
                  }}
                >
                  <option value="">Выберите занятие</option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {slotLabel(e)}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="ws-fields">
                <Field label="Действие">
                  <Select
                    value={action}
                    onChange={(e) => {
                      setAction(e.target.value as ScheduleAction);
                      reset();
                    }}
                  >
                    <option value="edit">Перенос или замена</option>
                    <option value="cancel">Временная отмена</option>
                    <option value="delete">Удалить из расписания</option>
                    <option value="time">Поменять занятия местами</option>
                    <option value="room">Обменять залы</option>
                  </Select>
                </Field>
                {swap ? (
                  <Field label="Второе занятие">
                    <Select searchable value={otherId} onChange={(e) => setOtherId(e.target.value)}>
                      <option value="">Выберите занятие</option>
                      {events
                        .filter((e) => e.id !== id)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {slotLabel(e)}
                          </option>
                        ))}
                    </Select>
                  </Field>
                ) : (
                  <>
                    <Field label="Период">
                      <Select
                        value={scope}
                        onChange={(e) => setScope(e.target.value as typeof scope)}
                      >
                        <option value="one">Только это занятие</option>
                        <option value="range">С этой даты по указанную</option>
                        <option value="future">С этой даты и далее</option>
                      </Select>
                    </Field>
                    {scope === 'range' && (
                      <Field label="По дату включительно">
                        <input
                          type="date"
                          min={current?.day}
                          value={through}
                          onChange={(e) => setThrough(e.target.value)}
                        />
                      </Field>
                    )}
                  </>
                )}
                {action === 'edit' && (
                  <>
                    <Field label="Новая тренировка">
                      <Select
                        searchable
                        value={template}
                        onChange={(e) => setTemplate(e.target.value)}
                      >
                        <option value="">Без замены</option>
                        {data['training-templates']
                          .filter((r) => r.status === 'Активен')
                          .map((r) => (
                            <option value={r.id} key={r.id}>
                              {r.name}
                            </option>
                          ))}
                      </Select>
                    </Field>
                    <Field label="Тренер">
                      <Select value={trainer} onChange={(e) => setTrainer(e.target.value)}>
                        <option value="">Без замены</option>
                        {trainers.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Начало">
                      <input
                        type="time"
                        value={time || current?.time || ''}
                        onChange={(e) => setTime(e.target.value)}
                      />
                    </Field>
                    <Field label="Зал">
                      <Select value={room} onChange={(e) => setRoom(e.target.value)}>
                        <option value="">Без замены</option>
                        {data.rooms
                          .filter((r) => r.club === club && r.status !== 'В архиве')
                          .map((r) => (
                            <option key={r.id}>{r.name}</option>
                          ))}
                      </Select>
                    </Field>
                  </>
                )}
              </div>
              {scope !== 'one' && (
                <p className="ws-muted">
                  В выбранном периоде меняются уже созданные занятия с тем же названием, тренером и
                  временем начала.
                </p>
              )}
              {action === 'delete' && (
                <Notice tone="warning">
                  При публикации будут удалены выбранные занятия и записи участников. Проверьте
                  перечень перед подтверждением.
                </Notice>
              )}
              <div className="ws-actions">
                <Button disabled={!current} variant="secondary" onClick={stage}>
                  В черновик
                </Button>
              </div>
            </>
          )}
          {!!changes.length && (
            <>
              <h3>Изменения · {changes.length}</h3>
              <DataTable
                tableLabel="Изменения расписания"
                rows={changes.map((c) => ({
                  id: c.before.id,
                  name: slotLabel(c.before),
                  after: c.after ? slotLabel(c.after) : 'Удаление занятия и записей',
                  booked: c.before.booked || '0',
                }))}
                columns={[
                  { key: 'name', label: 'Сейчас' },
                  { key: 'after', label: 'После подтверждения' },
                  { key: 'booked', label: 'Записано' },
                  ...(review
                    ? []
                    : [
                        {
                          key: 'undo',
                          label: 'Действие',
                          render: (row: { id: string }) => (
                            <Button
                              variant="ghost"
                              onClick={() =>
                                revise(changes.filter((change) => change.before.id !== row.id))
                              }
                            >
                              Убрать правку
                            </Button>
                          ),
                        },
                      ]),
                ]}
              />
            </>
          )}
          {error && <Notice tone="warning">{error}</Notice>}
        </div>
        <div className="modal-actions">
          {review ? (
            <>
              <Button variant="secondary" onClick={() => setReview(false)}>
                <ArrowLeft size={16} />К редактированию
              </Button>
              <Button onClick={publish}>Подтвердить изменения</Button>
            </>
          ) : (
            <>
              {!!changes.length && (
                <Button variant="danger-ghost" onClick={() => setDiscard(true)}>
                  Сбросить
                </Button>
              )}
              <Button variant="secondary" onClick={onClose}>
                Закрыть
              </Button>
              <Button
                disabled={!changes.length}
                onClick={() => {
                  setError('');
                  setReview(true);
                }}
              >
                Проверить изменения
              </Button>
            </>
          )}
        </div>
      </Modal>
      {discard && (
        <ConfirmDialog
          title="Сбросить черновик?"
          subject={club}
          description="Правки будут удалены. Расписание останется прежним."
          confirmLabel="Сбросить"
          onClose={() => setDiscard(false)}
          onConfirm={() => {
            save([]);
            reset();
            setDiscard(false);
          }}
        />
      )}
    </>
  );
}
