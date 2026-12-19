# 两个浏览器联机，A 一直往右跑，在 B 的画面上测 A 的动作是否连贯
# 用法：先用 LAG_MS / JITTER_MS 启动服务器，再运行本脚本
import asyncio, json, sys, statistics
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3996/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctxs = [await b.new_context(viewport={'width': 1280, 'height': 720}) for _ in range(2)]
        A, B = [await c.new_page() for c in ctxs]
        for pg in (A, B): await pg.add_init_script("localStorage.setItem('ys_tut2','1')")
        await A.goto(URL); await A.fill('#name', 'A'); await A.fill('#pass', 't'); await A.click('#btnCreate')
        await A.wait_for_function("window.__game.room && window.__game.room.code")
        code = await A.evaluate("window.__game.room.code")
        await B.goto(URL); await B.fill('#name', 'B'); await B.fill('#joinCode', code); await B.click('#btnJoin')
        await B.wait_for_function("window.__game.room && window.__game.room.players.length === 2")
        await A.click('#btnStart')
        await B.wait_for_function("window.__game.view && window.__game.view.ph === 'play'", timeout=20000)
        await A.wait_for_timeout(1500)
        aid = await A.evaluate("window.__game.myId")
        await A.keyboard.down('ArrowRight')
        # 在 B 上每帧记录 A 的显示位置；在 A 上记录自己的显示位置
        rec = """(id) => new Promise(res => { const xs = []; const f = () => { const v = window.__game.view; const p = v && v.players.find(q => q.id === id); xs.push(p ? p.x : null); if (xs.length < 420) requestAnimationFrame(f); else res(xs); }; requestAnimationFrame(f); })"""
        xb, xa = await asyncio.gather(B.evaluate(rec, aid), A.evaluate(rec, aid))
        await A.keyboard.up('ArrowRight')
        def stats(xs):
            d = [xs[i+1] - xs[i] for i in range(len(xs) - 1) if xs[i] is not None and xs[i+1] is not None]
            while d and abs(d[0]) < 0.01: d.pop(0)   # 去掉开始移动之前的静止帧
            mv = [x for x in d if abs(x) > 0.01]
            stall = sum(1 for x in d if abs(x) < 0.01)
            jump = max(abs(x) for x in d) if d else 0
            return f'帧数 {len(d)}  静止帧 {stall}  最大单帧位移 {jump:.1f}px  位移标准差 {statistics.pstdev(d):.2f}'
        print('B 看到的 A：', stats(xb))
        print('A 看到的自己：', stats(xa))
        await b.close()
asyncio.run(main())
