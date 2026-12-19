import { test } from 'node:test'
import assert from 'node:assert/strict'
import { database } from './database.mjs'
import { handle, drain } from '../server/index.ts'
const { db, rpc } = await database()
const emails = []
const mock = (m) => emails.push(m)
const e = {
  APP_URL: 'http://localhost',
  WAITLIST_ENABLED: 'true',
  WELCOME_EMAIL_ENABLED: 'true',
  WAITLIST_TOKEN_SECRET: crypto.randomUUID(),
  RATE_LIMIT_HASH_SECRET: crypto.randomUUID(),
  ADMIN_SECRET: crypto.randomUUID(),
  IP_LIMIT: '100',
  LAUNCH_URL: 'https://yamaji.app',
}
const admin = 'Basic ' + btoa('admin:' + e.ADMIN_SECRET)
const post = async (path, data, headers = {}, method = 'POST') => {
  const tasks = []
  const r = await handle(
    new Request('http://localhost/api/waitlist' + path, {
      method,
      headers: { origin: e.APP_URL, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(data),
    }),
    e,
    rpc,
    (p) => tasks.push(p),
    mock,
  )
  await Promise.all(tasks)
  return r
}
const signup = (email) => post('', { email, challenge: 'test', utm_source: 'test' })
const code = () => emails.at(-1).text.match(/code is (\w{5})/)[1]
const link = () => emails.at(-1).text.match(/#confirm=(\w+)/)[1]
const reset = () => db.exec('delete from waitlist_limits')
const count = async (table) => (await db.query('select count(*) as n from ' + table)).rows[0].n
const email = 'a+demo@example.org'
test('database denies anonymous and ordinary roles', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role)
    for (const sql of [
      'select * from waitlist',
      "insert into waitlist(email) values ('abc@example.org')",
      'update waitlist set platform=null',
      'delete from waitlist',
      'select * from waitlist_tokens',
      "select waitlist_api('overview','{}')",
    ]) {
      await assert.rejects(db.exec(sql), /permission denied/)
    }
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  assert.equal((await rpc('overview')).total, 0)
})
test('validation, bot traps, CSRF, size and administrator checks', async () => {
  assert.equal((await signup('bad')).status, 400)
  assert.equal((await post('', { email, challenge: 'x', website_url: 'spam' })).status, 202)
  assert.equal((await post('', { email }, { origin: 'https://cross.example' })).status, 403)
  assert.equal((await post('', { x: 'a'.repeat(6000) })).status, 413)
  assert.equal((await post('/admin', { action: 'overview' })).status, 401)
  assert.equal(await count('waitlist'), 0)
})
test('signup, cooldown, single use code, session and preferences', async () => {
  const first = await signup(email.toUpperCase())
  assert.equal(first.status, 202)
  assert.equal((await signup(email)).status, 429)
  assert.equal(emails.length, 1)
  assert.equal(emails[0].to[0], email)
  assert.match(emails[0].html, /<img src="http:\/\/localhost\/icon\.png"/)
  const token = link(),
    otp = code()
  assert.equal((await post('/verify', { email, code: 'AAAAA' })).status, 400)
  const r = await post('/verify', { email, code: otp })
  assert.equal(r.status, 200)
  assert.equal((await r.json()).already_verified, false)
  assert.equal(emails.length, 2)
  assert.match(emails[1].subject, /Welcome to Yamaji/)
  assert.equal(emails[1].to[0], email)
  assert.match(emails[1].html, /<img src="http:\/\/localhost\/icon\.png"/)
  assert.match(r.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/)
  assert.equal((await post('/verify', { token })).status, 400)
  const cookie = r.headers.get('set-cookie').split(';')[0]
  const prefs = { platform: 'Android', learning_level: 'N4', learning_goal: 'Travel' }
  assert.equal((await post('/preferences', prefs, {}, 'PATCH')).status, 401)
  assert.equal((await post('/preferences', prefs, { cookie }, 'PATCH')).status, 200)
  assert.equal((await (await post('/status', undefined, { cookie }, 'GET')).json()).platform, 'Android')
  await reset()
  const second = await signup(email)
  assert.deepEqual(await second.json(), await first.json())
  assert.equal(await count('waitlist'), 1)
  assert.match(emails.at(-1).subject, /Manage/)
  const returning = await post('/verify', { token: link() })
  assert.equal(returning.status, 200)
  assert.equal((await returning.json()).already_verified, true)
  await reset()
  await signup(email)
  const byCode = await post('/verify', { email, code: code() })
  assert.equal((await byCode.json()).already_verified, true)
  assert.equal(await count('waitlist'), 1)
  assert.equal(emails.filter(m => m.subject.includes('Welcome')).length, 1)
})
test('resend rotates tokens and expired codes fail, GET never consumes a token', async () => {
  const address = 'two@example.org'
  await signup(address)
  const old = link()
  await reset()
  await post('/resend', { email: address, challenge: 'local' })
  assert.equal((await post('/verify', { token: old })).status, 400)
  await db.exec("update waitlist_tokens set expires_at=now()-interval '1 hour' where purpose='code'")
  assert.equal((await post('/verify', { email: address, code: code() })).status, 400)
  const token = link()
  assert.equal((await post('/verify', undefined, {}, 'GET')).status, 405)
  const results = await Promise.all([post('/verify', { token }), post('/verify', { token })])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 400])
})
test('campaign dry run, consent recheck, leases, paused jobs and reconciliation', async () => {
  const manage = (payload) => post('/admin', payload, { authorization: admin })
  assert.equal((await manage({ action: 'overview' })).status, 200)
  assert.equal((await manage({ action: 'draft', name: 'launch' })).status, 200)
  const id = (await rpc('overview')).campaigns[0].id
  assert.equal((await manage({ action: 'start', id })).status, 400)
  assert.equal((await manage({ action: 'start', id, confirm: 'START' })).status, 200)
  assert.deepEqual(await rpc('start', { id }), { error: 'invalid' })
  const token = emails.at(-1).text.match(/#unsubscribe=(\w+)/)[1]
  assert.equal((await post('/unsubscribe', { token })).status, 200)
  await rpc('pause', { id })
  assert.deepEqual(await rpc('claim', { budget: 90 }), {})
  await rpc('resume', { id })
  const job = await rpc('claim', { budget: 90 })
  assert.equal(job.email, email)
  assert.deepEqual(await rpc('claim', { budget: 90 }), {})
  await db.exec(
    "update waitlist_email_jobs set lease_until=now()-interval '1 minute' where status='processing'",
  )
  const next = await rpc('claim', { budget: 90 })
  assert.notEqual(job.lease, next.lease)
  assert.equal(job.id, next.id)
  await db.exec(
    "update waitlist_email_jobs set lease_until=now()-interval '1 minute',first_try=now()-interval '25 hours' where status='processing'",
  )
  await drain(e, rpc, 1, mock)
  assert.equal((await rpc('jobs', { page: 0 })).rows[0].status, 'reconcile')
  assert.equal((await rpc('overview')).notified, 0)
})

test('production fails closed, checks Turnstile action and rejects missing credentials', async (t) => {
  const prod = {
    ...e,
    APP_URL: 'https://yamaji.app',
    EMAIL_DELIVERY_MODE: 'resend',
    SUPABASE_URL: 'https://db.example.org',
    SUPABASE_SECRET_KEY: 'test',
    RESEND_API_KEY: 'test',
    EMAIL_FROM: 'test@example.org',
    TURNSTILE_SITE_KEY: 'test',
    TURNSTILE_SECRET_KEY: 'test',
  }
  const req = () =>
    new Request(prod.APP_URL + '/api/waitlist', {
      method: 'POST',
      headers: { Origin: prod.APP_URL, 'Content-Type': 'application/json', 'CF-Connecting-IP': '127.0.0.1' },
      body: JSON.stringify({ email, challenge: 'invalid' }),
    })
  const task = () => assert.fail('no job should be scheduled')
  assert.equal((await handle(req(), { ...prod, TURNSTILE_SECRET_KEY: '' }, rpc, task)).status, 503)
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ success: true, hostname: 'yamaji.app', action: 'wrong' }),
  )
  assert.equal((await handle(req(), prod, rpc, task)).status, 403)
})
test('worker handles provider errors, backoff and stable idempotency keys', async (t) => {
  const prod = {
    ...e,
    APP_URL: 'https://yamaji.app',
    EMAIL_DELIVERY_MODE: 'resend',
    SUPABASE_URL: 'https://db.example.org',
    SUPABASE_SERVICE_ROLE_KEY: 'test',
    RESEND_API_KEY: 'test',
    EMAIL_FROM: 'test@example.org',
    TURNSTILE_SITE_KEY: 'test',
    TURNSTILE_SECRET_KEY: 'test',
  }
  const codes = [429, 200, 422, 503],
    keys = [],
    updates = []
  const id = crypto.randomUUID()
  const jobs = async (op, p) => {
    if (op === 'claim') return { id, email, lease: crypto.randomUUID(), kind: 'welcome', attempt: 1 }
    if (op === 'finish') updates.push(p)
    return { ok: true }
  }
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://api.resend.com/emails')
    keys.push(opts.headers['Idempotency-Key'])
    return Response.json({ id: 'provider' }, { status: codes.shift(), headers: { 'Retry-After': '100' } })
  })
  for (let i = 0; i < 4; i++) await drain(prod, jobs, 1)
  assert.equal(new Set(keys).size, 1)
  assert.deepEqual(
    updates.map((v) => v.state),
    ['pending', 'accepted', 'failed', 'pending'],
  )
  assert.equal(updates[1].provider, 'provider')
  assert.ok(updates[0].retry >= 100)
})
test('persistent counters, concurrent signup, suppression and cleanup', async () => {
  await reset()
  const address = 'new@example.org'
  const results = await Promise.all([signup(address), signup(address)])
  assert.deepEqual(results.map((r) => r.status).sort(), [202, 429])
  assert.equal((await rpc('overview')).pending, 1)
  const secondClient = async () => db.query("select public.waitlist_allow('ip-test',1,60) ok")
  assert.equal((await secondClient()).rows[0].ok, true)
  assert.equal((await secondClient()).rows[0].ok, false)
  const before = emails.length
  await reset()
  assert.equal((await signup('two@example.org')).status, 202)
  assert.equal(emails.length, before)
  await db.exec("update waitlist set created_at=now()-interval '31 days' where status='pending'")
  await rpc('maintenance', { days: 30 })
  assert.equal((await rpc('overview')).pending, 0)
})

test('unsubscribe removes a verified address from the dashboard, export and launch audience', async () => {
  await reset()
  const address = 'opt-out@example.org'
  const manage = async (action, status) => {
    const response = await post('/admin', { action, status, q: address }, { authorization: admin })
    assert.equal(response.status, 200)
    return response.json()
  }
  await signup(address)
  const verified = await post('/verify', { email: address, code: code() })
  const cookie = verified.headers.get('set-cookie').split(';')[0]
  const before = await manage('overview')
  assert.equal((await manage('members')).rows[0].email, address)
  assert.equal((await post('/unsubscribe', {}, { cookie })).status, 200)
  assert.equal((await post('/status', undefined, { cookie }, 'GET')).status, 401)
  const after = await manage('overview')
  assert.equal(after.eligible, before.eligible - 1)
  assert.equal(after.verified, before.verified - 1)
  assert.equal(after.unsubscribed, before.unsubscribed + 1)
  for (const action of ['members', 'export']) {
    assert.deepEqual((await manage(action)).rows ?? [], [])
    assert.equal((await manage(action, 'unsubscribed')).rows[0].email, address)
    assert.equal((await manage(action, 'all')).rows[0].status, 'unsubscribed')
  }
})
