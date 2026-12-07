import {
  OTP_MAX_ATTEMPTS,
  generateOtp,
  hashOtp,
  isValidOtpFormat,
  isValidPhone,
  timingSafeEqual,
} from "./otp.ts";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test("generateOtp always returns six digits", () => {
  for (let i = 0; i < 2000; i++) {
    const code = generateOtp();
    assert(/^[1-9][0-9]{5}$/.test(code), `bad code ${code}`);
  }
});

Deno.test("generateOtp is not constant", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) seen.add(generateOtp());
  assert(seen.size > 150, "codes repeat too often");
});

Deno.test("hashOtp is bound to user, phone and code", async () => {
  const base = await hashOtp("user-1", "+2348031234567", "123456");
  assert(base === (await hashOtp("user-1", "+2348031234567", "123456")), "not deterministic");
  assert(base !== (await hashOtp("user-2", "+2348031234567", "123456")), "not bound to user");
  assert(base !== (await hashOtp("user-1", "+2348031234568", "123456")), "not bound to phone");
  assert(base !== (await hashOtp("user-1", "+2348031234567", "123457")), "not bound to code");
  assert(/^[0-9a-f]{64}$/.test(base), "not a sha-256 hex digest");
});

Deno.test("timingSafeEqual compares like ===", () => {
  assert(timingSafeEqual("abc", "abc"), "equal strings");
  assert(!timingSafeEqual("abc", "abd"), "different strings");
  assert(!timingSafeEqual("abc", "abcd"), "different lengths");
  assert(!timingSafeEqual("", "a"), "empty vs non-empty");
  assert(timingSafeEqual("", ""), "both empty");
});

Deno.test("input validation", () => {
  assert(isValidPhone("+2348031234567"), "valid ng number");
  assert(!isValidPhone("08031234567 "), "trailing space");
  assert(!isValidPhone("+23480; drop"), "junk");
  assert(!isValidPhone(12345678), "number type");
  assert(isValidOtpFormat("123456"), "valid otp");
  assert(!isValidOtpFormat("12345"), "short otp");
  assert(!isValidOtpFormat("12345a"), "non-digit otp");
  assert(OTP_MAX_ATTEMPTS === 5, "attempt limit changed");
});
