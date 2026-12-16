import { useState } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import { Avatar, Button, Modal } from './ui';
import { FieldControl, Notice } from './WorkspaceUI';
import { Field } from './Field';
import { Select } from './Select';
import { memberCards } from '../data/admin';
import { getClientProfile } from '../data/clientProfile';
import { TODAY } from '../data/workspace';
import type { DemoRecord } from '../data/workspace';
import { clientName, hiddenPhone } from '../lib/client-display';
import { findMemberDuplicates, memberUpdateDraft } from '../lib/member-duplicates';
import {
  benefitCategories,
  genders,
  memberDetails,
  memberPhoneMask,
  phoneProblem,
  recordDraft,
  recordName,
  recordProblem,
} from '../lib/member-record';
import type { MemberRecordDraft } from '../lib/member-record';
import { cardNumberError } from '../lib/reception-operations';
import type { Member } from '../types';
import { ClientPhotoField } from './ClientPhotoField';
import '../styles/new-member.css';

type Props = {
  members: Member[];
  companies: DemoRecord[];
  staff: string;
  hidePhones: boolean;
  onClose: () => void;
  onUpdate: (member: Member) => void | string;
} & (
  | {
      editing?: undefined;
      onOpen: (member: Member) => void;
      onCreate: (draft: MemberRecordDraft, reviewed: boolean) => void | string;
    }
  | {
      editing: Member;
      suggestion?: MemberRecordDraft;
    }
);

function initialDraft(member?: Member, suggestion?: MemberRecordDraft) {
  if (!member) return recordDraft();
  const profile = getClientProfile(member);
  const existing = recordDraft({
    ...member,
    gender: profile.gender,
    cardNumber: profile.card,
    birthDate: member.birthDate ?? profile.birthDate,
    organization:
      member.organization ?? (profile.organization === 'Не привязан' ? '' : profile.organization),
  });
  if (!suggestion) return existing;
  const merged = memberUpdateDraft(member, { ...suggestion, fullName: recordName(suggestion) });
  return {
    ...existing,
    ...(suggestion.surname.trim() && suggestion.givenName.trim()
      ? {
          surname: suggestion.surname,
          givenName: suggestion.givenName,
          patronymic:
            suggestion.patronymic ||
            (merged.fullName === member.fullName ? existing.patronymic : ''),
        }
      : {}),
    birthDate: suggestion.birthDate || existing.birthDate,
    phone: memberPhoneMask(merged.phone),
    email: merged.email,
    gender: suggestion.gender || existing.gender,
    companyId: suggestion.companyId || existing.companyId,
    organization: suggestion.organization || existing.organization,
    ...(suggestion.category
      ? {
          category: suggestion.category,
          document: suggestion.document,
          expires: suggestion.expires,
          verified: suggestion.verified,
        }
      : {}),
  };
}

