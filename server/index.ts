import { z } from 'zod'
type Env = Record<string, string>
type Data = Record<string, unknown>
type DB = (op: string, p?: Data) => Promise<Data>
type Mock = (mail: Mail) => void
const email = z.email().max(254)
const addr = z.string().trim().toLowerCase().pipe(email)
const token = z.string().regex(/^[a-f0-9]{64}$/)
const campaign = z
  .string()
  .trim()
  .max(80)
  .regex(/^[\p{L}\p{N}_. -]+$/u)
  .optional()
const signup = z
  .object({
    email: addr,
    website_url: z.string().optional(),
    challenge: z.string().max(2048),
    utm_source: campaign,
    utm_campaign: campaign,
    utm_medium: campaign,
    utm_content: campaign,
    utm_term: campaign,
  })
  .strict()
const preferences = z
  .object({
    platform: z.enum(['iOS', 'Android']).nullable(),
    learning_level: z.enum(['Beginner', 'N5', 'N4', 'N3', 'N2', 'N1', 'Not sure']).nullable(),
    learning_goal: z.enum(['JLPT', 'Conversation', 'Travel', 'Work or study', 'General interest']).nullable(),
  })
  .strict()
const verify = z.union([
  z.object({ token }).strict(),
  z
    .object({
      email: addr,
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z2-9]{5}$/),
    })
    .strict(),
])
const encoder = new TextEncoder()
const hex = (value: ArrayBuffer) =>
  Array.from(new Uint8Array(value), (b) => b.toString(16).padStart(2, '0')).join('')
