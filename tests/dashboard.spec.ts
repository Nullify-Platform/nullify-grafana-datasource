import { expect, test } from '@grafana/plugin-e2e';

const FILTERS = [
  { filter: 'no variables', variables: '', critical: /findings10$/, emptyPanels: 0 },
  { filter: 'one repository', variables: 'var-repository=1004', critical: /findings1$/, emptyPanels: 0 },
  {
    filter: 'two repositories',
    variables: 'var-repository=1001&var-repository=1004',
    critical: /findings5$/,
    emptyPanels: 0,
  },
  { filter: 'no owner', variables: 'var-owner=(no owner)', critical: /findings5$/, emptyPanels: 3 },
];

for (const { filter, variables, critical, emptyPanels } of FILTERS) {
  test(`the sample dashboard shows data with ${filter}`, async ({
    gotoDashboardPage,
    readProvisionedDashboard,
    page,
  }) => {
    const { uid } = await readProvisionedDashboard({ fileName: 'nullify-overview.json' });
    const dashboardPage = await gotoDashboardPage({ uid, queryParams: new URLSearchParams(variables) });

    await expect(dashboardPage.getPanelByTitle('Critical code findings').locator).toContainText(critical);
    await expect(page.getByText('No data')).toHaveCount(emptyPanels);
  });
}
