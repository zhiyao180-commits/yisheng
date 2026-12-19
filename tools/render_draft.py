import json, sys, os
from PIL import Image, ImageDraw, ImageFont
L = json.load(open(sys.argv[1])); out = sys.argv[2]
FR = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
FB = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
if not os.path.exists(FB): FB = FR
f_t = ImageFont.truetype(FB, 30, index=2); f_s = ImageFont.truetype(FR, 18, index=2); f_x = ImageFont.truetype(FR, 14, index=2)
S = 14
BG=(220,231,245); SOL=(58,77,99); TOP=(111,135,163); SPK=(255,69,58); KEY=(255,204,0); DOOR=(28,28,30)
PLATE=(255,159,10); GATE=(142,142,147); FLAG=(52,199,89); TXT=(28,28,30); SUB=(110,110,115)
W = max(l['w'] for l in L) * S + 80
blocks=[]
for i,l in enumerate(L):
    w,h=l['w']*S,l['h']*S
    TH=[((143,216,255),(231,150,90),(82,211,107)),((255,194,214),(155,123,255),(255,210,63)),((127,219,255),(244,185,124),(255,226,122)),((255,235,128),(91,116,255),(159,176,255)),((201,184,255),(51,196,201),(158,242,232)),((58,35,115),(255,94,146),(255,208,225))][(l.get('_idx',i))%6]
    BGc,SOLc,TOPc=TH
    im=Image.new('RGB',(w,h),BGc); d=ImageDraw.Draw(im)
    g=[list(r) for r in l['grid']]
    for vi,var in enumerate(l.get('variants',[])):
        for x,y,c in var['cells']: g[y][x]=c
    g=[''.join(r) for r in g]
    for y,row in enumerate(g):
        for x,c in enumerate(row):
            X,Y=x*S,y*S
            if c=='#':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=SOLc)
                if y==0 or g[y-1][x] not in '#': d.rectangle([X,Y,X+S-1,Y+3],fill=TOPc)
            elif c=='^':
                d.polygon([(X+1,Y+S-1),(X+S//2,Y+3),(X+S-2,Y+S-1)],fill=SPK)
            elif c=='v':
                d.polygon([(X+1,Y),(X+S//2,Y+S-4),(X+S-2,Y)],fill=SPK)
            elif c=='C':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(160,120,84)); d.line([X+3,Y+2,X+7,Y+7,X+5,Y+S-2],fill=(90,62,40),width=1)
            elif c=='X':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=SOLc); d.rectangle([X,Y,X+S-1,Y+S-1],outline=(255,69,58),width=1)
            elif c=='H':
                d.rectangle([X+1,Y+1,X+S-2,Y+S-2],outline=(94,92,230),width=1); d.text((X+S//2,Y+S//2),'?',font=f_x,fill=(94,92,230),anchor='mm')
            elif c=='P':
                d.line([X+1,Y+S-1,X+S-2,Y+S-1],fill=SPK,width=2)
                for k in (3,7,11): d.line([X+k,Y+S-2,X+k,Y+S-6],fill=(255,150,140),width=1)
            elif c=='W':
                d.rectangle([X,Y,X+S-1,Y+5],fill=(120,160,190)); d.line([X,Y+5,X+S-1,Y+5],fill=(70,100,130))
            elif c=='s':
                d.rectangle([X+2,Y+S-4,X+S-3,Y+S-1],fill=(200,200,205)); d.rectangle([X+1,Y+S-9,X+S-2,Y+S-5],fill=(255,59,48)); d.rectangle([X+1,Y+S-11,X+S-2,Y+S-9],fill=(255,255,255))
            elif c=='T':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(99,99,102)); d.polygon([(X+2,Y+S-1),(X+S//2,Y+S+4),(X+S-3,Y+S-1)],fill=SPK)
            elif c in '<>':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(72,72,74))
                ax = X+3 if c=='>' else X+S-4; bx = X+S-4 if c=='>' else X+3
                d.line([ax,Y+S//2,bx,Y+S//2],fill=(255,214,10),width=2); d.line([bx,Y+S//2,(bx-4 if c=='>' else bx+4),Y+3],fill=(255,214,10),width=2)
            elif c=='K':
                d.ellipse([X+2,Y+3,X+8,Y+9],outline=KEY,width=2); d.rectangle([X+7,Y+5,X+13,Y+7],fill=KEY)
            elif c=='D':
                d.rectangle([X,Y-S,X+S-1,Y+S-1],fill=(72,72,74)); d.ellipse([X+4,Y-6,X+9,Y-1],fill=KEY); d.rectangle([X+5,Y-2,X+8,Y+4],fill=KEY)
            elif c=='G':
                d.rectangle([X+6,Y-S,X+7,Y+S-1],fill=(142,142,147)); d.rectangle([X-1,Y-S-12,X+S,Y-S+1],fill=(255,255,255),outline=TXT); d.text((X+S//2,Y-S-5),'5',font=f_x,fill=(10,132,255),anchor='mm')
            elif c=='F':
                d.rectangle([X+3,Y-S+2,X+4,Y+S-1],fill=TXT); d.polygon([(X+5,Y-S+2),(X+13,Y-S+6),(X+5,Y-S+10)],fill=FLAG)
            elif c=='-':
                d.line([X,Y+S//2,X+S,Y+S//2],fill=(190,190,200),width=3)
            elif c=='Z':
                d.rectangle([X,Y,X+S-1,Y+3],fill=(120,120,128)); d.polygon([(X+1,Y+3),(X+S//2,Y+S-1),(X+S-2,Y+3)],fill=SPK)
                for k in range(1,4): d.point((X+S//2,Y+S+k*4),fill=SPK)
            elif c=='=':
                d.rectangle([X,Y+3,X+S-1,Y+S-1],fill=(255,96,40)); d.line([X,Y+3,X+S-1,Y+3],fill=(255,190,60),width=2)
            elif c=='~':
                d.rectangle([X,Y+3,X+S-1,Y+S-1],fill=(40,150,255)); d.line([X,Y+3,X+S-1,Y+3],fill=(160,220,255),width=2)
            elif c=='%':
                d.rectangle([X,Y+3,X+S-1,Y+S-1],fill=(120,210,60)); d.line([X,Y+3,X+S-1,Y+3],fill=(200,250,120),width=2)
            elif c=='!':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(255,255,255),outline=(60,60,60)); d.text((X+S//2,Y+S//2),'!',font=f_x,fill=(230,60,60),anchor='mm')
            elif c=='1':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(255,200,0),outline=(200,140,0))
            elif c=='2':
                for k in range(0,S,4): d.line([X+k,Y,X+k+2,Y],fill=(170,100,255)); d.line([X+k,Y+S-1,X+k+2,Y+S-1],fill=(170,100,255)); d.line([X,Y+k,X,Y+k+2],fill=(170,100,255)); d.line([X+S-1,Y+k,X+S-1,Y+k+2],fill=(170,100,255))
            elif c=='O':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(196,140,80),outline=(120,80,40)); d.line([X,Y,X+S-1,Y+S-1],fill=(120,80,40)); d.line([X+S-1,Y,X,Y+S-1],fill=(120,80,40))
            elif c=='M':
                d.rectangle([X-2,Y,X+S+1,Y+S+2],fill=(130,135,150),outline=(70,70,80)); d.rectangle([X+2,Y+5,X+4,Y+7],fill=(20,20,20)); d.rectangle([X+S-5,Y+5,X+S-3,Y+7],fill=(20,20,20))
                d.line([X+S//2,Y+S+3,X+S//2,Y+S+14],fill=(130,135,150),width=1)
            elif c.islower() and c in l['links'] and l['links'][c].get('mode')=='lever':
                d.line([X+S//2,Y+S-1,X+S-3,Y+3],fill=(90,90,90),width=2); d.ellipse([X+S-6,Y,X+S-1,Y+5],fill=(255,59,48)); d.rectangle([X+2,Y+S-3,X+S-3,Y+S-1],fill=(90,90,90))
            elif c.islower() and c in l['links'] and l['links'][c].get('elem'):
                col=(255,96,40) if l['links'][c]['elem']=='fire' else (40,150,255)
                d.rectangle([X+1,Y+S-4,X+S-2,Y+S-1],fill=col)
            elif c.isupper() and c.lower() in l['links'] and (l['links'][c.lower()].get('elem') or l['links'][c.lower()].get('mode')=='lever'):
                lk=l['links'][c.lower()]; col=(255,96,40) if lk.get('elem')=='fire' else (40,150,255) if lk.get('elem')=='ice' else (90,90,90)
                if lk.get('mode')=='open': d.rectangle([X+3,Y,X+S-4,Y+S-1],fill=col)
                else: d.rectangle([X,Y,X+S-1,Y+4],fill=col)
            elif c=='N':
                d.rectangle([X,Y,X+S-1,Y+4],fill=(255,120,170)); 
                for k in range(1,S,4): d.line([X+k,Y+5,X+k+2,Y+8],fill=(255,120,170))
            elif c in 'qr':
                d.rectangle([X+1,Y+S-4,X+S-2,Y+S-1],fill=(0,190,200)); d.polygon([(X+8,Y+1),(X+4,Y+7),(X+7,Y+7),(X+5,Y+11),(X+10,Y+5),(X+7,Y+5)],fill=(0,160,170))
            elif c in 'QR':
                d.rectangle([X+3,Y,X+S-4,Y+S-1],fill=(0,190,200))
            elif c=='j':
                d.rectangle([X+1,Y+S-4,X+S-2,Y+S-1],fill=(150,90,255)); d.text((X+S//2,Y+S-12),'全',font=f_x,fill=(150,90,255),anchor='mm')
            elif c=='J':
                d.rectangle([X,Y,X+S-1,Y+S-1],outline=(150,90,255),width=1)
            elif c=='u':
                d.rectangle([X,Y,X+S-1,Y+S-1],fill=(255,255,255),outline=(255,120,40),width=2); d.line([X+3,Y+3,X+S-4,Y+S-4],fill=(255,120,40),width=1)
            elif c.islower() and c in l['links']:
                lk=l['links'][c]; mode=lk.get('mode','gate')
                d.rectangle([X+1,Y+S-4,X+S-2,Y+S-1],fill=(0,170,120) if mode=='exact' else PLATE)
                if mode=='exact': n='='+str(lk['reqN']['2'])+'/'+str(lk['reqN']['6'])
                elif mode=='latch': n='踩'
                else: n=lk.get('req',1); n = '全' if n=='all' else n
                d.text((X+S//2,Y+S-12),str(n),font=f_x,fill=(0,140,100) if mode=='exact' else PLATE,anchor='mm')
            elif c.isupper() and c.lower() in l['links']:
                mode=l['links'][c.lower()].get('mode','gate')
                if mode=='open':
                    d.rectangle([X+3,Y,X+S-4,Y+S-1],fill=GATE)
                    for k in range(0,S,6): d.line([X+3,Y+k,X+S-4,Y+k+3],fill=(99,99,102))
                else:
                    d.rectangle([X,Y,X+S-1,Y+S-1],outline=PLATE,width=1)
    RED=(255,45,85)
    def tag(x,y,t,col=RED):
        tw=int(d.textlength(t,font=f_x))+8; d.rectangle([x,y,x+tw,y+16],fill=col); d.text((x+4,y+8),t,font=f_x,fill=(255,255,255),anchor='lm')
    def dash_rect(x0,y0,x1,y1,col):
        for k in range(int(x0),int(x1),8): d.line([k,y0,min(k+4,x1),y0],fill=col,width=2); d.line([k,y1,min(k+4,x1),y1],fill=col,width=2)
        for k in range(int(y0),int(y1),8): d.line([x0,k,x0,min(k+4,y1)],fill=col,width=2); d.line([x1,k,x1,min(k+4,y1)],fill=col,width=2)
    def trig_mark(tx,ty):
        X=tx*S+S//2; Y=ty*S; d.polygon([(X-5,Y-1),(X+5,Y-1),(X,Y-9)],fill=RED)
    for c in l.get('collapses',[]):
        dash_rect(c['x1']*S,c['y']*S-2,(c['x2']+1)*S,(c['y']+1)*S+1,RED); trig_mark(c['trig'],c['y'])
    for c in l.get('crushes',[]):
        x0,x1=c['x1']*S,(c['x2']+1)*S; y1=(c['y2']+1)*S
        dash_rect(x0,y1,x1,y1+c['dy']*S,RED)
        for k in range(x0+10,x1-4,24): d.line([k,y1+2,k,y1+c['dy']*S-4],fill=RED,width=2); d.polygon([(k-4,y1+c['dy']*S-8),(k+4,y1+c['dy']*S-8),(k,y1+c['dy']*S-2)],fill=RED)
        trig_mark(c['trig'],14 if l['h']<30 else c['y2']+c['dy']+1)
    for f in l.get('fakeflags',[]):
        X,Y=f['x']*S,f['y']*S; d.rectangle([X+3,Y-S+2,X+4,Y+S-1],fill=TXT); d.polygon([(X+5,Y-S+2),(X+13,Y-S+6),(X+5,Y-S+10)],fill=FLAG)
        d.line([X-1,Y-S-2,X+14,Y+2],fill=RED,width=2); d.line([X+14,Y-S-2,X-1,Y+2],fill=RED,width=2)
    for f in l.get('fakegoals',[]):
        X,Y=f['x']*S,f['y']*S
        d.rectangle([X+6,Y-S,X+7,Y+S-1],fill=(142,142,147)); d.rectangle([X-1,Y-S-12,X+S,Y-S+1],fill=(255,255,255),outline=TXT); d.text((X+S//2,Y-S-5),'5',font=f_x,fill=(10,132,255),anchor='mm')
        d.line([X+S//2,Y+S+2,X+S//2,Y+S+30],fill=RED,width=2); d.polygon([(X+S//2-5,Y+S+26),(X+S//2+5,Y+S+26),(X+S//2,Y+S+34)],fill=RED)
        tag(X+S+4,Y-S-12,'假')
    for pz in l.get('pistons',[]):
        X,Y,ww,hh=pz['x']*S,pz['y']*S,pz['w']*S,pz['h']*S; X2,Y2=X+pz['dx']*S,Y+pz['dy']*S
        dash_rect(min(X,X2),min(Y,Y2),max(X,X2)+ww,max(Y,Y2)+hh,(120,120,140))
        d.rectangle([X,Y,X+ww-1,Y+hh-1],fill=(110,115,130),outline=(60,60,70))
        d.line([X+ww//2,Y+hh//2,X2+ww//2,Y2+hh//2],fill=(60,60,70),width=1)
    for sw in l.get('sweeps',[]):
        X=sw['trig']*S; d.line([X,h-6,X+160,h-6],fill=(255,120,40),width=4); d.polygon([(X+160,h-12),(X+172,h-6),(X+160,h)],fill=(255,120,40))
        d.text((X+6,h-22),'身后塌陷开始 '+str(sw['speed'])+' 格/秒',font=f_x,fill=(200,80,20),anchor='lm'); trig_mark(sw['trig'],sw.get('y',14))
    for ch in l.get('chasers',[]):
        X=ch['x']*S; d.rectangle([X,0,X+8,h],fill=RED)
        for k in range(0,h,10): d.polygon([(X+8,k),(X+16,k+5),(X+8,k+10)],fill=RED)
        d.text((X+40,24),'→ 追刺 '+str(ch['speed'])+' 格/秒',font=f_s,fill=RED,anchor='lm'); trig_mark(ch['trig'],14)
    for dp in l.get('drops',[]):
        if dp['trig'].startswith('stand'): tag(dp['x1']*S-40,dp['y']*S+S+30,'站 4/4/3.5/3/3 秒就掉（2–6 人）')
    for cg in l.get('cages',[]):
        X,Y,ww,hh=cg['x']*S,cg['y']*S,cg['w']*S,cg['h']*S; X2,Y2=X+cg['dx']*S,Y+cg['dy']*S
        d.line([X+ww//2,Y-14,X2+ww//2,Y2-14],fill=(200,200,210),width=2)
        if cg['dy']==0: d.line([X+ww//2,0,X+ww//2,Y-14],fill=(200,200,210),width=1)
        dash_rect(X2,Y2,X2+ww,Y2+hh,(255,90,80))
        d.rectangle([X,Y,X+ww,Y+hh],outline=(235,60,50),width=4)
        lab={'all':'全','half':'半','rest':'余'}[cg['need']]
        d.ellipse([X+ww//2-11,Y-24,X+ww//2+11,Y-2],fill=(255,255,255),outline=(235,60,50),width=2); d.text((X+ww//2,Y-13),lab,font=f_x,fill=(235,60,50),anchor='mm')
    for bl in l.get('balls',[]):
        cx,cy=bl['x']*S+S//2,bl['y']*S+S//2
        import math
        pts=[]
        for k in range(16):
            r=10 if k%2==0 else 5; a=k*math.pi/8; pts.append((cx+r*math.cos(a),cy+r*math.sin(a)))
        d.polygon(pts,fill=(110,110,120))
    for pl in l.get('pillars',[]):
        X,Y=pl['x']*S,pl['y']*S
        dash_rect(X,Y-pl['h']*S,X+S,Y+S,(120,120,140)); d.rectangle([X,Y,X+S-1,Y+S-1],fill=(110,115,130))
        for k in range(0,pl['h']*S,6): d.line([X+S//2-4,Y-k,X+S//2+4,Y-k-3],fill=(110,115,130))
    for e in l.get('enemies',[]):
        y0=e['y']*S; d.line([e['x1']*S,y0+S-2,(e['x2']+1)*S,y0+S-2],fill=(200,60,60),width=1)
        cx=(e['x1']+e['x2']+1)*S//2; d.ellipse([cx-7,y0,cx+7,y0+S],fill=(170,90,50)); d.rectangle([cx-4,y0+4,cx-2,y0+6],fill=(255,255,255)); d.rectangle([cx+2,y0+4,cx+4,y0+6],fill=(255,255,255))
        d.text((cx,y0-6),'◀ ▶',font=f_x,fill=(200,60,60),anchor='mm')
    for fb in l.get('firebars',[]):
        cx,cy=fb['x']*S+S//2,fb['y']*S+S//2; r=fb['len']*S
        d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=(255,140,0),width=1)
        for k in range(fb['len']+1): d.ellipse([cx+k*S-4,cy-4,cx+k*S+4,cy+4],fill=(255,110,0))
    for cn in l.get('cannons',[]):
        X,Y=cn['x']*S,cn['y']*S; d.rectangle([X-2,Y,X+S+1,Y+S-1],fill=(40,40,48)); d.ellipse([X-10,Y+3,X-2,Y+S-3],fill=(40,40,48))
        for k in range(1,4): d.ellipse([X-10-k*28,Y+4,X-4-k*28,Y+S-4],outline=(40,40,48))
    if l.get('lava'):
        yb=h-1; d.rectangle([0,yb-24,w,yb],fill=(255,96,40)); d.text((w//2,yb-36),'▲ 熔岩上涨 ▲',font=f_s,fill=(255,96,40),anchor='mm')
    VC=[(255,45,140),(0,150,255),(255,140,0),(40,180,90)]
    for vi,var in enumerate(l.get('variants',[])):
        xs=[c[0] for c in var['cells']]; ys=[c[1] for c in var['cells']]; col=VC[vi%len(VC)]
        x0,y0,x1,y1=min(xs)*S-3,min(ys)*S-3,(max(xs)+1)*S+2,(max(ys)+1)*S+2
        for k in range(x0,x1,8): d.line([k,y0,min(k+4,x1),y0],fill=col,width=2); d.line([k,y1,min(k+4,x1),y1],fill=col,width=2)
        for k in range(y0,y1,8): d.line([x0,k,x0,min(k+4,y1)],fill=col,width=2); d.line([x1,k,x1,min(k+4,y1)],fill=col,width=2)
        lab = f"{var['min']}人" if var['min']==var['max'] else (f"{var['min']}人+" if var['max']>=6 else f"{var['min']}–{var['max']}人")
        tw=int(d.textlength(lab,font=f_x))+8
        used=l.setdefault('_lab',[])
        while any(abs(ux-x0)<tw+6 and abs(uy-y0)<18 for ux,uy in used): y0-=19
        used.append((x0,y0)); d.rectangle([x0,y0-17,x0+tw,y0-1],fill=col); d.text((x0+4,y0-9),lab,font=f_x,fill=(255,255,255),anchor='lm')
    for k,lim in l.get('weights',{}).items():
        k=int(k); wx,wy=k%l['w'],k//l['w']; n=1
        while wx+n<l['w'] and g[wy][wx+n]=='W': n+=1
        d.text((wx*S+n*S//2,wy*S-10),f'≤{lim}人',font=f_x,fill=(70,100,130),anchor='mm')
    for mv in l.get('movers',[]):
        x0,y0=mv['x']*S,mv['y']*S; x1,y1=(mv['x']+mv['dx'])*S,(mv['y']+mv['dy'])*S; ww=mv['w']*S
        d.rectangle([x1,y1,x1+ww-1,y1+5],outline=(52,170,220),width=1)
        d.line([x0+ww//2,y0+3,x1+ww//2,y1+3],fill=(52,170,220),width=1)
        d.rectangle([x0,y0,x0+ww-1,y0+5],fill=(52,170,220))
    sx,sy=l['spawn']['x']*S,l['spawn']['y']*S
    for k,col in enumerate([(10,132,255),(255,159,10),(48,209,88),(255,55,95),(191,90,242)]):
        d.rectangle([sx+k*3,sy+2,sx+k*3+9,sy+S-1],fill=col)
    for j,sg in enumerate(l['signs']):
        X,Y=sg['x']*S,sg['y']*S
        d.ellipse([X-9,Y-9,X+9,Y+9],fill=(255,255,255),outline=TXT)
        d.text((X,Y),str(j+1),font=f_x,fill=TXT,anchor='mm')
    blocks.append((l,im))
H = sum(b[1].height + 110 + 26*((len(b[0]['signs'])+1)//2) + 40 for b in blocks) + 150
canvas=Image.new('RGB',(W,H),(255,255,255)); d=ImageDraw.Draw(canvas)
d.text((40,40),sys.argv[3] if len(sys.argv)>3 else '一绳到底 · 关卡地图',font=f_t,fill=TXT)
leg=[('吊篮(全=全员/半=一半人)',(235,60,50)),('刺球',(110,110,120)),('落刺',SPK),('红虚线=塌陷/压顶范围，红三角=触发点',(255,45,85)),('活塞(虚框=行程)',(110,115,130)),('开关砖 !',(255,255,255)),('黄砖',(255,200,0)),('紫砖',(170,100,255)),('箱子',(196,140,80)),('拉杆',(90,90,90)),('旋转火棍',(255,110,0)),('虚线框=按人数出现',(255,45,140)),('尖刺/倒刺',SPK),('碎砖',(160,120,84)),('假地面(红框)',SOL),('隐形砖(?)',(94,92,230)),('弹出尖刺',(255,150,140)),('承重平台',(120,160,190)),('弹簧',(255,59,48)),('移动平台(细框=终点)',(52,170,220)),('传送带',(72,72,74)),('坠落陷阱',(99,99,102)),('钥匙',KEY),('锁(用钥匙开)',(72,72,74)),('终点标牌',(255,255,255)),('存档旗',FLAG),('压板',PLATE),('闸门/桥',GATE),('天平压板(=2人/6人时的要求)',(0,170,120)),('一次性地砖',(255,120,40)),('身后塌陷',(255,120,40))]
x=40; ly=95
for name,col in leg:
    wdt=int(d.textlength(name,font=f_s))+52
    if x+wdt>W-40: x=40; ly+=30
    d.rectangle([x,ly,x+14,ly+14],fill=col); d.text((x+20,ly+7),name,font=f_s,fill=SUB,anchor='lm'); x+=wdt
y=ly+50
for i,(l,im) in enumerate(blocks):
    no=l.get('_no',i+1)
    d.text((40,y),f"第 {no} 关  {l['name']}",font=f_t,fill=TXT)
    RN={'key':'持钥人','sw':'开关手'}

    sub=l['sub']+(('　身份：'+'、'.join(RN[r] for r in l['roles'])) if l.get('roles') else '')
    d.text((40+int(d.textlength(f'第 {no} 关  '+l['name'],font=f_t))+16,y+10),sub,font=f_s,fill=SUB)
    if l.get('core'):
        y+=48; d.text((40,y),'核心玩法：'+l['core'],font=f_s,fill=(255,45,140))
        y+=34
    else: y+=52
    canvas.paste(im,(40,y)); y+=im.height+12
    for j,sg in enumerate(l['signs']):
        col,row=j%2,j//2
        d.text((40+col*(W//2-20),y+row*26),f"{j+1}. {sg['text']}",font=f_s,fill=SUB)
    y+=26*((len(l['signs'])+1)//2)+40
canvas=canvas.crop((0,0,W,min(y,H))); canvas.save(out)
print(canvas.size)
