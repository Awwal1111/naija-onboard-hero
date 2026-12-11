export function validateQuidaxBankAccount(bankResponse: unknown, expectedFullName: string): string {
  const response = bankResponse as { data?: { metadata?: { account_name?: unknown } } } | null;
  const accountName = response?.data?.metadata?.account_name;
  if (typeof accountName !== "string" || !accountName.trim()) {
    throw new Error("Quidax could not verify the bank account name. Check the details and try again.");
  }
  const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  if (!expectedFullName.trim() || normalize(accountName) !== normalize(expectedFullName)) {
    throw new Error("The bank account name does not match your NaijaLancers profile name.");
  }
  return accountName.trim();
}
