import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { database } from './database.mjs'
import { handle, drain } from '../server/index.ts'
import { adminPage } from '../server/admin.ts'
const { rpc } = await database()
const port = Number(process.env.YAMAJI_LOCAL_PORT || 8791)
const app = 'http://localhost:' + port
const secret = crypto.randomUUID()
const env = {
  APP_URL: app,
  WAITLIST_ENABLED: 'true',
  WAITLIST_TOKEN_SECRET: secret,
  RATE_LIMIT_HASH_SECRET: crypto.randomUUID(),
  RESEND_COOLDOWN: '5',
  ADMIN_SECRET: 'development-only-admin-password-8791',
  ADMIN_TEST_EMAIL: 'admin@example.org',
  EMAIL_FROM: 'local@example.org',
  LAUNCH_URL: 'https://yamaji.app',
}
const inbox = []
const mock = (mail) => inbox.unshift(mail)
const types = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
}
http
  .createServer(async (req, res) => {
    try {
      if (req.headers.host !== 'localhost:' + port) {
        res.writeHead(403)
        return res.end()
      }
      const url = new URL(req.url, app)
      if (url.pathname === '/inbox') {
        res.setHeader('Content-Type','text/html;charset=utf-8')
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
        const messages = inbox.map(mail => '<h2>To ' + mail.to[0].replaceAll('<','&lt;').replaceAll('&','&amp;') + '</h2>' + mail.html)
        return res.end('<!doctype html><meta name="viewport" content="width=device-width"><title>Local Yamaji inbox</title><style>body{max-width:680px;margin:5vh auto;padding:16px;font:16px system-ui}h2{font-size:16px;margin-top:32px}a{color:#a73722}</style><h1>Local Yamaji inbox</h1><p>Simulated messages only. Nothing has been sent externally. <a href="/inbox">Refresh</a></p>' + (messages.join('') || '<p>Your inbox is empty.</p>'))
      }
      if (url.pathname === '/__inbox') {
        res.setHeader('Cache-Control','no-store')
        res.setHeader('Content-Type', 'application/json')
        return res.end(JSON.stringify(inbox))
      }
      if (url.pathname === '/admin') {
        res.writeHead(302, { Location: '/admin/' })
        return res.end()
      }
      if (url.pathname === '/admin/') {
        if (req.headers.authorization !== 'Basic ' + btoa('admin:' + env.ADMIN_SECRET)) {
          res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Yamaji"' })
          return res.end()
        }
        res.setHeader('Content-Type', 'text/html;charset=utf-8')
        return res.end(adminPage)
      }
      if (url.pathname === '/admin/actions') url.pathname = '/api/waitlist/admin'
      if (url.pathname.startsWith('/api/')) {
        let body = ''
        for await (const chunk of req) body += chunk
        const r = await handle(
          new Request(url, { method: req.method, headers: req.headers, body: body || undefined }),
          env,
          rpc,
          (p) => p.catch(console.error),
          mock,
        )
        res.writeHead(r.status, Object.fromEntries(r.headers))
        return res.end(await r.text())
      }
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
      if (!/^[a-zA-Z0-9_./-]+$/.test(file) || file.includes('..') || file.startsWith('.')) throw Error()
      const data = await readFile(path.join('public', file))
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
  .listen(port, '127.0.0.1', () =>
    console.log('LOCAL ONLY · ' + app + '/#waitlist · simulated mail at /__inbox'),
  )
setInterval(() => drain(env, rpc, 3, mock).catch(console.error), 5000)
