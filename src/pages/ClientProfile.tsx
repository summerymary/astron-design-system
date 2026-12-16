import { CancelVisitDialog } from '../components/CancelVisitDialog';
import { membershipVisits } from '../lib/membership-visit-history';
import { X } from 'lucide-react';
import { ClientAccountDialog } from '../components/ClientAccountDialog';
import { NewMemberDialog } from '../components/NewMemberDialog';
import { CancelBookingButton } from '../components/CancelBookingButton';
import { birthdayRule } from '../lib/birthday';
import { benefitStatus } from '../lib/member-record';
import { clientFinanceTotals } from '../lib/client-finance';
import { ClientFinanceJournal } from '../components/ClientFinanceJournal';
import { ReviewJournal } from '../components/ReviewJournal';
import { ClientBookingDialog } from '../components/ClientBookingDialog';
import { ClientActionButton } from '../components/ClientActionButton';
import { ClientPhotoDialog } from '../components/ClientPhotoDialog';
import { CallDialog } from '../components/CallDialog';
import { RestoreCardDialog } from '../components/RestoreCardDialog';
import { MembershipDetails } from '../components/MembershipDetails';
import { cardNumberError } from '../lib/reception-operations';
import { memberCards } from '../data/admin';
import type { DemoSubscription } from '../data/clientProfile';
import { accessWindowLabel, ageOnDate } from '../lib/registration';
import { daysInClub as countDaysInClub, demoStamp, nextDemoNow } from '../lib/demo-clock';
import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Camera,
  Check,
  CreditCard,
  Edit3,
  Phone,
  FileText,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  DisclosureMenu,
  IconButton,
  Modal,
  StateContent,
  StatusBadge,
} from '../components/ui';
import { demoId, useWorkspace } from '../components/WorkspaceProvider';
import { Back, DataTable, Empty, Notice, RecordForm, Tabs } from '../components/WorkspaceUI';
import { TODAY } from '../data/workspace';
import { clientTabs, getClientProfile } from '../data/clientProfile';
import type { ClientTabId, SubscriptionStatus } from '../data/clientProfile';
import type { AdminSectionId } from '../data/admin';
import { visitKinds } from '../data/admin';
import { demoClubs } from '../data/roles';
import { personalBooking } from '../lib/personal-training';
import { findClientChat, readChatMessages } from '../lib/client-messages';
import { ChatHistory } from '../components/ChatHistory';
import { MembershipTag } from '../components/MembershipTag';
import { clientName, hiddenPhone } from '../lib/client-display';
import { ClientComments, PinnedClientComment } from '../components/ClientComments';
import type { DemoUser, Member, Scenario, Visit } from '../types';
const subscriptionLabels: Record<SubscriptionStatus, string> = {
  active: 'Действует',
  expired: 'Завершён',
  pending: 'Не активирован',
  paused: 'Заморожен',
};
const money = (value: number) => `${value.toLocaleString('ru-RU')} ₽`;
const dateTime = (value: string) => {
  const [date, time] = value.split('T');
  return `${date.split('-').reverse().join('.')} · ${time}`;
};
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
function EmptyTab({ title, description }: { title: string; description: string }) {
  return <Empty title={title} text={description} />;
}
export function ClientProfile({
  member,
  members,
  visits,
  clubName,
  canOperate,
  onCancelVisit,
  canSell = false,
  user,
  scenario,
  onReset,
  onBack,
  backLabel = 'К списку клиентов',
  onRegistration,
  onAction,
  onUpdate,
}: {
  member: Member;
  members: Member[];
  visits: Visit[];
  clubName: string;
  canOperate: boolean;
  onCancelVisit?: (passId: string, visit: Visit, reason: string) => void;
  canSell?: boolean;
  user: DemoUser;
  scenario: Scenario;
  onReset: () => void;
  onBack: () => void;
  backLabel?: string;
  onRegistration: () => void;
  onAction: (id: AdminSectionId) => void;
  onUpdate: (member: Member) => void;
}) {
  const { data, put } = useWorkspace();
  const profile = getClientProfile(member, data);
  const birthday = birthdayRule(data);
  const company = data.companies.find((c) => c.id === member.companyId);
  const debt = clientFinanceTotals(member, members, data).debt;
  const clientAge = ageOnDate(profile.birthDate, TODAY);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingFeedback, setBookingFeedback] = useState('');
  const [accountPanel, setAccountPanel] = useState<'family' | 'topup' | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [openedPassId, setOpenedPassId] = useState<string | null>(null);
  const [tab, setTab] = useState<ClientTabId>('subscriptions');
  const [form, setForm] = useState<'edit' | 'comment' | 'issue' | null>(null);
  const closeForm = useCallback(() => setForm(null), []);
  const notes = (data.comments || []).filter((row) => row.memberId === String(member.id));
  const eventBookings = data.events
    .filter(
      (row) =>
        row.day >= TODAY &&
        !['Отменено', 'Завершено'].includes(row.status) &&
        [...(row.attendees || '').split(','), ...(row.reserve || '').split(',')].includes(
          String(member.id),
        ),
    )
    .sort((a, b) => `${a.day}T${a.time}`.localeCompare(`${b.day}T${b.time}`))
    .map((row) => ({
      ...personalBooking(row, data),
      bookingState: (row.reserve || '').split(',').includes(String(member.id))
        ? 'В резерве'
        : 'Записан',
    }));
  const [filter, setFilter] = useState('all');
  const phoneHidden = user.role === 'administrator';
  const pinnedId =
    data['client-pins']?.find((row) => row.id === String(member.id))?.commentId || '';
  const pinnedNote = notes.find((row) => row.id === pinnedId);
  const [previewAction, setPreviewAction] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const closePreview = useCallback(() => setPreviewAction(null), []);
  const subscriptions = profile.subscriptions.filter((subscription) => subscription.kindId);
  const categoryName = (id?: string) =>
    (data['trainer-categories'] || []).find((row) => row.id === id)?.name;
  const additionalServices = [
    ...profile.subscriptions
      .filter((subscription) => !subscription.kindId)
      .map((subscription) => ({
        id: subscription.id,
        name: subscription.name,
        boughtAt: subscription.boughtAt,
      })),
    ...(data['issued-services'] || [])
      .filter((row) => row.memberId === String(member.id))
      .map((row) => ({
        id: row.id,
        name: row.name,
        boughtAt: row.issued.split('-').reverse().join('.'),
      })),
  ];
  const shownSubscriptions = subscriptions.filter((s) => filter === 'all' || s.status === filter);
  const [reversing, setReversing] = useState<{ visit: Visit; passId: string } | null>(null);
  const visitPass = (visit: Visit) =>
    subscriptions.find(
      (p) => membershipVisits(member, p.id, [visit], data).length === 1 && p.used > 0,
    );
  const sortedVisits = [...visits].sort((a, b) => b.enteredAt.localeCompare(a.enteredAt));
  const activeCount = subscriptions.filter((s) => s.status === 'active').length;
  const daysInClub = countDaysInClub(member.joined);
  const balanceBlock = (
    <div className="client-balance">
      <span>
        <Wallet size={14} />
        Лицевой счёт
      </span>
      <strong>{money(profile.balance)}</strong>
      {canOperate && (
        <div>
          <Button variant="ghost" onClick={() => setAccountPanel('topup')}>
            Пополнить <Plus size={12} />
          </Button>
          <Button variant="ghost" onClick={() => setAccountPanel('family')}>
            Семейный доступ
          </Button>
          <Button variant="ghost" onClick={() => setPreviewAction('Возврат средств')}>
            Возврат
          </Button>
        </div>
      )}
    </div>
  );
  return (
    <div className="client-page">
      <Back className="client-return-link" onClick={onBack}>
        {backLabel === 'Назад' ? 'Вернуться' : backLabel}
      </Back>
      <div className="client-page-grid">
        <div className="client-main">
          <section className="client-identity" aria-label="Основные сведения клиента">
            <div className="client-identity-top">
              <div className="client-photo">
                <Avatar member={member} portrait />
                {canOperate && (
                  <IconButton
                    variant="secondary"
                    className="client-photo-retake"
                    label="Перефотографировать клиента"
                    onClick={() => setPhotoOpen(true)}
                  >
                    <Camera size={18} aria-hidden="true" />
                  </IconButton>
                )}
              </div>
              <div className="client-name-block">
                <div className="client-name-copy">
                  <h1>{clientName(member)}</h1>
                  <div className="client-name-meta">
                    {member.archived && <span className="client-info-status">В архиве</span>}
                    <span>
                      <CreditCard size={13} />
                      Карта <b>{profile.card || 'не выдана'}</b>
                    </span>
                  </div>
                </div>
                {canOperate && (
                  <div className="client-profile-tools">
                    <IconButton
                      variant="secondary"
                      label="Редактировать клиента"
                      onClick={() => setForm('edit')}
                    >
                      <Edit3 size={18} />
                    </IconButton>
                    <DisclosureMenu
                      className="client-more"
                      label="Другие действия"
                      icon={<MoreHorizontal size={19} />}
                    >
                      <div>
                        {profile.card && (
                          <button type="button" onClick={() => setRestoring(true)}>
                            Восстановить карту
                          </button>
                        )}
                        <button type="button" onClick={() => onAction('gift-cards')}>
                          Продать подарочную карту
                        </button>
                        {['Зачислить нулём', 'Добавить отзыв'].map((action) => (
                          <button
                            key={action}
                            type="button"
                            onClick={() => {
                              setPreviewAction(action);
                            }}
                          >
                            {action}
                          </button>
                        ))}
                      </div>
                    </DisclosureMenu>
                  </div>
                )}
              </div>
              <div className="client-facts-row">
                <dl className="client-contact-facts">
                  <Fact label="Телефон">
                    <span className="client-phone">
                      {phoneHidden ? hiddenPhone(member.phone) : member.phone}
                      {member.phone && member.phone !== 'Не указан' && (
                        <IconButton
                          variant="secondary"
                          label="Позвонить клиенту"
                          title="Позвонить клиенту"
                          onClick={() => {
                            setPreviewAction('Звонок клиенту');
                          }}
                        >
                          <Phone size={18} />
                        </IconButton>
                      )}
                    </span>
                  </Fact>
                  <Fact label="Дата рождения">
                    {profile.birthDate}
                    {clientAge !== null && (
                      <span className="client-age">
                        {clientAge}{' '}
                        {clientAge % 100 >= 11 && clientAge % 100 <= 14
                          ? 'лет'
                          : clientAge % 10 === 1
                            ? 'год'
                            : clientAge % 10 >= 2 && clientAge % 10 <= 4
                              ? 'года'
                              : 'лет'}
                      </span>
                    )}
                  </Fact>
                  <Fact label="Пол">{profile.gender}</Fact>
                  <Fact label="Организация">{company?.name || profile.organization}</Fact>
                </dl>
              </div>
              {!profile.card && canOperate && (
                <div className="ws-actions">
                  <Button variant="secondary" onClick={() => setForm('issue')}>
                    <CreditCard size={18} />
                    Выдать карту
                  </Button>
                  {!member.photoDataUrl && member.photoIndex === undefined && (
                    <Button variant="secondary" onClick={() => setPhotoOpen(true)}>
                      <Camera size={18} />
                      Сфотографировать
                    </Button>
                  )}
                </div>
              )}
              {member.benefit && (
                <p className="ws-muted">
                  {member.benefit.category} · {benefitStatus(member.benefit, TODAY)}
                </p>
              )}
              {debt > 0 && (
                <Notice tone="warning">Задолженность перед клубом — {money(debt)}</Notice>
              )}
              {balanceBlock}
              {!canOperate && canSell && (
                <div className="client-primary-actions">
                  <ClientActionButton action="sell" onClick={() => onAction('services')} />
                </div>
              )}
              {canOperate && (
                <div className="client-primary-actions">
                  <ClientActionButton action="book" onClick={() => setBookingOpen(true)} />
                  <ClientActionButton action="visit" onClick={onRegistration} />
                  <ClientActionButton action="sell" onClick={() => onAction('services')} />
                </div>
              )}
            </div>
          </section>
          {bookingFeedback && (
            <Notice tone="success">
              <p>{bookingFeedback}</p>
              <Button variant="success" onClick={onRegistration}>
                Отметить посещение
              </Button>
            </Notice>
          )}
          {canOperate && clientAge !== null && clientAge < 14 && (
            <Notice tone="warning">
              Клиенту {clientAge} лет. Занятия разрешены только с тренером или ответственным
              взрослым.
            </Notice>
          )}
          <PinnedClientComment
            note={pinnedNote}
            onAdd={canOperate ? () => setForm('comment') : undefined}
          />
          <section className="client-history" aria-label="Данные клиента">
            <Tabs
              className="client-tabs"
              items={clientTabs.map((item) => ({
                ...item,
                count: item.id === 'subscriptions' ? subscriptions.length : undefined,
              }))}
              value={tab}
              onChange={(value) => setTab(value as ClientTabId)}
              label="Разделы карточки клиента"
              idPrefix="client-tab"
              panelId="client-tab-panel"
            />
            <div
              id="client-tab-panel"
              role="tabpanel"
              aria-labelledby={`client-tab-${tab}`}
              tabIndex={0}
            >
              {scenario !== 'default' ? (
                <StateContent
                  scenario={scenario}
                  onReset={onReset}
                  onAdd={onReset}
                  emptyState={{
                    title: 'В этом разделе пока нет записей',
                    description: 'Данные появятся после действий с клиентом.',
                    actionLabel: 'Показать демоданные',
                  }}
                />
              ) : (
                <>
                  {tab === 'subscriptions' && (
                    <div className="client-section-heading">
                      <span>{activeCount} действующих</span>
                    </div>
                  )}
                  {tab === 'subscriptions' && (
                    <>
                      <div className="client-sub-filters" aria-label="Фильтр абонементов">
                        {[
                          { id: 'all', label: 'Все' },
                          { id: 'active', label: 'Действующие' },
                          { id: 'pending', label: 'Не активированы' },
                          { id: 'expired', label: 'Завершённые' },
                          { id: 'paused', label: 'Замороженные' },
                        ].map((item) => (
                          <button
                            key={item.id}
                            aria-pressed={filter === item.id}
                            onClick={() => setFilter(item.id)}
                          >
                            {item.label}
                            <span>
                              {
                                subscriptions.filter(
                                  (s) => item.id === 'all' || s.status === item.id,
                                ).length
                              }
                            </span>
                          </button>
                        ))}
                      </div>
                      {shownSubscriptions.length ? (
                        <ul className="client-membership-list" aria-label="Абонементы клиента">
                          {shownSubscriptions.map((sub) => (
                            <li key={sub.id}>
                              <button
                                type="button"
                                className="client-membership-row"
                                onClick={() => setOpenedPassId(sub.id)}
                                aria-label={`Абонемент: ${sub.name}, история и действия`}
                              >
                                <div className="client-membership-name" title={sub.name}>
                                  <MembershipTag name={sub.name} kindId={sub.kindId} textOnly />
                                  {categoryName(sub.trainerCategory) &&
                                    !sub.name.includes(categoryName(sub.trainerCategory)!) && (
                                      <small>Категория: {categoryName(sub.trainerCategory)}</small>
                                    )}
                                  {accessWindowLabel(sub) && (
                                    <small>{accessWindowLabel(sub)}</small>
                                  )}
                                  {sub.ageMin && (
                                    <small>
                                      Возраст {sub.ageMin}–{sub.ageMax} лет
                                    </small>
                                  )}
                                </div>
                                <StatusBadge>{subscriptionLabels[sub.status]}</StatusBadge>
                                <div>
                                  <small>{sub.endsAt ? 'Действует до' : 'Активация'}</small>
                                  <strong>{sub.endsAt || 'Ожидается'}</strong>
                                </div>
                                <div>
                                  <small>Остаток</small>
                                  <strong>
                                    {sub.remaining === null ? 'Безлимит' : sub.remaining}
                                  </strong>
                                </div>
                                <span className="client-membership-open" aria-hidden="true">
                                  Подробнее →
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <EmptyTab
                          title={
                            subscriptions.length
                              ? 'Нет абонементов в этой категории'
                              : 'У клиента пока нет абонементов'
                          }
                          description={
                            subscriptions.length
                              ? 'Выберите другую категорию, чтобы посмотреть остальные покупки.'
                              : 'Оформите покупку кнопкой «Продать» в действиях клиента.'
                          }
                        />
                      )}
                      <div className="client-table-footer">
                        <span>
                          Записей: {shownSubscriptions.length} из {subscriptions.length}
                        </span>
                        <span>Архив сохраняется в истории клиента</span>
                      </div>
                    </>
                  )}
                  {tab === 'info' && (
                    <div className="client-info-groups">
                      <section className="ws-client-overview">
                        <div className="client-info-summary-footer">
                          <p className="ws-muted">Теги: {member.tags || 'Не добавлены'}</p>
                          {canOperate && (
                            <Button variant="secondary" onClick={() => setForm('edit')}>
                              Редактировать сведения
                            </Button>
                          )}
                        </div>
                      </section>
                      <section className="client-info-card" aria-labelledby="client-contacts-title">
                        <h3 id="client-contacts-title">Контакты</h3>
                        <dl>
                          <Fact label="Электронная почта">{member.email || 'Не указана'}</Fact>
                          {company && <Fact label="Корпоративный счёт">{company.account}</Fact>}
                          {company && member.organization && (
                            <Fact label="Место работы">{member.organization}</Fact>
                          )}
                          {member.benefit && (
                            <>
                              <Fact label="Льгота">
                                {member.benefit.category} · {benefitStatus(member.benefit, TODAY)}
                              </Fact>
                              {canOperate && (
                                <Fact label="Документ">
                                  {member.benefit.document || 'Не указан'}
                                </Fact>
                              )}
                              <Fact label="Срок льготы">
                                {member.benefit.expires?.split('-').reverse().join('.') ||
                                  'Бессрочно'}
                              </Fact>
                              {member.benefit.verifiedBy && (
                                <Fact label="Проверил">
                                  {member.benefit.verifiedBy} ·{' '}
                                  {member.benefit.verifiedOn?.split('-').reverse().join('.')}
                                </Fact>
                              )}
                            </>
                          )}
                          <Fact label="Социальные сети">Не указаны</Fact>
                          <Fact label="Организация">{company?.name || profile.organization}</Fact>
                        </dl>
                      </section>
                      <section className="client-info-card" aria-labelledby="client-history-title">
                        <h3 id="client-history-title">История в клубе</h3>
                        <dl>
                          <Fact label="Дата регистрации">{member.joined}</Fact>
                          <Fact label="Дней в клубе">{daysInClub}</Fact>
                          <Fact label="Последний визит">
                            {sortedVisits[0] ? dateTime(sortedVisits[0].enteredAt) : 'Нет записей'}
                          </Fact>
                          <Fact label="Как узнал о клубе">{profile.source}</Fact>
                          <Fact label="Кто рекомендовал">Не указан</Fact>
                        </dl>
                      </section>
                      <section className="client-info-card" aria-labelledby="client-training-title">
                        <h3 id="client-training-title">Тренировки и документы</h3>
                        <dl>
                          <Fact label="Цель тренировок">{profile.goal}</Fact>
                          <Fact label="Загруженные документы">Нет документов</Fact>
                          <Fact label="Скидка ко дню рождения">
                            {Number(birthday.percent) > 0
                              ? birthday.percent + '% · по условиям тарифа'
                              : 'Не задана'}
                          </Fact>
                        </dl>
                      </section>
                      <section className="client-info-card" aria-labelledby="client-consents-title">
                        <h3 id="client-consents-title">Связь и доступ</h3>
                        <dl>
                          <Fact label="Личный кабинет">
                            {profile.personalAccount ? 'Есть' : 'Нет'}
                          </Fact>
                          <Fact label="Приложение">{profile.mobileApp ? 'Есть' : 'Нет'}</Fact>
                          <Fact label="Получать СМС">
                            <span className="client-info-status">
                              {profile.smsConsent ? <Check size={15} aria-hidden="true" /> : null}
                              {profile.smsConsent ? 'Да' : 'Нет'}
                            </span>
                          </Fact>
                          <Fact label="Получать письма">
                            <span className="client-info-status">
                              {profile.emailConsent ? <Check size={15} aria-hidden="true" /> : null}
                              {profile.emailConsent ? 'Да' : 'Нет'}
                            </span>
                          </Fact>
                          <Fact label="Чёрный список">
                            <span className="client-info-status">Нет</span>
                          </Fact>
                        </dl>
                      </section>
                    </div>
                  )}
                  {tab === 'visits' &&
                    (sortedVisits.length ? (
                      <div className="client-table-wrap">
                        <table className="client-simple-table">
                          <thead>
                            <tr>
                              <th>ID</th>
                              <th>Дата посещения</th>
                              <th>Вид посещения и тренер</th>
                              <th>Клуб</th>
                              {canOperate && onCancelVisit && <th>Отмена</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {sortedVisits.map((visit, i) => (
                              <tr key={visit.id}>
                                <td>{String(i + 1).padStart(2, '0')}</td>
                                <td>{dateTime(visit.enteredAt)}</td>
                                <td>
                                  {visitKinds[visit.kind]}
                                  {visit.kind === 'personal' &&
                                    ' · ' + (visit.trainer || 'Тренер не указан')}
                                </td>
                                <td>{demoClubs.find((c) => c.id === visit.clubId)?.name}</td>
                                {canOperate && onCancelVisit && (
                                  <td>
                                    {visitPass(visit) ? (
                                      <IconButton
                                        tone="danger"
                                        label={'Отменить посещение ' + dateTime(visit.enteredAt)}
                                        onClick={() =>
                                          setReversing({ visit, passId: visitPass(visit)!.id })
                                        }
                                      >
                                        <X size={18} />
                                      </IconButton>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <EmptyTab
                        title="Посещений пока нет"
                        description="Здесь появятся зарегистрированные посещения клиента."
                      />
                    ))}
                  {tab === 'finances' && <ClientFinanceJournal member={member} members={members} />}
                  {tab === 'finances' && additionalServices.length > 0 && (
                    <section className="ws-panel-body" aria-label="Дополнительные услуги клиента">
                      <h3>Дополнительные услуги</h3>
                      <ul className="client-service-list">
                        {additionalServices.map((service) => (
                          <li key={service.id}>
                            <strong>{service.name}</strong>
                            <span>Куплено {service.boughtAt}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {tab === 'comments' && (
                    <ClientComments
                      notes={notes}
                      pinnedId={pinnedId}
                      onPin={
                        canOperate
                          ? (commentId) => put('client-pins', { id: String(member.id), commentId })
                          : undefined
                      }
                      onAdd={canOperate ? () => setForm('comment') : undefined}
                    />
                  )}
                  {tab === 'actions' && (
                    <DataTable
                      rows={data.logs.filter((row) => row.memberId === String(member.id))}
                      columns={[
                        { key: 'date', label: 'Время' },
                        { key: 'name', label: 'Действие' },
                        { key: 'user', label: 'Сотрудник' },
                      ]}
                      empty={
                        <EmptyTab
                          title="Действий пока нет"
                          description="Изменения карточки и новые посещения появятся здесь."
                        />
                      }
                    />
                  )}
                  {tab === 'bookings' && !eventBookings.length && (
                    <EmptyTab
                      title="Нет ближайших записей"
                      description="Запишите клиента кнопкой «Записать» в карточке."
                    />
                  )}
                  {tab === 'reviews' && (
                    <ReviewJournal
                      rows={(data['client-reviews'] || []).filter(
                        (r) => r.memberId === String(member.id),
                      )}
                      members={[member]}
                      showClient={false}
                    />
                  )}
                  {tab === 'bookings' && !!eventBookings.length && (
                    <div className="ws-panel-body">
                      <h3>Ближайшие записи</h3>
                      <DataTable
                        rows={eventBookings}
                        columns={[
                          { key: 'name', label: 'Занятие' },
                          { key: 'day', label: 'Дата' },
                          { key: 'time', label: 'Начало' },
                          { key: 'room', label: 'Зал' },
                          { key: 'trainer', label: 'Тренер' },
                          { key: 'bookingState', label: 'Запись' },
                          ...(canOperate
                            ? [
                                {
                                  key: 'cancel',
                                  label: 'Действия',
                                  render: (row: { id: string }) => (
                                    <CancelBookingButton
                                      member={member}
                                      user={user}
                                      eventId={row.id}
                                      onCancelled={() => setBookingFeedback('')}
                                    />
                                  ),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  )}
                  {tab === 'calls' && (
                    <EmptyTab
                      title="Звонков пока нет"
                      description="Здесь будет история звонков клиенту."
                    />
                  )}
                  {tab === 'messages' && (
                    <div className="ws-panel-body ws-stack">
                      {data.chats
                        .filter((row) => row.memberId === String(member.id))
                        .map((row) => (
                          <section key={row.id} aria-label={`Канал: ${row.channel}`}>
                            <h3>{row.channel}</h3>
                            <ChatHistory
                              entries={readChatMessages(row)}
                              name={clientName(member)}
                            />
                          </section>
                        ))}
                      {!data.chats.some((row) => row.memberId === String(member.id)) && (
                        <p>Переписка пока не начата.</p>
                      )}
                      {canOperate && (
                        <Button variant="secondary" onClick={() => onAction('messages')}>
                          <MessageSquare size={15} />
                          {findClientChat(data.chats, member.id)
                            ? 'Открыть чат'
                            : 'Написать сообщение'}
                        </Button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
      {photoOpen && (
        <ClientPhotoDialog
          member={member}
          onClose={() => setPhotoOpen(false)}
          onSave={(photoDataUrl) => {
            onUpdate({ ...member, photoDataUrl, photoIndex: undefined });
            setPhotoOpen(false);
          }}
        />
      )}
      {previewAction === 'Звонок клиенту' && (
        <CallDialog
          name={clientName(member)}
          phone={member.phone}
          hidden={phoneHidden}
          onClose={closePreview}
        />
      )}
      {previewAction && previewAction !== 'Звонок клиенту' && (
        <Modal title={previewAction} subtitle={clientName(member)} onClose={closePreview}>
          <div className="client-action-preview">
            <span>
              <FileText size={27} />
            </span>
            <h3>Экран в разработке</h3>
            <p>
              Экран и доступные действия будут разработаны на следующем этапе. Операции пока не
              выполняются.
            </p>
            <Button variant="secondary" onClick={closePreview}>
              К карточке клиента
            </Button>
          </div>
        </Modal>
      )}
      {form === 'comment' && (
        <RecordForm
          title="Добавить комментарий"
          fields={[
            { key: 'text', label: 'Комментарий для сотрудников', type: 'textarea', required: true },
          ]}
          onClose={closeForm}
          onSave={(record) => {
            if (!record.text.trim()) return 'Напишите комментарий.';
            put('comments', {
              ...record,
              text: record.text.trim(),
              memberId: String(member.id),
              author: user.name,
              createdAt: demoStamp(nextDemoNow()),
            });
            closeForm();
            setTab('comments');
          }}
        />
      )}
      {reversing && onCancelVisit && (
        <CancelVisitDialog
          visit={reversing.visit}
          onClose={() => setReversing(null)}
          onConfirm={(reason) => onCancelVisit(reversing.passId, reversing.visit, reason)}
        />
      )}
      {accountPanel && canOperate && (
        <ClientAccountDialog
          member={member}
          members={members}
          staff={user.name}
          clubName={clubName}
          initial={accountPanel}
          onClose={() => setAccountPanel(null)}
        />
      )}
      {form === 'issue' && canOperate && !profile.card && (
        <RecordForm
          title="Выдать карту"
          fields={[{ key: 'cardNumber', label: 'Номер пластиковой карты', required: true }]}
          onClose={closeForm}
          onSave={(record) => {
            const problem = cardNumberError(record.cardNumber, member, members, memberCards);
            if (problem) return problem;
            onUpdate({ ...member, cardNumber: record.cardNumber.trim() });
            put('logs', {
              id: demoId('log'),
              name: 'Первая выдача карты',
              memberId: String(member.id),
              date: demoStamp(nextDemoNow()),
              user: user.name,
              status: 'Выполнено',
              description: 'Пластиковая карта выдана клиенту.',
            });
            closeForm();
          }}
        >
          <Notice>
            {clientName(member)} · {company?.name || 'Первый визит'}
          </Notice>
        </RecordForm>
      )}
      {form === 'edit' && canOperate && (
        <NewMemberDialog
          editing={member}
          members={members}
          companies={data.companies}
          staff={user.name}
          hidePhones={phoneHidden}
          onClose={closeForm}
          onUpdate={(updated) => {
            onUpdate(updated);
            put('logs', {
              id: demoId('log'),
              name: 'Изменение карточки клиента',
              memberId: String(member.id),
              date: demoStamp(nextDemoNow()),
              user: user.name,
              service: 'Клиенты',
              type: 'Аудит',
              request: 'DEMO',
              status: 'Выполнено',
              description: 'Изменены демонстрационные сведения клиента.',
            });
            closeForm();
          }}
        />
      )}
      {restoring && (
        <RestoreCardDialog
          member={member}
          members={members}
          user={user}
          clubName={clubName}
          onUpdate={onUpdate}
          onClose={() => setRestoring(false)}
        />
      )}
      {openedPassId && subscriptions.find((pass) => pass.id === openedPassId) && (
        <MembershipDetails
          pass={subscriptions.find((pass) => pass.id === openedPassId) as DemoSubscription}
          member={member}
          members={members}
          visits={visits}
          canOperate={canOperate}
          user={user}
          clubName={clubName}
          onCancelVisit={onCancelVisit}
          onClose={() => setOpenedPassId(null)}
        />
      )}
      {bookingOpen && (
        <ClientBookingDialog
          member={member}
          user={user}
          clubName={clubName}
          onClose={() => setBookingOpen(false)}
          onBooked={(event, reserved) =>
            setBookingFeedback(
              `${reserved ? 'Клиент добавлен в резерв' : 'Клиент записан'}: ${event.name}, ${event.day.split('-').reverse().join('.')} в ${event.time}.`,
            )
          }
        />
      )}
    </div>
  );
}
