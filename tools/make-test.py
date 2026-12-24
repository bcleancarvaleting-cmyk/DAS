#!/usr/bin/env python3
"""Build the admin-only test copy of the app: test/index.html.

Usage: python3 tools/make-test.py [source index.html] [label]

The live app (index.html in the repo root) is never touched. The test copy:
  - loads every file from the site root (<base href="../">), so nothing extra needs deploying
  - is hidden from search engines
  - only opens for a signed-in admin; anyone else is sent back to the live app
  - shows a small red TEST BUILD tag, and marks the calibration-log rows it writes (data.build = 'test')
"""
import sys, os, datetime

src = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
label = sys.argv[2] if len(sys.argv) > 2 else datetime.datetime.utcnow().strftime('%d %b %H:%M')
s = open(src, encoding='utf-8').read()


def once(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a[:70])
    s = s.replace(a, b)


# 1. head: root-relative files, no indexing, hidden until we know it is an admin
HEAD = ('<meta charset="utf-8"><base href="../"><meta name="robots" content="noindex,nofollow">'
        '<style>html.dwait body{display:none!important}</style><script>window.DAS_TEST=1;document.documentElement.className+=" dwait";'
        'try{if(!Object.keys(localStorage).some(function(k){return /^sb-.*-auth-token$/.test(k)}))location.replace("../");}catch(e){}</script>')
assert '<meta charset="utf-8">' in s
s = s.replace('<meta charset="utf-8">', HEAD, 1)
s = s.replace('<title>', '<title>TEST · ', 1)

# 2. publish "is this an admin" where the gate can read it (the app's own code is inside a block)
once("CLOUD.isAdmin=!!b.data;\n    try{const g=await CLOUD.sb.rpc('das_my_plus')",
     "CLOUD.isAdmin=!!b.data;window.__das={checked:1,admin:!!b.data};\n    try{const g=await CLOUD.sb.rpc('das_my_plus')")

# 3. mark rows written to the calibration log by this build
once("data:{...(data||{}),cam:CV.src", "data:{...(data||{}),build:'test',cam:CV.src")

# 4. banner + gate, at the end of the page
GATE = '''<style>#testtag{position:fixed;top:0;left:50%;transform:translateX(-50%);z-index:2147483647;padding:1px 10px 2px;font:800 10px/14px system-ui,sans-serif;letter-spacing:.08em;color:#fff;background:#c62828;border-radius:0 0 9px 9px;pointer-events:none}</style>
<div id="testtag">TEST BUILD · ADMINS ONLY · __LABEL__</div>
<script>window.DAS_TEST="__LABEL__";
(function(){var t0=Date.now(),go=function(){location.replace("../");},iv=setInterval(function(){
 try{
  var d=window.__das;
  if(d&&d.checked&&d.admin){document.documentElement.classList.remove("dwait");clearInterval(iv);return;}
  if(d&&d.checked&&!d.admin){clearInterval(iv);go();return;}
  if(Date.now()-t0>25000){clearInterval(iv);go();}
 }catch(e){}
},300);})();</script>
'''.replace('__LABEL__', label)
k = s.rfind('</body>')
assert k > 0
s = s[:k] + GATE + s[k:]

os.makedirs('test', exist_ok=True)
open('test/index.html', 'w', encoding='utf-8').write(s)
print('wrote test/index.html', len(s), 'bytes · label', label)
