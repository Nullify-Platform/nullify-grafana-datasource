import { DataSourcePlugin } from '@grafana/data';
import { ConfigEditor } from './components/ConfigEditor';
import { QueryEditor } from './components/QueryEditor';
import { NullifyDataSource } from './datasource';
import { NullifyDataSourceOptions, NullifyQuery, NullifySecureJsonData } from './types';

export const plugin = new DataSourcePlugin<
  NullifyDataSource,
  NullifyQuery,
  NullifyDataSourceOptions,
  NullifySecureJsonData
>(NullifyDataSource)
  .setConfigEditor(ConfigEditor)
  .setQueryEditor(QueryEditor);
