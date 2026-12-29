import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Check } from 'lucide-react';

/** نص (بريد/هاتف) مع زر نسخ. لا يعرض الزر إذا كانت القيمة فارغة. */
export default function CopyText({ value }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  if (!value) return '—';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      window.notify?.success(t('admin.common.copied'));
      setTimeout(() => setDone(false), 1500);
    } catch {
      window.notify?.error(t('admin.common.copyFailed'));
    }
  };
  const label = `${t('admin.common.copy')}: ${value}`;
  return (
    <span className="admin-copy">
      <bdi dir="ltr">{value}</bdi>
      <button type="button" onClick={copy} title={label} aria-label={label}>
        {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </button>
    </span>
  );
}
