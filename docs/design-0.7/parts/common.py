import re, os, math
HERE=os.path.dirname(os.path.abspath(__file__)); A=os.path.dirname(HERE)
js=open(os.path.join(HERE,'icons.js'),encoding='utf8').read()
P=dict(re.findall(r"^\s*(\w+): '(.*)',\s*$",js,re.M))
P.update({
 'menu':'<path d="M4 7h16M4 12h16M4 17h16"/>',
 'caret':'<path d="M8 10l4 4 4-4"/>',
 'up':'<path d="M7 14l5-5 5 5"/>',
 'down':'<path d="M7 10l5 5 5-5"/>',
 'minus':'<path d="M6 12h12"/>',
 'overlay':'<rect x="3.5" y="3.5" width="12" height="12" rx="1"/><rect x="8.500" y="8.500" width="12" height="12" rx="1"/><path d="M8.500 13l4.500-4.500M10.500 15.500l5-5"/>',
 'props':'<path d="M4 7h9M17 7h3M4 12h2M10 12h10M4 17h8M16 17h4"/><circle cx="15" cy="7" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="14" cy="17" r="2"/>',
 'split':'<rect x="3.500" y="5" width="17" height="14" rx="1.500"/><path d="M12 5v14"/>',
 'eyeoff':'<path d="M4 4l16 16M9.500 6A9.500 9.500 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a16 16 0 0 1-3 3.700M6 8A16 16 0 0 0 2.500 12S6 18.500 12 18.500a9.300 9.300 0 0 0 3.500-.7"/>',
 'points':'<circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/><path d="M7 1.500v3M7 9.500v3M1.500 7h3M9.500 7h3M17 11.500v3M17 19.500v3M11.500 17h3M19.500 17h3"/>',
 'swap':'<path d="M4 8.500h14M15 5l3.500 3.500L15 12M20 15.500H6M9 12l-3.500 3.500L9 19"/>',
 'order':'<rect x="9" y="4" width="11" height="11" rx="1"/><path d="M6.500 9H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1.500"/>',
 'filter':'<path d="M4 6h16M7 12h10M10 18h4"/>',
 'table':'<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><path d="M3.500 9.500h17M3.500 14.500h17M9.500 9.500v10"/>',
 'help':'<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .8-1 1.700M12 16.500v.2"/>',
 # object snap marks, AutoCAD's own shapes
 's-end':'<rect x="5" y="5" width="14" height="14"/>',
 's-mid':'<path d="M12 5l8 14H4z"/>',
 's-int':'<path d="M5 5l14 14M19 5L5 19"/>',
 's-cen':'<circle cx="12" cy="12" r="7.500"/>',
 's-per':'<path d="M5 4.500V19.500H20M5 12.500h7v7"/>',
 's-qua':'<path d="M12 3.500l8.500 8.500-8.500 8.500L3.500 12z"/>',
 'grid':'<g fill="currentColor" stroke="none"><circle cx="6" cy="6" r="1.900"/><circle cx="12" cy="6" r="1.900"/><circle cx="18" cy="6" r="1.900"/><circle cx="6" cy="12" r="1.900"/><circle cx="12" cy="12" r="1.900"/><circle cx="18" cy="12" r="1.900"/><circle cx="6" cy="18" r="1.900"/><circle cx="12" cy="18" r="1.900"/><circle cx="18" cy="18" r="1.900"/></g>',
 'open':'<circle cx="12" cy="12" r="7.500"/>',
 's-near':'<path d="M5 5h14L5 19h14z"/>',
})
ids=set()
def ic(n,size=20,cls=''):
    assert n in P, n
    ids.add(n)
    return f'<svg class="ic {cls}" width="{size}" height="{size}" aria-hidden="true"><use href="#i-{n}"/></svg>'
def sprite():
    return '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>'+''.join(f'<symbol id="i-{n}" viewBox="0 0 24 24">{P[n]}</symbol>' for n in sorted(ids))+'</defs></svg>'

