import threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(pathlib.Path(__file__).resolve().parent.parent)))
threading.Thread(target=server.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{server.server_port}/index.html'
NAMES=['Ali','Sara','Bilal']
errors=[]
def act(p,a,twice=False,**kw):
    el=p.locator(f'.screen.active [data-action="{a}"]').first
    el.click()
    if twice: el.click()
def total(p): return {li.locator('xpath=.').inner_text().rsplit('\n',1)[0].strip(): li.locator('strong').inner_text() for li in p.locator('.screen.active .scores li').all()}
def setup(p,g,names=NAMES,rounds=1):
    p.goto(URL+'#home'); p.reload(); p.wait_for_function('contentReady')
    p.click(f'#screen-home [data-go="game-{g}"]'); p.click('#btn-setup')
    for n in names: p.fill('#new-name',n); p.click('#btn-add')
    for _ in range(3-rounds): p.click('#rounds-down')
    overflow(p,'setup '+g); p.click('#btn-start'); p.wait_for_selector(f'#screen-{g}.active')
def overflow(p,tag):
    w=p.evaluate('document.documentElement.scrollWidth - innerWidth')
    if w>0: errors.append(f'overflow {tag} {w} '+str(p.evaluate("[...document.querySelectorAll('.screen.active *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,4).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().width))")))
def memory(p,n):
    setup(p,'memory',n)
    act(p,'show'); words=p.locator('.words li').all_inner_texts(); act(p,'hide',True)
    for i in range(len(n)):
        act(p,'answer'); assert all(v=='' for v in p.eval_on_selector_all('.answers input','e=>e.map(x=>x.value)'))
        for k in range(i+1): p.locator('.answers input').nth(k).fill(words[k].upper())
        overflow(p,'memory answer'); act(p,'lock',True)
    s=total(p); assert sorted(map(int,s.values()))==list(range(1,len(n)+1)),s
    act(p,'next'); overflow(p,'memory final'); act(p,'again'); assert 'Round 1' in p.inner_text('#memory-body')
def draw(p,n):
    setup(p,'draw',n)
    for t in range(len(n)):
        act(p,'word'); word=p.inner_text('.secret'); act(p,'draw')
        b=p.locator('canvas').bounding_box()
        p.mouse.move(b['x']+20,b['y']+20); p.mouse.down(); p.mouse.move(b['x']+90,b['y']+90); p.mouse.up()
        assert p.evaluate("[...document.querySelector('canvas').getContext('2d').getImageData(0,0,600,600).data].some(v=>v<200)")
        overflow(p,'draw'); act(p,'eraser'); act(p,'color'); act(p,'clear',True); act(p,'done',True)
        for g in range(len(n)-1):
            act(p,'guess'); p.fill('#guess',word); act(p,'submit',True)
        overflow(p,'reveal'); act(p,'next')
        if t<len(n)-1: act(p,'continue')
    s=total(p); assert sum(map(int,s.values()))==len(n)*(len(n)-1)*3,s
    act(p,'again'); assert p.locator('[data-action="word"]').count()==1
def dontsay(p,n):
    setup(p,'dontsay',n)
    for t in range(len(n)):
        act(p,'card'); overflow(p,'card'); act(p,'play'); overflow(p,'play'); act(p,'guessed'); act(p,'point')
        if t<len(n)-1: act(p,'continue')
    s=total(p); assert sum(map(int,s.values()))==3*len(n),s
    act(p,'again'); assert p.locator('[data-action="card"]').count()==1
def rather(p,n):
    setup(p,'rather',n); act(p,'begin')
    for i in range(len(n)):
        act(p,'vote'); assert p.locator('[aria-pressed="true"]').count()==0
        p.locator('.choice',has_text=n[0] if i else n[1]).first.click(); act(p,'lock')
    act(p,'reveal'); overflow(p,'rather'); act(p,'next')
    s=total(p); assert sum(map(int,s.values()))==len(n)-1,s
    act(p,'again'); assert p.locator('[data-action="begin"]').count()==1
def roulette(p,n):
    setup(p,'roulette',n)
    for t in range(len(n)):
        overflow(p,'wheel'); act(p,'spin'); p.wait_for_selector('[data-action="choose"]',timeout=9000)
        act(p,'choose'); act(p,'category'); act(p,'show'); act(p,'done')
        if t<len(n)-1: act(p,'continue')
    s=total(p); assert list(s.values())==['2']*len(n),s
    act(p,'again'); assert p.locator('[data-action="spin"]').count()==1
def nav(p):
    p.goto(URL); p.reload()
    p.click('#screen-home [data-go="games"]'); p.click('#screen-games [data-go="game-draw"]'); p.go_back(); p.locator('#screen-games .back').click()
    assert p.locator('#screen-home.active').count(),'back'
    p.click('[data-go="settings"]'); p.click('#set-dark'); p.click('#set-sound'); p.reload(); p.locator('#screen-settings .back').click()
    p.wait_for_selector('#screen-home.active')
with sync_playwright() as pw:
    br=pw.chromium.launch()
    for label,vp,touch,names in [('phone',{'width':320,'height':640},True,NAMES),('desktop',{'width':1280,'height':800},False,NAMES),('ten',{'width':320,'height':568},True,[f'Wwwwwwwwwwwww{i:03}' for i in range(10)])]:
        c=br.new_context(viewport=vp,has_touch=touch); p=c.new_page(); p.set_default_timeout(4000)
        p.on('console',lambda m: errors.append(m.text) if m.type=='error' else None); p.on('pageerror',lambda e: errors.append(str(e)))
        for f in [memory,draw,dontsay,rather,roulette]:
            if label=='ten' and f in (draw,): continue
            try: f(p,names)
            except Exception as e: errors.append(f'{label} {f.__name__}: {str(e)[:300]}')
        try: nav(p)
        except Exception as e: errors.append(f'{label} nav: {str(e)[:300]}')
        c.close()
print('\n'.join(dict.fromkeys(errors)) or 'ALL PASS')

# extra: touch drawing, leaving mid-turn, resume, records, browser Back
with sync_playwright() as pw:
    br=pw.chromium.launch(); c=br.new_context(viewport={'width':375,'height':740},has_touch=True,is_mobile=True); p=c.new_page(); p.set_default_timeout(4000)
    errs=[]; p.on('pageerror',lambda e: errs.append(str(e)))
    setup(p,'draw'); act(p,'word'); act(p,'draw')
    b=p.locator('canvas').bounding_box(); cdp=c.new_cdp_session(p)
    for kind,x in [('touchStart',30),('touchMove',120),('touchEnd',None)]:
        cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if x is None else [{'x':b['x']+x,'y':b['y']+x}]})
    ink="[...document.querySelector('canvas').getContext('2d').getImageData(0,0,600,600).data].some(v=>v<200)"
    assert p.evaluate(ink),'touch'
    p.go_back(); p.wait_for_selector('#screen-setup.active'); assert p.inner_text('#draw-body')==''
    p.go_back(); p.go_back(); p.wait_for_selector('#screen-home.active'); p.click('#btn-resume'); act(p,'word'); act(p,'draw'); p.wait_for_timeout(300); assert p.evaluate(ink),'restore'
    setup(p,'memory'); act(p,'show'); act(p,'hide',True); act(p,'answer'); p.fill('.answers input >> nth=0','secretword'); p.go_back(); p.wait_for_selector('#screen-setup.active'); p.go_forward(); p.wait_for_selector('[data-action="answer"]'); act(p,'answer'); assert p.input_value('.answers input >> nth=0')==''
    for i in range(3):
        if i: act(p,'answer')
        act(p,'lock',True)
    act(p,'next'); p.click('#screen-memory [data-go="home"]'); p.click('[data-go="settings"]'); p.wait_for_selector('#screen-settings.active'); assert 'Memory Master' in p.inner_text('#records')
    p.click('#btn-clear'); p.click('#btn-clear'); assert 'Finish a game' in p.inner_text('#records')
    print(errs or 'EXTRA PASS'); br.close()

# a broken content file is reported by name
with sync_playwright() as pw:
    br=pw.chromium.launch(); p=br.new_page()
    p.route('**/draw-words.json',lambda r: r.fulfill(body='["cat",]'))
    p.goto(URL); p.wait_for_selector('#load-error:has-text("draw-words.json")'); print('CONTENT ERROR PASS'); br.close()
