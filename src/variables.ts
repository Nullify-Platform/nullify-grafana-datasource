import { CustomVariableSupport, DataQueryRequest, DataQueryResponse } from '@grafana/data';
import { from, map, Observable } from 'rxjs';
import { VariableQueryEditor } from './components/VariableQueryEditor';
import type { NullifyDataSource } from './datasource';
import { NullifyVariableQuery } from './types';

export class NullifyVariableSupport extends CustomVariableSupport<NullifyDataSource, NullifyVariableQuery> {
  editor = VariableQueryEditor;

  constructor(private readonly datasource: Pick<NullifyDataSource, 'listVariableValues'>) {
    super();
  }

  query = ({ targets }: DataQueryRequest<NullifyVariableQuery>): Observable<DataQueryResponse> =>
    from(this.datasource.listVariableValues(targets[0].queryType)).pipe(map((data) => ({ data })));
}
