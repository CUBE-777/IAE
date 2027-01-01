import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import AdminLayout from '../../layouts/AdminLayout';
import AdminPageHeader from '../../components/admin/AdminPageHeader';
import DocumentExportForm from '../../components/documents/DocumentExportForm';
import { useAuth } from '../../app/providers/AuthProvider';
import { DOCUMENT_TYPES, canExportDocument } from '../../constants/documents';

export default function Documents() {
  const { t } = useTranslation();
  const role = useAuth().profile?.role;
  const available = DOCUMENT_TYPES.filter((d) => canExportDocument(d.key, role));
  const [type, setType] = useState(available[0]?.key);

  useEffect(() => { document.title = t('documents.title'); }, [t]);

  return (
    <AdminLayout>
      <AdminPageHeader title={t('documents.title')} subtitle={t('documents.subtitle')} />
      {!available.length && <div className="admin-state-box">{t('documents.errors.forbidden')}</div>}
      <div className="doc-types">
        {available.map((d) => (
          <button key={d.key} type="button" className="doc-type" aria-pressed={type === d.key} onClick={() => setType(d.key)}>
            <strong>{t(`documents.types.${d.key}.title`)}</strong>
            <span>{t(`documents.types.${d.key}.desc`)}</span>
          </button>
        ))}
      </div>
      {type && (
        <div className="admin-panel">
          <h2>{t(`documents.types.${type}.title`)}</h2>
          <DocumentExportForm key={type} type={type} />
        </div>
      )}
    </AdminLayout>
  );
}
