import { verifyAlchemySignature } from "./alchemy-webhook-signature.ts";

Deno.test("accepts a valid Alchemy HMAC-SHA256 signature", async () => {
  const body = '{"id":"test-event","event":{"activity":[]}}';
  const secret = "test-signing-key-for-unit-tests";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))),
  ).map((byte) => byte.toString(16).padStart(2, "0")).join("");

  if (!(await verifyAlchemySignature(body, signature, secret))) {
    throw new Error("Expected valid signature to pass");
  }
});

Deno.test("rejects altered body, wrong secret, and malformed signature", async () => {
  const body = '{"id":"test-event"}';
  const secret = "test-signing-key-for-unit-tests";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))),
  ).map((byte) => byte.toString(16).padStart(2, "0")).join("");

  if (await verifyAlchemySignature(body + " ", signature, secret)) {
    throw new Error("Altered body must fail verification");
  }
  if (await verifyAlchemySignature(body, signature, "wrong-secret")) {
    throw new Error("Wrong signing key must fail verification");
  }
  if (await verifyAlchemySignature(body, "not-a-signature", secret)) {
    throw new Error("Malformed signature must fail verification");
  }
});
