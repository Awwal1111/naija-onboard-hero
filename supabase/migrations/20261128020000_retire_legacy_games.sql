-- Retire Guess Number, Nigerian Trivia, and Naija Predictor without deleting history.
-- This migration intentionally preserves existing rows for audit/reconciliation.

-- Guess Number used the shared game_sessions table. Keep other game/session types,
-- but reject any new or modified row that uses the retired guess_number type.
-- NOT VALID preserves historical rows while enforcing the rule for future writes.
ALTER TABLE public.game_sessions
  ADD CONSTRAINT game_sessions_reject_guess_number
  CHECK (game_type <> 'guess_number') NOT VALID;

-- Retire public/browser access to Naija Predictor data and bets.
-- Existing questions and bets remain in place for historical records.
DROP POLICY IF EXISTS "Anyone can view active predictor questions"
  ON public.predictor_questions;
DROP POLICY IF EXISTS "Admins can manage predictor questions"
  ON public.predictor_questions;
DROP POLICY IF EXISTS "Users can view their own bets"
  ON public.predictor_bets;
DROP POLICY IF EXISTS "Users can create their own bets"
  ON public.predictor_bets;

REVOKE ALL PRIVILEGES ON TABLE public.predictor_questions FROM anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.predictor_bets FROM anon, authenticated;

-- Nigerian Trivia questions are no longer exposed to browser roles.
-- Keep the records, but remove both public and admin-browser access.
DROP POLICY IF EXISTS "Anyone can view active trivia questions"
  ON public.trivia_questions;
DROP POLICY IF EXISTS "Admins can manage trivia questions"
  ON public.trivia_questions;

REVOKE ALL PRIVILEGES ON TABLE public.trivia_questions FROM anon, authenticated;
