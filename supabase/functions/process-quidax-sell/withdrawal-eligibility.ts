import { getWithdrawalAccountAgeError } from "./account-age.ts";

type EligibilityClient = {
  from: (table: string) => any;
  rpc: (name: string, args: Record<string, unknown>) => any;
};

export async function assertWithdrawalEligible(
  admin: EligibilityClient,
  userId: string,
  authCreatedAt: string | undefined,
): Promise<void> {
  const { data: restricted, error: restrictionError } = await admin.rpc("is_account_restricted", { p_user_id: userId });
  if (restrictionError) throw new Error("Unable to verify account restrictions. Please try again.");
  if (restricted === true) throw new Error("Withdrawals are unavailable while your account is restricted. Contact support.");

  const ageError = getWithdrawalAccountAgeError(authCreatedAt);
  if (ageError) throw new Error(ageError);

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("full_name, identity_verified, risk_score")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError || !profile) throw new Error("Unable to verify your withdrawal eligibility. Please contact support.");
  if (!profile.full_name?.trim()) throw new Error("Add your full name to your profile before withdrawing.");

  const { count: skillCount, error: skillsError } = await admin
    .from("skills")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (skillsError) throw new Error("Unable to verify your profile skills. Please try again.");
  if (!skillCount) throw new Error("Add at least one skill to your profile before withdrawing.");

  const { data: bans, error: banError } = await admin
    .from("user_violations")
    .select("is_banned, ban_expires_at")
    .eq("user_id", userId)
    .eq("is_banned", true);
  if (banError) throw new Error("Unable to verify account restrictions. Please try again.");
  const activelyBanned = (bans ?? []).some((ban: { ban_expires_at: string | null }) =>
    !ban.ban_expires_at || Date.parse(ban.ban_expires_at) > Date.now()
  );
  if (activelyBanned) {
    throw new Error("Withdrawals are unavailable while your account is restricted. Contact support.");
  }

  const { data: faceCheck, error: faceError } = await admin
    .from("withdrawal_face_verifications")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "verified")
    .eq("liveness_passed", true)
    .eq("face_match_passed", true)
    .not("verified_at", "is", null)
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (faceError) throw new Error("Unable to verify face verification status. Please try again.");
  if (!faceCheck) throw new Error("Complete trusted face liveness verification before your first withdrawal.");

  const risk = Number(profile.risk_score ?? 0);
  const band = risk >= 70 ? "critical" : risk >= 50 ? "high" : risk >= 30 ? "elevated" : "normal";
  if (risk >= 30) {
    const { error: eventError } = await admin.from("withdrawal_security_events").insert({
      user_id: userId,
      event_type: "withdrawal_risk_review",
      risk_score: risk,
      risk_band: band,
      details: { source: "withdrawal_eligibility_gate" },
    });
    if (eventError) console.error("[WITHDRAWAL SECURITY] Risk event logging failed:", eventError.message);
  }
  if (risk >= 70) throw new Error("This withdrawal requires security review. Please contact support.");
  if (risk >= 50) throw new Error("This withdrawal is on hold for a security review.");
  if (risk >= 30) {
    const { data: governmentIdCheck, error: identityError } = await admin
      .from("identity_verifications")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "verified")
      .in("verification_type", ["nin", "bvn"])
      .limit(1)
      .maybeSingle();
    if (identityError) throw new Error("Unable to verify additional identity requirements. Please try again.");
    if (!governmentIdCheck) throw new Error("Additional NIN or BVN verification is required for this withdrawal.");
  }
}
