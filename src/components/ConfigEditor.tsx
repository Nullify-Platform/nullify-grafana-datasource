import {
  DataSourcePluginOptionsEditorProps,
  onUpdateDatasourceJsonDataOption,
  onUpdateDatasourceSecureJsonDataOption,
  updateDatasourcePluginResetOption,
} from '@grafana/data';
import { Field, FieldSet, Input, SecretInput, TextLink } from '@grafana/ui';
import React from 'react';
import { NullifyDataSourceOptions, NullifySecureJsonData } from '../types';

type Props = DataSourcePluginOptionsEditorProps<NullifyDataSourceOptions, NullifySecureJsonData>;

const FIELD_WIDTH = 60;

export function ConfigEditor(props: Props) {
  const { jsonData, secureJsonData, secureJsonFields } = props.options;

  return (
    <FieldSet label="Nullify API">
      <Field
        label="API host URL"
        description="The address of the Nullify API for your organization, not the address of the web app."
        required
        noMargin
      >
        <Input
          id="nullify-api-host-url"
          width={FIELD_WIDTH}
          placeholder="https://api.YOUR_NULLIFY_ID.nullify.ai"
          value={jsonData.apiHostUrl ?? ''}
          onChange={onUpdateDatasourceJsonDataOption(props, 'apiHostUrl')}
        />
      </Field>
      <br />
      <Field
        label="GitHub owner ID"
        description="The numeric ID of your GitHub organization, not its name. Find it at https://api.github.com/orgs/YOUR_ORGANIZATION"
        required
        noMargin
      >
        <Input
          id="nullify-github-owner-id"
          width={FIELD_WIDTH}
          placeholder="123456789"
          inputMode="numeric"
          value={jsonData.githubOwnerId ?? ''}
          onChange={onUpdateDatasourceJsonDataOption(props, 'githubOwnerId')}
        />
      </Field>
      <br />
      <Field
        label="API token"
        description={
          <>
            A read-only Nullify service account token with the finding:list, finding:read and config:read permissions.{' '}
            <TextLink href="https://docs.nullify.ai/api-reference/api-reference/authentication" external inline>
              How to create a token
            </TextLink>
          </>
        }
        required
        noMargin
      >
        <SecretInput
          id="nullify-api-token"
          width={FIELD_WIDTH}
          placeholder="Paste the token"
          isConfigured={Boolean(secureJsonFields.apiKey)}
          value={secureJsonData?.apiKey ?? ''}
          onChange={onUpdateDatasourceSecureJsonDataOption(props, 'apiKey')}
          onReset={() => updateDatasourcePluginResetOption(props, 'apiKey')}
        />
      </Field>
    </FieldSet>
  );
}
