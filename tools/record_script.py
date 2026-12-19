# 录制草稿关卡的两人演示：python3 tools/record_script.py 关卡序号 人数 输出目录
import asyncio, sys, base64, os
from playwright.async_api import async_playwright
LV = int(sys.argv[1]); N = int(sys.argv[2]); OUT = sys.argv[3]
os.makedirs(OUT, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        c = await b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
        pg = await c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        # 虚拟时钟：动画按录制帧推进，而不是按真实时间
        await pg.add_init_script("localStorage.setItem('ys_tut2','1'); window.__vt = 0; performance.now = () => window.__vt;")
        await pg.goto('http://localhost:3995/?draft')
        await pg.add_script_tag(path='/home/claude/rope-game/test/script_bot.js')
        await pg.add_script_tag(path='/home/claude/rope-game/test/scripts.js')
        await pg.evaluate(f"__demo.startScript({N},{LV})")
        i, tail, st = 0, None, None
        while i < 30 * 200:
            st = await pg.evaluate("""() => { const r = __demo.advance(2); window.__vt += 1000 / 30; __demo.renderAt(window.__vt, true);
              return Object.assign(r, { img: document.getElementById('cv').toDataURL('image/jpeg', 0.86) }); }""")
            open(f'{OUT}/f{i:05d}.jpg', 'wb').write(base64.b64decode(st['img'].split(',', 1)[1]))
            i += 1
            if st['phase'] in ('clear', 'done') or st['level'] != LV: tail = tail or i
            if tail and i - tail > 50: break
        open(f'{OUT}/tail.txt', 'w').write(str(tail or i))
        print('frames', i, 'tail', tail, {k: v for k, v in st.items() if k != 'img'}, errs[:3])
        await b.close()
asyncio.run(main())
