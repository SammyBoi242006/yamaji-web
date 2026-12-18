;(() => {
  const byId = (id) => document.getElementById(id)
  const modal = byId('wait-popup'),
    verify = byId('wait-verify'),
    settings = byId('wait-settings')
  const confirm = byId('wait-confirm'),
    resend = byId('wait-resend'),
    challenge = byId('wait-challenge')
  const code = verify.elements.code,
    feedback = modal.querySelector('.wait-feedback')
  const base = '/api/waitlist'
  const notice = "You're one step closer to Yamaji. Check your inbox to confirm your spot on the waitlist."
  const unavailable = 'The waitlist is temporarily unavailable. Please try again later.'
  const errors = {
    limited: 'Too many attempts. Please wait before trying again.',
    challenge: 'The security check failed. Please try again.',
    invalid: 'This code or link is invalid, expired or already used. Request a new one.',
    unauthorized: 'Please enter your email again to regain access.',
  }
  const utm = {}
  for (const [key, value] of new URLSearchParams(location.search)) {
    if (/^utm_(source|medium|campaign|content|term)$/.test(key) && /^[\p{L}\p{N}_. -]{1,80}$/u.test(value))
      utm[key] = value
  }
  let email = '',
    timer,
    busy = false,
    widget,
    scriptPromise,
    resendAfter = 0
  async function api(path, payload, method = payload ? 'POST' : 'GET') {
    let data, response
    try {
      response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
      })
      data = await response.json()
    } catch {
      throw Error(unavailable)
    }
    if (!response.ok) throw Error(errors[data.error] || unavailable)
    return data
  }
  function open(title, info, content) {
    clearInterval(timer)
    byId('wait-title').textContent = title
    byId('wait-info').textContent = info
    feedback.textContent = ''
    for (const node of [verify, settings, confirm, challenge]) node.hidden = node !== content
    if (!modal.open) modal.showModal()
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
      modal.animate([{ transform: 'translateY(14px) scale(.98)' }, { transform: 'none' }], {
        duration: 280,
        easing: 'ease-out',
      })
    modal.scrollTop = 0
  }
  modal.querySelector('.wait-close').onclick = () => modal.close()
  modal.onclose = () => clearInterval(timer)
  async function run(button, label, fn, output = feedback) {
    if (busy) return
    busy = true
    const previous = button.textContent
    button.disabled = true
    button.textContent = label
    output.textContent = ''
    try {
      await fn()
    } catch (err) {
      ;(modal.open ? feedback : output).textContent = err.message
    } finally {
      busy = false
      button.disabled = button === resend && Date.now() < resendAfter
      if (!button.disabled) button.textContent = previous
    }
  }
  function turnstile(key) {
    open('One quick check', 'Please complete the security check.', challenge)
    if (!scriptPromise)
      scriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.onload = resolve
        script.onerror = () => {
          scriptPromise = null
          script.remove()
          reject(Error(unavailable))
        }
        document.head.append(script)
      })
    return scriptPromise
      .then(
        () =>
          new Promise((resolve, reject) => {
            if (!modal.open) return reject(Error('Security check cancelled.'))
            const cancel = () => reject(Error(errors.challenge))
            modal.addEventListener('close', cancel, { once: true })
            const done = (fn) => (value) => {
              modal.removeEventListener('close', cancel)
              fn(value)
            }
            widget = window.turnstile.render(challenge, {
              sitekey: key,
              action: 'waitlist',
              size: 'flexible',
              theme: 'light',
              callback: done(resolve),
              'error-callback': done(cancel),
              'expired-callback': done(cancel),
            })
          }),
      )
      .finally(() => {
        if (widget !== undefined) window.turnstile.remove(widget)
        widget = undefined
        challenge.hidden = true
      })
  }
  function syncCode() {
    const position = Math.min(4, code.selectionStart)
    verify.querySelectorAll('.code-row span').forEach((s, i) => {
      s.textContent = code.value[i]?.toUpperCase() || '·'
      s.classList.toggle('cursor', position === i)
    })
  }
  code.oninput = code.onkeyup = code.onclick = syncCode
  code.onpaste = (event) => {
    event.preventDefault()
    code.value = event.clipboardData.getData('text').trim().replace(/[ -]/g, '').slice(0, 5)
    syncCode()
  }
  function pending(local, cooldown) {
    open(
      'Confirm your Mountain Pass',
      'Enter the 5-character verification code sent to ' + email + '.',
      verify,
    )
    feedback.textContent = local ? 'Local preview only. ' : notice
    if (local) {
      const link = document.createElement('a')
      link.href = '/inbox'
      link.target = '_blank'
      link.rel = 'noopener'
      link.textContent = 'Open the test inbox ↗'
      feedback.append(link)
    }
    code.value = ''
    code.focus()
    syncCode()
    const start = Date.now()
    resendAfter = start + cooldown * 1000
    function tick() {
      const age = Math.floor((Date.now() - start) / 1000),
        remaining = Math.max(0, 600 - age)
      byId('wait-clock').textContent = remaining
        ? 'Expires in ' + Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
        : 'Code expired'
      resend.disabled = age < cooldown || busy
      resend.textContent = age < cooldown ? 'Resend in ' + (cooldown - age) + 's' : 'Resend code'
    }
    timer = setInterval(tick, 1000)
    tick()
  }
  async function request(emailValue, website_url = '', repeat = false) {
    const conf = await api('/config')
    if (!conf.enabled) throw Error(unavailable)
    const proof = conf.local ? 'local' : await turnstile(conf.siteKey)
    try {
      await api(repeat ? '/resend' : '', { email: emailValue, challenge: proof, website_url, ...utm })
    } catch (error) {
      if (error.message === errors.invalid) throw Error('Please check your email address and try again.')
      throw error
    }
    email = emailValue
    pending(conf.local, conf.cooldown || 60)
  }
  class WaitlistForm {
    constructor(form) {
      const output = form.parentElement.querySelector('.wait-feedback')
      form.onsubmit = (event) => {
        event.preventDefault()
        run(
          form.querySelector('button'),
          'Joining…',
          () => request(form.elements.email.value.trim(), form.elements.website_url.value),
          output,
        )
      }
    }
  }
  document.querySelectorAll('.wait-form').forEach((form) => new WaitlistForm(form))
  resend.onclick = () => run(resend, 'Sending…', () => request(email, '', true))
  function member(data) {
    open(
      "You're on the list. ようこそ！",
      'Your journey with Yamaji is about to begin. We’ll email you when the app launches.',
      settings,
    )
    for (const input of settings.querySelectorAll('select')) input.value = data[input.name] || ''
    document.querySelectorAll('.wait-manage').forEach((button) => (button.hidden = false))
  }
  verify.onsubmit = (event) => {
    event.preventDefault()
    run(verify.querySelector('button:not([type])'), 'Verifying…', async () => {
      member(await api('/verify', { email, code: code.value }))
    })
  }
  settings.onsubmit = (event) => {
    event.preventDefault()
    run(settings.querySelector('details button'), 'Saving…', async () => {
      const fields = Object.fromEntries([...new FormData(settings)].map(([k, v]) => [k, v || null]))
      await api('/preferences', fields, 'PATCH')
      feedback.textContent = 'Preferences saved.'
    })
  }
  function linkAction(stop, token) {
    open(
      stop ? 'Unsubscribe from Yamaji?' : 'Confirm your Mountain Pass',
      stop
        ? 'You will no longer receive launch emails.'
        : 'Confirm your email to access the Yamaji waitlist.',
      confirm,
    )
    confirm.textContent = stop ? 'Unsubscribe' : 'Confirm my spot'
    confirm.onclick = () =>
      run(confirm, 'Please wait…', async () => {
        const response = await api(stop ? '/unsubscribe' : '/verify', { token })
        if (!stop) return member(response)
        open('Unsubscribed', 'You won’t receive further waitlist emails.')
        document.querySelectorAll('.wait-manage').forEach((button) => (button.hidden = true))
      })
  }
  byId('wait-stop').onclick = () => linkAction(true)
  function readLink() {
    const link = location.hash.match(/^#(confirm|unsubscribe)=([a-f0-9]{64})$/)
    if (!link) return false
    history.replaceState(null, '', location.pathname + location.search)
    linkAction(link[1] === 'unsubscribe', link[2])
    return true
  }
  window.addEventListener('hashchange', readLink)
  const link = readLink()
  document.querySelectorAll('.wait-manage').forEach((button) => {
    button.onclick = () =>
      run(button, 'Loading…', async () => member(await api('/status')), button.previousElementSibling)
    if (!link)
      api('/status')
        .then(() => (button.hidden = false))
        .catch(() => {})
  })
  const petals = document.querySelector('.wait-petals')
  for (let i = 0; i < 38; i++) {
    const petal = document.createElement('i')
    petal.style.cssText =
      'left:' +
      Math.random() * 120 +
      '%;animation-delay:-' +
      Math.random() * 22 +
      's;animation-duration:' +
      (8 + Math.random() * 12) +
      's'
    petals.append(petal)
  }
})()
