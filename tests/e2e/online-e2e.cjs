// Two browsers play an online game through a running server.
// usage: node tests/e2e/online-e2e.cjs <base url> <outdir> [maxSeconds] [scenario]
// (normally run through: npm run e2e:online)
const { chromium } = require('playwright');
let counters = 0;
const [base, out, maxS, scenario] = [process.argv[2], process.argv[3], Number(process.argv[4] || 600), process.argv[5] || 'classic'];

async function autoPlay(p, label, stop) {
  // keeps answering whatever the page asks, like the offline playthrough scripts
  let actions = 0;
  while (!stop()) {
    await p.waitForTimeout(80);
    try {
      if (await p.$('.modal')) {
        const txt = (await p.textContent('.modal h3').catch(() => '')) || '';
        if (/wins|Victory/.test(txt)) return { actions, over: true };
        if (/Discard|Gold/.test(txt)) {
          for (let k = 0; k < 40; k++) {
            const btns = await p.$$('.pick .plus');
            if (!btns.length) break;
            await btns[k % btns.length].click().catch(() => {});
            if (!(await p.$eval('#ok', (x) => x.disabled).catch(() => true))) break;
          }
          await p.click('#ok', { timeout: 2000 }).catch(() => {});
          actions++;
          continue;
        }
        if (/offers a trade/.test(txt)) {
          const r = Math.random();
          if (r < 0.3) {
            // answer with a counter-offer (the picker starts from the offer, so it is valid)
            await p.click('#ctr', { timeout: 2000 }).catch(() => {});
            await p.click('#send:not([disabled])', { timeout: 2000 }).catch(() => p.click('#back').catch(() => {}));
            counters++;
          } else await p.click(r < 0.65 ? '#no' : '#yes:not([disabled])', { timeout: 2000 }).catch(() => p.click('#no').catch(() => {}));
          actions++;
          continue;
        }
        if (/Counter-offer to/.test(txt)) { await p.click('#send:not([disabled])', { timeout: 2000 }).catch(() => p.click('#back').catch(() => {})); continue; }
        if (/Your offer/.test(txt)) { await p.waitForTimeout(400); await p.click('#cancel', { timeout: 2000 }).catch(() => {}); continue; }
        if (/Steal/.test(txt)) { await p.click('.choice', { timeout: 2000 }).catch(() => {}); actions++; continue; }
        await p.keyboard.press('Escape');
        await p.click('#close, #ok', { timeout: 1000 }).catch(() => {});
        continue;
      }
      const hl = await p.$('.hl');
      if (hl) { await hl.click({ force: true }).catch(() => {}); actions++; continue; }
      if (await p.$('#b-roll:not([disabled])')) { await p.click('#b-roll').catch(() => {}); actions++; continue; }
      if (await p.$('#b-set:not([disabled])')) { await p.click('#b-set').catch(() => {}); continue; }
      if (await p.$('#b-city:not([disabled])')) { await p.click('#b-city').catch(() => {}); continue; }
      if (await p.$('#b-road:not([disabled])') && Math.random() < 0.3) { await p.click('#b-road').catch(() => {}); continue; }
      if (await p.$('#b-dev:not([disabled])')) { await p.click('#b-dev').catch(() => {}); actions++; continue; }
      if (await p.$('#b-trade:not([disabled])') && Math.random() < 0.05) {
        // offer 1 of my most plentiful card for 1 of something else, to the table
        await p.click('#b-trade');
        await p.waitForTimeout(150);
        const plus = await p.$$('#give .plus');
        const want = await p.$$('#get .plus');
        if (plus.length && want.length) {
          await plus[Math.floor(Math.random() * plus.length)].click().catch(() => {});
          await want[Math.floor(Math.random() * want.length)].click().catch(() => {});
          await p.click('#ask:not([disabled])', { timeout: 1000 }).catch(() => {});
        }
        await p.waitForTimeout(300);
        continue;
      }
      if (await p.$('#b-end:not([disabled])')) { await p.click('#b-end').catch(() => {}); actions++; continue; }
    } catch (e) {
      /* the page changed under us: try again */
    }
  }
  return { actions, over: false };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const mk = async (who) => {
    const ctx = await b.newContext({ viewport: { width: 1400, height: 860 } });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errors.push(`${who} console: ${m.text()}`));
    return p;
  };
  const dad = await mk('dad');
  const son = await mk('son');
  await dad.goto(base);
  await dad.waitForTimeout(400);
  await dad.fill('#pname', 'Dad');
  await dad.click(`label:has(input[value=${scenario}])`);
  await dad.click('#oppcount button[data-v="2"]');
  await dad.selectOption('select[data-i="0"][data-k="kind"]', 'person');
  await dad.$eval('#speed', (el) => { el.value = '100'; el.dispatchEvent(new Event('input')); });
  await dad.click('#ocreate');
  await dad.waitForSelector('.lobby .code', { timeout: 10000 });
  const code = (await dad.textContent('.lobby .code')).trim();
  await dad.screenshot({ path: `${out}/1-lobby-host.png` });
  // the son opens the share link, picks a character and joins
  await son.goto(`${base}/join/${code}`);
  await son.waitForTimeout(400);
  await son.fill('#pname', 'Son');
  await son.click('.char[data-a="dorian"]');
  await son.$eval('#speed', (el) => { el.value = '100'; el.dispatchEvent(new Event('input')); });
  const prefilled = await son.$eval('#ocode', (x) => x.value);
  await son.click('#ojoin');
  await son.waitForSelector('.lobby', { timeout: 10000 });
  await son.fill('#lchat', 'Hi Dad!');
  await son.click('#lsend');
  await dad.waitForSelector('#lstart:not([disabled])', { timeout: 10000 });
  await dad.waitForTimeout(300);
  await dad.screenshot({ path: `${out}/2-lobby-ready.png` });
  await dad.click('#lstart');
  await dad.waitForSelector('#board', { timeout: 10000 });
  await son.waitForSelector('#board', { timeout: 10000 });
  await son.waitForTimeout(500);
  await son.screenshot({ path: `${out}/3-game-son.png` });
  const end = Date.now() + maxS * 1000;
  let over = false;
  const stop = () => over || Date.now() > end;
  let midShot = false;
  const watcher = (async () => {
    while (!stop()) {
      await dad.waitForTimeout(1000);
      const t = await dad.textContent('#status').catch(() => '');
      if (/wins/.test(t || '')) over = true;
      if (!midShot && Date.now() > end - maxS * 1000 + 60000) {
        midShot = true;
        await dad.screenshot({ path: `${out}/4-mid-dad.png` });
        await son.screenshot({ path: `${out}/4-mid-son.png` });
      }
    }
  })();
  const [r1, r2] = await Promise.all([autoPlay(dad, 'dad', stop), autoPlay(son, 'son', stop)]);
  over = true;
  await watcher;
  await dad.screenshot({ path: `${out}/5-end-dad.png` });
  const status = await dad.textContent('#status').catch(() => '');
  console.log(JSON.stringify({ code, prefilled, counters, dadActions: r1.actions, sonActions: r2.actions, status: status.trim(), errors: errors.slice(0, 10) }));
  await b.close();
  process.exitCode = errors.length || !/wins/.test(status) ? 1 : 0;
})();
