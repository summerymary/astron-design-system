import { useState } from 'react';
import { Button, Modal } from './ui';
import { Field } from './Field';
import { Select } from './Select';
import { ClientSearch } from './ClientSearch';
import { DataTable, Notice, SegmentedFilter } from './WorkspaceUI';
import { demoId, useWorkspace } from './WorkspaceProvider';
import { clientCard, clientName } from '../lib/client-display';
import { getClientProfile } from '../data/clientProfile';
import { money, prettyDate } from '../data/workspace';
import { demoStamp, nextDemoNow } from '../lib/demo-clock';
import { canSpend, changeAccess, topUpPersonal } from '../lib/shared-accounts';
import type { Member } from '../types';

export function ClientAccountDialog({
  member,
  members,
  staff,
  clubName,
  onClose,
  initial = 'topup',
}: {
  member: Member;
  members: Member[];
  staff: string;
  clubName: string;
  onClose: () => void;
  initial?: 'topup' | 'family';
}) {
  const { data, transact } = useWorkspace();
  const [mode, setMode] = useState<string>(initial);
  const [selected, setSelected] = useState<Member | null>(null);
  const [payerId, setPayerId] = useState(String(member.id));
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('Безналичная оплата');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const allowed = members.filter((m) => canSpend(data, member, m));
  const others = allowed.filter((m) => m.id !== member.id);
  const payer = allowed.find((m) => String(m.id) === payerId);
  const balance = getClientProfile(member, data).balance;
  const movements = (data['client-account-movements'] || [])
    .filter((r) => r.memberId === String(member.id) && r.buyerId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const update = (person: Member, allow: boolean) => {
    try {
      transact((current) =>
        changeAccess(
          current,
          member,
          person,
          allow,
          demoStamp(nextDemoNow()),
          staff,
          demoId('access'),
        ),
      );
      setMessage(allow ? 'Семейный доступ открыт.' : 'Доступ отозван. История сохранена.');
      setSelected(null);
      setError('');
      setPayerId(String(member.id));
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <Modal
      title="Лицевой счёт"
      size="wide"
      subtitle={clientName(member) + ' · ' + money(balance)}
      onClose={onClose}
    >
      <div className="modal-scroll-body ws-stack">
        <SegmentedFilter
          label="Управление счётом"
          items={[
            { id: 'topup', label: 'Пополнение' },
            { id: 'family', label: 'Семейный доступ' },
            { id: 'history', label: 'Журнал' },
          ]}
          value={mode}
          onChange={(v) => {
            setMode(v);
            setMessage('');
            setError('');
            setSelected(null);
          }}
        />
        {message && <Notice tone="success">{message}</Notice>}
        {mode === 'topup' && (
          <>
            <Field label="Кто пополняет">
              <Select value={payerId} onChange={(e) => setPayerId(e.target.value)}>
                {allowed.map((person) => (
                  <option key={person.id} value={String(person.id)}>
                    {clientName(person)} · {clientCard(person) || 'без карты'}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="ws-fields">
              <Field label="Сумма, ₽">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setError('');
                    setMessage('');
                  }}
                />
              </Field>
              <Field label="Способ оплаты">
                <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option>Наличные</option>
                  <option>Безналичная оплата</option>
                </Select>
              </Field>
            </div>
            <p className="ws-muted">
              После подтверждения пополнение появится в кассе и журнале счёта. Демочек сформируется
              автоматически.
            </p>
          </>
        )}
        {mode === 'family' && (
          <>
            <Notice>
              Разрешённые клиенты могут пополнять этот счёт и оплачивать с него свои покупки.
              Абонементы и посещения остаются у владельца.
            </Notice>
            {others.map((person) => (
              <div key={person.id} className="ws-actions">
                <strong>
                  {clientName(person)} · {clientCard(person) || 'без карты'}
                </strong>
                <Button variant="secondary" onClick={() => setSelected(person)}>
                  Отозвать доступ
                </Button>
              </div>
            ))}
            {!selected && (
              <ClientSearch
                mode="selection"
                purpose="семейного доступа"
                hidePhones
                members={members.filter((m) => !m.archived && !allowed.includes(m))}
                onMember={setSelected}
              />
            )}
            {selected && (
              <div className="ws-stack">
                <p>
                  {others.includes(selected)
                    ? 'Закрыть доступ к деньгам'
                    : 'Разрешить доступ к деньгам'}{' '}
                  для {clientName(selected)} · карта {clientCard(selected) || 'не выдана'}?
                </p>
                <div className="ws-actions">
                  <Button variant="secondary" onClick={() => setSelected(null)}>
                    Отмена
                  </Button>
                  <Button onClick={() => update(selected, !others.includes(selected))}>
                    {others.includes(selected) ? 'Подтвердить отзыв' : 'Открыть доступ'}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
        {mode === 'history' && (
          <DataTable
            tableLabel="Журнал доступа к деньгам"
            rows={movements}
            columns={[
              { key: 'date', label: 'Дата и время', render: (r) => prettyDate(r.date) },
              { key: 'client', label: 'Клиент' },
              { key: 'description', label: 'Операция' },
              {
                key: 'amount',
                label: 'Сумма',
                render: (r) => (r.direction === 'credit' ? '+' : '−') + money(r.amount),
              },
              { key: 'balance', label: 'Остаток', render: (r) => money(r.balance) },
              { key: 'cashier', label: 'Сотрудник' },
            ]}
          />
        )}
        {error && <Notice tone="warning">{error}</Notice>}
      </div>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose}>
          Закрыть
        </Button>
        {mode === 'topup' && (
          <Button
            disabled={!payer || !amount}
            onClick={() => {
              if (!payer) return;
              try {
                transact((current) =>
                  topUpPersonal(
                    current,
                    member,
                    payer,
                    amount,
                    method,
                    clubName.split(' · ').at(-1)!,
                    demoStamp(nextDemoNow()),
                    staff,
                    demoId('account'),
                  ),
                );
                setMessage('Счёт пополнен на ' + money(amount) + '.');
                setAmount('');
                setError('');
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            Подтвердить пополнение
          </Button>
        )}
      </div>
    </Modal>
  );
}
