// Deletes identity photos once their retention window has passed (approved +30 days, others +7 days).
// Run on a schedule with the secret header, e.g. daily. Keeps storage small and limits sensitive data.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0'

Deno.serve(async (req) => {
  const secret = Deno.env.get('PURGE_SECRET')
  if (!secret || req.headers.get('x-purge-secret') !== secret) {
    return new Response('Unauthorized', { status: 401 })
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: rows, error } = await supabase
    .from('identity_document_submissions')
    .select('id, front_path, back_path, holding_path, frame_paths')
    .lt('purge_after', new Date().toISOString())
    .is('files_deleted_at', null)
    .limit(100)
  if (error) return new Response(error.message, { status: 500 })

  let purged = 0
  for (const row of rows ?? []) {
    const paths = [row.front_path, row.back_path, row.holding_path, ...(row.frame_paths ?? [])].filter(Boolean) as string[]
    if (paths.length) {
      const { error: rmError } = await supabase.storage.from('identity-documents').remove(paths)
      if (rmError) continue // try again next run
    }
    await supabase
      .from('identity_document_submissions')
      .update({ files_deleted_at: new Date().toISOString(), front_path: null, back_path: null, holding_path: null, frame_paths: null })
      .eq('id', row.id)
    purged++
  }
  return new Response(JSON.stringify({ purged }), { headers: { 'Content-Type': 'application/json' } })
})
