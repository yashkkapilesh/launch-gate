export function exportInvoices(account, flags, track) {
  if (!flags.isEnabled('billing_export')) return null;
  track('billing_export_downloaded', { accountId: account.id });
  return account.invoices.map((i) => [i.number, i.date, i.total].join(',')).join('\n');
}
