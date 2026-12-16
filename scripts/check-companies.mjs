import assert from 'node:assert/strict';
import { load } from './load-test-module.mjs';
const { topUpCompany, companyBalance, companyTopUpCents } = await import(
  await load(new URL('../src/lib/company-accounts.ts', import.meta.url))
);
const { cashJournal, cashBalance, filterCashJournal, cashTotals } = await import(
  await load(new URL('../src/lib/cash.ts', import.meta.url))
);
const { createWorkspaceData } = await import(
  await load(new URL('../src/data/workspace.ts', import.meta.url))
);
const { demoUsers } = await import(await load(new URL('../src/data/roles.ts', import.meta.url)));
const { canOpenModule } = await import(
  await load(new URL('../src/lib/staff-rules.ts', import.meta.url))
);
const admin = demoUsers.find((user) => user.role === 'administrator');
const data = createWorkspaceData();
const original = structuredClone(data);
const request = {
  id: 'test-company-1',
  companyId: 'company-mayak',
  clubId: 'central',
  amount: '0,29',
  method: 'Наличные',
  stamp: '2026-11-06T14:35',
  received: true,
  receipt: true,
  comment: '  ДЕМО-01  ',
};
const next = topUpCompany(data, request, admin);
assert.deepEqual(data, original, 'No mutation of input');
assert.equal(companyBalance(next, request.companyId), companyBalance(data, request.companyId) + 29);
assert.equal(companyBalance(next, 'company-vector'), 0, 'Other companies unchanged');
assert.deepEqual(next.ledger, data.ledger, 'A deposit is not a sale or client payment');
assert.deepEqual(next['personal-accounts'], data['personal-accounts']);
assert.equal(next['company-account-operations'].length, 1);
assert.equal(next['company-account-operations'][0].comment, 'ДЕМО-01');
assert.equal(next.receipts.at(-1).operationId, request.id);
assert.equal(next.logs.at(-1).operationId, request.id);
assert.equal(next.logs.at(-1).user, admin.name);
assert.equal(next.logs.at(-1).status, 'Успешно');
assert.throws(() => topUpCompany(next, request, admin), /уже проведено/);
const journal = cashJournal(next.ledger, next['cash-events']);
assert.equal(
  cashBalance(journal, 'Центральный', '2026-11-06') -
    cashBalance(cashJournal(data.ledger, data['cash-events']), 'Центральный', '2026-11-06'),
  29,
);
const companyCash = filterCashJournal(journal, '2026-11-06', 'Центральный', 'company-topup');
assert.equal(companyCash.length, 1);
assert.equal(companyCash[0].kind, 'company-topup');
assert.equal(companyCash[0].companyId, request.companyId);
assert.equal(companyCash[0].memberId, '');
assert.equal(cashTotals(companyCash).income, 29);
assert.ok(
  filterCashJournal(journal, '2026-11-06', 'Центральный', 'cash').some(
    (row) => row.id === request.id,
  ),
);
assert.ok(
  !filterCashJournal(journal, '2026-11-06', 'Центральный', 'deposit').some(
    (row) => row.id === request.id,
  ),
);
const cardRequest = {
  ...request,
  id: 'test-company-2',
  amount: '100.01',
  method: 'Безналичная оплата',
  receipt: false,
};
const card = topUpCompany(next, cardRequest, admin);
const cardJournal = cashJournal(card.ledger, card['cash-events']);
assert.equal(
  companyBalance(card, request.companyId),
  companyBalance(data, request.companyId) + 10030,
);
assert.equal(
  cashBalance(cardJournal, 'Центральный', '2026-11-06'),
  cashBalance(journal, 'Центральный', '2026-11-06'),
  'Card does not change drawer',
);
assert.equal(card.receipts.length, next.receipts.length + 1, 'Deposit always creates one receipt');
assert.ok(
  filterCashJournal(cardJournal, '2026-11-06', 'Центральный', 'card').some(
    (row) => row.id === cardRequest.id,
  ),
);
for (const change of [
  { amount: '' },
  { amount: '0' },
  { amount: '-1' },
  { amount: 'NaN' },
  { amount: '1.001' },
  { amount: 'Infinity' },
  { amount: '1e3' },
  { amount: '9007199254740991' },
  { companyId: 'company-archive' },
  { companyId: 'missing' },
  { clubId: 'park' },
  { clubId: 'missing' },
  { method: 'Корпоративная' },
  { method: 'Составная оплата' },
  { received: false },
  { stamp: '' },
])
  assert.throws(() => topUpCompany(data, { ...request, ...change }, admin), JSON.stringify(change));
