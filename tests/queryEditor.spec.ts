import { expect, test } from '@grafana/plugin-e2e';

const QUERIES = [
  { dataType: 'SAST findings', columns: ['severity', 'language'] },
  { dataType: 'SAST events', columns: ['time', 'numCritical'] },
  { dataType: 'SCA findings', columns: ['package', 'packageFilePath'] },
  { dataType: 'SCA events', columns: ['time', 'numCritical'] },
  { dataType: 'Secrets findings', columns: ['secretType', 'author'] },
  { dataType: 'Secrets events', columns: ['timestamp', 'commit'] },
];

for (const { dataType, columns } of QUERIES) {
  test(`${dataType} query returns data`, async ({ panelEditPage, readProvisionedDataSource, page }) => {
    const datasource = await readProvisionedDataSource({ fileName: 'datasources.yml' });
    await panelEditPage.datasource.set(datasource.name);
    await panelEditPage.setVisualization('Table');

    await panelEditPage.getQueryEditorRow('A').getByLabel('Data type').click();
    await page.getByRole('option', { name: dataType }).click();

    await expect(panelEditPage.panel.fieldNames).toContainText(columns);
    await expect(panelEditPage.panel.data.first()).toBeVisible();
  });
}
