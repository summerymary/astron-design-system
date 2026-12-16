import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const cache = new Map();
async function load(url) {
  const key = String(url);
  if (cache.has(key)) return cache.get(key);
  let code = ts.transpileModule(await readFile(url, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText;
  for (const match of [...code.matchAll(/from ['"]([^'"]+)['"]/g)]) {
    const target = new URL(match[1] + '.ts', url);
    const replacement = await load(target);
    code = code.replace(match[0], `from '${replacement}'`);
  }
  const result = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  cache.set(key, result);
  return result;
}
const { getClientProfile } = await import(
  await load(new URL('../src/data/clientProfile.ts', import.meta.url))
);
const { usePass, passUnavailable } = await import(
  await load(new URL('../src/lib/registration.ts', import.meta.url))
);
const member = {
  id: 1001,
  name: 'Анна Смирнова',
  plan: 'Железная карта',
  visits: 24,
  status: 'active',
  joined: '12.09.2026',
  expires: '12.12.2026',
};
const profile = getClientProfile(member);
const newClient = { ...member, id: 9001, plan: 'Без абонемента', expires: '', visits: 0 };
assert.deepEqual(
  getClientProfile(newClient).subscriptions,
  [],
  'Creating a client does not issue a membership',
);
assert.equal(
  getClientProfile(newClient, {
    'issued-plans': [
      {
        id: 'bought',
        memberId: '9001',
        name: 'Купленный абонемент',
        kindId: 'group',
        type: 'По посещениям',
        visits: '12',
        duration: '60',
        issued: '2026-11-06',
      },
    ],
  }).subscriptions.length,
  1,
  'The first explicit sale appears without a phantom initial membership',
);
const personal = profile.subscriptions.find((pass) => pass.kindId === 'personal');
assert.equal(personal.remaining, 3);
const original = structuredClone(personal);
const testPersonalBooking = {
  id: 'test-personal',
  kind: 'personal',
  trainer: 'Алина Белова',
  trainerCategory: 'trainer',
};
const usage = usePass(member, personal, 30, '2026-11-06', '14:35', testPersonalBooking);
assert.equal(usage.remaining, '2');
assert.deepEqual(personal, original);
const updated = getClientProfile(
  { ...member, visits: 25, initialPassVisits: 24 },
  { 'pass-usage': [usage] },
);
assert.equal(updated.subscriptions.find((pass) => pass.id === personal.id).remaining, 2);
assert.equal(updated.subscriptions[0].remaining, null);
assert.equal(updated.subscriptions[0].used, 24);
assert.throws(() => usePass(member, { ...personal, status: 'paused' }, 30, '2026-11-06'));
assert.throws(() => usePass(member, { ...personal, remaining: 0 }, 30, '2026-11-06'));
assert.ok(passUnavailable({ ...personal, kindId: undefined }));
const data = {
  'issued-plans': [
    {
      id: 'new',
      memberId: '1001',
      name: 'Новая групповая карта',
      kindId: 'group',
      type: 'По посещениям',
      visits: '12',
      duration: '60',
      issued: '2026-11-06',
    },
  ],
};
const pending = getClientProfile(member, data).subscriptions[0];
assert.equal(pending.status, 'pending');
assert.equal(passUnavailable(pending), null);
const first = usePass(member, pending, 60, '2026-11-06', '14:35', {
  id: 'test-group',
  kind: 'group',
});
const second = getClientProfile(member, { ...data, 'pass-usage': [first] }).subscriptions[0];
assert.equal(second.remaining, 11);
assert.equal(second.status, 'active');
assert.equal(second.activatedAt, '06.11.2026');
assert.equal(second.endsAt, '04.01.2027');
const last = { ...personal, remaining: 1 };
const lastUse = usePass(member, last, 30, '2026-11-06', '14:35', testPersonalBooking);
assert.equal(
  getClientProfile(member, { 'pass-usage': [lastUse] }).subscriptions.find(
    (pass) => pass.id === last.id,
  ).status,
  'expired',
);
console.log(
  'Registration checks passed: selected pass usage, independent balances, activation, expiry, unavailable passes and immutable history.',
);

const clock = await import(await load(new URL('../src/lib/demo-clock.ts', import.meta.url)));
assert.equal(clock.daysInClub('12.09.2026'), 55);
assert.equal(clock.daysInClub('01.12.2026'), 0);
assert.equal(clock.daysInClub('invalid'), 0);
clock.resetDemoClock();
assert.equal(clock.demoStamp(clock.nextDemoNow()), '2026-11-06T14:35');
assert.equal(clock.demoStamp(clock.nextDemoNow()), '2026-11-06T14:36');
clock.resetDemoClock();
assert.equal(clock.demoStamp(clock.nextDemoNow()), '2026-11-06T14:35');
console.log('Demo clock checks passed: Moscow timestamps, shared day, elapsed days and reset.');

const rules = await import(await load(new URL('../src/lib/registration.ts', import.meta.url)));
const workspace = await import(await load(new URL('../src/data/workspace.ts', import.meta.url)));
const planRules = await import(
  await load(new URL('../src/lib/workspace-rules.ts', import.meta.url))
);
const seed = workspace.createWorkspaceData();
const light = {
  ...personal,
  id: 'light',
  kindId: 'gym',
  ...seed.plans.find((p) => p.id === 'plan-light'),
  status: 'active',
};
const lunch = { ...light, ...seed.plans.find((p) => p.id === 'plan-lunch') };
const originalLight = structuredClone(light);
for (const [pass, day, time, allowed] of [
  [light, '2026-11-06', '06:29', false],
  [light, '2026-11-06', '06:30', true],
  [light, '2026-11-06', '15:59', true],
  [light, '2026-11-06', '16:00', false],
  [light, '2026-11-06', '19:59', false],
  [light, '2026-11-06', '20:00', true],
  [light, '2026-11-06', '23:09', true],
  [light, '2026-11-06', '23:10', false],
  [light, '2026-11-07', '06:59', false],
  [light, '2026-11-07', '07:00', true],
  [light, '2026-11-08', '22:09', true],
  [light, '2026-11-08', '22:10', false],
  [lunch, '2026-11-06', '11:59', false],
  [lunch, '2026-11-06', '12:00', true],
  [lunch, '2026-11-06', '14:59', true],
  [lunch, '2026-11-06', '15:00', false],
  [lunch, '2026-11-07', '16:59', false],
  [lunch, '2026-11-07', '17:00', true],
  [lunch, '2026-11-08', '22:09', true],
  [lunch, '2026-11-08', '22:10', false],
]) {
  assert.equal(
    rules.passUnavailable(pass, `${day}T${time}`) === null,
    allowed,
    `${pass.name} ${day} ${time}`,
  );
  if (allowed) assert.doesNotThrow(() => usePass(member, pass, 30, day, time));
  else assert.throws(() => usePass(member, pass, 30, day, time));
}
assert.deepEqual(light, originalLight, 'Time validation and refused use must not mutate a pass');
assert.ok(rules.passUnavailable({ ...light, accessWeekdays: 'bad' }, '2026-11-06T14:35'));
assert.ok(
  planRules.validatePlan(
    { ...seed.plans[0], accessWeekdays: '06:30–16:00, 15:00–20:00', accessWeekends: '07:00–22:10' },
    true,
  ),
);
assert.ok(planRules.validatePlan({ ...seed.plans[0], accessWeekdays: '06:30–16:00' }, true));
for (const plan of seed.plans) assert.equal(planRules.validatePlan(plan, true), null, plan.name);
const limitedProfile = getClientProfile({ ...member, id: 1006 }, seed);
assert.equal(
  limitedProfile.subscriptions.find((p) => p.id === 'issued-light').accessWeekdays,
  light.accessWeekdays,
);

const youth = { ...personal, ...seed.plans.find((p) => p.id === 'plan-youth'), status: 'active' };
for (const [birthDate, allowed] of [
  ['2012-11-07', false],
  ['2012-11-06', true],
  ['2003-11-06', true],
  ['2002-11-07', true],
  ['2002-11-06', false],
  ['', false],
  ['2012-02-30', false],
]) {
  assert.equal(
    rules.passUnavailable(youth, '2026-11-06T14:35', birthDate) === null,
    allowed,
    birthDate,
  );
  if (allowed)
    assert.doesNotThrow(() => usePass({ ...member, birthDate }, youth, 30, '2026-11-06', '14:35'));
  else assert.throws(() => usePass({ ...member, birthDate }, youth, 30, '2026-11-06', '14:35'));
}
assert.equal(rules.ageOnDate('06.11.2012', '2026-11-06'), 14);
assert.ok(planRules.validatePlan({ ...seed.plans[0], ageMin: '23', ageMax: '14' }, true));

const event = {
  id: 'booking',
  name: 'Пилатес',
  day: '2026-11-06',
  time: '15:10',
  duration: '50',
  club: 'Центральный',
  attendees: '1001',
  status: 'Запись открыта',
};
for (const [time, expected] of [
  ['14:09', 0],
  ['14:10', 1],
  ['15:10', 1],
  ['15:40', 1],
  ['15:41', 0],
])
  assert.equal(
    rules.registrationBookings([event], 1001, 'Центральный', `2026-11-06T${time}`).length,
    expected,
    time,
  );
for (const patch of [
  { club: 'Парк' },
  { day: '2026-11-07' },
  { status: 'Отменено' },
  { status: 'Завершено' },
  { attendees: '10010' },
])
  assert.equal(
    rules.registrationBookings([{ ...event, ...patch }], 1001, 'Центральный', '2026-11-06T14:35')
      .length,
    0,
  );
const groupPass = { ...personal, id: 'group', kindId: 'group' };
const gymPass = { ...personal, id: 'gym', kindId: 'gym' };
const personalEvent = {
  ...event,
  kind: 'personal',
  trainer: 'Алина Белова',
  trainerCategory: 'trainer',
};
assert.deepEqual(
  rules.recommendedPassIds([groupPass, personal, gymPass], event, '2026-11-06T14:35'),
  ['group'],
);
assert.deepEqual(
  rules.recommendedPassIds([groupPass, personal, gymPass], personalEvent, '2026-11-06T14:35'),
  [personal.id],
);
assert.deepEqual(
  rules.recommendedPassIds([{ ...groupPass, status: 'paused' }], event, '2026-11-06T14:35'),
  [],
);
assert.equal(
  rules.bookingPassProblem({ ...gymPass, training: 'Групповые' }, event),
  null,
  'Purpose does not depend on the chosen card colour',
);
assert.throws(() => usePass(member, gymPass, 30, '2026-11-06', '14:35', personalEvent));
console.log(
  'Eligibility checks passed: weekday/weekend windows, split intervals, boundaries, immutable rejection, ages 14–23 and booking suggestions at −60/+30 minutes.',
);
const child = { ...member, birthDate: '2014-04-12' };
assert.ok(rules.minorVisitProblem(child.birthDate, '2026-11-06'));
assert.equal(rules.minorVisitProblem(child.birthDate, '2026-11-06', { acknowledged: true }), null);
assert.equal(
  rules.minorVisitProblem(child.birthDate, '2026-11-06', { trainerVerified: true }),
  null,
);
assert.equal(
  rules.minorVisitProblem('2012-11-06', '2026-11-06'),
  null,
  'From the 14th birthday the supervision reminder no longer blocks confirmation',
);
assert.ok(rules.minorVisitProblem('', '2026-11-06'));
assert.throws(() => usePass(child, gymPass, 30, '2026-11-06', '14:35'));
assert.doesNotThrow(() =>
  usePass(child, gymPass, 30, '2026-11-06', '14:35', undefined, { acknowledged: true }),
);
assert.throws(
  () => usePass(child, gymPass, 30, '2026-11-06', '14:35', undefined, { trainerVerified: true }),
  'A flag without a personal appointment cannot bypass supervision',
);
assert.doesNotThrow(() =>
  usePass(child, personal, 30, '2026-11-06', '14:35', personalEvent, { trainerVerified: true }),
);
assert.throws(
  () => usePass(child, youth, 30, '2026-11-06', '14:35', undefined, { acknowledged: true }),
  'An adult does not override a tariff age restriction',
);
console.log(
  'Under-14 checks passed: warning acknowledgement, known trainer booking, unknown age and tariff age restrictions.',
);

const visitCandidates = [
  groupPass,
  gymPass,
  personal,
  { ...groupPass, id: 'expired', status: 'expired' },
  { ...groupPass, id: 'paused', status: 'paused' },
  { ...groupPass, id: 'spent', remaining: 0 },
  { ...groupPass, id: 'closed-hours', accessWeekdays: '06:30-12:00' },
  { ...groupPass, id: 'age-restricted', ageMin: '14', ageMax: '23' },
];
const visitSnapshot = structuredClone(visitCandidates);
assert.deepEqual(
  rules
    .availableVisitPasses(visitCandidates, '2026-11-06T14:35', '1990-01-01', event)
    .map((pass) => pass.id),
  ['group'],
);
assert.deepEqual(
  rules
    .availableVisitPasses(visitCandidates, '2026-11-06T14:35', '1990-01-01', personalEvent)
    .map((pass) => pass.id),
  [personal.id],
);
assert.deepEqual(
  rules
    .availableVisitPasses(visitCandidates, '2026-11-06T14:35', '1990-01-01')
    .map((pass) => pass.id),
  ['gym'],
);
assert.deepEqual(rules.availableVisitPasses([], '2026-11-06T14:35', '1990-01-01'), []);
assert.deepEqual(visitCandidates, visitSnapshot, 'Filtering does not consume or modify any pass');
console.log(
  'Visit list checks passed: incompatible, expired, paused, spent, time-limited and age-limited passes are omitted.',
);

assert.throws(() => usePass(member, personal, 30, '2026-11-06', '14:35'), /запишите/);
assert.throws(() => usePass(member, groupPass, 30, '2026-11-06', '14:35'), /запишите/);
assert.ok(rules.bookingPassProblem(personal, { ...personalEvent, trainerCategory: 'senior' }));
assert.equal(
  rules.bookingPassProblem(
    { ...personal, trainerCategory: 'senior' },
    { ...personalEvent, trainerCategory: 'senior' },
  ),
  null,
);
assert.ok(rules.bookingPassProblem(personal, { ...personalEvent, trainerCategory: '' }));
const personalRules = await import(
  await load(new URL('../src/lib/personal-training.ts', import.meta.url))
);
const bookingRules = await import(
  await load(new URL('../src/lib/client-booking.ts', import.meta.url))
);
assert.equal(personalRules.personalTrainers(seed).length, 4);
assert.deepEqual(
  personalRules.clientTrainers(seed, 1002).map((trainer) => trainer.categoryId),
  ['senior'],
);
assert.deepEqual(
  personalRules.clientTrainers(seed, 1004).map((trainer) => trainer.categoryId),
  ['master'],
);
const bookingData = { ...structuredClone(seed), events: [] };
assert.equal(personalRules.saleTrainerSelection(seed, 1002).selected.categoryId, 'senior');
assert.equal(personalRules.saleTrainerSelection(seed, 1004).selected.categoryId, 'master');
assert.equal(
  personalRules.saleTrainerSelection(seed, 1002, 'unknown-trainer').selected.categoryId,
  'senior',
);
const secondAssignedTrainer = personalRules
  .personalTrainers(seed)
  .find((trainer) => trainer.id !== personalRules.saleTrainerSelection(seed, 1002).selected.id);
const multiTrainerSale = {
  ...seed,
  'personal-clients': [
    ...seed['personal-clients'],
    { id: 'second-assignment', memberId: '1002', trainerId: secondAssignedTrainer.id },
  ],
};
assert.equal(
  personalRules.saleTrainerSelection(multiTrainerSale, 1002).selected,
  undefined,
  'Multiple assignments require an explicit trainer',
);
assert.equal(
  personalRules.saleTrainerSelection(multiTrainerSale, 1002, secondAssignedTrainer.id).selected.id,
  secondAssignedTrainer.id,
);
const adminBooker = { id: 'user-admin', name: 'Александра Крылова', role: 'administrator' };
const newBookingClient = { ...member, id: 1008 };
const bookingInput = {
  id: 'personal-booking-new',
  trainerId: 'trainer-maxim',
  club: 'Центральный',
  day: '2026-11-06',
  time: '14:40',
  room: 'Зал персональных тренировок',
};
const bookingSnapshot = structuredClone(bookingData);
const newBooking = bookingRules.createPersonalBooking(
  bookingData,
  adminBooker,
  newBookingClient,
  bookingInput,
  '2026-11-06T14:35',
);
assert.notEqual(typeof newBooking, 'string');
assert.equal(newBooking.event.trainerCategory, 'senior');
assert.equal(newBooking.event.attendees, '1008');
assert.equal(newBooking.assignment.trainerId, 'trainer-maxim');
assert.deepEqual(
  bookingData,
  bookingSnapshot,
  'Preview does not modify schedule, assignments or pass balances',
);
assert.equal(
  typeof bookingRules.createPersonalBooking(
    bookingData,
    adminBooker,
    member,
    bookingInput,
    '2026-11-06T14:35',
  ),
  'string',
  'An assigned client cannot silently switch trainer',
);
assert.equal(
  typeof bookingRules.createPersonalBooking(
    bookingData,
    { ...adminBooker, role: 'bartender' },
    newBookingClient,
    bookingInput,
    '2026-11-06T14:35',
  ),
  'string',
);
assert.equal(
  typeof bookingRules.createPersonalBooking(
    bookingData,
    adminBooker,
    newBookingClient,
    { ...bookingInput, time: '14:00' },
    '2026-11-06T14:35',
  ),
  'string',
);
const withBooking = {
  ...bookingData,
  events: [newBooking.event],
  'personal-clients': [...bookingData['personal-clients'], newBooking.assignment],
};
assert.equal(
  typeof bookingRules.createPersonalBooking(
    withBooking,
    adminBooker,
    newBookingClient,
    { ...bookingInput, id: 'other' },
    '2026-11-06T14:35',
  ),
  'string',
  'Trainer/room/client conflicts block double booking',
);
const slots = bookingRules.personalBookingSlots(
  withBooking,
  adminBooker,
  newBookingClient,
  'trainer-maxim',
  'Центральный',
  '2026-11-06',
  bookingInput.room,
  '2026-11-06T14:35',
);
assert.ok(slots.length > 0 && slots.every((time) => time >= '15:30'));
const nearest = bookingRules.nearestGroupEvents(seed, 'Центральный', '2026-11-06T14:35');
assert.ok(
  nearest.length > 0 &&
    nearest.every(
      (event) => event.kind !== 'personal' && !['Отменено', 'Завершено'].includes(event.status),
    ),
);
assert.deepEqual(bookingRules.filterBookingEvents(nearest, ''), nearest);
const searchFixtures = [
  {
    id: 'a',
    name: 'Мягкая йога',
    trainer: 'Алёна Белова',
    room: 'Большой зал',
    day: '2026-11-07',
    time: '16:05',
  },
  {
    id: 'b',
    name: 'Сайкл',
    trainer: 'Максим Ветров',
    room: 'Студия',
    day: '2026-11-08',
    time: '17:00',
  },
];
for (const query of ['ЙОГА белова', 'алена', 'Большой 16:05', '07.11.2026', '2026-11-07'])
  assert.deepEqual(
    bookingRules.filterBookingEvents(searchFixtures, query).map((row) => row.id),
    ['a'],
  );
assert.equal(bookingRules.filterBookingEvents(searchFixtures, 'нет такого').length, 0);
assert.ok(nearest.every((event) => event.day > '2026-11-06' || event.time >= '14:05'));
const nearestPersonal = bookingRules.nearestPersonalBookingSlots(
  withBooking,
  adminBooker,
  newBookingClient,
  'trainer-maxim',
  'Центральный',
  '2026-11-06T14:35',
);
assert.ok(nearestPersonal.length > 0);
assert.ok(
  nearestPersonal.every(
    (slot) => slot.day === '2026-11-06' && slot.time >= '15:30' && slot.time <= '20:10',
  ),
);
assert.equal(
  new Set(nearestPersonal.map((slot) => `${slot.day}T${slot.time}`)).size,
  nearestPersonal.length,
);
assert.deepEqual(
  bookingRules.nearestPersonalBookingSlots(
    { ...withBooking, 'trainer-availability': [] },
    adminBooker,
    newBookingClient,
    'trainer-maxim',
    'Центральный',
    '2026-11-06T14:35',
  ),
  [],
);
const slotInput = {
  ...nearestPersonal[0],
  id: 'slot-one-click',
  trainerId: 'trainer-maxim',
  club: 'Центральный',
};
const beforeSlot = structuredClone(withBooking);
const bookedSlot = bookingRules.bookPersonalSlot(
  withBooking,
  adminBooker,
  newBookingClient,
  slotInput,
  '2026-11-06T14:35',
);
assert.deepEqual(withBooking, beforeSlot);
assert.equal(bookedSlot.data.events.length, withBooking.events.length + 1);
assert.equal(bookedSlot.event.attendees, String(newBookingClient.id));
assert.deepEqual(
  bookedSlot.data.ledger,
  withBooking.ledger,
  'Booking does not charge a pass or create a sale',
);
assert.throws(() =>
  bookingRules.bookPersonalSlot(
    bookedSlot.data,
    adminBooker,
    newBookingClient,
    slotInput,
    '2026-11-06T14:35',
  ),
);
assert.throws(
  () =>
    bookingRules.bookPersonalSlot(
      bookedSlot.data,
      adminBooker,
      newBookingClient,
      { ...slotInput, id: 'stale-slot' },
      '2026-11-06T14:35',
    ),
  /тренер|Тренер|клиент|Клиент|[Зз]ал/,
);
assert.throws(
  () =>
    bookingRules.bookPersonalSlot(
      { ...withBooking, 'trainer-availability': [] },
      adminBooker,
      newBookingClient,
      slotInput,
      '2026-11-06T14:35',
    ),
  /Рабочее время/,
);
const withDuty = {
  ...withBooking,
  'trainer-duty': [
    {
      id: 'new-duty',
      trainerId: 'trainer-maxim',
      club: 'Парк',
      day: slotInput.day,
      time: slotInput.time,
      duration: '60',
    },
  ],
};
assert.throws(
  () =>
    bookingRules.bookPersonalSlot(
      withDuty,
      adminBooker,
      newBookingClient,
      slotInput,
      '2026-11-06T14:35',
    ),
  /дежурством/,
);
assert.ok(
  !bookingRules
    .nearestPersonalBookingSlots(
      withDuty,
      adminBooker,
      newBookingClient,
      'trainer-maxim',
      'Центральный',
      '2026-11-06T14:35',
    )
    .some((slot) => slot.day === slotInput.day && slot.time === slotInput.time),
);
console.log(
  'Client booking checks passed: mandatory booking, trainer categories, assignments, administrator personal booking, role checks, conflicts, future slots and nearest groups.',
);

// A roster mark must consume a pass and register attendance as one transaction.
const { trainingVisit } = await import(
  await load(new URL('../src/lib/training-visit.ts', import.meta.url))
);
const at = '2026-11-06T14:35';
const rosterMember = { ...member, birthDate: '1998-04-12' };
const rosterEvent = {
  id: 'roster-test',
  name: 'Пилатес',
  kind: 'group',
  day: '2026-11-06',
  time: '15:10',
  duration: '50',
  club: 'Центральный',
  trainer: 'Алина Белова',
  capacity: '20',
  status: 'Запись открыта',
  attendees: '1001',
  present: '',
  booked: '1',
};
const rosterData = {
  ...workspace.createWorkspaceData(),
  events: [rosterEvent],
  'issued-plans': [
    {
      id: 'roster-pass',
      memberId: '1001',
      name: 'Групповой пакет',
      kindId: 'group',
      visits: '2',
      duration: '30',
      issued: '2026-11-06',
      type: 'По посещениям',
    },
  ],
};
const beforeRoster = structuredClone(rosterData);
const request = { member: rosterMember, eventId: rosterEvent.id, passId: 'roster-pass', at };
const marked = trainingVisit(rosterData, request);
assert.deepEqual(rosterData, beforeRoster, 'The transaction must not mutate its input');
assert.equal(marked.data.events[0].present, '1001');
assert.equal(marked.data['visit-bookings'].filter((r) => r.eventId === rosterEvent.id).length, 1);
assert.equal(marked.data['pass-usage'].find((r) => r.passId === 'roster-pass').remaining, '1');
assert.equal(marked.receipt.passName, 'Групповой пакет');
assert.equal(marked.receipt.date, at);
assert.throws(() => trainingVisit(marked.data, request), /уже отмечено/);
assert.throws(
  () => trainingVisit({ ...marked.data, events: [{ ...rosterEvent, present: '' }] }, request),
  /уже отмечено/,
  'Clearing presence/removing and rebooking must never charge the same visit twice',
);
for (const changes of [
  { status: 'Отменено' },
  { status: 'Завершено' },
  { attendees: '' },
  { day: '2026-11-07' },
  { time: '12:00' },
  { time: '20:00' },
]) {
  assert.throws(() =>
    trainingVisit({ ...rosterData, events: [{ ...rosterEvent, ...changes }] }, request),
  );
}
assert.throws(() =>
  trainingVisit(rosterData, { ...request, member: { ...rosterMember, archived: true } }),
);
assert.throws(() => trainingVisit(rosterData, { ...request, passId: 'S-1001-01' }), /групповые/);
const blockedPasses = [
  { visits: '0' },
  { accessWeekdays: '06:30–12:00', accessWeekends: '07:00–22:10' },
  { ageMin: '14', ageMax: '23' },
];
for (const changes of blockedPasses) {
  const blocked = {
    ...rosterData,
    'issued-plans': [{ ...rosterData['issued-plans'][0], ...changes }],
  };
  assert.throws(() => trainingVisit(blocked, request), JSON.stringify(changes));
  assert.equal(blocked.events[0].present, '', 'A failed debit must not mark attendance');
  assert.equal(blocked['visit-bookings']?.length || 0, 0);
}
const secondEvent = { ...rosterEvent, id: 'roster-second', time: '15:00' };
const lastMarked = trainingVisit(
  { ...marked.data, events: [...marked.data.events, secondEvent] },
  { ...request, eventId: secondEvent.id },
);
const lastProfile = getClientProfile(rosterMember, lastMarked.data);
assert.equal(lastProfile.subscriptions.find((r) => r.id === 'roster-pass').remaining, 0);
assert.equal(lastProfile.subscriptions.find((r) => r.id === 'roster-pass').status, 'expired');
const childRequest = { ...request, member: { ...rosterMember, birthDate: '2014-04-12' } };
assert.throws(() => trainingVisit(rosterData, childRequest), /14 лет/);
assert.equal(
  trainingVisit(rosterData, { ...childRequest, acknowledged: true }).data.events[0].present,
  '1001',
);
const senior = {
  ...rosterData,
  events: [{ ...rosterEvent, kind: 'personal', trainer: 'Максим Ветров' }],
  'issued-plans': [
    { ...rosterData['issued-plans'][0], kindId: 'personal', trainerCategory: 'senior' },
  ],
};
const trainer = senior['trainer-profiles'].find((r) => r.name === 'Максим Ветров');
senior['issued-plans'][0].trainerCategory = trainer.categoryId;
const personalMark = trainingVisit(senior, request);
assert.equal(personalMark.event.trainerCategory, trainer.categoryId);
assert.equal(personalMark.data['pass-usage'][0].remaining, '1');
assert.throws(
  () =>
    trainingVisit(
      { ...senior, 'issued-plans': [{ ...senior['issued-plans'][0], trainerCategory: 'trainer' }] },
      request,
    ),
  /категории/,
);
assert.throws(() => trainingVisit({ ...senior, 'trainer-profiles': [] }, request), /тренер/);
console.log(
  'Roster debit checks passed: atomic usage/presence/receipt, activation, independent balances, repeat protection, schedule windows, pass restrictions, trainer category and minor supervision.',
);

{
  const { birthdayOffer } = await import(
    await load(new URL('../src/lib/birthday.ts', import.meta.url))
  );
  const rule = {
    id: 'birthday',
    before: '3',
    after: '3',
    percent: '10',
    limit: '1',
    mode: 'exclude',
    plans: 'special',
  };
  const config = { preferences: [rule], ledger: [] };
  const offer = (date, plan = 'basic', source = config) =>
    birthdayOffer(source, 1, '1990-01-01', date, plan);
  assert.equal(offer('2026-12-28'), null);
  assert.equal(offer('2026-12-29').percent, 10);
  assert.equal(offer('2027-01-04', 'special').percent, 0);
  assert.equal(offer('2027-01-04').percent, 10);
  assert.equal(offer('2027-01-05'), null);
  assert.equal(
    offer('2027-01-01', 'basic', {
      ...config,
      ledger: [{ birthday: '2027-01-01', memberId: '1', status: 'Оплачено' }],
    }).percent,
    0,
  );
  assert.equal(offer('2027-01-01', 'basic', { preferences: [] }).percent, 0);
  console.log('Birthday period, year boundary, exclusions and one-use limit passed.');
}
