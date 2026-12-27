import threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(pathlib.Path(__file__).parent.parent.resolve())))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as pw:
    p = pw.chromium.launch().new_page(viewport={'width': 320, 'height': 640})
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.clock.install()
    p.goto(f'http://127.0.0.1:{server.server_port}/imposter/')
    go = lambda a='go': p.click(f'[data-do="{a}"] >> nth=0')
    def swipe():
        p.wait_for_timeout(700)  # card finishes sliding in
        b = p.locator('#card').bounding_box()
        x, y = b['x'] + b['width'] / 2, b['y'] + b['height'] * .7
        p.mouse.move(x, y); p.mouse.down(); p.mouse.move(x, y - 120, steps=5); p.mouse.up()
    for mode in ['none', 'similar', 'different']:
        p.fill('#rounds', '1'); p.fill('#seconds', '30'); p.select_option('#mode', mode); go('start')
        seen = []
        for i in range(3):
            assert p.inner_text('#secret') == ''
            swipe(); seen.append(p.inner_text('#secret')); go('next')
        assert len(set(seen)) == 2, seen
        p.clock.run_for(31000)                      # timer expiry starts voting
        for target in [1, 0, 0]:                    # player 0 or 1 gets the majority
            go(); p.click(f'[data-do="pick"][data-value="{target}"]')
        p.clock.run_for(8000)
        p.wait_for_selector('.name'); p.click('#reveal-next')
        if p.locator('[data-do="go"]').count():     # caught: final guess
            go(); p.fill('#guess', 'wrong'); go('send')
        go('save'); assert '🏆' in p.inner_text('#app'); go()
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # tie forces a revote; Urdu switches direction
    p.select_option('#lang', 'ur'); assert p.get_attribute('html', 'dir') == 'rtl'
    go('start')
    for i in range(3): swipe(); go('next')
    go('vote')
    for target in [1, 2, 0]:
        go(); p.click(f'[data-do="pick"][data-value="{target}"]')
    assert p.locator('[data-do="pick"]').count() == 0 and p.locator('[data-do="go"]').count() == 1
    print(errors or 'IMPOSTER PASS')