export function NewMemberDialog(props: Props) {
  const { members, companies, staff, hidePhones, onClose, editing, onUpdate } = props;
  const [draft, setDraft] = useState(() => initialDraft(editing, editing && props.suggestion));
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState<Member | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const matches = editing
    ? []
    : findMemberDuplicates(members, { ...draft, fullName: recordName(draft) });
  const change = (key: keyof MemberRecordDraft, value: string | boolean) => {
    setDraft((previous) => ({
      ...previous,
      [key]: value,
      ...(['category', 'document', 'expires'].includes(key) ? { verified: false } : {}),
      ...(key === 'category' && !value ? { document: '', expires: '' } : {}),
    }));
    setReviewed(false);
    setError('');
  };
  const problem = recordProblem(draft, companies, TODAY, editing);
  const phoneError = phoneTouched ? phoneProblem(draft.phone) : null;
  const company = companies.find((c) => c.id === draft.companyId);
  const title = !editing
    ? 'Новый клиент'
    : props.suggestion
      ? 'Обновить данные клиента'
      : 'Сведения о клиенте';
  const saveLabel = editing
    ? 'Сохранить'
    : matches.length
      ? 'Создать отдельного клиента'
      : draft.photoDataUrl
        ? 'Добавить клиента'
        : 'Добавить без фото';
  return (
    <>
      <Modal size="large" title={title} onClose={onClose}>
        <form
          className="new-client-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (photoBusy) return setError('Сделайте снимок или выключите камеру.');
            setPhoneTouched(true);
            if (problem) return setError(problem);
            if (matches.length && !reviewed) return setError('Проверьте найденные карточки.');
            if (editing) {
              if (draft.cardNumber || editing.cardNumber !== '') {
                const cardError = cardNumberError(draft.cardNumber, editing, members, memberCards);
                if (cardError) return setError(cardError);
              }
              const result = onUpdate({
                ...editing,
                ...memberDetails(draft, staff, TODAY, editing),
                cardNumber: draft.cardNumber.trim(),
              });
              if (typeof result === 'string') setError(result);
            } else {
              const result = props.onCreate(draft, reviewed);
              if (typeof result === 'string') setError(result);
            }
          }}
        >
          <div className="new-client-body">
            {editing && props.suggestion && (
              <Notice>
                Обновляем карточку «{clientName(editing)}». Проверьте подставленные данные.
                Абонементы и история сохранятся.
              </Notice>
            )}
            <div className="new-client-layout">
              <div className="member-form-sections">
                <section className="member-form-group">
                  <h3>Личные данные</h3>
                  <div className="ws-fields member-fields">
                    <FieldControl
                      field={{ key: 'surname', label: 'Фамилия', required: true }}
                      value={draft.surname}
                      onChange={(v) => change('surname', v)}
                    />
                    <FieldControl
                      field={{ key: 'givenName', label: 'Имя', required: true }}
                      value={draft.givenName}
                      onChange={(v) => change('givenName', v)}
                    />
                    <FieldControl
                      field={{ key: 'patronymic', label: 'Отчество' }}
                      value={draft.patronymic}
                      onChange={(v) => change('patronymic', v)}
                    />
                    <FieldControl
                      field={{ key: 'gender', label: 'Пол', options: genders, required: true }}
                      value={draft.gender}
                      onChange={(v) => change('gender', v)}
                    />
                    <FieldControl
                      field={{ key: 'birthDate', label: 'Дата рождения', type: 'date' }}
                      value={draft.birthDate}
                      onChange={(v) => change('birthDate', v)}
                    />
                    <Field label="Телефон" error={phoneError}>
                      <input
                        type="tel"
                        autoComplete="off"
                        placeholder="+7 (___) ___-__-__"
                        value={draft.phone}
                        onChange={(e) => change('phone', memberPhoneMask(e.target.value))}
                        onBlur={() => setPhoneTouched(true)}
                      />
                    </Field>
                  </div>
                </section>
                <section className="member-form-group">
                  <h3>{editing ? 'Контакты и организация' : 'Место работы'}</h3>
                  <div className={editing ? 'ws-fields member-fields' : 'ws-fields'}>
                    {editing && (
                      <FieldControl
                        field={{ key: 'email', label: 'Электронная почта', type: 'email' }}
                        value={draft.email}
                        onChange={(v) => change('email', v)}
                      />
                    )}
                    <FieldControl
                      field={{ key: 'organization', label: 'Организация' }}
                      value={draft.organization}
                      onChange={(v) => change('organization', v)}
                    />
                    <Field
                      label="Компания"
                      hint={company ? 'Корпоративный счёт ' + company.account : undefined}
                    >
                      <Select
                        searchable
                        searchLabel="Поиск компании"
                        searchPlaceholder="Название или счёт"
                        value={draft.companyId}
                        onChange={(e) => change('companyId', e.target.value)}
                      >
                        <option value="">Без привязки</option>
                        {companies
                          .filter((c) => c.status === 'Активна' || c.id === editing?.companyId)
                          .map((c) => (
                            <option key={c.id} value={c.id} disabled={c.status !== 'Активна'}>
                              {c.name} · {c.account}
                              {c.status !== 'Активна' ? ' · архив' : ''}
                            </option>
                          ))}
                      </Select>
                    </Field>
                    {editing && (
                      <>
                        <FieldControl
                          field={{
                            key: 'cardNumber',
                            label: 'Номер карты',
                            required: editing.cardNumber !== '',
                          }}
                          value={draft.cardNumber}
                          onChange={(v) => change('cardNumber', v)}
                        />
                        <FieldControl
                          field={{ key: 'tags', label: 'Теги через запятую' }}
                          value={draft.tags}
                          onChange={(v) => change('tags', v)}
                        />
                      </>
                    )}
                  </div>
                  {company && !editing && (
                    <p className="new-client-note">
                      Карту можно выдать в карточке сотрудника при первом визите.
                    </p>
                  )}
                </section>
                <section className="member-form-group">
                  <div className="ws-fields member-fields">
                    <Field label="Социальная льгота">
                      <Select
                        value={draft.category}
                        onChange={(e) => change('category', e.target.value)}
                      >
                        <option value="">Без льготы</option>
                        {benefitCategories.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </Select>
                    </Field>
                    {draft.category && (
                      <>
                        <FieldControl
                          field={{ key: 'document', label: 'Документ и номер' }}
                          value={draft.document}
                          onChange={(v) => change('document', v)}
                        />
                        <FieldControl
                          field={{
                            key: 'expires',
                            label: 'Действует до',
                            type: 'date',
                            hint: 'Оставьте пустым для бессрочной льготы',
                          }}
                          value={draft.expires}
                          onChange={(v) => change('expires', v)}
                        />
                      </>
                    )}
                  </div>
                  {draft.category && (
                    <label className="new-client-review">
                      <input
                        type="checkbox"
                        checked={draft.verified}
                        onChange={(e) => change('verified', e.target.checked)}
                      />
                      Документ проверен, право на льготу подтверждено
                    </label>
                  )}
                </section>
              </div>
              <ClientPhotoField
                value={draft.photoDataUrl}
                onChange={(v) => change('photoDataUrl', v)}
                onBusyChange={setPhotoBusy}
                hasExistingPhoto={editing?.photoIndex !== undefined}
                fallback={
                  editing?.photoIndex !== undefined ? (
                    <Avatar member={editing} portrait />
                  ) : undefined
                }
              />
            </div>
            {!!matches.length && !editing && (
              <section className="new-client-matches" aria-label="Возможные совпадения клиентов">
                <Notice tone="warning">
                  <strong>Возможно, клиент уже есть в базе</strong>
                  <p>Проверьте карточку, прежде чем создавать новую.</p>
                </Notice>
                <ul className="new-client-match-list">
                  {matches.map(({ member, samePhone, sameIdentity }) => (
                    <li key={member.id}>
                      <p className="new-client-match-reason">
                        {sameIdentity && samePhone
                          ? 'Совпадают ФИО, дата рождения и телефон'
                          : samePhone
                            ? 'Совпадает номер телефона'
                            : 'Совпадают ФИО и дата рождения'}
                      </p>
                      <Button
                        variant="secondary"
                        className="new-client-match-card"
                        aria-label={'Открыть карточку: ' + clientName(member)}
                        onClick={() => props.onOpen(member)}
                      >
                        <Avatar member={member} />
                        <span>
                          <strong>{clientName(member)}</strong>
                          <small>
                            Карта {getClientProfile(member).card || 'не выдана'} ·{' '}
                            {hidePhones ? hiddenPhone(member.phone) : member.phone}
                            {member.archived ? ' · В архиве' : ''}
                          </small>
                        </span>
                        <ArrowUpRight size={18} />
                      </Button>
                      <Button
                        variant="ghost"
                        aria-label={'Обновить данные: ' + clientName(member)}
                        disabled={photoBusy}
                        onClick={() => setUpdating(member)}
                      >
                        Обновить данные
                      </Button>
                    </li>
                  ))}
                </ul>
                <label className="new-client-review">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    onChange={(e) => setReviewed(e.target.checked)}
                  />
                  Карточки проверены. Это другой клиент.
                </label>
              </section>
            )}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {!!matches.length && !reviewed && (
            <p className="new-client-note" role="status">
              Найдены совпадения. Проверьте карточки внизу формы.
            </p>
          )}
          <div className="modal-actions">
            <Button variant="secondary" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit" disabled={photoBusy || (!!matches.length && !reviewed)}>
              {!editing && <Plus size={16} />}
              {saveLabel}
            </Button>
          </div>
        </form>
      </Modal>
      {updating && (
        <NewMemberDialog
          members={members}
          companies={companies}
          staff={staff}
          hidePhones={hidePhones}
          editing={updating}
          suggestion={draft}
          onClose={() => setUpdating(null)}
          onUpdate={onUpdate}
        />
      )}
    </>
  );
}
