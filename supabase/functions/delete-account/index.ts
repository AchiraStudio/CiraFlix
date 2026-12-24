// Deletes the signed-in user's own account; their synced records go with it.
// The secret key never leaves this function.
//
// Deployed with verify_jwt off: the platform's own token check predates the newer
// signing keys, so the function checks the token itself.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'], {
  auth: { persistSession: false, autoRefreshToken: false },
})

const reply = (status: number, message?: string) =>
  new Response(message ? JSON.stringify({ message }) : null, { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply(405, 'Use POST')
  // Auth verifies the token and says whose it is. Nothing in the request chooses the account.
  const token = req.headers.get('Authorization')?.replace(/^Bearer /i, '') ?? ''
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data.user) return reply(401, 'Sign in again to delete your account.')
  const { error: failed } = await admin.auth.admin.deleteUser(data.user.id)
  if (failed) {
    console.error('delete-account failed', failed.message)
    return reply(500, 'The account could not be deleted. Try again.')
  }
  return reply(204)
})
