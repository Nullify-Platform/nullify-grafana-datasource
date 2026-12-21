import { getTemplateSrv } from '@grafana/runtime';
import { ComboboxOption, Field, MultiCombobox } from '@grafana/ui';
import React, { useEffect, useState } from 'react';

interface Props {
  id: string;
  label: string;
  description: string;
  placeholder: string;
  values: string[];
  loadOptions: () => Promise<Array<ComboboxOption<string>>>;
  onChange: (values: string[]) => void;
}

/** A multi-select that lists dashboard variables and API values, and also accepts typed values. */
export function LookupField({ id, label, description, placeholder, values, loadOptions, onChange }: Props) {
  const [loaded, setLoaded] = useState<Array<ComboboxOption<string>>>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let isCurrent = true;

    loadOptions().then(
      (options) => isCurrent && setLoaded(options),
      (reason: Error) => isCurrent && setError(reason.message)
    );

    return () => {
      isCurrent = false;
    };
  }, [loadOptions]);

  const variables = getTemplateSrv()
    .getVariables()
    .map(({ name }) => ({ label: `$${name}`, value: `$${name}` }));
  const options = [...variables, ...(loaded ?? [])];
  const selected = values.map((value) => options.find((option) => option.value === value) ?? { label: value, value });

  return (
    <Field
      label={label}
      description={description}
      error={error && `The list did not load, but you can type a value. ${error}`}
      invalid={Boolean(error)}
      noMargin
    >
      <MultiCombobox
        id={id}
        options={options}
        value={selected}
        loading={!loaded && !error}
        placeholder={placeholder}
        createCustomValue
        isClearable
        onChange={(selection) => onChange(selection.map(({ value }) => value))}
      />
    </Field>
  );
}
