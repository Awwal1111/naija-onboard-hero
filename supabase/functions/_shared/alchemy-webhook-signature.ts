export async function verifyAlchemySignature(
  rawBody: string,
  signature: string,
  signingKey: string,
): Promise<boolean> {
  if (!signature || !/^[0-9a-f]{64}$/i.test(signature) || !signingKey) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(signingKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signatureBytes = new Uint8Array(
    signature.match(/.{2}/g)!.map((byte) => Number.parseInt(byte, 16)),
  );
  return await crypto.subtle.verify("HMAC", key, signatureBytes, encoder.encode(rawBody));
}
