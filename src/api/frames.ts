import { createDataFrame, DataFrame, FieldType } from '@grafana/data';
import { z } from 'zod';

export const FileOwnersSchema = z.array(z.looseObject({ name: z.string() })).nullish();

export type FileOwners = z.infer<typeof FileOwnersSchema>;

export type Column<Row> = [name: string, type: FieldType, value: (row: Row) => unknown];

export function formatOwners(owners: FileOwners): string {
  return owners?.map((owner) => owner.name).join(', ') ?? '';
}

export function toFrame<Row>(
  refId: string,
  columns: Array<Column<Row>>,
  rows: Row[],
  warnings: string[] = []
): DataFrame {
  return createDataFrame({
    refId,
    fields: columns.map(([name, type, value]) => ({ name, type, config: {}, values: rows.map(value) })),
    meta: { notices: warnings.map((text) => ({ severity: 'warning', text })) },
  });
}
