import { z } from 'zod';
import { NullifyClient } from './client';
import { NO_OWNER } from './filters';

const PAGE_SIZE = 500;

const RepositorySchema = z.object({
  repository: z.string(),
  repositoryId: z.string(),
  owner: z.string(),
});
export type Repository = z.infer<typeof RepositorySchema>;

const NamedSchema = z.object({ slug: z.string() });

const OrganizationResponseSchema = z.object({
  organization: z.object({
    slug: z.string(),
    teams: z.array(NamedSchema).nullish(),
    members: z.array(NamedSchema).nullish(),
  }),
});

export interface OwnerOption {
  label: string;
  value: string;
}

export async function listRepositories(client: NullifyClient): Promise<Repository[]> {
  const { items } = await client.getAllPages({
    path: 'admin/repositories',
    scope: 'config:read',
    itemsKey: 'repositories',
    itemSchema: RepositorySchema,
    params: {},
    pageSize: PAGE_SIZE,
  });

  return items;
}

export async function listOwners(client: NullifyClient): Promise<OwnerOption[]> {
  const { organization } = await client.get('admin/organization', 'config:read', OrganizationResponseSchema);

  return [
    { label: 'No owner', value: NO_OWNER },
    { label: 'All owners', value: '*' },
    ...(organization.teams ?? []).map(({ slug }) => ({
      label: `${organization.slug}/${slug} (Team)`,
      value: `${organization.slug}/${slug}`,
    })),
    ...(organization.members ?? []).map(({ slug }) => ({ label: `${slug} (User)`, value: slug })),
  ];
}
