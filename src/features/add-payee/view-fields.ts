/** Draw the schema's fields and read them back. */
import { h } from "../../ui/dom";
import { fieldProblem } from "./form";
import type { FieldDto, FieldValue } from "./types";

export interface Drawn {
  field: FieldDto;
  input: HTMLInputElement | HTMLSelectElement;
  error: HTMLElement;
}

export function drawField(
  field: FieldDto,
  initial: string,
  onChange: () => void,
): { node: HTMLElement; drawn: Drawn } {
  const common = { name: field.path, "aria-label": field.label, required: field.required };
  const input: HTMLInputElement | HTMLSelectElement =
    field.kind === "select"
      ? h(
          "select",
          common,
          h("option", { value: "" }, "Select…"),
          ...field.options.map((o) =>
            h("option", { value: o.value, selected: o.value === initial }, o.label),
          ),
        )
      : h("input", {
          ...common,
          type: "text",
          autocomplete: "off",
          value: initial,
          placeholder: field.example,
        });
  const error = h("span", { class: "payee-error", role: "alert" });
  const drawn: Drawn = { field, input, error };
  const check = (): void => {
    error.textContent = fieldProblem(field, input.value);
  };
  input.addEventListener("blur", check);
  input.addEventListener("input", () => {
    if (error.textContent) check();
    onChange();
  });
  const label = h("label", {}, field.required ? `${field.label} (required)` : field.label, input, error);
  return { node: label, drawn };
}

/** Values to send, fixed fields included. */
export function valuesOf(list: Drawn[]): FieldValue[] {
  return list.map(({ field, input }) => ({ path: field.path, value: field.fixed || input.value.trim() }));
}

/** Show every problem at once; true when there are none. */
export function showProblems(list: Drawn[]): boolean {
  let clean = true;
  for (const { field, input, error } of list) {
    error.textContent = field.fixed ? "" : fieldProblem(field, input.value);
    if (error.textContent) clean = false;
  }
  return clean;
}
