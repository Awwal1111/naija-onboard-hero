import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ngnToNc } from "./cashout-accounting.ts";

Deno.test("NC reservation follows the 1:1 NGN reference value", () => {
  assertEquals(ngnToNc(3200), 3200);
  assertEquals(ngnToNc(10000), 10000);
});

Deno.test("NC reservation rounds to two decimal places", () => {
  assertEquals(ngnToNc(3200.125), 3200.13);
  assertEquals(ngnToNc(999.994), 999.99);
});

Deno.test("NC reservation rejects invalid payouts", () => {
  assertThrows(() => ngnToNc(0));
  assertThrows(() => ngnToNc(-1));
  assertThrows(() => ngnToNc(Number.NaN));
  assertThrows(() => ngnToNc(Number.POSITIVE_INFINITY));
});
