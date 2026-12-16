import '../styles/registration.css';
import { birthdayOffer } from '../lib/birthday';
import { CancelBookingButton } from '../components/CancelBookingButton';
import { CancelVisitDialog } from '../components/CancelVisitDialog';
import { X } from 'lucide-react';
import { clientCard, clientName, hiddenPhone } from '../lib/client-display';
import { useState } from 'react';
import type { DemoUser, Member, RegisterVisit, Visit } from '../types';
import type { Navigate } from '../components/WorkspaceUI';
import { Avatar, Button } from '../components/ui';
import { ClientBookingDialog } from '../components/ClientBookingDialog';
import { ClientActionButton } from '../components/ClientActionButton';
import { personalBooking } from '../lib/personal-training';
import { ClientSearch } from '../components/ClientSearch';
import { VisitPassList } from '../components/VisitPassList';
import { Empty, Notice, SegmentedFilter } from '../components/WorkspaceUI';
import { demoId, useWorkspace } from '../components/WorkspaceProvider';
import { getClientProfile } from '../data/clientProfile';
import { membershipKinds } from '../data/membership-kinds';
import { money, TODAY } from '../data/workspace';
import {
  availableVisitPasses,
  ageOnDate,
  minorVisitProblem,
  bookingPassProblem,
  passUnavailable,
  recommendedPassIds,
  registrationBookings,
  usePass,
} from '../lib/registration';
import { demoStamp, registrationNow } from '../lib/demo-clock';

