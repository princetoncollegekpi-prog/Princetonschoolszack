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