TOKENS='''
:root{
  color-scheme:light;
  --bench:#a9b5b0;        /* the board the sheet lies on */
  --bar:#eef2f0;          /* menus, strips, status bar */
  --bar-2:#dfe6e3;        /* behind the file tabs, headings of tables */
  --paper:#ffffff;        /* sheet, panels, fields */
  --ink:#14201c;
  --ink-2:#465650;        /* names of things, quiet text */
  --off:#92a09a;          /* does not apply to this tool */
  --rule:#c6d0cb;
  --rule-2:#e3e9e6;
  --hand:#0d5847;         /* the tool in the hand: the only solid colour in the frame */
  --hand-ink:#ffffff;
  --lit:#cfe3dc;           /* anything open or switched on */
  --lit-ink:#0a4437;
  --snap:#00823a;
  --danger:#b3261e;
  --lay:#ce5400;           /* the drawing laid over this one */
  --ui:"Segoe UI Variable Text","Segoe UI",-apple-system,system-ui,sans-serif;
  --num:"DIN Alternate","Bahnschrift","Segoe UI",sans-serif;
}
[data-theme=dark]{
  color-scheme:dark;
  --bench:#0c1110; --bar:#1c2422; --bar-2:#141b19; --paper:#232d2a; --ink:#edf3f0; --ink-2:#a9b8b2; --off:#61706a;
  --rule:#36423e; --rule-2:#2d3834; --hand:#5cc4a6; --hand-ink:#06231b; --lit:#24453b; --lit-ink:#b9ecdc; --danger:#ff8a80; /* the paper stays white, so marks on it keep their light-theme colours */
}
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{overflow:hidden;background:var(--bar);color:var(--ink);font-family:var(--ui);-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit;margin:0}
button{border:0;background:none;padding:0;text-align:left}
.ic{display:block;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.num{font-family:var(--num);font-weight:600;font-variant-numeric:tabular-nums;position:relative;top:.08em}
.tn{font-variant-numeric:tabular-nums}
.sheetview{position:relative;overflow:hidden;background:var(--bench)}
.sheetview .page{position:absolute;transform-origin:0 0;background:#fff;box-shadow:0 0 0 1px rgba(20,32,28,.35)}
.sheetview .page>*{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
.mk{overflow:visible}
.mk text{font-family:Arial,Helvetica,sans-serif}
'''

def cloud(x,y,w,h,c=13):
    """A cloud round a box: one arc after another, bulging outwards."""
    d=f'M{x:.1f} {y:.1f}'
    for L,ux,uy in ((w,1,0),(h,0,1),(w,-1,0),(h,0,-1)):
        n=max(2,round(L/c)); s=L/n; r=s*.56
        d+=''.join(f'a{r:.2f} {r:.2f} 0 0 1 {ux*s:.2f} {uy*s:.2f}' for _ in range(n))
    return d+'z'
def tx(x,y,lines,size=12,col='#e11d2a',w=400,lh=1.22,anchor='start'):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{col}" font-weight="{w}" text-anchor="{anchor}">'+''.join(f'<tspan x="{x}" dy="{0 if i==0 else size*lh:.1f}">{l}</tspan>' for i,l in enumerate(lines))+'</text>'
def arrow(x,y,ang,col,s=9):
    a=math.radians(ang)
    p=[(x,y)]+[(x-s*math.cos(a+t),y-s*math.sin(a+t)) for t in (.36,-.36)]
    return '<path d="M'+'L'.join(f'{q[0]:.1f} {q[1]:.1f}' for q in p)+f'z" fill="{col}"/>'

RED='#e11d2a'; BLUE='#1d4ed8'; GREEN='#16a34a'   # the app's own default colours for markups
def tick(x,y,s=9):
    d=f'M{x-s} {y-.05*s:.1f}L{x-.3*s:.1f} {y+.7*s:.1f}L{x+s} {y-.8*s:.1f}'
    return f'<path d="{d}" fill="none" stroke="#fff" stroke-width="{s*.8:.1f}" stroke-linecap="round" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="{GREEN}" stroke-width="{s*.42:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'
