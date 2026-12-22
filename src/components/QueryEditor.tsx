import { QueryEditorProps } from '@grafana/data';
import { Combobox, ComboboxOption, Field, Input, MultiCombobox, Stack, Switch } from '@grafana/ui';
import React, { useCallback } from 'react';
import { EVENT_TYPES, resolveEventTypes } from '../api/events';
import { NO_OWNER } from '../api/filters';
import { NullifyDataSource } from '../datasource';
import {
  EventsEndpoint,
  NullifyDataSourceOptions,
  NullifyEndpoint,
  NullifyQuery,
  NullifyQueryParameters,
} from '../types';
import { LookupField } from './LookupField';

type Props = QueryEditorProps<NullifyDataSource, NullifyQuery, NullifyDataSourceOptions>;

type TextParameter = 'package' | 'branch' | 'secretType';

const ENDPOINT_OPTIONS: Array<ComboboxOption<NullifyEndpoint>> = [
  { value: 'sast/summary', label: 'SAST findings', description: 'Open code findings' },
  { value: 'sast/events', label: 'SAST events', description: 'Code finding activity over time' },
  { value: 'sca/summary', label: 'SCA findings', description: 'Open dependency vulnerabilities, one row for each CVE' },
  { value: 'sca/events', label: 'SCA events', description: 'Dependency finding activity over time' },
  { value: 'secrets/summary', label: 'Secrets findings', description: 'Open exposed credentials' },
  { value: 'secrets/events', label: 'Secrets events', description: 'Credential finding activity over time' },
];

const SEVERITY_OPTIONS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((value) => ({ label: value, value }));

const TEXT_FIELDS: Record<TextParameter, { label: string; description: string; placeholder: string }> = {
  package: {
    label: 'Package',
    description: 'Only this package. A variable can select several.',
    placeholder: 'lodash',
  },
  branch: { label: 'Branch', description: 'Only this branch. A variable can select several.', placeholder: 'main' },
  secretType: {
    label: 'Secret type',
    description: 'Only this type of secret. A variable can select several.',
    placeholder: 'generic-api-key',
  },
};

const TEXT_PARAMETERS: Record<NullifyEndpoint, TextParameter[]> = {
  'sast/summary': [],
  'sast/events': ['branch'],
  'sca/summary': ['package'],
  'sca/events': ['branch'],
  'secrets/summary': ['branch', 'secretType'],
  'secrets/events': ['branch'],
};

function isEventsEndpoint(endpoint: NullifyEndpoint): endpoint is EventsEndpoint {
  return endpoint in EVENT_TYPES;
}

export function QueryEditor({ datasource, query, onChange, onRunQuery }: Props) {
  const { endpoint, queryParameters = {}, refId } = query;

  const loadRepositories = useCallback(
    async () =>
      (await datasource.getRepositories()).map(({ repository, repositoryId }) => ({
        label: repository,
        value: repositoryId,
        description: repositoryId,
      })),
    [datasource]
  );
  const loadOwners = useCallback(() => datasource.getOwners(), [datasource]);

  const setParameters = (changes: NullifyQueryParameters) =>
    onChange({ ...query, queryParameters: { ...queryParameters, ...changes } });

  const setParametersAndRun = (changes: NullifyQueryParameters) => {
    setParameters(changes);
    onRunQuery();
  };

  return (
    <Stack direction="column" gap={2}>
      <Field label="Data type" description="The Nullify data to query" noMargin>
        <Combobox
          id={`${refId}-data-type`}
          options={ENDPOINT_OPTIONS}
          value={endpoint ?? null}
          placeholder="Select a data type"
          onChange={({ value }) => {
            onChange({ ...query, endpoint: value, queryParameters: {} });
            onRunQuery();
          }}
        />
      </Field>

      {endpoint && (
        <>
          <LookupField
            id={`${refId}-repositories`}
            label="Repositories"
            description="Only these repositories. Select repositories, or type a GitHub repository ID."
            placeholder="All repositories"
            values={(queryParameters.githubRepositoryIdsOrQueries ?? []).map(String)}
            loadOptions={loadRepositories}
            onChange={(githubRepositoryIdsOrQueries) => setParametersAndRun({ githubRepositoryIdsOrQueries })}
          />

          <LookupField
            id={`${refId}-owners`}
            label="Owners"
            description="Only code that these owners maintain. Select owners, or type a username or organization/team."
            placeholder="All owners"
            values={(queryParameters.ownerNamesOrQueries ?? []).map((name) => name || NO_OWNER)}
            loadOptions={loadOwners}
            onChange={(ownerNamesOrQueries) => setParametersAndRun({ ownerNamesOrQueries })}
          />

          {endpoint === 'sast/summary' && (
            <Field
              label="Severity"
              description="Only findings with this severity. A variable can select several."
              noMargin
            >
              <Combobox
                id={`${refId}-severity`}
                options={SEVERITY_OPTIONS}
                value={queryParameters.severity || null}
                placeholder="All severities"
                isClearable
                createCustomValue
                onChange={(option) => setParametersAndRun({ severity: option?.value })}
              />
            </Field>
          )}

          {TEXT_PARAMETERS[endpoint].map((parameter) => (
            <Field
              key={parameter}
              label={TEXT_FIELDS[parameter].label}
              description={TEXT_FIELDS[parameter].description}
              noMargin
            >
              <Input
                id={`${refId}-${parameter}`}
                placeholder={TEXT_FIELDS[parameter].placeholder}
                value={queryParameters[parameter] ?? ''}
                onChange={(event) => setParameters({ [parameter]: event.currentTarget.value })}
                onBlur={onRunQuery}
              />
            </Field>
          ))}

          {endpoint === 'secrets/summary' && (
            <Field label="Include allowlisted secrets" description="Also show secrets that your team accepted" noMargin>
              <Switch
                id={`${refId}-allowlisted`}
                value={queryParameters.isAllowlisted ?? true}
                onChange={(event) => setParametersAndRun({ isAllowlisted: event.currentTarget.checked })}
              />
            </Field>
          )}

          {isEventsEndpoint(endpoint) && (
            <Field label="Event types" description="Only these events" noMargin>
              <MultiCombobox
                id={`${refId}-event-types`}
                options={Object.entries(EVENT_TYPES[endpoint]).map(([value, label]) => ({ label, value }))}
                value={resolveEventTypes(endpoint, queryParameters.eventTypes)}
                placeholder="All events"
                isClearable
                onChange={(selection) => setParametersAndRun({ eventTypes: selection.map(({ value }) => value) })}
              />
            </Field>
          )}
        </>
      )}
    </Stack>
  );
}
