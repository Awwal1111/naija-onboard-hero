# Digital products: secure download rollout

## Included in this change

- Adds a private digital-product-files Storage bucket (50 MB per file).
- Adds seller-owned file metadata in digital_product_files; buyers cannot query this table.
- Restricts PostgREST reads of digital_products.file_url while preserving access to the other product columns.
- Backfills existing external URLs into private metadata so recorded buyers retain the existing download route during rollout.
- Blocks new purchases unless the product has a private Storage object.
- Adds the download-digital-product Edge Function. It validates the caller's JWT, checks the purchase on the server, and returns a 60-second signed URL for private files.
- Updates product creation and buyer download screens to use private uploads and the authorization function.

## Deployment order

1. Review and merge this PR.
2. Apply the migration to the active NaijaLancers Supabase project.
3. Deploy the download-digital-product Edge Function.
4. Confirm the function has standard SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY secrets. Never put the service-role key in frontend variables.
5. Test with separate seller and buyer accounts: seller uploads; buyer purchases; buyer downloads; another account receives HTTP 403.
6. Confirm Storage bucket visibility is Private.

## Legacy products

Existing external file URLs are copied into private metadata so buyers with an existing purchase can continue to download. Those external URLs are not revocable signed links; anyone who already has one may still share it. The purchase trigger prevents new sales of legacy-only products. Sellers must create a new listing and upload the original file through the private upload control before it can be sold again.

## Manual acceptance checks

- Anonymous and authenticated users cannot read digital_products.file_url through PostgREST.
- Seller A cannot list or delete Seller B's file metadata or Storage objects.
- Buyer without a purchase receives HTTP 403 from the download function.
- Buyer with a purchase receives a signed link that expires after 60 seconds for private files.
- A product without a private file cannot be purchased.
- Wallet settlement remains inside the existing purchase_digital_product transaction.
- Existing purchase rows are not deleted or re-priced by this migration.

## Not included yet

Seller edit/re-upload controls for existing listings, product moderation, refunds/disputes, and automated end-to-end tests remain follow-up work. Do not announce the marketplace as fully production-ready until those checks are completed.
