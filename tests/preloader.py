"""Check first-visit progress with the local mock server and Playwright Chrome."""
import os
from playwright.sync_api import sync_playwright

base = 'http://localhost:' + os.getenv('YAMAJI_LOCAL_PORT', '8791')
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome')
    for width, broken in [(390, False), (1366, False), (390, True)]:
        page = browser.new_page(viewport={'width': width, 'height': 768})
        page.set_default_timeout(6000)
        held = {}
        for file in ['jakarta.woff2', 'scene.js', 'crossing.webp']:
            page.route('**/' + file, lambda route: held.update({route.request.url.split('/')[-1]: route}))
        page.goto(base, wait_until='commit')
        bar = page.get_by_role('progressbar', name='Page loaded')
        bar.wait_for()
        page.wait_for_function("document.querySelector('#preloader span').textContent === '2%'")
        assert bar.is_visible()
        if broken:
            held['crossing.webp'].abort()
        else:
            held['crossing.webp'].continue_()
        page.wait_for_function("document.querySelector('#preloader span').textContent === '4%'")
        assert bar.is_visible()
        held['scene.js'].continue_()
        held['jakarta.woff2'].continue_()
        page.locator('#preloader').wait_for(state='detached')
        page.close()
    browser.close()

