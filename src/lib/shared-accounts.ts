import type { DemoRecord } from '../data/workspace';
import type { Member } from '../types';
import { accountBalance, financeCents, openingBalance } from './client-finance';
import { companyBalance } from './company-accounts';

type Data = Record<string, DemoRecord[]>;
export function canSpend(data: Data, owner: Member, buyer: Member) {
  return (
    !owner.archived &&
    !buyer.archived &&
    (buyer.id === owner.id ||
      (data['family-access'] || []).some(
        (row) =>
          row.ownerId === String(owner.id) &&
          row.memberId === String(buyer.id) &&
          row.status === 'Активен',
      ))
  );
}

export function changeAccess(
  data: Data,
  owner: Member,
  buyer: Member,
  allow: boolean,
  stamp: string,
  staff: string,
  id: string,
) {
  if (owner.id === buyer.id || (allow && (owner.archived || buyer.archived)))
    throw new Error('Проверьте участников семейного доступа.');
  const link = {
    id: owner.id + ':' + buyer.id,
    ownerId: String(owner.id),
    memberId: String(buyer.id),
    status: allow ? 'Активен' : 'Отозван',
  };
  return {
    ...data,
    'family-access': [...(data['family-access'] || []).filter((r) => r.id !== link.id), link],
    logs: [
      ...(data.logs || []),
      {
        ...link,
        id,
        name: allow ? 'Открыт семейный доступ' : 'Закрыт семейный доступ',
        date: stamp,
        user: staff,
        description: owner.name + ' → ' + buyer.name + ' · только средства лицевого счёта',
      },
    ],
  };
}

export function debitAccounts(data: Data, sale: DemoRecord, members: Member[]): Data {
  const personal = financeCents(sale.accountAmount),
    corporate = financeCents(sale.corporateAmount);
  if (!personal && !corporate) return data;
  const buyer = members.find((m) => String(m.id) === sale.memberId);
  if (!buyer || buyer.archived) throw new Error('Проверьте клиента.');
  const stamp = sale.date + 'T' + sale.time;
  const next = { ...data };
  if (personal) {
    const owner = members.find((m) => String(m.id) === sale.accountOwnerId);
    if (!owner || !canSpend(data, owner, buyer))
      throw new Error('Нет доступа к этому лицевому счёту.');
    const balance =
      financeCents(accountBalance(openingBalance(owner.id), owner.id, data)) - personal;
    if (balance < 0) throw new Error('На лицевом счёте недостаточно средств.');
    next['client-account-movements'] = [
      ...(data['client-account-movements'] || []),
      {
        id: 'account:' + sale.id,
        operationId: sale.id,
        memberId: String(owner.id),
        buyerId: sale.memberId,
        client: sale.client,
        cashier: sale.cashier,
        date: stamp,
        direction: 'debit',
        amount: String(personal / 100),
        balance: String(balance / 100),
        method: owner.id === buyer.id ? 'Лицевой счёт' : 'Семейный доступ',
        description: sale.client + ' · ' + sale.name,
      },
    ];
  }
  if (corporate) {
    const company = data.companies.find((c) => c.id === buyer.companyId && c.status === 'Активна');
    if (!company || company.id !== sale.corporateId)
      throw new Error('Подтвердите списание с действующего счёта компании клиента.');
    const balance = companyBalance(data, company.id) - corporate;
    if (balance < 0) throw new Error('На корпоративном счёте недостаточно средств.');
    next['company-account-operations'] = [
      ...(data['company-account-operations'] || []),
      {
        id: 'company:' + sale.id,
        operationId: sale.id,
        companyId: company.id,
        account: company.account,
        memberId: sale.memberId,
        client: sale.client,
        cashier: sale.cashier,
        club: sale.club,
        date: sale.date,
        time: sale.time,
        amount: String(corporate / 100),
        balance: String(balance / 100),
        direction: 'debit',
        method: 'Корпоративный счёт',
        comment: sale.client + ' · ' + sale.name,
        receiptNumber: sale.receiptNumber,
      },
    ];
  }
  return next;
}

export function topUpPersonal(
  data: Data,
  owner: Member,
  payer: Member,
  amount: string,
  method: string,
  club: string,
  stamp: string,
  staff: string,
  id: string,
): Data {
  if (!canSpend(data, owner, payer)) throw new Error('Нет семейного доступа.');
  if (!['Наличные', 'Безналичная оплата'].includes(method))
    throw new Error('Выберите наличные или карту.');
  if (data['cash-shifts']?.some((r) => r.club === club && r.status === 'Закрыта'))
    throw new Error('Кассовая смена закрыта.');
  if (
    method === 'Безналичная оплата' &&
    data['cash-terminals']?.some((r) => r.club === club && r.status === 'Закрыта')
  )
    throw new Error('Смена терминала закрыта.');
  const cents = financeCents(amount);
  if (!/^\d+([.,]\d{1,2})?$/.test(amount) || cents <= 0)
    throw new Error('Укажите сумму больше нуля с точностью до копеек.');
  if ((data['cash-events'] || []).some((r) => r.id === id))
    throw new Error('Пополнение уже проведено.');
  const balance = financeCents(accountBalance(openingBalance(owner.id), owner.id, data)) + cents;
  if (!Number.isSafeInteger(balance)) throw new Error('Проверьте сумму.');
  const row = {
    id,
    memberId: String(owner.id),
    buyerId: String(payer.id),
    client: payer.fullName || payer.name,
    cashier: staff,
    club,
    date: stamp.slice(0, 10),
    time: stamp.slice(11),
    amount: String(cents / 100),
    method,
    name: 'Пополнение ЛС · ' + owner.name,
    kind: 'account-topup',
    receiptNumber: 'DEMO-' + id.slice(-8).toUpperCase(),
  };
  return {
    ...data,
    'client-account-movements': [
      ...(data['client-account-movements'] || []),
      {
        ...row,
        operationId: id,
        direction: 'credit',
        balance: String(balance / 100),
        date: stamp,
        description: 'Пополнение · ' + row.client,
      },
    ],
    'cash-events': [...(data['cash-events'] || []), row],
    receipts: [...(data.receipts || []), { ...row, id: 'receipt-' + id }],
  };
}