for (const role of [
  'trainer',
  'bartender',
  'marketer',
  'accountant',
  'network-director',
  'fitness-director',
  'sysadmin',
  'operations-director',
])
  assert.throws(() => topUpCompany(data, request, { ...admin, role }), role);
for (const role of [
  'administrator',
  'club-director',
  'network-director',
  'operations-director',
  'accountant',
])
  assert.equal(canOpenModule(role, 'companies'), true);
for (const role of ['trainer', 'bartender', 'marketer', 'fitness-director', 'sysadmin'])
  assert.equal(canOpenModule(role, 'companies'), false);
assert.doesNotThrow(() => topUpCompany(data, request, { ...admin, role: 'club-director' }));
assert.throws(
  () =>
    topUpCompany(
      { ...data, 'cash-shifts': [{ id: 'shift', club: 'Центральный', status: 'Закрыта' }] },
      request,
      admin,
    ),
  /смена закрыта/,
);
assert.throws(
  () =>
    topUpCompany(
      { ...data, 'cash-terminals': [{ id: 'terminal', club: 'Центральный', status: 'Закрыта' }] },
      cardRequest,
      admin,
    ),
  /терминала закрыта/,
);
assert.equal(companyTopUpCents('0.01'), 1);
assert.deepEqual(data, original, 'Rejected operations leave all data intact');
console.log(
  'Company checks passed: scope/roles, cents, duplicate protection, atomic cash/account/receipt/audit, card drawer isolation, archived accounts and closed shifts.',
);

