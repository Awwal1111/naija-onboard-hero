import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Returns the id of the signed-in user making this request, or null.
 *
 * `verify_jwt = true` is not enough on its own: the public anon key is also a
 * valid JWT, so the gateway lets it through. Asking Supabase Auth to resolve the
 * token to a real user is what proves the caller is someone. Functions that act
 * on a user's data must use this id and ignore any user id sent in the body.
 */
export async function getAuthenticatedUserId(
  admin: SupabaseClient,
  req: Request,
): Promise<string | null> {
  const header = req.headers.get("Authorization") ?? req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  const { data, error } = await admin.auth.getUser(match[1]);
  if (error || !data?.user?.id) return null;
  return data.user.id;
}
