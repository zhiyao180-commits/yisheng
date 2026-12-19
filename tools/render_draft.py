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
            elif c in 'ab':
                d.rectangle([X+1,Y+S-4,X+S-2,Y+S-1],fill=PLATE)
                n=l['links'][c]['req']; n = '全' if n=='all' else n; d.text((X+S//2,Y+S-12),str(n),font=f_x,fill=PLATE,anchor='mm')
            elif c in 'AB':
                mode=l['links'][c.lower()]['mode']
                if mode=='open':
                    d.rectangle([X+3,Y,X+S-4,Y+S-1],fill=GATE)
                    for k in range(0,S,6): d.line([X+3,Y+k,X+S-4,Y+k+3],fill=(99,99,102))
                else:
                    d.rectangle([X,Y,X+S-1,Y+S-1],outline=PLATE,width=1)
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
H = sum(b[1].height + 70 + 26*((len(b[0]['signs'])+1)//2) + 40 for b in blocks) + 150
canvas=Image.new('RGB',(W,H),(255,255,255)); d=ImageDraw.Draw(canvas)
d.text((40,40),sys.argv[3] if len(sys.argv)>3 else '一绳到底 · 关卡地图',font=f_t,fill=TXT)
leg=[('末人桥',(255,120,170)),('开关手专用开关/门',(0,190,200)),('全员压板',(150,90,255)),('虚线框=按人数出现',(255,45,140)),('尖刺/倒刺',SPK),('碎砖',(160,120,84)),('假地面(红框)',SOL),('隐形砖(?)',(94,92,230)),('弹出尖刺',(255,150,140)),('承重平台',(120,160,190)),('弹簧',(255,59,48)),('移动平台(细框=终点)',(52,170,220)),('传送带',(72,72,74)),('坠落陷阱',(99,99,102)),('钥匙',KEY),('锁(用钥匙开)',(72,72,74)),('终点标牌',(255,255,255)),('存档旗',FLAG),('压板',PLATE),('闸门/桥',GATE)]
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
    y+=52; canvas.paste(im,(40,y)); y+=im.height+12
    for j,sg in enumerate(l['signs']):
        col,row=j%2,j//2
        d.text((40+col*(W//2-20),y+row*26),f"{j+1}. {sg['text']}",font=f_s,fill=SUB)
    y+=26*((len(l['signs'])+1)//2)+40
canvas=canvas.crop((0,0,W,min(y,H))); canvas.save(out)
print(canvas.size)
