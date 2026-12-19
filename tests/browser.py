"""Run with the local mock server on localhost:8791 and Playwright Chrome."""
import os, re, tempfile, uuid
from playwright.sync_api import sync_playwright
base='http://localhost:'+os.getenv('YAMAJI_LOCAL_PORT','8791')
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome')
 for w,h in [(1440,900),(390,844)]:
  t=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce' if w<500 else 'no-preference')
  errors=[]
  t.on('pageerror',lambda e:errors.append(e.message))
  t.set_default_timeout(4500)
  t.goto(base+'/#waitlist')
  t.evaluate("document.querySelector('#waitlist').scrollIntoView({block:'center',behavior:'instant'})")
  t.wait_for_timeout(700)
  def shot(name):t.screenshot(path=os.path.join(tempfile.gettempdir(),name+str(w)+'.png'))
  shot('wait')
  email=uuid.uuid4().hex[:10]+'@example.org'
  t.fill('.wait-form input[type=email]',email)
  t.press('.wait-form input[type=email]','Enter')
  t.wait_for_selector('#wait-verify input')
  t.wait_for_timeout(380)
  shot('code')
  mail=t.request.get(base+'/__inbox').json()[0]
  assert mail['to']==[email]
  otp=re.search(r'code is (\w+)',mail['text'])[1]
  t.fill('#wait-verify input',otp)
  t.press('#wait-verify input','Enter')
  t.click('#wait-settings summary')
  t.select_option('#wait-settings select[name=platform]','Android')
  t.click('#wait-settings details button')
  t.get_by_text('Preferences saved.').wait_for()
  t.reload()
  t.wait_for_selector('#wait-member-heading')
  assert t.is_hidden('.wait-form')
  assert t.inner_text('.intro .join-wishlist') == 'View Wishlist'
  t.click('.wait-manage')
  t.wait_for_selector('#wait-settings')
  assert t.inner_text('#wait-title') == 'You already have Yamaji on your wishlist.'
  t.click('#wait-stop');t.click('#wait-confirm')
  t.get_by_text('Unsubscribed',exact=True).wait_for()
  t.keyboard.press('Escape')
  t.click('.footer .join-wishlist');t.wait_for_selector('.wait-form')
  assert t.inner_text('.footer .join-wishlist') == 'Join Wishlist'
  assert not errors,errors
  print('Verified',w)
 admin=b.new_page(http_credentials={'username':'admin','password':'development-only-admin-password-8791'})
 admin.set_default_timeout(5000)
 admin.goto(base+'/admin')
 admin.wait_for_selector('#metrics tr')
 admin.click('#preview')
 admin.get_by_text('Eligible',exact=False).first.wait_for()
 print('Verified admin and dry run')
 t=b.new_page()
 t.set_default_timeout(5000)
 t.goto(base+'/#waitlist')
 t.fill('.wait-form input[type=email]',uuid.uuid4().hex[:10]+'@example.org')
 t.click('.wait-form button')
 t.wait_for_selector('#wait-verify input')
 t.wait_for_timeout(300)
 mail=t.request.get(base+'/__inbox').json()[0]
 link=re.search(r'#confirm=([a-f0-9]+)',mail['text'])[0]
 t.goto('about:blank')
 t.goto(base+'/'+link)
 t.wait_for_selector('#wait-confirm')
 assert '#confirm' not in t.url
 t.click('#wait-confirm')
 t.wait_for_selector('#wait-settings')
 print('Verified email landing and explicit confirmation')
 b.close()