{
  const use = async (name) =>
    import(await load(new URL('../src/lib/' + name + '.ts', import.meta.url)));
  const { recordDraft, memberPhoneMask, recordProblem, memberDetails, newMember, benefitStatus } =
    await use('member-record');
  const { employeeCsv, importEmployees, previewEmployees } = await use('company-members');
  const { canSpend, changeAccess, topUpPersonal } = await use('shared-accounts');
  const { paidOperation } = await use('reception-operations');
  const { clientFinanceTotals, accountBalance } = await use('client-finance');
  const { cashFlow } = await use('cash');
  const date = '2026-11-06',
    staff = 'Демо',
    company = data.companies[0];
  const draft = {
    ...recordDraft(),
    surname: 'Проверкина',
    givenName: 'Нина',
    companyId: company.id,
  };
  assert.match(recordProblem(draft, data.companies, date), /пол/);
  draft.gender = 'Женский';
  assert.equal(recordProblem(draft, data.companies, date), null);
  for (const phone of ['89991002030', '9991002030', '+7 (999) 100-20-30'])
    assert.equal(memberPhoneMask(phone), '+7 (999) 100-20-30');
  assert.match(
    recordProblem({ ...draft, phone: '+7 (999) 100-20-3' }, data.companies, date),
    /телефон/,
  );
  assert.match(
    recordProblem({ ...draft, companyId: 'company-archive' }, data.companies, date),
    /компанию/,
  );
  const proof = {
    ...draft,
    category: 'Многодетная семья',
    document: 'Один на семью',
    expires: date,
    verified: true,
  };
  const verified = memberDetails(proof, staff, date).benefit;
  assert.equal(benefitStatus(verified, date), 'Подтверждена');
  assert.equal(benefitStatus(verified, '2026-11-07'), 'Срок истёк');
  assert.equal(
    recordProblem({ ...proof, document: '' }, data.companies, date),
    'Для подтверждения укажите документ о льготе.',
  );
  const members = [
    { ...newMember(proof, staff, date, [], {}), id: 2010 },
    { ...newMember({ ...proof, givenName: 'Маша' }, staff, date, [], {}), id: 2011 },
  ];
  const [owner, buyer] = members;
  assert.equal(owner.cardNumber, '');
  assert.equal(buyer.benefit.document, owner.benefit.document);
  const csv = employeeCsv(members);
  assert.equal(previewEmployees(csv, company, [], date).length, 2);
  assert.throws(() => importEmployees(csv, company, members, date, staff, {}, {}), /сотрудника/);
  const file = importEmployees(csv, company, [], date, staff, {}, {});
  assert.equal(file.updated.length, 2);
  const existing = { ...owner, companyId: undefined, plan: 'Действующий', cardNumber: '321' };
  const review = importEmployees(
    csv,
    company,
    [existing],
    date,
    staff,
    {},
    { 2: String(existing.id) },
  );
  assert.equal(review.linked[0].plan, existing.plan);
  assert.equal(review.linked[0].cardNumber, '321');
  assert.equal(existing.companyId, undefined);
  assert.throws(() =>
    importEmployees(csv, company, members, date, staff, {}, { 2: String(owner.id) }),
  );
  const stamp = date + 'T15:00';
  assert.ok(!canSpend(data, owner, buyer));
  const shared = changeAccess(data, owner, buyer, true, stamp, staff, 'a1');
  const funded = topUpPersonal(
    shared,
    owner,
    buyer,
    '500.10',
    'Наличные',
    'Центральный',
    stamp,
    staff,
    'test-add',
  );
  assert.equal(accountBalance(0, owner.id, funded), 500.1);
  const sale = {
    id: 'test-sale',
    name: 'Абонемент',
    memberId: String(buyer.id),
    client: buyer.name,
    date,
    time: '15:01',
    cashier: staff,
    club: 'Центральный',
  };
  const split = {
    method: 'Составная оплата',
    parts: { cash: 0.1, card: 50, gift: 50, credit: 0, account: 20, corporate: 100 },
    giftId: 'gift-demo-1',
    accountOwnerId: String(owner.id),
    confirmedCompany: company.id,
  };
  const snapshot = structuredClone(funded);
  const submit = (input, payment) => paidOperation(input, sale, 220.1, payment, members);
  for (const bad of [
    { ...split, confirmedCompany: '' },
    { ...split, giftId: 'missing' },
    { ...split, accountOwnerId: '1001' },
  ])
    assert.throws(() => submit(funded, bad));
  const spent = submit(funded, split);
  assert.deepEqual(funded, snapshot);
  assert.equal(accountBalance(0, owner.id, spent), 480.1);
  assert.equal(companyBalance(spent, company.id), companyBalance(data, company.id) - 10000);
  assert.equal(spent['gift-cards'].find((r) => r.id === split.giftId).balance, '2950');
  assert.equal(cashFlow(cashJournal([spent.ledger.at(-1)], [])[0]).income, 5010);
  assert.equal(spent['client-account-movements'].at(-1).buyerId, String(buyer.id));
  assert.throws(() => submit(spent, split));
  assert.throws(() => submit(changeAccess(funded, owner, buyer, false, stamp, staff, 'a2'), split));
  const bank = paidOperation(funded, sale, 900, { method: 'В кредит', parts: {}, receipt: false });
  assert.equal(bank.ledger.at(-1).bankFee, '63');
  assert.equal(bank.receipts.at(-1).total, '900');
  assert.equal(clientFinanceTotals(buyer, members, bank).debt, 0);
  assert.equal(cashFlow(cashJournal([bank.ledger.at(-1)], [])[0]).income, 83700);
  console.log(
    'Registration, company CSV, shared proof, family access, atomic split, credit commission and cash reconciliation passed.',
  );
}
