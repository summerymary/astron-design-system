import { money } from '../data/workspace';
import type { DemoRecord } from '../data/workspace';

// A receipt and its history must use the identities captured at payment time.
export function paymentDetails(row: DemoRecord): Record<string, string> {
  const fields: Record<string, string> = {};
  const add = (label: string, amount: string, name?: string) => {
    if (Number(amount) > 0) fields[label] = [name, money(amount)].filter(Boolean).join(' · ');
  };
  if (row.method === 'Составная оплата') {
    add('Наличные', row.cashAmount);
    add('Банковская карта', row.cardAmount);
    add('Лицевой счёт', row.accountAmount, row.accountOwner);
    add('Корпоративный счёт', row.corporateAmount, row.companyAccount);
  }
  add('Подарочная карта', row.giftAmount, row.giftNumber);
  if (Number(row.bankNet) > 0) {
    fields['Комиссия банка'] = money(row.bankFee);
    fields['Поступление клубу'] = money(row.bankNet);
  }
  return fields;
}
