import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../admin/Modal';
import { useAuth } from '../../app/providers/AuthProvider';
import { canExportDocument } from '../../constants/documents';

// نموذج التصدير (ومعه مولّد PDF) يُحمَّل عند الفتح فقط
const DocumentExportForm = lazy(() => import('./DocumentExportForm'));

/** زر تصدير سريع داخل الأقسام؛ لا يظهر لمن لا يملك دور هذه الوثيقة. */
export default function QuickExportButton({ type, initial, label, className = 'admin-quick-action' }) {
  const { t } = useTranslation();
  const role = useAuth().profile?.role;
  const [open, setOpen] = useState(false);
  if (!canExportDocument(type, role)) return null;
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>{label || t('documents.quick')}</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3>{t(`documents.types.${type}.title`)}</h3>
          <Suspense fallback={<p>{t('documents.generating')}</p>}>
            <DocumentExportForm type={type} initial={initial} />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
