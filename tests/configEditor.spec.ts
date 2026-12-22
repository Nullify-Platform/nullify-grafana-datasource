import { expect, test } from '@grafana/plugin-e2e';
import { NullifyDataSourceOptions, NullifySecureJsonData } from '../src/types';

test('"Save & test" succeeds against the sample API', async ({
  gotoDataSourceConfigPage,
  readProvisionedDataSource,
  page,
}) => {
  const datasource = await readProvisionedDataSource<NullifyDataSourceOptions, NullifySecureJsonData>({
    fileName: 'datasources.yml',
  });
  const configPage = await gotoDataSourceConfigPage(datasource.uid);

  await expect(page.getByLabel('API host URL')).toHaveValue(/^http/);
  await page.getByRole('button', { name: /save & test/i }).click();

  await expect(configPage).toHaveAlert('success', { hasText: 'Connected to Nullify' });
});

test('"Save & test" explains missing settings', async ({ createDataSourceConfigPage, page }) => {
  const configPage = await createDataSourceConfigPage({ type: 'nullify-grafana-datasource' });

  await page.getByRole('button', { name: /save & test/i }).click();

  await expect(configPage).toHaveAlert('error', { hasText: 'Enter the API host URL' });
});

test('"Save & test" explains a rejected token', async ({
  createDataSourceConfigPage,
  page,
  readProvisionedDataSource,
  gotoDataSourceConfigPage,
}) => {
  const provisioned = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await gotoDataSourceConfigPage(provisioned.uid);
  const apiHostUrl = await page.getByLabel('API host URL').inputValue();

  const configPage = await createDataSourceConfigPage({ type: 'nullify-grafana-datasource' });
  await page.getByLabel('API host URL').fill(apiHostUrl);
  await page.getByLabel('GitHub owner ID').fill('1000');
  await page.getByLabel('API token').fill('wrong-token');
  await page.getByRole('button', { name: /save & test/i }).click();

  await expect(configPage).toHaveAlert('error', { hasText: 'rejected the API token' });
});