const sha = async (value: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
async function sign(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}
async function credentials(e: Env, id: string) {
  const h = await sign(e.WAITLIST_TOKEN_SECRET, 'code:' + id)
  const code = Array.from(
    { length: 5 },
    (_, i) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[parseInt(h.slice(i * 2, i * 2 + 2), 16) % 32],
  ).join('')
  return {
    code,
    token: await sign(e.WAITLIST_TOKEN_SECRET, 'link:' + id),
    unsubscribe: await sign(e.WAITLIST_TOKEN_SECRET, 'unsubscribe:' + id),
  }
}
const num = (v: string | undefined, d: number, max = 1000000) =>
  v && /^[1-9]\d*$/.test(v) ? Math.min(max, Number(v)) : d
const hours = (e: Env) => num(e.VERIFICATION_TOKEN_EXPIRY_HOURS, 24, 72)
export function database(e: Env): DB {
  const key = e.SUPABASE_SECRET_KEY || e.SUPABASE_SERVICE_ROLE_KEY
  return async (op, p = {}) => {
    const r = await fetch(e.SUPABASE_URL + '/rest/v1/rpc/waitlist_api', {
      method: 'POST',
      headers: {
        apikey: key,
        ...(!e.SUPABASE_SECRET_KEY ? { Authorization: 'Bearer ' + key } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ op, p }),
      signal: AbortSignal.timeout(10000),
    })
    if (!r.ok) throw Error('db')
    return z.record(z.string(), z.unknown()).parse(await r.json())
  }
}
function configured(e: Env, local: boolean) {
  return (
    e.WAITLIST_TOKEN_SECRET?.length >= 32 &&
    e.RATE_LIMIT_HASH_SECRET?.length >= 32 &&
    (local ||
      (e.APP_URL?.startsWith('https://') &&
        e.SUPABASE_URL?.startsWith('https://') &&
        (e.SUPABASE_SECRET_KEY || e.SUPABASE_SERVICE_ROLE_KEY) &&
        e.EMAIL_DELIVERY_MODE === 'resend' &&
        e.RESEND_API_KEY &&
        e.EMAIL_FROM &&
        e.TURNSTILE_SITE_KEY &&
        e.TURNSTILE_SECRET_KEY))
  )
}
const launchSubject = 'Yamaji is here. Your Japanese journey begins today.'
function template(e: Env, kind: string, to: string, links: Awaited<ReturnType<typeof credentials>>) {
  const launch = kind === 'launch',
    welcome = kind === 'welcome',
    manage = kind === 'manage'
  const subject = launch
    ? launchSubject
    : welcome
      ? 'ようこそ！ Welcome to Yamaji'
      : manage
        ? 'Manage your Yamaji waitlist preferences'
        : 'Confirm your spot on the Yamaji waitlist'
  const intro = launch
    ? 'Practice everyday Japanese with guided lessons, daily reviews and JLPT exercises.'
    : welcome
      ? 'You’re on the Yamaji waitlist! We’ll email you as soon as Yamaji launches. Get ready to practice everyday conversations, build your reading and listening skills, and prepare for the JLPT.'
      : manage
        ? 'You already have Yamaji on your wishlist. Use the code or link below to manage your preferences. If you didn’t request this, you can ignore this email.'
        : 'Someone requested Yamaji waitlist access with this email. If it wasn’t you, ignore this message.'
  const extra =
    launch || welcome
      ? ''
      : 'Your five-character code is ' +
        links.code +
        ' (10 minutes). The link expires in ' +
        hours(e) +
        ' hours.'
  const action = launch
    ? 'Get Yamaji'
    : welcome
      ? 'Visit Yamaji'
      : manage
        ? 'Manage preferences'
        : 'Confirm my spot'
  const href = launch ? e.LAUNCH_URL : welcome ? e.APP_URL : e.APP_URL + '/#confirm=' + links.token
  const unsub = e.APP_URL + '/#unsubscribe=' + links.unsubscribe
  const escape = (v: string) =>
    v.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const text = ['山路  Yamaji', subject, intro, extra, action + ' ' + href, 'Unsubscribe ' + unsub].join(
    '\n\n',
  )
  const html =
    '<div style="font:16px/1.6 Arial;color:#32251e;background:#faf6ee;padding:28px;max-width:560px;margin:auto">' +
    '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td><img src="' +
    escape(e.APP_URL + '/icon.png') +
    '" alt="山路" width="52" height="52" style="display:block;border:0"></td>' +
    '<td style="padding-left:12px;font:bold 28px Georgia,serif;color:#aa321f">Yamaji</td></tr></table><h2>' +
    subject +
    '</h2><p>' +
    intro +
    '</p><p><strong>' +
    extra +
    '</strong></p><p><a style="background:#ae3422;color:white;padding:12px 20px;border-radius:30px;display:inline-block" href="' +
    escape(href) +
    '">' +
    action +
    '</a></p><a href="' +
    unsub +
    '">Unsubscribe</a></div>'
  return {
    from: e.EMAIL_FROM,
    to: [to],
    reply_to: e.EMAIL_REPLY_TO || undefined,
    subject,
    text,
    html,
    headers: {
      'List-Unsubscribe': '<' + e.APP_URL + '/api/waitlist/unsubscribe?token=' + links.unsubscribe + '>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  }
}
type Mail = ReturnType<typeof template>
function validLaunch(e: Env) {
  try {
    const u = new URL(e.LAUNCH_URL)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !/(example|localhost|placeholder|\.invalid)/i.test(u.hostname)
    )
  } catch {
    return false
  }
}
async function send(e: Env, msg: Mail, id: string) {
  return fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + e.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'yamaji/' + id,
    },
    body: JSON.stringify(msg),
    signal: AbortSignal.timeout(12000),
  })
}
const job = z.object({
  id: z.uuid(),
  email,
  lease: z.uuid(),
  attempt: z.number(),
  kind: z.enum(['verify', 'manage', 'welcome', 'launch']),
})
export async function drain(e: Env, db: DB, limit: number, mock?: Mock) {
  if (!configured(e, !!mock)) return
  for (let i = 0; i < limit; i++) {
    const row = await db('claim', { budget: num(e.EMAIL_DAILY_BUDGET, 90) })
    if (row.skip) continue
    if (!row.id) break
    const { id, lease, email: to, attempt, kind } = job.parse(row)
    const keys = await credentials(e, id)
    if (!(await db('dispatch', { id, lease, unsub: await sha(keys.unsubscribe) })).ok) continue
    let state = 'pending',
      provider: string | undefined,
      error: string | undefined
    let retry = Math.min(3600, 20 * 2 ** attempt) + Math.floor(Math.random() * 15)
    if (kind === 'launch' && !validLaunch(e)) {
      state = 'failed'
      error = 'missing_launch_url'
    } else {
      const msg = template(e, kind, to, keys)
      if (mock) {
        mock(msg)
        state = 'simulated'
      } else
        try {
          const r = await send(e, msg, id)
          if (r.ok) {
            provider = z.object({ id: z.string() }).parse(await r.json()).id
            state = 'accepted'
          } else {
            error = 'provider_' + r.status
            if (r.status === 429) retry = Math.max(retry, num(r.headers.get('Retry-After') || '', 60))
            else if (r.status === 409) state = 'reconcile'
            else if (r.status < 500 && r.status !== 408) state = 'failed'
          }
        } catch {
          error = 'network'
        }
    }
    if (attempt >= 7 && state === 'pending') state = 'reconcile'
    await db('finish', { id, lease, state, provider, error, retry })
    console.info(JSON.stringify({ job: id, state, error }))
    if (state === 'pending') break
    if (!mock && i + 1 < limit) await new Promise((r) => setTimeout(r, 650))
  }
}
const adminSchema = z
  .object({
    action: z.enum([
      'overview',
      'members',
      'export',
      'jobs',
      'draft',
      'start',
      'pause',
      'resume',
      'retry',
      'block',
      'delete',
      'test',
      'preview',
    ]),
    id: z.uuid().optional(),
    page: z.number().int().min(0).max(100000).default(0),
    q: z.string().max(254).optional(),
    name: z.string().trim().min(1).max(90).optional(),
    source: campaign,
    status: z.enum(['verified', 'pending', 'unsubscribed', 'blocked', 'all']).optional(),
    platform: z.string().max(12).optional(),
    since: z.iso.date().optional(),
    confirm: z.string().max(40).optional(),
    to: addr.optional(),
  })
  .strict()
