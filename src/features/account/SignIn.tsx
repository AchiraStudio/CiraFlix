import { useEffect, useState, type FormEvent } from 'react'
import { useAccount } from '../../account/store'
import { Button } from '../../components/ui/Button'
import { account, hasNativeShell, type AccountStatus } from '../../platform'
import { MIN_PASSWORD, Problem, StoredDialog, useTask } from './shared'

const PROVIDERS = [
  ['google', 'Google'],
  ['github', 'GitHub'],
] as const

function Form() {
  const update = useAccount((s) => s.update)
  const [providers, setProviders] = useState({ google: false, github: false })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, problem, setProblem, run } = useTask()

  useEffect(() => {
    // Without an answer the outside sign-ins are simply not offered.
    account.providers().then(setProviders, (error: unknown) => console.warn('Could not ask for sign-in options', error))
  }, [])

  const enter = (request: () => Promise<AccountStatus>) =>
    void run(async () => {
      // Takes the status at once; the syncing that follows carries on by itself.
      void update(await request())
    })

  const signIn = (create: boolean) => {
    if (!email.trim() || !password) return setProblem('Enter your email and password.')
    if (create && password.length < MIN_PASSWORD) return setProblem(`Use a password of at least ${MIN_PASSWORD} characters.`)
    enter(() => account.signIn(email, password, create))
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    signIn(false)
  }

  const outside = PROVIDERS.filter(([id]) => providers[id])

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2">
      {outside.map(([id, name]) => (
        <Button key={id} variant="secondary" aria-disabled={busy} onClick={() => enter(() => account.signInWith(id))}>
          Continue with {name}
        </Button>
      ))}
      {outside.length > 0 && <p className="py-1 text-center text-sm text-ink-3">or with your email</p>}
      <input type="email" aria-label="Email" placeholder="Email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      <input
        type="password"
        aria-label="Password"
        placeholder="Password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" aria-disabled={busy}>
          {busy ? 'Working…' : 'Sign in'}
        </Button>
        <Button variant="secondary" aria-disabled={busy} onClick={() => signIn(true)}>
          Create account
        </Button>
      </div>
      <p className="text-sm text-ink-3">A password cannot be reset yet, so keep yours somewhere safe.</p>
      <Problem text={problem} />
    </form>
  )
}

/** The way into an account, for someone who has none yet or is signed out. */
export function SignInCard() {
  const [explaining, setExplaining] = useState(false)

  return (
    <section className="mt-6 grid gap-6 rounded-surface border border-line bg-raised p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Sync across devices</h2>
        <p className="mt-2 max-w-prose text-ink-2">
          An account is optional. With one, your library, history, ratings and playback preferences are the same wherever you sign in.
        </p>
        <Button variant="ghost" className="-ml-5 mt-2" onClick={() => setExplaining(true)}>
          What is stored
        </Button>
      </div>
      {hasNativeShell ? <Form /> : <p className="text-ink-3">Sign-in is available in the installed app.</p>}
      {explaining && <StoredDialog onClose={() => setExplaining(false)} />}
    </section>
  )
}
