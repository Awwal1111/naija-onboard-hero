import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { normalizeNigerianBanks } from "./bank-list.ts";

Deno.test("normalizes Quidax bank arrays", () => {
  assertEquals(
    normalizeNigerianBanks({ data: [{ code: " 058 ", name: " GTBank " }, { code: "", name: "Invalid" }] }),
    [{ code: "058", name: "GTBank" }],
  );
});

Deno.test("accepts nested bank list response", () => {
  assertEquals(
    normalizeNigerianBanks({ data: { banks: [{ code: "044", name: "Access Bank" }] } }),
    [{ code: "044", name: "Access Bank" }],
  );
});

Deno.test("returns an empty list for malformed provider responses", () => {
  assertEquals(normalizeNigerianBanks({ data: null }), []);
  assertEquals(normalizeNigerianBanks({ data: [{ code: 58, name: "Invalid" }] }), []);
});
