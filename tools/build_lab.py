import re
src=open('/home/user/DAS/index.html').read()
def fn(name):
    i=src.index('\nfunction '+name+'(')+1
    j=src.index('\n}\n',i)+3
    return src[i:j]
core=open('/tmp/claude-0/s/488941278216/scratchpad/core.js').read()
core=core.replace('/*CV-CORE-START*/','').replace('/*CV-CORE-END*/','')
i0=src.index('\nfunction fitConic(')+1
i1=src.index('\n}\n',src.index('\nfunction calBlur(')+1)+3
extra=src[i0:i1]+fn('autoFindBoard')+fn('calSearch')+fn('autoCalibrate')
app=open('/tmp/claude-0/s/488941278216/scratchpad/lab/lab_app.js').read()
css='''
*{box-sizing:border-box}html,body{margin:0;background:#04070D;color:#fff;font-family:"Nunito Sans","Segoe UI",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
body{padding:calc(env(safe-area-inset-top) + 6px) 12px calc(env(safe-area-inset-bottom) + 24px);max-width:560px;margin:0 auto}
header{display:flex;align-items:center;gap:10px;padding:6px 2px 10px}header img{width:38px;height:38px}header b{font:800 italic 24px "Saira Condensed","Arial Narrow",sans-serif;letter-spacing:.03em;text-transform:uppercase}header small{display:block;color:#7f97bd;font-size:11px;letter-spacing:.06em;text-transform:uppercase}
#stage{position:relative;margin:0 auto 10px;border-radius:14px;overflow:hidden;background:#000;border:1px solid rgba(90,174,255,.35)}#stage video,#stage canvas{display:block;width:100%;height:100%}#stage canvas{position:absolute;inset:0;pointer-events:none}
.card{border-radius:18px;padding:14px;margin:0 0 12px;background:linear-gradient(180deg,rgba(4,7,13,.7),rgba(4,7,13,.95)),url(das-smoke.jpg) center/cover,#080F1E;border:1px solid rgba(90,174,255,.25)}
h3{margin:0 0 10px;font:800 italic 22px "Saira Condensed","Arial Narrow",sans-serif;text-transform:uppercase;letter-spacing:.02em}
label{display:block;margin:0 0 10px;color:#a9bddd;font-size:13px;font-weight:700}select,input{display:block;width:100%;margin-top:4px;padding:11px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0b1426;color:#fff;font-size:16px}
.login input{margin:6px 0}.note{color:#9bb0cf;font-size:13px;line-height:1.4;margin:8px 0}.note b{color:#fff}
button{font:700 15px "Nunito Sans",system-ui,sans-serif;color:#fff;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07);border-radius:12px;padding:12px 12px;cursor:pointer}button:disabled{opacity:.4}
.go{display:block;width:100%;margin:8px 0 0;background:linear-gradient(180deg,#3d94ff,#1450c8);border-color:transparent}.ghost{display:block;width:100%;margin:8px 0 0}
.btns{display:flex;gap:8px;margin-top:8px}.btns button{flex:1;margin:0}.lnk{border:0;background:none;color:#7cb6ff;padding:0;text-decoration:underline}
.zr{display:flex;align-items:center;gap:14px;justify-content:center;margin:6px 0}.zr button{width:54px;font-size:22px}.zr b{font:800 italic 30px "Saira Condensed","Arial Narrow",sans-serif;min-width:70px;text-align:center}
.aim{display:flex;align-items:baseline;gap:10px}.aim span{color:#7f97bd;font-size:12px;text-transform:uppercase;letter-spacing:.06em}.aim b{font:800 italic 34px "Saira Condensed","Arial Narrow",sans-serif;color:#fff}.aim em{margin-left:auto;font-style:normal;color:#7f97bd;font-size:12px}
.stat{margin:8px 0;padding:8px 10px;border-radius:10px;background:rgba(30,123,255,.15);color:#dbe9ff;font-weight:700}.warn{margin:8px 0;padding:8px 10px;border-radius:10px;background:#5b1a1a;color:#ffd6d6;font-weight:700}
.boxes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}.db{border-radius:14px;padding:10px 4px;text-align:center;border:1px solid rgba(90,174,255,.3);background:rgba(30,123,255,.1)}.db small{display:block;color:#9bb0cf;font-size:11px}.db b{display:block;font:800 italic 34px "Saira Condensed","Arial Narrow",sans-serif;margin-top:2px}
.db.empty{opacity:.45}.db.fx{border-color:#e0a030;background:rgba(224,160,48,.14)}.db.un{border-color:#e0a030}.db.ph{opacity:.6;text-decoration:line-through}
.kp{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:10px 0 2px;text-align:center}.kp b{display:block;font:800 italic 24px "Saira Condensed","Arial Narrow",sans-serif}.kp small{color:#7f97bd;font-size:10px;text-transform:uppercase;letter-spacing:.05em}
.sheet{position:fixed;inset:0;background:rgba(0,0,0,.7);display:flex;align-items:flex-end;z-index:20}.sc{width:100%;max-width:560px;margin:0 auto;background:#0b1426;border-radius:20px 20px 0 0;padding:14px;border-top:1px solid rgba(90,174,255,.4);max-height:92vh;overflow:auto}
.mt{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.mt .on{background:linear-gradient(180deg,#3d94ff,#1450c8);border-color:transparent}.kg{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:10px 0}.kg button{padding:14px 0;font-size:18px}
'''
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#04070D"><title>DAS Capture Lab</title>
<link rel="icon" href="das-64.png"><style>{css}</style></head><body>
<header><img src="das-mark.png" alt=""><div><b>Capture Lab</b><small>Admin · one fixed phone · every throw recorded</small></div></header>
<div id="stage" hidden style="width:100%;aspect-ratio:16/9"><video id="vid" playsinline muted autoplay></video><canvas id="ov"></canvas></div>
<div id="ui"></div>
<script src="supabase.js"></script>
<script>const CV={{s:1,Hib:null}};</script>
<script>{core}
{extra}</script>
<script>{app}
(function(){{const st=document.getElementById('stage');function fit(){{const v=document.getElementById('vid'),W=(window.__labSrc&&window.__labSrc.width)||v.videoWidth,H=(window.__labSrc&&window.__labSrc.height)||v.videoHeight;if(!W)return;const w=Math.min(innerWidth-24,innerHeight*.56*W/H);st.style.width=w+'px';st.style.aspectRatio=W+'/'+H;}}setInterval(fit,500);}})();
</script></body></html>'''
open('/home/user/DAS/lab.html','w').write(html)
print(len(html))
