// 한 판을 자동 조종으로 끝까지 돌려 보고 초당 그림 수를 잰다.  node tools/smoke.cjs [주소] [그림 폴더]
// 그래픽 장치는 ANGLE=d3d11(기본, 실제 GPU) 또는 ANGLE=swiftshader(소프트웨어)
const { chromium } = require('./pw.cjs');
const path = require('node:path');

const BASE = process.argv[2] || 'http://localhost:5174/';
const OUT = process.argv[3];
const CASES = [
  { name: 'phone-1', w: 390, h: 844, opps: [10] },
  { name: 'phone-3', w: 360, h: 740, opps: [10, 14, 21] },
  { name: 'laptop-2', w: 1366, h: 768, opps: [10, 19] },
];

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: [`--use-angle=${process.env.ANGLE || 'd3d11'}`, '--enable-unsafe-swiftshader'] });
  let failed = false;
  for (const c of CASES) {
    const context = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: 2, isMobile: c.w < 600, hasTouch: c.w < 600 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(opps => localStorage.setItem('uhd-five-bell', JSON.stringify({ opps, level: 2, sound: true, seen: false })), c.opps);
    await page.goto(BASE + '?debug=1&auto=1&speed=5', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
    const shot = async tag => OUT && page.screenshot({ path: path.join(OUT, `${c.name}-${tag}.png`) });
    await shot('menu');
    await page.click('.go');
    await page.click('.how .go');
    await page.waitForFunction('window.__game.mode === "play"');
    const fps = await page.evaluate(() => new Promise(done => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else done(Math.round(n / 3)); }; requestAnimationFrame(f); }));
    await page.waitForFunction('window.__game.m.t > 14');
    await shot('play');
    await page.waitForFunction('window.__game.mode === "over"', null, { timeout: 240000 });
    await page.waitForSelector('.result', { timeout: 20000 });
    await shot('result');
    const info = await page.evaluate(() => { const m = window.__game.m; return { t: Math.round(m.t), ranks: m.ranks, bells: m.stats.bells, cards: m.seats.map(s => s.deck.length) }; });
    console.log(c.name, `${fps}fps`, JSON.stringify(info), errors.length ? '오류: ' + errors.join(' | ') : '오류 없음');
    if (errors.length) failed = true;
    await context.close();
  }
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
