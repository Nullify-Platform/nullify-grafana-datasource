import { expect, test } from '@grafana/plugin-e2e';

test('the sample dashboard shows data and filters by repository', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'nullify-overview.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const criticalFindings = dashboardPage.getPanelByTitle('Critical code findings');

  await expect(criticalFindings.locator).toContainText(/findings10$/);

  await dashboardPage.goto({ queryParams: new URLSearchParams({ 'var-repository': '1004' }) });

  await expect(criticalFindings.locator).toContainText(/findings1$/);
  await expect(page.getByText('No data')).toHaveCount(0);
});