const base = '/api/waitlist'
function json(data: unknown, status = 200, cookie?: string) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  })
  if (cookie !== undefined)
    headers.set(
      'Set-Cookie',
      'yamaji_pass=' +
        cookie +
        '; Path=' +
        base +
        '; HttpOnly; Secure; SameSite=Strict; Max-Age=' +
        (cookie ? 86400 : 0),
    )
  return Response.json(data, { status, headers })
}
const fail = (error: string, status = 400) => json({ error }, status)
async function body(req: Request) {
  const reader = req.body?.getReader()
  if (!reader) return ''
  let data = '',
    size = 0
  const decoder = new TextDecoder()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 5000) {
      await reader.cancel()
      throw new RangeError()
    }
    data += decoder.decode(value, { stream: true })
  }
  return data + decoder.decode()
}
async function human(e: Env, challenge: string) {
  if (!challenge) return false
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: e.TURNSTILE_SECRET_KEY, response: challenge }),
    signal: AbortSignal.timeout(8000),
  })
  const data = z
    .object({ success: z.boolean(), hostname: z.string().optional(), action: z.string().optional() })
    .parse(await r.json())
  return data.success && data.action === 'waitlist' && data.hostname === new URL(e.APP_URL).hostname
}
async function authorized(req: Request, e: Env) {
  const auth = req.headers.get('Authorization') || ''
  if (!e.ADMIN_SECRET || e.ADMIN_SECRET.length < 32) return false
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(e.ADMIN_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode('Basic ' + btoa('admin:' + e.ADMIN_SECRET)),
  )
  return crypto.subtle.verify('HMAC', key, sig, encoder.encode(auth))
}
async function admin(req: Request, e: Env, db: DB, raw: unknown, mock?: Mock) {
  if (!(await authorized(req, e))) return fail('unauthorized', 401)
  const { action, confirm, ...p } = adminSchema.parse(raw)
  if (['block', 'delete', 'start', 'pause', 'resume', 'retry'].includes(action) && !p.id)
    return fail('invalid')
  if (
    ['block', 'delete', 'start', 'test', 'resume', 'retry'].includes(action) &&
    confirm !== action.toUpperCase()
  )
    return fail('confirmation')
  if (action === 'draft' && !p.name) return fail('invalid')
  if (['start', 'resume', 'test'].includes(action) && !validLaunch(e)) return fail('launch_url')
  if (action === 'preview')
    return json({
      preview:
        launchSubject +
        '\nPractice everyday Japanese with guided lessons, daily reviews and JLPT exercises.\nGet Yamaji · ' +
        (e.LAUNCH_URL || 'No launch URL configured'),
    })
  if (action === 'test') {
    if (!p.to || p.to !== e.ADMIN_TEST_EMAIL) return fail('test_recipient')
    const msg = template(e, 'launch', p.to, await credentials(e, crypto.randomUUID()))
    await db('test')
    if (mock) {
      mock(msg)
      return json({ simulated: true })
    }
    const r = await send(e, msg, crypto.randomUUID())
    return r.ok ? json({ accepted: true }) : fail('provider', 502)
  }
  // Historical records are available only through an explicit admin filter.
  if (action === 'members' || action === 'export') {
    if (p.status === 'all') delete p.status
    else p.status ??= 'verified'
  }
  const result = await db(action, p)
  return result.error ? fail('invalid') : json(result)
}

