import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Visit } from '../types';
import { prettyDate } from '../data/workspace';
import { Button, Modal } from './ui';
import { Notice } from './WorkspaceUI';
import { Field } from './Field';

export function CancelVisitDialog({
  visit,
  onClose,
  onConfirm,
}: {
  visit: Visit;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  return (
    <Modal title="Отменить посещение?" subtitle={prettyDate(visit.enteredAt)} onClose={onClose}>
      <div className="modal-scroll-body ws-stack">
        <p>
          Посещение исчезнет из журнала. Списание вернётся на абонемент «{visit.plan}». Причина
          отмены останется в истории.
        </p>
        <Field label="Причина отмены" required>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <Notice tone="warning">{error}</Notice>}
      </div>
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose}>
          <ArrowLeft size={18} />
          Назад
        </Button>
        <Button
          variant="danger"
          disabled={!reason.trim()}
          onClick={() => {
            try {
              onConfirm(reason);
              onClose();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          Отменить посещение
        </Button>
      </div>
    </Modal>
  );
}
