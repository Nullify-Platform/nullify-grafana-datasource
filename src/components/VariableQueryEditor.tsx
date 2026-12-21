import { QueryEditorProps } from '@grafana/data';
import { Combobox, Field } from '@grafana/ui';
import React from 'react';
import type { NullifyDataSource } from '../datasource';
import { NullifyDataSourceOptions, NullifyQuery, NullifyVariableQuery, NullifyVariableQueryType } from '../types';

type Props = QueryEditorProps<NullifyDataSource, NullifyQuery, NullifyDataSourceOptions, NullifyVariableQuery>;

const OPTIONS = Object.values(NullifyVariableQueryType).map((value) => ({ label: value, value }));

export function VariableQueryEditor({ query, onChange }: Props) {
  return (
    <Field label="Query type" description="The values that this variable lists" noMargin>
      <Combobox
        id="nullify-variable-query-type"
        options={OPTIONS}
        value={query.queryType || null}
        placeholder="Select a query type"
        onChange={({ value }) => onChange({ ...query, queryType: value })}
      />
    </Field>
  );
}
