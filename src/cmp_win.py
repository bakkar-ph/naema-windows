import os; HOME=os.path.expanduser("~")
import subprocess, json, urllib.request, re, sys
src=open('/tmp/cmp.py').read()
cases=eval(re.search(r'cases=\[.*?\n\]\n',src,re.S).group(0).split('=',1)[1].split('#')[0] if False else '['+re.search(r'cases=\[[^\n]*\n(.*?)\n\]\n',src,re.S).group(1)+']')
extra=[("Oslo-summer",59.9139,10.7522,"Europe/Oslo","MWL",3,(2026,6,21),0),("Oslo-winter",59.9139,10.7522,"Europe/Oslo","MWL",3,(2026,12,21),0),("Reykjavik-summer",64.1466,-21.9426,"Atlantic/Reykjavik","MWL",3,(2026,6,21),0),("Tromso-summer",69.6492,18.9553,"Europe/Oslo","MWL",3,(2026,6,21),0)]
cases+=extra
js=[{"n":n,"lat":la,"lng":lo,"tz":tz,"k":k,"y":y,"m":m,"d":d,"school":sc} for n,la,lo,tz,k,mid,(y,m,d),sc in cases]
json.dump(js,open('/tmp/cases.json','w'))
jsout={l.split('|')[0]:l.split('|')[1].split() for l in subprocess.run(['node','test_prayer.js','/tmp/cases.json'],capture_output=True,text=True,cwd='.').stdout.splitlines()}
def mn(s):h,mm=s.split(":");return int(h)*60+int(mm)
worst=0
for n,la,lo,tz,k,mid,(y,m,d),sc in cases:
    j=subprocess.run([HOME+"/jdk17/bin/java","-cp","/tmp/tt","T2",n,str(la),str(lo),tz,k,str(y),str(m),str(d),str(2 if sc else 1)],capture_output=True,text=True).stdout.split()
    jd=[mn(a)-mn(b) for a,b in zip(jsout[n],j)] if j else None
    u=f"https://api.aladhan.com/v1/timings/{d:02d}-{m:02d}-{y}?latitude={la}&longitude={lo}&method={mid}&school={sc}&timezonestring={tz}"
    try:
        t=json.load(urllib.request.urlopen(u))["data"]["timings"]; ref=[t["Fajr"],t["Sunrise"],t["Dhuhr"],t["Asr"],t["Maghrib"],t["Isha"]]
        ad=[mn(a)-mn(b) for a,b in zip(jsout[n],ref)]
    except Exception as e: ad=str(e)[:30]
    print(f"{n:18}{k:9} JSvsJava={jd}  JSvsAladhan={ad}")
