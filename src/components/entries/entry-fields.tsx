"use client";

import { Field, SelectControl } from "@/components/shared/field";
import { Input } from "@/components/ui/input";
import type { Draft, EntryField } from "./entry-config";

export const TEXTAREA_CLASS =
  "min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function EntryFields({
  fields,
  draft,
  errors,
  onChange,
}: {
  fields: EntryField[];
  draft: Draft;
  errors: Record<string, string>;
  onChange: (name: string, value: string | string[]) => void;
}) {
  return fields.map((field) => {
    const { name, label, type, hint, options = [], isOptional } = field;
    const value = draft[name] ?? "";
    const title = isOptional ? `${label} (optional)` : label;
    if (type === "checks") {
      const selected = value as string[];
      return (
        <fieldset key={name} className="col-span-full">
          <legend className="mb-1.5 text-sm font-medium">{title}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {options.map((option) => (
              <label key={option.value} className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={selected.includes(option.value)}
                  onChange={(event) =>
                    onChange(
                      name,
                      event.target.checked
                        ? [...selected, option.value]
                        : selected.filter((item) => item !== option.value),
                    )
                  }
                />
                {option.label}
              </label>
            ))}
          </div>
          {errors[name] ? (
            <p role="alert" className="mt-1 text-xs text-critical-ink">
              {errors[name]}
            </p>
          ) : (
            hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
          )}
        </fieldset>
      );
    }
    return (
      <Field
        key={name}
        label={title}
        hint={hint}
        error={errors[name]}
        className={type === "textarea" ? "col-span-full" : undefined}
      >
        {(props) =>
          type === "select" ? (
            <SelectControl
              {...props}
              options={isOptional ? [{ value: "", label: "None" }, ...options] : options}
              value={value as string}
              onChange={(next) => onChange(name, next)}
              placeholder="Choose"
            />
          ) : type === "textarea" ? (
            <textarea
              {...props}
              className={TEXTAREA_CLASS}
              maxLength={500}
              value={value}
              onChange={(event) => onChange(name, event.target.value)}
            />
          ) : (
            <Input
              {...props}
              type={type}
              inputMode={type === "number" ? "numeric" : undefined}
              min={type === "number" ? 0 : undefined}
              autoComplete="off"
              value={value}
              onChange={(event) => onChange(name, event.target.value)}
            />
          )
        }
      </Field>
    );
  });
}
