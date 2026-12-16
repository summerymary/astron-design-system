import { Field } from './Field';
import type { ReceptionPayment as Payment } from '../lib/reception-operations';
import { Select } from './Select';
import { money } from '../data/workspace';
import { canSpend } from '../lib/shared-accounts';
import { companyBalance } from '../lib/company-accounts';
import { getClientProfile } from '../data/clientProfile';
import { bankRate, bankSettlement, splitRemainder, paymentMethods } from '../lib/checkout';
import { PaymentMethodPicker } from './PaymentMethodPicker';
import { useWorkspace } from './WorkspaceProvider';
import type { Member } from '../types';
import { ClientSearch } from './ClientSearch';
import { clientName } from '../lib/client-display';
import { Button } from './ui';
import { Notice } from './WorkspaceUI';

export const initialReceptionPayment = (): Payment => ({
  method: 'Безналичная оплата',
  parts: { cash: 0, card: 0, gift: 0, credit: 0 },
  receipt: true,
});
export function ReceptionPayment({
  value,
  onChange,
  total,
  accounts = false,
  disabled = false,
  allowSplit = true,
  allowGift = true,
  allowCredit = true,
  members = [],
  member,
  hidePhones = true,
}: {
  value: Payment;
  onChange: (value: Payment) => void;
  total: number;
  accounts?: boolean;
  disabled?: boolean;
  allowSplit?: boolean;
  allowGift?: boolean;
  allowCredit?: boolean;
  members?: Member[];
  member?: Member | null;
  hidePhones?: boolean;
}) {
  const { data } = useWorkspace();
  const giftNeeded =
    value.method === 'Подарочная карта' ||
    (value.method === 'Составная оплата' && value.parts.gift > 0);
  const creditNeeded = value.method === 'В кредит';
  const gift = data['gift-cards']?.find((g) => g.id === value.giftId && g.status === 'Активна');
  const company =
    accounts && member
      ? data.companies.find((c) => c.id === member.companyId && c.status === 'Активна')
      : undefined;
  const owners = accounts && member ? members.filter((o) => canSpend(data, o, member)) : [];
  const owner = owners.find((o) => String(o.id) === (value.accountOwnerId || String(member?.id)));
  const bank = bankSettlement(total);
  const canChooseClient = !!member || members.length > 0;
  return (
    <fieldset disabled={disabled} className="reception-payment ws-stack">
      <legend>Оплата · {money(total)}</legend>
      <PaymentMethodPicker
        value={value.method}
        methods={paymentMethods.filter(
          (method) =>
            (allowSplit || method !== 'Составная оплата') &&
            (allowGift || method !== 'Подарочная карта') &&
            (allowCredit || method !== 'В кредит'),
        )}
        creditDisabled={!canChooseClient}
        onChange={(method) =>
          onChange({
            ...value,
            method,
            confirmedCompany: '',
            giftId: '',
            giftNumber: '',
            accountOwnerId: '',
            ...(method !== value.method ? { memberId: '', client: '' } : {}),
            parts: { cash: 0, card: method === 'Составная оплата' ? total : 0, gift: 0, credit: 0 },
          })
        }
      />
      {value.method === 'Составная оплата' && (
        <>
          {owner && owners.length > 1 && (
            <Field label="С чьего счёта списать">
              <Select
                value={String(owner.id)}
                onChange={(e) =>
                  onChange({
                    ...value,
                    accountOwnerId: e.target.value,
                    parts: splitRemainder(total, value.parts, 'account', 0),
                  })
                }
              >
                {owners.map((person) => (
                  <option key={person.id} value={String(person.id)}>
                    {clientName(person)} · {person.id === member?.id ? 'Личный' : 'Семейный'}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="reception-payment-parts">
            {(
              [
                'cash',
                'card',
                ...(allowGift ? ['gift'] : []),
                ...(owner ? ['account'] : []),
                ...(company ? ['corporate'] : []),
              ] as Exclude<keyof Payment['parts'], 'credit'>[]
            ).map((key) => (
              <Field
                key={key}
                label={
                  {
                    cash: 'Наличными, ₽',
                    card: 'Картой, ₽',
                    gift: 'Подарочной картой, ₽',
                    account: 'Лицевой счёт, ₽',
                    corporate: 'Корпоративный счёт, ₽',
                  }[key]
                }
                hint={
                  key === 'account' && owner
                    ? clientName(owner) + ' · ' + money(getClientProfile(owner, data).balance)
                    : key === 'corporate' && company
                      ? company.name + ' · ' + money(companyBalance(data, company.id) / 100)
                      : undefined
                }
              >
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={value.parts[key] ?? 0}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      confirmedCompany: '',
                      parts: splitRemainder(total, value.parts, key, Number(e.target.value)),
                    })
                  }
                />
              </Field>
            ))}
          </div>
          <p className="form-note">
            Остаток рассчитывается на карту. При изменении суммы по карте остаток переносится в
            наличные.
          </p>
          {company && (value.parts.corporate || 0) > 0 && (
            <label className="registration-supervision-check">
              <input
                type="checkbox"
                checked={value.confirmedCompany === company.id}
                onChange={(e) =>
                  onChange({ ...value, confirmedCompany: e.target.checked ? company.id : '' })
                }
              />
              Подтверждаю списание {money(value.parts.corporate!)} со счёта {company.account} ·{' '}
              {company.name}
            </label>
          )}
        </>
      )}
      {giftNeeded && (
        <Field
          label="Номер подарочной карты"
          hint={gift ? 'Остаток — ' + money(gift.balance) : 'Демокарта для проверки — DEMO-1001'}
          error={
            value.giftNumber && !gift ? 'Активная карта с таким номером не найдена.' : undefined
          }
        >
          <input
            type="text"
            placeholder="DEMO-1001"
            value={value.giftNumber ?? gift?.name ?? ''}
            onChange={(e) => {
              const number = e.target.value;
              const found = data['gift-cards']?.find(
                (g) =>
                  g.status === 'Активна' && g.name.toUpperCase() === number.trim().toUpperCase(),
              );
              onChange({ ...value, giftNumber: number, giftId: found?.id || '' });
            }}
          />
        </Field>
      )}
      {creditNeeded && (
        <>
          {member ? (
            <Notice>Покупатель — {clientName(member)}.</Notice>
          ) : value.memberId ? (
            <Notice>
              Покупатель — {value.client}.{' '}
              <Button
                variant="ghost"
                onClick={() => onChange({ ...value, memberId: '', client: '' })}
              >
                Другой клиент
              </Button>
            </Notice>
          ) : (
            <div className="ws-stack">
              <h3>Клиент для кредита</h3>
              <ClientSearch
                members={members}
                mode="selection"
                purpose="покупки"
                hidePhones={hidePhones}
                onMember={(client) =>
                  onChange({ ...value, memberId: String(client.id), client: clientName(client) })
                }
              />
            </div>
          )}
          <p className="form-note">
            Клиент платит {money(total)}. Комиссия банка {bankRate}% · {money(bank.fee)}. Клуб
            получит {money(bank.net)}. Долга перед клубом нет.
          </p>
        </>
      )}
      {allowCredit && !canChooseClient && (
        <p className="form-note">Кредит доступен при продаже с выбранным клиентом.</p>
      )}
      <p className="form-note">Демочек формируется автоматически.</p>
    </fieldset>
  );
}
