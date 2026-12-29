/** حقل رقمي يعتمد القيمة عند الخروج أو Enter، فلا تُقيَّد بالحدود أثناء الكتابة. */
export default function NumberField({ label, value, step, min, max, onCommit }) {
  const commit = (e) => {
    const n = e.target.value === '' ? NaN : Number(e.target.value);
    if (!Number.isFinite(n)) { e.target.value = value; return; }
    const next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    e.target.value = next;
    if (next !== value) onCommit(next);
  };
  return (
    <label>{label}
      <input key={value} type="number" step={step} min={min} max={max} defaultValue={value} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(e); }} />
    </label>
  );
}
