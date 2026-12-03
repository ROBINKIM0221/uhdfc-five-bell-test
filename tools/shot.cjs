// 한 주소를 열어 그림 한 장으로 찍는다.  node tools/shot.cjs <주소> <그림 파일> [가로] [세로] [기다릴 ms]
const { chromium } = require('./pw.cjs');

(async () => {
  const [url, out, w = 390, h = 844, wait = 600] = process.argv.slice(2);
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2, isMobile: +w < 600, hasTouch: +w < 600 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction('window.__ready === true', null, { timeout: 20000 }).catch(() => errors.push('준비 신호가 오지 않았다'));
  await page.waitForTimeout(+wait);
  await page.screenshot({ path: out, fullPage: url.includes('sheet=') });
  await browser.close();
  if (errors.length) { console.log('오류:\n' + errors.join('\n')); process.exitCode = 1; } else console.log('찍음', out);
})();