def markups_all(count=True,callout=True):
    m=''
    # Cloud+ round the lower row of Office 1
    m+=f'<path d="{cloud(164,350,224,40)}" fill="none" stroke="{RED}" stroke-width="1.8"/>'
    m+=f'<path d="M236 397V412" stroke="{RED}" stroke-width="1.4"/>'
    m+=tx(168,425,['Row clashes with duct.','Move 300 mm to grid 1.'],12.5,RED)
    # Length: wall to the first row, Office 2 (49 units = 864 mm)
    m+=f'<path d="M541 196V245M535 196h12M535 245h12" stroke="{BLUE}" stroke-width="1.6" fill="none"/>'
    m+=f'<rect x="548" y="213" width="50" height="16" fill="#fff"/>'+tx(551,225.5,['864 mm'],12.5,BLUE)
    # Count of the downlights: a tick on each, the total beside the last one tapped
    if count:
        xs=[1240,1110,980,850,720,590,460,200,330]
        for x in xs: m+=tick(x+2,529,8)
        m+=f'<rect x="348" y="520" width="82" height="17" rx="3" fill="{GREEN}"/>'+tx(352.5,532.8,['Downlight: 9'],12.3,'#fff',700)
    # Callout at the exit light
    if callout: m+=f'<path d="M906 488H890L873 545" stroke="{RED}" stroke-width="1.5" fill="none"/>'+arrow(872,551,106,RED)
    if callout: m+=f'<rect x="906" y="476" width="172" height="23" fill="#fff" stroke="{RED}" stroke-width="1.5"/>'+tx(914,492,['Exit light: arrow to the left'],12.5,RED)
    # Run through the opening, Store to Comms (277.5 units = 4.90 m)
    m+=f'<path d="M980 377V432H1147.500V377" stroke="{BLUE}" stroke-width="2.2" fill="none" stroke-linejoin="round"/><circle cx="980" cy="377" r="3.2" fill="{BLUE}"/><circle cx="1147.500" cy="377" r="3.2" fill="{BLUE}"/>'
    m+=f'<rect x="986" y="412" width="42" height="16" fill="#fff"/>'+tx(988,424.500,['4.90 m'],12.5,BLUE)
    # Highlight
    m+='<rect x="1166" y="284" width="58" height="20" fill="#ffec5c" style="mix-blend-mode:multiply"/>'
    return m
def svg(inner,cls='mk',style=''): return f'<svg class="{cls}" viewBox="0 0 1684 1191" {style}>{inner}</svg>'

MARK='<svg viewBox="0 0 24 24"><rect width="24" height="24" rx="4" fill="#d3141f"/><path d="M5 18.500L18.500 5.500" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/><path d="M5 13v5.500h5.500" stroke="#fff" stroke-width="2.600" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
SNAPS=[('s-end','Endpoint',1),('s-mid','Midpoint',1),('s-int','Intersection',1),('s-cen','Centre',1),('s-qua','Quadrant',0),('s-per','Perpendicular',1),('s-near','Nearest',0)]
# Every tool, in the order of the person's own Revu strip: id in the app, icon, name, key, tooltip name
TOOLS=[[('select','select','Select','V',''),('lasso','lasso','Lasso','Shift+O','')],
 [('text','text','Text','T','Text box'),('hl','hl','Highlight','H',''),('pen','pen','Pen','P',''),('eraser','eraser','Eraser','Shift+E',''),('cloud','cloud','Cloud','C',''),('cloudplus','cloudplus','Cloud+','K',''),('callout','callout','Callout','Q',''),('kit','kit','Symbols','S','Symbols, stamps, signature'),('photo','photo','Image','I',''),('snip','snip','Snapshot','G','Snapshot, kept as a sticker')],
 [('line','line','Line','L',''),('arrow','arrow','Arrow','A',''),('polyline','polyline','Polyline','Shift+N',''),('rect','rect','Box','R','Box, Rectangle in Revu'),('ellipse','ellipse','Ellipse','E',''),('polygon','polygon','Polygon','Shift+P','')],
 [('path','path','Run','Alt+Shift+Q','Run, Polylength in Revu'),('area','area','Area','Alt+Shift+A',''),('dim','dim','Length','Alt+Shift+L',''),('count','tag','Count','Alt+Shift+C',''),('sketch','sketch','To scale','','Sketch to scale'),('pin','pin','Pin','N','Pin with photos')]]
def save_html(name,html):
    open(os.path.join(A,name),'w',encoding='utf8').write(html.replace('%%SPRITE%%',sprite()).replace('%%MARK%%',MARK))
def doc(title,css,body,dark=False):
    return f'''<!DOCTYPE html>
<html lang="en"{' data-theme="dark"' if dark else ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,viewport-fit=cover"><title>{title}</title>
<style>{TOKENS}{css}</style></head><body>%%SPRITE%%
{body}
</body></html>'''
