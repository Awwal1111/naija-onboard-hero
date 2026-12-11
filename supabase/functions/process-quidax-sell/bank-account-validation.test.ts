import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { validateQuidaxBankAccount } from "./bank-account-validation.ts";

Deno.test("accepts verified account names regardless of case and repeated spaces", () => {
  assertEquals(validateQuidaxBankAccount({ data: { metadata: { account_name: " AWWAL   DAYYABU " } } }, "Awwal Dayyabu"), "AWWAL   DAYYABU");
});
Deno.test("rejects a missing account name", () => {
  assertThrows(() => validateQuidaxBankAccount({ data: { metadata: {} } }, "Awwal Dayyabu"), Error, "could not verify");
});
Deno.test("rejects an account name that differs from the profile", () => {
  assertThrows(() => validateQuidaxBankAccount({ data: { metadata: { account_name: "Different Person" } } }, "Awwal Dayyabu"), Error, "does not match");
});
