"use client";

/** Selects or clears every option of the multi-select placed just before this button. */
export function SelectAll() {
  return <button type="button" className="button button--outline-academic" onClick={(event) => {
    const list = event.currentTarget.previousElementSibling as HTMLSelectElement;
    const options = Array.from(list.options);
    const on = options.some((option) => !option.selected);
    for (const option of options) option.selected = on;
  }}>Select all / clear</button>;
}

/** Master checkbox: checked, unchecked or indeterminate, with a live count. */
export function SelectAllCheckbox({ label, selected, total, disabled, onChange }: { label: string; selected: number; total: number; disabled?: boolean; onChange: (checked: boolean) => void }) {
  const all = total > 0 && selected === total;
  return <div className="select-all">
    <label><input type="checkbox" checked={all} disabled={disabled || total === 0} ref={(input) => { if (input) input.indeterminate = selected > 0 && !all; }} onChange={() => onChange(!all)} /> {label}</label>
    <small aria-live="polite">{selected} of {total} selected</small>
    {selected > 0 && <button type="button" disabled={disabled} onClick={() => onChange(false)}>Clear</button>}
  </div>;
}
