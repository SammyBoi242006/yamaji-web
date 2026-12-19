;(() => {
  const byId = (id) => document.getElementById(id)
  const modal = byId('wait-popup'),
    verify = byId('wait-verify'),
    settings = byId('wait-settings')
  const confirm = byId('wait-confirm'),
    resend = byId('wait-resend'),
    challenge = byId('wait-challenge'),
    retry = byId('wait-retry')
  const code = verify.elements.code,
    feedback = modal.querySelector('.wait-feedback')
  const base = '/api/waitlist'
  const notice = "You're one step closer to Yamaji. Check your inbox to confirm your spot on the wishlist."
  const unavailable = 'The wishlist is temporarily unavailable. Please try again later.'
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
    for (const node of [verify, settings, confirm, challenge, retry]) node.hidden = node !== content
    if (!modal.open) modal.showModal()
    if (!matchMedia('(prefers-reduced-motion:reduce)').matches)
      modal.animate([{ transform: 'translateY(14px) scale(.98)' }, { transform: 'none' }], {
        duration: 280,
        easing: 'ease-out',
      })
    modal.scrollTop = 0
  }
  modal.querySelector('.wait-close').onclick = () => modal.close()
  modal.onclose = () => {
    clearInterval(timer)
    retry.onclick = null
  }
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
  async function turnstile(key) {
    open('One quick check', 'Please complete the security check.', challenge)
    let widget, script, timeout, cancel
    try {
      return await new Promise((resolve, reject) => {
        const fail = () => {
          reject(Error(errors.challenge))
          return true
        }
        cancel = () => reject(new DOMException('Check cancelled', 'AbortError'))
        modal.addEventListener('close', cancel, { once: true })

        function render() {
          clearTimeout(timeout)
          if (!modal.open) return cancel()
          timeout = setTimeout(fail, 120000)
          try {
            widget = window.turnstile.render(challenge, {
              sitekey: key,
              action: 'waitlist',
              size: 'flexible',
              theme: 'light',
              retry: 'never',
              callback: resolve,
              'error-callback': fail,
              'timeout-callback': fail,
              'expired-callback': fail,
            })
          } catch {
            fail()
          }
        }

        if (window.turnstile?.render) return render()
        script = document.createElement('script')
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
        script.onload = render
        script.onerror = fail
        timeout = setTimeout(fail, 20000)
        document.head.append(script)
      })
    } finally {
      clearTimeout(timeout)
      modal.removeEventListener('close', cancel)
      if (script) {
        script.onload = script.onerror = null
        if (!window.turnstile?.render) script.remove()
      }
      if (widget !== undefined) window.turnstile.remove(widget)
      challenge.hidden = true
    }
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
      link.textContent = 'Open the test inbox'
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
    let inDialog = modal.open
    try {
      const conf = await api('/config')
      if (inDialog && !modal.open) return
      if (!conf.enabled) {
        if (inDialog) open('Wishlist unavailable', unavailable)
        else throw Error('Signups are temporarily paused. Please try again later.')
        return
      }
      if (!conf.local) inDialog = true
      const proof = conf.local ? 'local' : await turnstile(conf.siteKey)
      if (!conf.local && modal.open) byId('wait-info').textContent = 'Requesting your verification code…'
      await api(repeat ? '/resend' : '', { email: emailValue, challenge: proof, website_url, ...utm })
      if (inDialog && !modal.open) return
      email = emailValue
      pending(conf.local, conf.cooldown || 60)
    } catch (error) {
      if (error.name === 'AbortError' || (inDialog && !modal.open)) return
      if (error.message === errors.invalid) throw Error('Please check your email address and try again.')
      if (error.message !== errors.challenge && error.message !== unavailable) throw error

      open(
        'Couldn’t complete verification',
        'Check your connection and retry. You won’t need to enter your email again.',
        retry,
      )
      // Keep the original signup or resend action, but always obtain a new proof.
      retry.onclick = () => run(retry, 'Retrying…', () => request(emailValue, website_url, repeat))
      requestAnimationFrame(() => {
        if (modal.open && !retry.hidden) retry.focus()
      })
    }
  }
  class WaitlistForm {
    constructor(form) {
      const output = form.closest('.wait-card').querySelector('.wait-feedback')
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
  const memberHeading = byId('wait-member-heading')
  const signup = document.querySelector('.wait-signup')
  const manageButton = document.querySelector('.wait-manage')
  function showMembership(joined) {
    signup.hidden = joined
    memberHeading.hidden = !joined
    manageButton.hidden = !joined
    byId('waitlist').setAttribute('aria-labelledby', joined ? memberHeading.id : 'wait-heading')
    document.querySelectorAll('.join-wishlist, .wishlist-link').forEach((link) => {
      link.textContent = joined ? 'View Wishlist' : 'Join Wishlist'
    })
  }
  function member(data, returning = data.already_verified) {
    showMembership(true)
    open(
      returning ? memberHeading.textContent : "You're on the list. ようこそ！",
      'We’ll email you when the app launches.',
      settings,
    )
    for (const input of settings.querySelectorAll('select')) input.value = data[input.name] || ''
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
        : 'Confirm your email to access the Yamaji wishlist.',
      confirm,
    )
    confirm.textContent = stop ? 'Unsubscribe' : 'Confirm my spot'
    confirm.onclick = () =>
      run(confirm, 'Please wait…', async () => {
        const response = await api(stop ? '/unsubscribe' : '/verify', { token })
        if (!stop) return member(response)
        open('Unsubscribed', 'You won’t receive further waitlist emails.')
        showMembership(false)
        signup.querySelector('form').reset()
        if ('BroadcastChannel' in window) {
          const changes = new BroadcastChannel('yamaji-membership')
          changes.postMessage('unsubscribed')
          changes.close()
        }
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
  manageButton.onclick = () =>
    run(manageButton, 'Loading…', async () => {
      try {
        member(await api('/status'), true)
      } catch (error) {
        if (error.message === errors.unauthorized) showMembership(false)
        throw error
      }
    }, manageButton.previousElementSibling)
  // A verification link may have been confirmed in another tab.
  async function refreshMembership() {
    if (busy || modal.open) return
    try {
      await api('/status')
      if (!busy && !modal.open) showMembership(true)
    } catch (error) {
      if (!busy && !modal.open && error.message === errors.unauthorized) showMembership(false)
    }
  }
  if (!link) refreshMembership()
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshMembership()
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
