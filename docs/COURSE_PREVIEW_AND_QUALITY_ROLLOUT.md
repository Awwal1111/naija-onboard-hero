# Course preview, content protection, and review rollout

## Included in this change

- Moves the complete legacy `courses.course_urls` lesson array into `course_lesson_content`.
- Leaves only the public preview lesson references in `courses.course_urls`.
- Backfills existing courses before replacing their public lesson array.
- Marks approximately 30% of lessons as preview content (rounded up to whole lessons).
- Keeps a single-lesson course locked rather than exposing 100% of its only lesson; its public course row contains a preview-unavailable marker.
- Adds RLS so public visitors can read only preview lessons for active, approved courses. Course owners, non-refunded enrollees, and administrators can read the full lesson set.
- Restricts legacy course sections, quizzes, exam records, and practical tasks from public reads; non-refunded enrollees, course owners, and admins retain access.
- Updates course creation to write lesson rows separately and store only preview material on the public course record.
- Updates the course detail page to show the preview to visitors and all lessons to eligible enrollees.
- Adds a buyer review form. The insert policy requires a matching non-refunded enrollment and the existing unique constraint prevents duplicate reviews.
- Reconciles displayed course rating totals with the actual `course_reviews` rows.
- Extends the existing admin moderation queue to inspect the full lesson list and links before approving or rejecting a course.

## Important content-hosting limitation

RLS protects lesson URLs from being retrieved through the NaijaLancers database API by non-enrolled users. It cannot make a third-party URL private after someone who is allowed to view it receives that URL. In particular, public YouTube or other openly accessible links remain shareable outside NaijaLancers.

For stronger post-purchase protection, paid video files should eventually use private storage or a video host that supports signed playback URLs and access revocation. This change does not migrate course videos to a new provider and does not add a paid service.

## Preview calculation

- For courses with 2 or more lessons, the preview is the first `ceil(lesson_count * 0.30)` lessons.
- Whole-lesson rounding means the preview may be slightly above 30% for small courses.
- For a one-lesson course, no lesson URL is exposed as a preview. The public course outline and description remain visible.

## Deployment order

1. Confirm this migration is ordered after the latest production migration (`20261228030308_create_external_job_listings`); the corrected filename is `20261228040000_secure_course_preview_and_reviews.sql`.
2. Review the SQL migration and verify that every existing permissive policy on the affected classroom tables is accounted for; adding a restrictive-looking policy does not neutralize other permissive policies.
3. Apply the migration to a disposable/staging Supabase project first. No disposable staging project has been identified yet; do not use the inactive project or production as a substitute.
4. Test with an anonymous visitor, a signed-in non-buyer, the course owner, an enrolled student, a refunded student, and an administrator.
5. Verify old lesson rows are backfilled and that only preview lessons remain in `courses.course_urls`.
6. Verify the existing enrollment and escrow RPC still work with the preview-only course row. The current enrollment RPC only checks that the public course array is non-empty; single-lesson courses use a non-URL preview marker to preserve that precondition.
7. Verify admin moderation can open and inspect paid lesson links.
8. Run the repository build, type checks, and manual acceptance tests before merge. Do not mark this PR ready until those checks pass.
9. Deploy only after approval and a coordinated frontend/database rollout. This PR does not change the live Supabase project.

## Manual acceptance checks

- Anonymous users can read only preview lesson rows for active, approved courses.
- Anonymous users cannot read paid lesson rows through the `course_lesson_content` API.
- A signed-in non-buyer receives the same preview-only access.
- A course owner and admin can inspect all lesson rows.
- A non-refunded enrollee can read all lesson rows.
- A refunded enrollee receives preview-only access.
- A one-lesson course does not expose its only lesson URL before enrollment.
- Course creation calls the server-side lesson RPC; the full list is stored in `course_lesson_content` and only the calculated preview subset is written to `courses.course_urls`.
- Direct client INSERT/UPDATE/DELETE attempts on `course_lesson_content` are denied.
- Direct attempts to replace `courses.course_urls` with the full paid lesson list are rejected by the database guard.
- Review insertion is rejected for non-enrollees and refunded enrolments.
- A second review from the same student for the same course is rejected.
- Course average and review count match the rows in `course_reviews`.
- Public reads of the legacy classroom section, quiz, exam, and practical-task tables are denied.

## Follow-up work not included

- Report-course and report-review workflows with an admin complaint queue.
- Automated plagiarism, broken-link, and content-quality checks.
- Protected video streaming / signed playback for third-party hosted videos.
- Seller edit and re-upload workflow for existing course lessons.
- Assessment answer-key isolation and server-side quiz grading.
- Automated end-to-end tests for all access roles.

Do not describe a course as independently quality-certified just because its moderation status is approved. The admin workflow supports a human content review; reviewers still need to inspect the material and record a meaningful moderation note.
