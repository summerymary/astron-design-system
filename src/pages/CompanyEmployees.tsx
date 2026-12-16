import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import type { Member } from '../types';
import { TODAY } from '../data/workspace';
import type { DemoRecord } from '../data/workspace';
import { memberCards } from '../data/admin';
import { Button, Modal } from '../components/ui';
import { DataTable, FieldControl, Notice } from '../components/WorkspaceUI';
import { Field } from '../components/Field';
import { Select } from '../components/Select';
import { clientCard, clientName } from '../lib/client-display';
import { employeeCsv, importEmployees, previewEmployees } from '../lib/company-members';

function download(members: Member[], name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([employeeCsv(members)], { type: 'text/csv;charset=utf-8' }),
  );
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function CompanyEmployees({
  company,
  members,
  staff,
  onMember,
  onImport,
  hidePhones,
}: {
  hidePhones: boolean;
  company: DemoRecord;
  members: Member[];
  staff: string;
  onMember: (member: Member) => void;
  onImport?: (updated: Member[], linked: Member[], comment: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState('');
  const [source, setSource] = useState('');
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [rows, setRows] = useState<ReturnType<typeof previewEmployees>>([]);
  const employees = members.filter((m) => m.companyId === company.id);
  const close = () => {
    setOpen(false);
    setRows([]);
    setError('');
    setSource('');
    setChoices({});
    setComment('');
  };
  const count = rows.filter(
    (r) => !r.issue && (choices[r.id] ?? (r.candidates.length ? 'skip' : 'new')) !== 'skip',
  ).length;
  return (
    <section className="panel ws-panel-body ws-stack">
      <div className="company-heading">
        <h2>Сотрудники · {employees.length}</h2>
        <div className="ws-actions">
          <Button
            variant="secondary"
            disabled={!employees.length}
            onClick={() =>
              download(
                hidePhones ? employees.map((m) => ({ ...m, phone: '' })) : employees,
                'Сотрудники',
              )
            }
          >
            <Download size={18} />
            Экспорт CSV
          </Button>
          {onImport && company.status === 'Активна' && (
            <Button
              variant="secondary"
              onClick={() => {
                setResult('');
                setOpen(true);
              }}
            >
              <Upload size={18} />
              Импорт сотрудников
            </Button>
          )}
        </div>
      </div>
      {hidePhones && !!employees.length && (
        <p className="ws-muted">В выгрузке администратора номера телефонов скрыты.</p>
      )}
      {result && <Notice tone="success">{result}</Notice>}
      {employees.length ? (
        <DataTable
          tableLabel="Сотрудники компании"
          rows={employees.map((m) => ({
            id: String(m.id),
            name: clientName(m),
            card: clientCard(m) || 'Не выдана',
            photo: m.photoDataUrl || m.photoIndex !== undefined ? 'Есть' : 'Нет',
          }))}
          columns={[
            { key: 'name', label: 'Клиент' },
            { key: 'card', label: 'Карта' },
            { key: 'photo', label: 'Фото' },
          ]}
          onOpen={(row) => onMember(employees.find((m) => String(m.id) === row.id)!)}
        />
      ) : (
        <p className="ws-muted">Здесь появятся клиенты, связанные с компанией.</p>
      )}
      {open && onImport && (
        <Modal size="wide" title="Импорт сотрудников" subtitle={company.name} onClose={close}>
          <div className="modal-scroll-body ws-stack">
            <Notice>
              Используйте только вымышленные данные. Заполните шаблон, укажите пол «Женский» или
              «Мужской» и сохраните CSV в UTF-8. Дата рождения в формате ДД.ММ.ГГГГ.
            </Notice>
            <div className="ws-actions">
              <Button variant="secondary" onClick={() => download([], 'Шаблон сотрудников')}>
                Скачать шаблон
              </Button>
            </div>
            <Field label="Список сотрудников">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const control = e.currentTarget,
                    file = control.files?.[0];
                  setRows([]);
                  setSource('');
                  setChoices({});
                  setError('');
                  if (!file) return;
                  try {
                    const text = await file.text();
                    if (!control.isConnected || control.files?.[0] !== file) return;
                    setRows(previewEmployees(text, company, members, TODAY));
                    setSource(text);
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              />
            </Field>
            <FieldControl
              field={{
                key: 'comment',
                label: 'Общий комментарий',
                hint: 'Например, «Сфотографировать и выдать карту»',
              }}
              value={comment}
              onChange={setComment}
            />
            {!!rows.length && (
              <Notice>
                Для совпадений выберите карточку явно. При привязке сохранятся данные клиента и
                абонементы. Для новых сотрудников карту выдайте при первом визите.
              </Notice>
            )}
            {rows.map((r) => (
              <div key={r.id} className="ws-stack">
                <strong>
                  {r.id}. {r.name}
                </strong>
                {r.issue ? (
                  <Notice tone="warning">{r.issue} · строка пропущена</Notice>
                ) : (
                  <Field label="Действие">
                    <Select
                      value={choices[r.id] ?? (r.candidates.length ? 'skip' : 'new')}
                      onChange={(e) => setChoices({ ...choices, [r.id]: e.target.value })}
                    >
                      <option value="skip">Пропустить</option>
                      {r.candidates.map((c) => (
                        <option
                          disabled={!!c.companyId || c.archived}
                          key={c.id}
                          value={String(c.id)}
                        >
                          {clientName(c)} · {clientCard(c) || 'без карты'}
                          {c.archived ? ' · архив' : c.companyId ? ' · уже привязан' : ''}
                        </option>
                      ))}
                      <option value="new">
                        {r.candidates.length
                          ? 'Это другой человек · создать отдельно'
                          : 'Создать клиента'}
                      </option>
                    </Select>
                  </Field>
                )}
              </div>
            ))}
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <Button variant="secondary" onClick={close}>
              Отмена
            </Button>
            <Button
              disabled={!count}
              onClick={() => {
                try {
                  const { updated, linked } = importEmployees(
                    source,
                    company,
                    members,
                    TODAY,
                    staff,
                    memberCards,
                    choices,
                  );
                  onImport(updated, linked, comment.trim());
                  setResult(
                    'Добавлено сотрудников — ' +
                      linked.length +
                      '. Пропущено строк — ' +
                      (rows.length - linked.length) +
                      '.',
                  );
                  close();
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            >
              Добавить · {count}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}