export async function handle(
  req: Request,
  e: Env,
  db: DB,
  background: (job: Promise<void>) => void,
  mock?: Mock,
) {
  const url = new URL(req.url),
    path = url.pathname.slice(base.length)
  const local = !!mock && ['localhost', '127.0.0.1'].includes(url.hostname)
  const ip = local ? 'localhost' : req.headers.get('CF-Connecting-IP')
  const ready = !!configured(e, local) && url.origin === e.APP_URL
  const enabled = ready && e.WAITLIST_ENABLED === 'true'
  const requestId = crypto.randomUUID()
  function log(event: string) {
    console.info(JSON.stringify({ requestId, event }))
  }
  try {
    if (path === '/config' && req.method === 'GET')
      return json({
        enabled,
        siteKey: enabled ? e.TURNSTILE_SITE_KEY : undefined,
        local,
        cooldown: num(e.RESEND_COOLDOWN, 60),
      })
    if (req.method === 'GET' && path === '/unsubscribe') {
      const value = token.safeParse(url.searchParams.get('token'))
      if (!value.success) return fail('invalid')
      return new Response(null, {
        status: 303,
        headers: {
          Location: '/#unsubscribe=' + value.data,
          'Cache-Control': 'no-store',
          'Referrer-Policy': 'no-referrer',
        },
      })
    }
    if (!ready || !ip || (!enabled && ['', '/resend'].includes(path))) return fail('unavailable', 503)
    const session = req.headers.get('cookie')?.match(/(?:^|;\s*)yamaji_pass=([a-f0-9]{64})(?:;|$)/)?.[1]
    if (req.method === 'GET' && path === '/status') {
      if (!session) return fail('unauthorized', 401)
      const data = await db('status', { hash: await sha(session) })
      return data.error ? fail('unauthorized', 401) : json(data)
    }
    if (req.method !== (path === '/preferences' ? 'PATCH' : 'POST')) return fail('method', 405)
    const oneClick = path === '/unsubscribe' && url.searchParams.has('token')
    if (
      !oneClick &&
      (req.headers.get('Origin') !== e.APP_URL ||
        req.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
    )
      return fail('forbidden', 403)
    const payload = await body(req)
    const data = oneClick ? { token: url.searchParams.get('token') } : JSON.parse(payload)
    if (oneClick) {
      const type = req.headers.get('content-type') || ''
      const fields = type.startsWith('multipart/form-data')
        ? await new Response(payload, { headers: { 'content-type': type } }).formData()
        : new URLSearchParams(payload)
      if (fields.get('List-Unsubscribe') !== 'One-Click') return fail('invalid')
    }
    const limit = async (key: string, max: number, seconds: number) =>
      (await db('limit', { key: await sign(e.RATE_LIMIT_HASH_SECRET, key), max, seconds })).ok
    if (path === '/admin') {
      if (!(await limit('admin:' + ip, 100, 600))) return fail('limited', 429)
      return await admin(req, e, db, data, mock)
    }
    if (path === '' || path === '/resend') {
      const { email, challenge, website_url, ...utm } = signup.parse(data)
      const accepted = () => json({ status: 'accepted' }, 202)
      if (website_url) return accepted()
      if (!(await limit('join:' + ip, num(e.IP_LIMIT, 5), 600))) {
        log('limited')
        return fail('limited', 429)
      }
      if (!local && !(await human(e, challenge))) {
        log('challenge_failed')
        return fail('challenge', 403)
      }
      const id = crypto.randomUUID(),
        keys = await credentials(e, id)
      const response = await db('join', {
        ...utm,
        id,
        email,
        hours: hours(e),
        key: await sign(e.RATE_LIMIT_HASH_SECRET, email),
        cooldown: num(e.RESEND_COOLDOWN, 60),
        max: num(e.EMAIL_LIMIT, 3),
        link: await sha(keys.token),
        code: await sign(e.WAITLIST_TOKEN_SECRET, email + ':' + keys.code),
      })
      if (response.error) return fail('limited', 429)
      log('signup_accepted')
      background(drain(e, db, 1, mock).catch(() => log('worker_failure')))
      return accepted()
    }
    if (path === '/verify') {
      const v = verify.parse(data)
      if (!(await limit('verify:' + ip, 25, 600))) return fail('limited', 429)
      if ('code' in v && !(await limit('attempt:' + v.email, 6, 600))) return fail('limited', 429)
      const hash =
        'token' in v ? await sha(v.token) : await sign(e.WAITLIST_TOKEN_SECRET, v.email + ':' + v.code)
      const pass = hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
      const result = await db('verify', {
        hash,
        session: await sha(pass),
        welcome: e.WELCOME_EMAIL_ENABLED === 'true',
      })
      if (result.error) return fail('invalid')
      if (e.WELCOME_EMAIL_ENABLED === 'true')
        background(drain(e, db, 1, mock).catch(() => log('worker_failure')))
      log('verified')
      return json(result, 200, pass)
    }
    if (path === '/unsubscribe') {
      const value = data?.token !== undefined ? token.parse(data.token) : session
      if (!value) return fail('invalid')
      const result = await db('unsubscribe', { hash: await sha(value) })
      if (result.error) return fail('invalid')
      log('unsubscribed')
      return json(result, 200, '')
    }
    if (path === '/preferences' && session) {
      const result = await db('preferences', { ...preferences.parse(data), hash: await sha(session) })
      return result.error ? fail('unauthorized', 401) : json(result)
    }
    return fail('unauthorized', 401)
  } catch (err) {
    if (err instanceof RangeError) return fail('size', 413)
    if (err instanceof SyntaxError || err instanceof z.ZodError) return fail('invalid')
    log('request_failed')
    return fail('unavailable', 503)
  }
}

export default {
  async fetch(req: Request, e: Env & { ASSETS: Fetcher }, ctx: ExecutionContext) {
    const u = new URL(req.url)
    if (u.pathname === '/admin' || u.pathname === '/admin/') {
      if (!e.ADMIN_SECRET || e.ADMIN_SECRET.length < 32) return new Response(null, { status: 404 })
      // Scope the browser's Basic credentials to /admin/ and its actions.
      if (u.pathname === '/admin') return Response.redirect(new URL('/admin/', u).href, 302)
      if (!(await authorized(req, e)))
        return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Yamaji"' } })
      return new Response(adminPage, {
        headers: {
          'Content-Type': 'text/html;charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Frame-Options': 'DENY',
          'Referrer-Policy': 'no-referrer',
        },
      })
    }
    if (u.pathname === '/admin/actions') {
      u.pathname = base + '/admin'
      return handle(new Request(u, req), e, database(e), (task) => ctx.waitUntil(task))
    }
    if (!u.pathname.startsWith(base)) return e.ASSETS.fetch(req)
    return handle(req, e, database(e), (task) => ctx.waitUntil(task))
  },
  async scheduled(controller: ScheduledController, e: Env) {
    const db = database(e)
    if (!e.SUPABASE_SECRET_KEY && !e.SUPABASE_SERVICE_ROLE_KEY) return
    if (new Date(controller.scheduledTime).getUTCMinutes() === 0)
      await db('maintenance', { days: num(e.PENDING_REGISTRATION_RETENTION_DAYS, 30) })
    await drain(e, db, num(e.EMAIL_BATCH_SIZE, 8, 15))
  },
}
import { adminPage } from './admin.ts'
