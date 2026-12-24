"use client";

/** Tick boxes with a "Select all" box, in place of hold-Ctrl lists. Submits like any form field. */
export function CheckList({ label, name, options, selected = [] }: { label: string; name: string; options: [string, string][]; selected?: string[] }) {
  return (
    <fieldset onChange={(e) => {
      const [all, ...boxes] = Array.from(e.currentTarget.querySelectorAll("input"));
      if ((e.target as Element) === all) boxes.forEach((b) => { b.checked = all.checked; });
      all.checked = boxes.every((b) => b.checked);
      all.indeterminate = !all.checked && boxes.some((b) => b.checked);
    }}>
      <legend>{label}</legend>
      <label><input type="checkbox" defaultChecked={options.length > 0 && options.every(([id]) => selected.includes(id))} /> <strong>Select all</strong></label>
      <div style={{ maxHeight: 180, overflow: "auto" }}>
        {options.map(([id, text]) => <label key={id} style={{ display: "block" }}><input type="checkbox" name={name} value={id} defaultChecked={selected.includes(id)} /> {text}</label>)}
      </div>
    </fieldset>
  );
}