export function RegistrationWorkspace({
  visits,
  onReverseVisit,
  members,
  initialMember,
  clubName,
  onRegister,
  onMember,
  navigate,
  hidePhones = false,
  hasHeaderSearch = false,
  user,
}: {
  visits: Visit[];
  onReverseVisit?: (member: Member, passId: string, visit: Visit, reason: string) => void;
  members: Member[];
  initialMember: Member | null;
  clubName: string;
  onRegister: RegisterVisit;
  onMember: (member: Member) => void;
  navigate: Navigate;
  hidePhones?: boolean;
  hasHeaderSearch?: boolean;
  user: DemoUser;
}) {
  const { data, put, registerTrainingVisit } = useWorkspace();
  const [selected, setSelected] = useState<Member | null>(initialMember);
  const [passId, setPassId] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [supervisionAcknowledged, setSupervisionAcknowledged] = useState(false);
  const [done, setDone] = useState(false);
  const [completedPassName, setCompletedPassName] = useState('');
  const [error, setError] = useState('');
  const [personal, setPersonal] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [passFilter, setPassFilter] = useState('all');
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingFeedback, setBookingFeedback] = useState('');
  const [feedbackEventId, setFeedbackEventId] = useState('');
  const profile = selected
    ? getClientProfile(members.find((m) => m.id === selected.id) || selected, data)
    : null;
  const passes = profile?.subscriptions.filter((pass) => pass.kindId) || [];
  const now = demoStamp(registrationNow());
  const birthDate = profile?.birthDate || '';
  const birthday = selected && birthdayOffer(data, selected.id, birthDate, now.slice(0, 10));
  const recent =
    selected &&
    visits.find(
      (v) =>
        v.memberId === selected.id && v.passId && v.enteredAt.slice(0, 10) === now.slice(0, 10),
    );
  const club = clubName.split(' · ').at(-1)!;
  const bookings = selected
    ? registrationBookings(data.events, selected.id, club, now).map((event) =>
        personalBooking(event, data),
      )
    : [];
  const upcoming = selected
    ? data.events
        .filter(
          (e) =>
            e.club === club &&
            e.day === now.slice(0, 10) &&
            e.day + 'T' + e.time > now &&
            !['Отменено', 'Завершено'].includes(e.status) &&
            !bookings.some((b) => b.id === e.id) &&
            (e.attendees || '').split(',').includes(String(selected.id)),
        )
        .sort((a, b) => a.time.localeCompare(b.time))
    : [];
  const clearBooking = () => {
    setBookingId(null);
    setPassId(null);
    setFeedbackEventId('');
    setBookingFeedback('Запись отменена. Посещения и баланс сохранены.');
    setError('');
  };
  const selectedBookingId = bookingId ?? (bookings.length === 1 ? bookings[0].id : '');
  const needsBookingChoice = bookingId === null && bookings.length > 1;
  const booking = bookings.find((event) => event.id === selectedBookingId);
  const bookingCategory = (data['trainer-categories'] || []).find(
    (row) => row.id === booking?.trainerCategory,
  )?.name;
  const clientAge = ageOnDate(birthDate, now.split('T')[0]);
  const trainerVerified =
    !!booking &&
    booking.kind === 'personal' &&
    data.employees.some(
      (employee) =>
        employee.name === booking.trainer &&
        employee.position?.toLocaleLowerCase('ru').includes('тренер') &&
        employee.status === 'Активен',
    );
  const supervisionProblem = minorVisitProblem(birthDate, now.split('T')[0], {
    trainerVerified,
    acknowledged: supervisionAcknowledged,
  });
  const alreadyRegistered =
    !!booking &&
    (data['visit-bookings'] || []).some(
      (row) => row.memberId === String(selected?.id) && row.eventId === booking.id,
    );
  const unavailable = (item: (typeof passes)[number]) =>
    passUnavailable(item, now, birthDate) ||
    (needsBookingChoice ? 'Выберите занятие или тренажёрный зал' : null) ||
    bookingPassProblem(item, booking) ||
    (alreadyRegistered ? 'Посещение по этой записи уже зарегистрировано' : null);
  const availablePasses =
    needsBookingChoice || alreadyRegistered
      ? []
      : availableVisitPasses(passes, now, birthDate, booking);
  const recommended = recommendedPassIds(passes, booking, now, birthDate);
  const selectedPassId = passId ?? recommended[0] ?? availablePasses[0]?.id ?? '';
  const activePasses = passes.filter((p) => p.status === 'active' || p.status === 'pending');
  const shownPasses =
    passFilter === 'all'
      ? activePasses
      : passFilter === 'selected'
        ? availablePasses.filter((p) => p.id === selectedPassId)
        : availablePasses;
  const pass = passes.find((pass) => pass.id === selectedPassId);
  const registerSelectedVisit = () => {
    if (!selected || !pass || done) return;
    try {
      const actualNow = demoStamp(registrationNow());
      if (
        selectedBookingId &&
        !registrationBookings(data.events, selected.id, club, actualNow).some(
          (event) => event.id === selectedBookingId,
        )
      )
        throw new Error(
          'Предзапись изменилась или время занятия прошло. Выберите посещение заново.',
        );
      const problem = unavailable(pass);
      if (problem) throw new Error(problem);
      if (booking) {
        const result = registerTrainingVisit({
          member: selected,
          eventId: booking.id,
          passId: pass.id,
          at: actualNow,
          acknowledged: supervisionAcknowledged,
        });
        onRegister(
          selected,
          booking.kind === 'personal' ? 'personal' : 'group',
          result.pass.name,
          result.pass.id,
          { at: actualNow, club: result.event.club, eventId: booking.id },
        );
      } else {
        const kind = membershipKinds.find((kind) => kind.id === pass.kindId);
        const issued = (data['issued-plans'] || []).find((row) => row.id === pass.id);
        put(
          'pass-usage',
          usePass(
            selected,
            pass,
            Number(issued?.duration || kind?.duration || 30),
            TODAY,
            actualNow.slice(11, 16),
            undefined,
            { acknowledged: supervisionAcknowledged },
          ),
        );
        onRegister(selected, 'gym', pass.name, pass.id);
        if (clientAge !== null && clientAge < 14)
          put('visit-supervision', {
            id: demoId('supervision'),
            memberId: String(selected.id),
            date: actualNow,
            type: 'Подтверждение администратора',
            trainer: '',
            acknowledged: String(supervisionAcknowledged),
          });
      }
      setPassId(pass.id);
      setCompletedPassName(pass.name);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Проверьте абонемент');
    }
  };
  const sellPass = () => {
    if (!selected) return;
    navigate(
      'services',
      selected,
      undefined,
      booking
        ? {
            saleTraining: booking.kind === 'personal' ? 'personal' : 'group',
            saleTrainerId: booking.kind === 'personal' ? booking.trainerId : undefined,
          }
        : undefined,
    );
  };
  return (
    <div className="ws-stack registration-workspace">
      {!selected && !hasHeaderSearch && (
        <section className="panel ws-panel client-picker-panel">
          <div className="ws-panel-heading">
            <div>
              <h2>Найдите клиента</h2>
              <p>Телефон, ФИО или номер карты. Поиск не регистрирует посещение.</p>
            </div>
          </div>
          <div className="ws-panel-body">
            <ClientSearch
              hidePhones={hidePhones}
              mode="selection"
              members={members}
              onMember={(member) => {
                setSelected(member);
                setPassFilter('all');
                setSupervisionAcknowledged(false);
                setPassId(null);
                setBookingId(null);
                setDone(false);
                setError('');
              }}
            />
          </div>
        </section>
      )}
      {selected ? (
        <section className="panel ws-panel">
          <div className="ws-panel-heading">
            <div className="registration-client-identity">
              <Avatar member={selected} portrait />
              <div>
                <h2>{clientName(selected)}</h2>
                <p>
                  Карта {clientCard(selected) || 'не выдана'} · Баланс{' '}
                  {money(profile?.balance || 0)}
                </p>
                <p>Дата рождения · {birthDate}</p>
                <p>
                  {hidePhones ? hiddenPhone(selected.phone) : selected.phone} · {clubName}
                </p>
              </div>
            </div>
            <div className="ws-actions">
              {!hasHeaderSearch && !done && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSelected(null);
                    setSupervisionAcknowledged(false);
                    setPassId(null);
                    setBookingId(null);
                    setError('');
                  }}
                >
                  Другой клиент
                </Button>
              )}
              {!done && (
                <ClientActionButton
                  action="book"
                  onClick={() => {
                    setPersonal(false);
                    setBookingOpen(true);
                  }}
                />
              )}
              <ClientActionButton action="profile" onClick={() => onMember(selected)} />
              <ClientActionButton action="sell" onClick={sellPass} />
            </div>
          </div>
          <div className="ws-panel-body ws-stack">
            {birthday && (
              <Notice tone="success">
                День рождения · {birthday.anniversary.split('-').reverse().join('.')}
                {birthday.days === 0 ? ' · сегодня' : ''}
              </Notice>
            )}
            {recent && onReverseVisit && (
              <div className="ws-actions">
                <Button variant="danger-ghost" onClick={() => setReversing(true)}>
                  <X size={18} />
                  Отменить посещение · {recent.enteredAt.slice(11)} · {recent.plan}
                </Button>
              </div>
            )}
            {reversing && recent && onReverseVisit && (
              <CancelVisitDialog
                visit={recent}
                onClose={() => setReversing(false)}
                onConfirm={(reason) => {
                  onReverseVisit(selected, recent.passId!, recent, reason);
                  setDone(false);
                  setError('');
                  setPassId(null);
                  setPassFilter('all');
                }}
              />
            )}
            {selected.cardNumber === '' && (
              <Notice>
                Первый визит. Откройте карточку, чтобы сфотографировать клиента и выдать карту.
              </Notice>
            )}
            {bookingFeedback && !done && (
              <Notice tone="success">
                <p>{bookingFeedback}</p>
                {feedbackEventId && booking?.id === feedbackEventId && (
                  <Button
                    variant="success"
                    disabled={
                      booking?.id !== feedbackEventId ||
                      alreadyRegistered ||
                      !availablePasses.length ||
                      !!supervisionProblem
                    }
                    onClick={() => {
                      if (pass) registerSelectedVisit();
                      else document.getElementById('visit-confirmation')?.focus();
                    }}
                  >
                    Отметить посещение
                  </Button>
                )}
              </Notice>
            )}
            {done ? (
              <Notice tone="success">
                Посещение зарегистрировано по абонементу «{completedPassName}». Оно появилось в
                журнале и карточке клиента.
              </Notice>
            ) : null}
            {!done && (
              <>
                {(clientAge === null || clientAge < 14) && (
                  <Notice tone="warning">
                    <strong>
                      {clientAge === null
                        ? 'Не указана дата рождения.'
                        : `Клиенту ${clientAge} лет — требуется сопровождение.`}
                    </strong>
                    {trainerVerified ? (
                      <p>
                        Есть запись к тренеру {booking?.trainer} в {booking?.time}.
                      </p>
                    ) : (
                      <>
                        <p>
                          До 14 лет занятия разрешены только с тренером или ответственным взрослым.
                        </p>
                        {clientAge !== null && (
                          <label className="registration-supervision-check">
                            <input
                              type="checkbox"
                              checked={supervisionAcknowledged}
                              onChange={(event) => setSupervisionAcknowledged(event.target.checked)}
                            />
                            Подтверждаю, что клиент будет заниматься с тренером или ответственным
                            взрослым
                          </label>
                        )}
                        {clientAge === null && (
                          <p>Укажите дату рождения в карточке клиента перед регистрацией.</p>
                        )}
                      </>
                    )}
                  </Notice>
                )}
                <fieldset className="registration-bookings">
                  <legend>Клиент пришёл на занятие?</legend>
                  <div className="ws-actions">
                    {bookings.map((event) => (
                      <Button
                        key={event.id}
                        variant="secondary"
                        aria-pressed={selectedBookingId === event.id}
                        onClick={() => {
                          setBookingId(event.id);
                          setPassId(null);
                          setError('');
                        }}
                      >
                        {event.time} · {event.name} ·{' '}
                        {event.kind === 'personal' ? 'Персональная' : 'Групповая'}
                      </Button>
                    ))}
                    {upcoming.map((event) => (
                      <div key={event.id} className="ws-actions">
                        <span>
                          {event.time} · {event.name} · {event.trainer} · для отметки ещё рано
                        </span>
                        <CancelBookingButton
                          eventId={event.id}
                          member={selected}
                          user={user}
                          onCancelled={clearBooking}
                        />
                      </div>
                    ))}
                    <Button
                      variant="secondary"
                      aria-pressed={!selectedBookingId && !needsBookingChoice}
                      onClick={() => {
                        setBookingId('');
                        setPassId(null);
                        setError('');
                      }}
                    >
                      Тренажёрный зал
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPersonal(true);
                        setBookingOpen(true);
                      }}
                    >
                      Персональная · выбрать тренера
                    </Button>
                  </div>
                  {booking && (
                    <CancelBookingButton
                      member={selected}
                      user={user}
                      eventId={booking.id}
                      onCancelled={clearBooking}
                    />
                  )}
                  {booking && (
                    <p>
                      Тренер: {booking.trainer}
                      {bookingCategory ? ` · ${bookingCategory}` : ''} · {booking.room}
                    </p>
                  )}
                </fieldset>
                {alreadyRegistered && (
                  <Notice>
                    Посещение по выбранной записи уже зарегистрировано. Повторного списания не
                    будет.
                  </Notice>
                )}
                {needsBookingChoice && (
                  <Notice>
                    Выберите предзапись или тренажёрный зал, чтобы увидеть подходящие абонементы.
                  </Notice>
                )}
                {!availablePasses.length && !alreadyRegistered && !needsBookingChoice && (
                  <div className="registration-no-pass" role="status">
                    <h3>
                      {booking
                        ? 'Нет подходящего абонемента для занятия'
                        : passes.length
                          ? 'Нет доступных сейчас абонементов'
                          : 'У клиента нет абонементов'}
                    </h3>
                    <p>
                      {booking
                        ? `Для записи «${booking.name}» нужен абонемент на ${booking.kind === 'personal' ? `персональные тренировки${bookingCategory ? ` категории «${bookingCategory}»` : ''}` : 'групповые занятия'}.`
                        : 'Можно продать абонемент и затем зарегистрировать посещение.'}
                    </p>
                    <p>Оформите покупку кнопкой «Продать» в действиях клиента.</p>
                  </div>
                )}
                {activePasses.length > 0 && !alreadyRegistered && (
                  <>
                    <div>
                      <h3>Выберите абонемент для посещения</h3>
                      <p className="form-note">
                        Время посещения: {now.split('T')[0].split('-').reverse().join('.')}{' '}
                        {now.slice(11)} · МСК. Условия карты проверяются перед списанием.
                      </p>
                    </div>
                    <SegmentedFilter
                      label="Показать абонементы"
                      value={passFilter}
                      onChange={setPassFilter}
                      items={[
                        { id: 'all', label: 'Все действующие' },
                        { id: 'available', label: 'Подходящие' },
                        { id: 'selected', label: 'Используемый' },
                      ]}
                    />
                    {shownPasses.length === 0 && (
                      <p>Для этого варианта посещения подходящих абонементов нет.</p>
                    )}
                    <VisitPassList
                      passes={shownPasses}
                      blocked={Object.fromEntries(shownPasses.map((p) => [p.id, unavailable(p)]))}
                      value={selectedPassId}
                      recommendedIds={recommended}
                      categoryNames={Object.fromEntries(
                        (data['trainer-categories'] || []).map((row) => [row.id, row.name]),
                      )}
                      onChange={(id) => {
                        setPassId(id);
                        setError('');
                      }}
                    />
                  </>
                )}

                {availablePasses.length > 0 && (
                  <div className="ws-actions">
                    <Button variant="secondary" onClick={() => onMember(selected)}>
                      Отмена
                    </Button>
                    <Button
                      id="visit-confirmation"
                      disabled={!pass || !!unavailable(pass) || !!supervisionProblem}
                      onClick={registerSelectedVisit}
                    >
                      Подтвердить посещение
                    </Button>
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
              </>
            )}
          </div>
        </section>
      ) : (
        <Empty
          title={
            hasHeaderSearch
              ? 'Найдите клиента в поиске сверху'
              : 'Выберите клиента из результатов поиска'
          }
          text="По карте, ФИО или телефону. Затем выберите абонемент для посещения."
        />
      )}
      {selected && bookingOpen && (
        <ClientBookingDialog
          member={selected}
          initialKind={
            personal ||
            booking?.kind === 'personal' ||
            (!booking &&
              passes.some(
                (pass) => pass.kindId === 'personal' && !passUnavailable(pass, now, birthDate),
              ) &&
              !passes.some(
                (pass) => pass.kindId === 'group' && !passUnavailable(pass, now, birthDate),
              ))
              ? 'personal'
              : 'group'
          }
          user={user}
          clubName={clubName}
          onClose={() => setBookingOpen(false)}
          onBooked={(event, reserved) => {
            setFeedbackEventId(reserved ? '' : event.id);
            setBookingFeedback(
              `${reserved ? 'Клиент добавлен в резерв' : 'Клиент записан'}: ${event.name}, ${event.day.split('-').reverse().join('.')} в ${event.time}. Посещение пока не списано.`,
            );
            setBookingId(
              !reserved &&
                registrationBookings([event], selected.id, club, demoStamp(registrationNow()))
                  .length
                ? event.id
                : null,
            );
            setPassId(null);
            setError('');
          }}
        />
      )}
    </div>
  );
}
