/* Opens the site in a real browser and draws every kind of page, to catch a page that breaks.

   Usage:  node scripts/check_pages.js docs        (scripts/check_site.py runs this for you)

   It serves the folder on this computer only, blocks every outside address (so the test does not depend on
   other websites), and visits: every list page the site has, every art form page, and a sample of listing,
   venue, play, performer, stage, author, source work, glossary and introduction pages, in English and Japanese.
   A page fails when the code throws an error, the page stays empty, shows "Page not found", the
   "could not be loaded" message or the "Something went wrong on this page" message, or prints a programming leftover such as "undefined".
   The list of pages is read from the site itself, so a new kind of page is tested without editing this file. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(process.argv[2] || 'docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.ics': 'text/calendar; charset=utf-8' };
const missingFiles = [];
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (!p.endsWith('favicon.ico')) missingFiles.push(p);
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const BAD_TEXT = [/Page not found/, /ページが見つかりません/, /could not be loaded/, /Something went wrong on this page/, /このページを表示できませんでした/, /^\s*Loading…\s*$/, /\bundefined\b/, /\[object Object\]/, /\bNaN\b/];

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const problems = [];
  let visited = 0;

  async function session(lang, width, pick) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.route(u => !u.href.startsWith(base), r => r.abort());
    await ctx.addInitScript(l => { try { localStorage.setItem('tsg-lang', l); } catch (e) {} }, lang);
    const page = await ctx.newPage();
    let errors = [];
    page.on('pageerror', e => errors.push('code error: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console error: ' + m.text()); });
    await page.goto(base);
    try {
      await page.waitForFunction('typeof D !== "undefined" && D && D.partial === false', null, { timeout: 15000 });
    } catch (e) {
      problems.push(`[${lang}] the site did not finish loading its data files. ${errors.join(' | ')}`);
      await ctx.close(); return false;
    }
    const hashes = await page.evaluate(pick);
    if (!hashes || hashes.length < 5) { problems.push(`[${lang}] could not read the list of pages from the site code.`); await ctx.close(); return; }
    for (const h of hashes) {
      errors = [];
      const text = await page.evaluate(async hash => {
        if (location.hash !== '#' + hash) {
          // the site redraws inside its own "hashchange" handler; ours is added later, so it runs after the redraw
          await new Promise(r => { addEventListener('hashchange', r, { once: true }); location.hash = hash; });
        }
        return document.getElementById('app').innerText;
      }, h);
      visited++;
      const where = `[${lang}, ${width}px] #${h}`;
      if (text.trim().length < 10) errors.push('the page is empty');
      for (const re of BAD_TEXT) { const m = text.match(re); if (m) errors.push(`the page shows "${m[0].trim()}"`); }
      const broken = await page.evaluate(() => [...document.querySelectorAll('#app img')].filter(i => i.complete && !i.naturalWidth && i.src.startsWith(location.origin)).map(i => i.getAttribute('src')));
      if (broken.length) errors.push('picture not found: ' + broken.slice(0, 3).join(', '));
      if (errors.length) problems.push(`${where}: ${[...new Set(errors)].join('; ')}`);
    }
    await ctx.close();
  }

  // Runs inside the page: builds the list of addresses to visit from the site's own code and data.
  const full = () => {
    if (typeof V === 'undefined' || typeof PREFIX === 'undefined') return null;
    const out = Object.keys(V).filter(k => !PREFIX.includes(k) && k !== 'missing');
    for (const k of ['glossary', 'learn']) if (!out.includes(k)) out.push(k);
    const some = (arr, n, f) => { const a = arr.filter(f || (() => true)); const step = Math.max(1, Math.floor(a.length / n)); return a.filter((x, i) => i % step === 0).slice(0, n); };
    D.forms.forEach(f => out.push('art-' + f.key));
    const shown = D.listings.filter(l => l.verified);
    const byForm = {};
    shown.forEach(l => (l.forms || []).forEach(f => { (byForm[f] = byForm[f] || []).push(l); }));
    Object.values(byForm).forEach(ls => { out.push('listing-' + ls[0].id); out.push('listing-' + ls[ls.length - 1].id); });
    some(shown, 12, l => l.sales && l.sales.length).forEach(l => out.push('listing-' + l.id));
    const used = new Set(shown.map(l => l.venue));
    some(D.venues, 12, v => used.has(v.slug)).forEach(v => out.push('venue-' + v.slug));
    for (const form of [...new Set(D.plays.map(p => p.form))]) {
      some(D.plays, 4, p => p.form === form && p.synEn).forEach(p => out.push('play-' + p.id));
      some(D.plays, 2, p => p.form === form && !p.synEn).forEach(p => out.push('play-' + p.id));
    }
    for (const form of [...new Set(D.performers.map(p => p.form))]) some(D.performers, 4, p => p.form === form).forEach(p => out.push('performer-' + p.id));
    D.stages.forEach(s => out.push('stage-' + s.id));
    D.authors.forEach(a => out.push('author-' + a.id));
    D.works.forEach(w => out.push('work-' + w.id));
    some(D.glossary, 6).forEach(g => out.push('term-' + g.id));
    D.learn.forEach(c => out.push('learn-' + (c.form === 'noh' ? '' : c.form + '-') + c.n));
    return [...new Set(out)];
  };
  // A shorter round for the Japanese view and the phone layout: every list page plus a few detail pages.
  const short = () => {
    if (typeof V === 'undefined' || typeof PREFIX === 'undefined') return null;
    const out = Object.keys(V).filter(k => !PREFIX.includes(k) && k !== 'missing');
    const l = D.listings.filter(x => x.verified);
    if (l.length) out.push('listing-' + l[0].id, 'listing-' + l[l.length - 1].id, 'venue-' + l[0].venue);
    D.forms.slice(0, 4).forEach(f => out.push('art-' + f.key));
    const p = D.plays.find(x => x.synEn); if (p) out.push('play-' + p.id);
    if (D.performers[0]) out.push('performer-' + D.performers[0].id);
    if (D.stages[0]) out.push('stage-' + D.stages[0].id);
    if (D.learn[0]) out.push('learn');
    return [...new Set(out)];
  };

  try {
    // if the site cannot even start, the other two rounds would only repeat the same failure
    if (await session('en', 1280, full) !== false) {
      await session('ja', 1280, short);
      await session('en', 390, short);
    }
  } catch (e) {
    problems.push('the browser test itself stopped: ' + e.message);
  }
  await browser.close();
  server.close();
  [...new Set(missingFiles)].forEach(f => problems.push(`the site asked for a file that is not there: ${f}`));
  if (problems.length) {
    problems.slice(0, 20).forEach(p => console.log(p));
    if (problems.length > 20) console.log(`... and ${problems.length - 20} more pages with problems.`);
    console.log(`${problems.length} problems on ${visited} pages.`);
    process.exit(1);
  }
  console.log(`${visited} pages drawn in a browser (English, Japanese and phone width), none broken.`);
})();
