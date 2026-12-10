# Legacy SQL archive

Files in this folder are historical reference only. They are not Supabase migrations and must never be executed by `supabase db push` or copied into production.

`add_partners_unversioned_legacy.sql` is an obsolete, unversioned partner-schema draft. Production uses the newer institutional partner schema and its hardened PIN verification flow. The archived draft contains an old password-hashing approach and a plaintext display-PIN column definition, so it must not be used for new deployments.
