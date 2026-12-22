import { getBackendSrv } from '@grafana/runtime';
import { lastValueFrom } from 'rxjs';
import { z } from 'zod';
import { NullifyDataSourceOptions } from '../types';
import { describeRequestError } from './errors';
import { describeInvalidSettings } from './settings';

export type RequestParams = Record<string, string | number | boolean | string[] | undefined>;

export type Scope = 'finding:list' | 'finding:read' | 'config:read';

export interface PageRequest<Item> {
  path: string;
  scope: Scope;
  itemsKey: string;
  itemSchema: z.ZodType<Item>;
  params: RequestParams;
  pageSize: number;
}

export interface PagedResult<Item> {
  items: Item[];
  isTruncated: boolean;
}

const MAX_PAGES = 50;

export class NullifyClient {
  constructor(
    private readonly baseUrl: string,
    private readonly settings: NullifyDataSourceOptions
  ) {}

  async get<Response>(path: string, scope: Scope, schema: z.ZodType<Response>, params: RequestParams = {}) {
    const invalidSettings = describeInvalidSettings(this.settings);
    if (invalidSettings) {
      throw new Error(invalidSettings);
    }

    const response = await lastValueFrom(
      getBackendSrv().fetch<unknown>({
        url: `${this.baseUrl}/${path}`,
        params: { githubOwnerId: String(this.settings.githubOwnerId), ...params },
        showErrorAlert: false,
      })
    ).catch((error: unknown) => {
      throw new Error(describeRequestError(error, path, scope), { cause: error });
    });

    const parsed = schema.safeParse(response.data);
    if (!parsed.success) {
      throw new Error(
        `The response from ${path} is not in the expected format. Check that the API host URL points to the Nullify API, and that this plugin is up to date. ${z.prettifyError(parsed.error)}`
      );
    }

    return parsed.data;
  }

  /**
   * Follows nextToken until the last page, or until isDone accepts a page.
   * A page can be empty and still have a nextToken, because the API filters by owner after it reads a page.
   */
  async getAllPages<Item>(
    request: PageRequest<Item>,
    isDone: (page: Item[]) => boolean = () => false
  ): Promise<PagedResult<Item>> {
    const pageSchema = z
      .looseObject({ [request.itemsKey]: z.array(request.itemSchema).nullable(), nextToken: z.string().nullish() })
      .transform((page) => ({
        items: (page[request.itemsKey] ?? []) as Item[],
        nextToken: page.nextToken as string | null | undefined,
      }));

    const items: Item[] = [];
    let nextToken: string | undefined;

    for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber++) {
      const page = await this.get(request.path, request.scope, pageSchema, {
        ...request.params,
        limit: request.pageSize,
        nextToken,
      });
      items.push(...page.items);

      if (!page.nextToken || isDone(page.items)) {
        return { items, isTruncated: false };
      }

      nextToken = page.nextToken;
    }

    return { items, isTruncated: true };
  }
}
