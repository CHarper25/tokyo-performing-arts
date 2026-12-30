/* Tokyo stage guide prototype.
   One page, many views: the part of the address after # decides which view is drawn.
   All content comes from data.json, which the export script builds from the Google Sheet. */
'use strict';

// ---------- state ----------
const S = { fpOpen: '', forms: new Set(), stu: { forms: new Set(), eng: false, all: false, max: '', who: '', limit: 40 }, lang: 'en', look: 'print', preview: false, area: '', band: '', lens: new Set(),
  cal: { view: innerWidth < 720 ? 'list' : 'month', cursor: '', sales: true, sel: '' },
  plays: { q: '', form: '', theme: '', season: '', school: '', soon: false, dive: false, limit: 60 },
  people: { q: '', form: '', role: '', school: '', lnt: false, soon: false, limit: 60 },
  tlk: { kind: '', subject: '', format: '', free: false, open: false, limit: 60 },
  mus: { area: '', kind: '', theme: '', price: '', limit: 60 }, exh: { area: '', kind: '', theme: '', price: '', limit: 60 },
  follow: null, q: '', fold: {}, more: {} };
let D = null;
try { S.lang = localStorage.getItem('tsg-lang') || 'en'; S.preview = localStorage.getItem('tsg-preview') === '1'; S.look = 'print'; } catch (e) {}
{ const q = new URLSearchParams(location.search).get('look');  }

// ---------- small helpers ----------
const T = (en, ja) => (S.lang === 'ja' ? ja : en);
// A practical detail of a listing or venue (station, times, prices...). In Japanese view it is the Japanese text from
// the Sheet's "(JA)" column (field name + 'Ja'); where that is empty, the English text is shown rather than nothing.
const J = (o, k) => (S.lang === 'ja' && o[k + 'Ja']) || o[k];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = id => document.getElementById(id);
const PHONE = () => innerWidth < 720; // same width at which the style sheet switches to the phone layout
// The publish stamps this file's address with a version (app.js?v=...) and writes the same stamp into data.json.
// If the two differ, a browser is holding files from two different publishes; see loadFirst() at the end.
const MY_V = (() => { try { return new URL(document.currentScript.src).searchParams.get('v') || ''; } catch (e) { return ''; } })();
const TODAY = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // Japan time
const toDate = iso => new Date(iso + 'T00:00:00Z');
const addDays = (iso, n) => new Date(toDate(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
const okDate = iso => !!iso && !isNaN(toDate(iso)); // skips sale rows whose date is missing or malformed
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const dow = iso => (toDate(iso).getUTCDay() + 6) % 7; // 0 = Monday
const DOW = { en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], ja: ['月', '火', '水', '木', '金', '土', '日'] };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmt(iso, withYear) {
  if (!/^\d{4}-\d\d-\d\d$/.test(iso || '')) return iso || '';
  const [y, m, d] = iso.split('-').map(Number);
  return S.lang === 'ja' ? `${withYear ? y + '年' : ''}${m}月${d}日(${DOW.ja[dow(iso)]})`
    : `${DOW.en[dow(iso)]} ${d} ${MON[m - 1]}${withYear ? ' ' + y : ''}`;
}
const fmtRange = l => (l.end && l.end !== l.start ? `${fmt(l.start)} – ${fmt(l.end)}` : fmt(l.start));
const monthName = iso => { const [y, m] = iso.split('-').map(Number); return S.lang === 'ja' ? `${y}年${m}月` : `${MON[m - 1]} ${y}`; };
const yen = n => '¥' + n.toLocaleString('en-US');
// Cheapest full-price seat as shown on cards: "Free" when it costs nothing, otherwise "from ¥3,500".
const fromPrice = n => (n === 0 ? T('Free', '無料') : T(`from ${yen(n)}`, `${yen(n)}〜`));
const linkify = s => esc(s).replace(/https?:\/\/[^\s)]+/g, u => `<a href="${u}" rel="noopener">${u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}</a>`);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };

const FORMS = {
  wordless: ['Wordless shows', 'ノンバーバルショー'], magic: ['Magic and illusion', 'マジック・イリュージョン'],
  noh: ['Noh', '能'], kyogen: ['Kyogen', '狂言'], bunraku: ['Bunraku', '文楽'], gagaku: ['Gagaku and Bugaku', '雅楽・舞楽'],
  hogaku: ['Hogaku', '邦楽'], butoh: ['Butoh', '舞踏'], english: ['English-language theatre', '英語演劇'], kabuki: ['Kabuki', '歌舞伎'],
  opera: ['Opera', 'オペラ'], classical: ['Classical music', 'クラシック音楽'], university: ['University and conservatory concerts', '音楽大学の演奏会'], jazz: ['Jazz', 'ジャズ'],
  ballet: ['Ballet', 'バレエ'], dance: ['Contemporary dance', 'コンテンポラリーダンス'], buyo: ['Nihon Buyo', '日本舞踊'],
  theatre: ['Theatre (Japanese-language plays)', '演劇'], musical: ['Musical theatre', 'ミュージカル'], takarazuka: ['Takarazuka Revue', '宝塚歌劇'], puppet: ['Puppet theatre', '人形劇'], circus: ['Circus and acrobatics', 'サーカス・アクロバット'], danceshow: ['Dance shows', 'ダンスショー'],
  rakugo: ['Rakugo', '落語'], yose: ['Yose (variety hall)', '寄席'], comedy: ['Stand-up comedy (English)', 'スタンダップコメディ（英語）'], improv: ['Improv comedy', '即興コメディ'], drag: ['Drag and cabaret', 'ドラァグ・キャバレー'],
  kagura: ['Kagura', '神楽'], folk: ['Folk performing arts and festivals', '民俗芸能・祭り'], taiko: ['Taiko', '和太鼓'], livehouse: ['Live houses (indie music)', 'ライブハウス'],
  free: ['Free public-space performances', '無料の公共空間パフォーマンス'], backstage: ['Behind the scenes', '舞台裏'], other: ['Other', 'その他'] };
const GLYPH = { noh: '能', kyogen: '狂', bunraku: '文', gagaku: '雅', hogaku: '邦', butoh: '舞', english: '英', kabuki: '歌', other: '他',
  opera: 'オ', classical: '楽', university: '学', jazz: 'ジ', ballet: 'バ', dance: '踊', buyo: '舞', theatre: '劇', musical: 'ミ', takarazuka: '宝', puppet: '人', circus: '曲', danceshow: '躍',
  rakugo: '落', yose: '寄', comedy: '笑', improv: '即', drag: '粧', kagura: '神', folk: '祭', taiko: '鼓', livehouse: '音', free: '無', backstage: '裏' };
const formName = k => T(FORMS[k][0], FORMS[k][1]);
const formLabel = l => (S.lang === 'ja' ? l.forms.map(k => FORMS[k][1]).join('・') : l.formText);
// Card marks for the categories added on 27 Dec 2026 (wordless shows, magic).
Object.assign(GLYPH, { wordless: '黙', magic: '奇' });
const AREAS = { central: ['Central Tokyo (23 wards)', '東京23区'], tama: ['Tama area', '多摩地域'], kanagawa: ['Kanagawa', '神奈川'],
  saitama: ['Saitama', '埼玉'], chiba: ['Chiba', '千葉'], daytrip: ['Day trips', '日帰り圏'], nationwide: ['Elsewhere in Japan', '首都圏外（全国）'] };
// Listings outside the Tokyo area and its day trips (city ends in "(nationwide)" in the Sheet). They stay out of the date views
// unless the Area filter asks for them, so "this weekend" never offers a show on another island.
const isFar = l => (D.venueBy[l.venue] || {}).area === 'nationwide';
const farTag = l => (isFar(l) ? `<span class="badge b-far">${esc(T('Outside the Tokyo area', '首都圏外'))} · ${esc(J(l, 'city').replace(/\s*(\(nationwide\)|（全国）)/i, ''))}</span>` : '');
const LENSES = {
  english: { en: 'English support', ja: '英語サポート', test: l => l.english || l.forms.includes('english'),
    whyEn: 'Listings whose language notes mention English subtitles, an English earphone guide, English commentary, or performance in English.',
    whyJa: '英語字幕、英語イヤホンガイド、英語解説、または英語上演の記載がある公演です。' },
  students: { en: 'Student price or under ¥3,000', ja: '学生料金・3,000円以下', test: l => l.hasStudent || (l.minPrice != null && l.minPrice <= 3000),
    whyEn: 'Listings with a published student or under-25 price, or a lowest seat price of ¥3,000 or less.',
    whyJa: '学生・U25料金の記載がある公演、または最安席が3,000円以下の公演です。' },
  outdoor: { en: 'Outdoor and seasonal', ja: '野外・季節の催し', test: l => l.outdoor,
    whyEn: 'Firelit takigi Noh, and performances at temples, shrines and museums.',
    whyJa: '薪能や、寺社・美術館で行われる公演です。' } };
const SEASONS = { newyear: ['New Year', '正月'], spring: ['Spring', '春'], summer: ['Summer', '夏'], autumn: ['Autumn', '秋'], winter: ['Winter', '冬'] };
const THEMES = {
  'noh-gods': ['Gods and blessings', '神 (初番目物)', 'First-category Noh. A deity appears, blesses the land and dances. Often chosen for New Year and celebrations.', '初番目物（脇能）。神が現れて国土を祝福し、舞を舞います。正月や祝いの席でよく上演されます。'],
  'noh-warriors': ['Warrior ghosts', '武将の霊 (二番目物)', 'Second-category Noh. The ghost of a warrior, usually from the Tale of the Heike, relives his last battle and asks for prayers.', '二番目物（修羅物）。平家物語などの武将の霊が最期の戦いを語り、回向を願います。'],
  'noh-women': ['Women and elegance', '女 (三番目物)', 'Third-category Noh. Quiet, lyrical plays centred on a woman or a spirit and a slow, graceful dance.', '三番目物（鬘物）。女性や精を主人公とする、静かで優美な舞の曲です。'],
  'noh-madness': ['Madness, loss and obsession', '狂い・執心 (四番目物)', 'Fourth-category Noh, the widest group: people distracted by loss, dramas about living people, and stories of obsession.', '四番目物（雑能）。物狂い、現在物、執心物など、最も幅広い分類です。'],
  'noh-demons': ['Demons and spectacle', '鬼・霊験 (五番目物)', 'Fifth-category Noh. Fast finales with demons, goblins and other supernatural beings, traditionally closing a programme.', '五番目物（切能）。鬼や天狗などが登場する、番組の最後を飾るテンポの速い曲です。'] };

// ---------- data access ----------
const pool = () => D.listings.filter(l => S.preview || shown(l));
// A run with no closing date announced (open) stays current after the last date we know of, until a recheck moves that date on.
const upcoming = l => l.end >= TODAY || !!l.open;
// Does the run play on this day? true or false when the days are on record; null when a run of two days or more has no
// day-by-day schedule on record, so the day cannot be confirmed. One-day listings always play on their day.
function playsOn(l, d) {
  if (d < l.start || d > l.end) return false;
  if (l.start === l.end) return true;
  if (l.days === 'all') return !(l.off || []).includes(d);
  if (Array.isArray(l.days)) return l.days.includes(d);
  return l.days === 'none' ? false : null;
}
const daysKnown = l => l.start === l.end || l.days === 'all' || Array.isArray(l.days);
// What the listing page says about performance days. Empty for one-day listings.
function daysText(l) {
  if (l.start === l.end) return '';
  const list = a => a.map(d => fmt(d)).join(T(', ', '、'));
  if (l.days === 'all') return (l.off || []).length ? T(`Every day of the run except ${list(l.off)}`, `期間中毎日（休演日：${list(l.off)}）`) : T('Every day of the run', '期間中毎日');
  if (Array.isArray(l.days)) return list(l.days);
  if (l.days === 'none') return T('No fixed days. See Times.', '決まった公演日はありません。「時間」をご覧ください。');
  return T('Not confirmed. We have not read the day-by-day schedule for this run, so it may not play every day. Check the official calendar before you go.', '未確認です。日ごとの公演スケジュールを確認できていないため、休演日がある可能性があります。お出かけ前に公式カレンダーをご確認ください。');
}
const openText = l => (l.open ? T(`No closing date has been announced. Dates are known up to ${fmt(l.end, true)}.`, `終了日は未発表です。${fmt(l.end, true)}までの日程が発表されています。`) : '');
// Freshness. Every listing carries the date it was last checked against its source. An upcoming listing that has
// gone too long without a recheck first gets a "Please confirm" label, then drops out of the lists. Nothing is
// deleted: the row stays in the data, its own page still opens (with a warning), and it comes back by itself as
// soon as it is rechecked. The two limits, in days, come from the data file and are set in build/build.py.
const STALE = () => D.stale || { label: 45, hide: 60 };
const checkAge = l => (/^\d{4}-\d{2}-\d{2}/.test(l.checked || '') ? Math.round((Date.parse(TODAY) - Date.parse(l.checked.slice(0, 10))) / 864e5) : null);
// '' = fresh, 'confirm' = labelled, 'hidden' = left out of the lists. A listing with no readable check date is labelled, never hidden.
const staleState = l => { if (!upcoming(l)) return ''; const a = checkAge(l); return a == null ? 'confirm' : a > STALE().hide ? 'hidden' : a > STALE().label ? 'confirm' : ''; };
const shown = l => l.verified && staleState(l) !== 'hidden';
const staleBadge = l => (staleState(l) ? `<span class="badge b-stale">${T('Please confirm', '要確認')}</span>` : '');
// Price points: bands on the cheapest full-price seat of each listing.
const BANDS = { u3: ['Under ¥3,000', '3,000円未満', 0, 2999], b35: ['¥3,000 to ¥4,999', '3,000〜4,999円', 3000, 4999], b58: ['¥5,000 to ¥7,999', '5,000〜7,999円', 5000, 7999], o8: ['¥8,000 and up', '8,000円以上', 8000, Infinity], na: ['Price not announced', '料金未発表'] };
const inBand = (l, k) => (k === 'na' ? l.minPrice == null : l.minPrice != null && l.minPrice >= BANDS[k][2] && l.minPrice <= BANDS[k][3]);
const runDays = l => Math.round((Date.parse(l.end || l.start) - Date.parse(l.start)) / 864e5);
// Where the booking button goes. Some rows only have a ticket seller's or organiser's front page as the booking link.
// The button then goes to the event's own official page (the page the listing was checked against), which says how to book,
// and the front page is offered as a second link. With neither, the button says plainly that it is a front page.
const isFront = u => { try { const x = new URL(u); return x.pathname.length < 2 && !x.search && !/\.peatix\.com$/.test(x.hostname); } catch (e) { return false; } };
function bookTarget(l) {
  if (!l.bookUrl) return null;
  if (!isFront(l.bookUrl)) return { url: l.bookUrl, label: T('Book on the official site', '公式サイトで予約') };
  if ((l.verified || l.partly) && l.source && !isFront(l.source) && !/fan\.coocan\.jp|prtimes\.jp|instagram\.com/.test(l.source))
    return { url: l.source, label: T('How to book: official event page', '公式の公演ページで予約方法を見る'), front: l.bookUrl };
  return { url: l.bookUrl, label: T('Official site (front page)', '公式サイト（トップページ）'), frontOnly: true };
}
const bookBtn = l => { const b = bookTarget(l); return b ? `<a class="btn primary" href="${esc(b.url)}" rel="noopener">${b.label} ↗</a>` : ''; };
// Who a reduced price is for, read from the organiser's wording in the Student / under-25 text (English).
// age: an age limit of 20 or over (U25, under 30, "age 25 and under"); stu: a ticket for students;
// school: only for school pupils or under-20s; all: free for everyone. A listing can be both age and stu:
// some tickets need both, others are two separate tickets, so the price text has the last word.
const STU_KIND = { age: ['By age', '年齢で決まる'], stu: ['For students', '学生対象'], school: ['School age only', '高校生以下など'], all: ['Free for everyone', 'どなたも無料'] };
function stuKinds(l) {
  if (!l.hasStudent) return [];
  const t = (l.student || '').replace(/[^.;]*\bno (separate |other )?(student|discount)[^.;]*/gi, '');
  if (/^\s*free( for everyone)?\.?\s*$/i.test(t)) return ['all'];
  const ages = [...t.matchAll(/\bU-?(\d\d)\b|\bunder[- ](\d\d)|\bages? (\d\d) (?:and|or) (?:under|younger)|\baged (\d\d) or under|\b(\d\d) (?:and|or) (?:under|younger)|\bto age (\d\d)|\bnot for age (\d\d)/gi)].map(m => +m.slice(1).find(Boolean));
  const out = [];
  if (ages.some(a => a >= 20) || /\byouth\b/i.test(t)) out.push('age');
  if (/\bstudents?\b|\buniversity\b/i.test(t.replace(/(elementary|primary|junior high|high school)( and junior high| school)? (students|pupils)/gi, ''))) out.push('stu');
  return out.length ? out : ['school'];
}
const stuBadges = l => stuKinds(l).map(k => `<span class="badge b-who b-${k}">${T(STU_KIND[k][0], STU_KIND[k][1])}</span>`).join(' ');
const isFree = l => /\bfree\b|無料/i.test(l.student || '') || l.studentMin === 0;
function passes(l, o = {}) {
  if (S.follow && (S.follow.type === 'person' ? !l.people.includes(S.follow.id) : !l.prog.some(p => p.play === S.follow.id))) return false;
  if (S.forms.size && !l.forms.some(k => S.forms.has(k))) return false;
  if (S.area ? D.venueBy[l.venue].area !== S.area : isFar(l) && !S.follow) return false;
  if (S.band && !inBand(l, S.band)) return false;
  for (const k of S.lens) if (!o.skipLens && !LENSES[k].test(l)) return false;
  return true;
}
const visible = () => pool().filter(l => passes(l));
const statusOf = l => (l.end < TODAY && !l.open ? 'Ended' : l.status);
const STATUS = { 'Announced': ['b-ann', 'Announced', '発表済'], 'On sale': ['b-on', 'On sale', '発売中'], 'Limited availability': ['b-lim', 'Limited', '残りわずか'],
  'Sold out': ['b-sold', 'Sold out', '完売'], 'Ended': ['b-end', 'Ended', '終了'], 'Running': ['b-on', 'Running now', '上演中'], 'Cancelled': ['b-can', 'Cancelled', '中止'] };
function badge(l) { const s = STATUS[statusOf(l)] || ['b-ann', statusOf(l), statusOf(l)]; return `<span class="badge ${s[0]}">${esc(T(s[1], s[2]))}</span>` + staleBadge(l); }
// Calendar feed of sale dates, written by build/ics.py at each publish.
const FEED = 'charper25.github.io/tokyo-performing-arts/sale-dates.ics';
const KIND = { presale: ['Presale', '先行販売'], lottery: ['Lottery', '抽選'], general: ['General sale', '一般発売'] };
// ---------- one sale opening: its time, and a button that puts it in the visitor's own calendar ----------
const OPENS = { presale: ['Presale opens', '先行販売開始'], lottery: ['Lottery entry opens', '抽選受付開始'], general: ['General sale opens', '一般発売'] };
const SITE = 'https://charper25.github.io/tokyo-performing-arts/';
// "10:00 Tokyo time", or a plain statement that our source gives no time. Never a guess.
// Sellers whose own pages show the same opening time sale after sale. Used ONLY as a labelled hint when a sale's
// own page gives no time; it is never shown as a confirmed time. Each entry names the official page it was seen on.
// Add a seller here only after reading the time on at least two of its own sale pages.
const USUAL_OPEN = [
  { re: /nntt\.jac\.go\.jp/, time: '10:00', en: 'the New National Theatre box office', ja: '新国立劇場ボックスオフィス', src: 'https://www.nntt.jac.go.jp/opera/derrosenkavalier/' },
  { re: /ntj\.jac\.go\.jp/, time: '10:00', en: 'the National Theatre ticket centre', ja: '国立劇場チケットセンター', src: 'https://www.ntj.jac.go.jp/schedule/kokuritsu_s/2026/0903/' },
  { re: /ceruleantower-noh\.com|my\.bunkamura\.co\.jp/, time: '10:00', en: 'Cerulean Tower Noh Theatre (MY Bunkamura)', ja: 'セルリアンタワー能楽堂（MY Bunkamura）', src: 'https://www.ceruleantower-noh.com/lineup/2027/20270403.html' },
  // These two are the seller's own stated rule, read on its guide page.
  { re: /kageki\.hankyu\.co\.jp/, time: '10:00', en: 'the Takarazuka web ticket service (general sale)', ja: '宝塚歌劇Webチケットサービス（一般前売）', src: 'https://kageki.hankyu.co.jp/sp/guide/guide_purchase_general.html' },
  { re: /bluenote\.co\.jp/, time: '12:00', en: 'Blue Note Tokyo', ja: 'ブルーノート東京', src: 'https://www.bluenote.co.jp/jp/faq/' }];
const usualOpen = l => USUAL_OPEN.find(u => u.re.test(`${l.source || ''} ${l.bookUrl || ''}`));
const saleTime = (s, l) => {
  if (s.time) return T(`${s.time} Tokyo time`, `${s.time}（日本時間）`);
  const u = l && usualOpen(l);
  return u ? T(`time not published; ${u.en} usually opens sales at ${u.time} (not confirmed for this one)`, `時刻未掲載（${u.ja}は通常${u.time}発売開始・この公演については未確認）`)
    : T('opening time not listed', '開始時刻は未掲載');
};
const saleTimeHtml = (s, l) => `<span class="saletime${s.time ? '' : l && usualOpen(l) ? ' usual' : ' none'}">${esc(saleTime(s, l))}</span>`;
const pad2 = n => String(n).padStart(2, '0');
// Start and end of the calendar entry. With a time: 30 minutes at that Tokyo time, written in UTC (Japan is UTC+9 all year).
// Without one: an all-day entry on the sale date.
function saleSpan(s) {
  if (!s.time) return { allDay: true, a: s.date.replace(/-/g, ''), b: addDays(s.date, 1).replace(/-/g, '') };
  const t0 = Date.parse(`${s.date}T${s.time}:00+09:00`), z = t => new Date(t).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  return { allDay: false, a: z(t0), b: z(t0 + 30 * 60e3) };
}
function saleEvent(l, s) {
  const o = OPENS[s.kind], u = usualOpen(l), hint = !s.time && u ? ` (usually ${u.time}, unconfirmed)` : '', lines = [`${l.en} / ${l.ja}`,
    s.time ? `Sale opens 発売開始: ${s.date} ${s.time} (Tokyo time 日本時間)` : `Sale opens 発売開始: ${s.date}. Opening time not published for this sale; check the official page. 開始時刻は公式ページでご確認ください。`,
    !s.time && u ? `Usual time (NOT confirmed for this sale): ${u.en} usually opens sales at ${u.time} Tokyo time, as seen on ${u.src} 通常の発売開始時刻（未確認）: ${u.time}` : '',
    `Performance 公演日: ${l.start}${l.end && l.end !== l.start ? ' to ' + l.end : ''}`,
    `Venue 会場: ${l.venueEn} / ${l.venueJa}`,
    s.text ? `Presale and lottery 先行・抽選: ${s.text}` : '', l.where ? `Where to book 購入先: ${l.where}` : '',
    /^https?:/.test(l.bookUrl || '') ? `Official page 公式: ${l.bookUrl}` : '', `Full listing 詳細: ${SITE}#listing-${l.id}`,
    `Checked ${l.checked}. Sale dates can change, so confirm on the official page. 最終確認日 ${l.checked}。発売日は変更されることがあります。`].filter(Boolean);
  return { title: `${o[0]}${hint}: ${l.en} ｜ ${o[1]}：${l.ja}`, body: lines.join('\n'), span: saleSpan(s) };
}
function googleCalUrl(l, s) {
  const e = saleEvent(l, s);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title) + `&dates=${e.span.a}/${e.span.b}&details=` + encodeURIComponent(e.body);
}
// The same event as a one-entry .ics file, which Apple Calendar, Outlook and most other calendar apps open.
function saleIcs(l, s) {
  const e = saleEvent(l, s), x = t => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const fold = line => { const out = []; let cur = '', n = 0; for (const ch of line) { const b = new Blob([ch]).size; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; } out.push(cur); return out.join('\r\n '); };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tokyo Stage Guide//Ticket sale dates//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${l.id}-${s.kind}-${s.date}@tokyo-performing-arts`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    e.span.allDay ? `DTSTART;VALUE=DATE:${e.span.a}` : `DTSTART:${e.span.a}`, e.span.allDay ? `DTEND;VALUE=DATE:${e.span.b}` : `DTEND:${e.span.b}`,
    `SUMMARY:${x(e.title)}`, `DESCRIPTION:${x(e.body)}`, `URL:${/^https?:/.test(l.bookUrl || '') ? l.bookUrl : SITE + '#listing-' + l.id}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${x(e.title)}`, e.span.allDay ? 'TRIGGER:-PT15H' : 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
function downloadSaleIcs(id, i) {
  const l = D.listingBy[id], s = l && l.sales[i]; if (!s) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([saleIcs(l, s)], { type: 'text/calendar;charset=utf-8' }));
  a.download = `${l.id}-${s.kind}-${s.date}.ics`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Offered only for a sale that has not opened yet; a past date has nothing to be reminded of.
function addCal(l, s) {
  if (!okDate(s.date) || s.date < TODAY) return '';
  return `<details class="addcal"><summary>＋ ${T('Add to my calendar', 'カレンダーに追加')}</summary><div class="addcal-menu">
    <a class="chip" href="${esc(googleCalUrl(l, s))}" target="_blank" rel="noopener">Google Calendar</a>
    <button type="button" class="chip" data-act="ics" data-id="${l.id}" data-i="${l.sales.indexOf(s)}">${T('Apple Calendar or Outlook (.ics)', 'Appleカレンダー・Outlook (.ics)')}</button>
    <small>${s.time ? T('Reminder one hour before.', '1時間前に通知します。') : T('All-day entry, because no opening time is published for this sale.', '開始時刻が未掲載のため終日の予定になります。')}${!s.time && usualOpen(l) ? ` <a href="${esc(usualOpen(l).src)}" target="_blank" rel="noopener">${T('Where the usual time comes from', '通常時刻の出典')} ↗</a>` : ''}</small></div></details>`;
}
function inDays(n) {
  if (n === 0) return T('today', '本日');
  if (n === 1) return T('tomorrow', '明日');
  return T(`in ${n} days`, `あと${n}日`);
}
function nextSale(l, within) {
  const s = l.sales.filter(x => okDate(x.date) && (x.end || x.date) >= TODAY).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!s) return null;
  const n = Math.max(0, diffDays(TODAY, s.date));
  return within != null && n > within ? null : Object.assign({ n }, s);
}
const title = l => (S.lang === 'ja' ? l.ja : l.en || l.ja);
const venueName = v => T(v.en, v.ja);
const playTitle = p => (S.lang === 'ja' ? p.ja : p.en || p.romaji || p.ja);
const personName = p => (S.lang === 'ja' ? p.ja : p.romaji || p.ja);

// ---------- shared pieces ----------
// Art forms with their own picture (bundled with the site). Others fall back to the coloured block with one character.
// Credits and permission status for each file are in the README; check before public launch.
// "Report a mistake" and "Suggest a show" links. Each goes to a Google Form when its form link is set below,
// otherwise to a new GitHub issue that uses the matching form in .github/ISSUE_TEMPLATE/ (which adds the label).
// REPORT_FORM is the form's "Get pre-filled link", made by typing LISTING_ID in the "Listing ID" question and
// PAGE_URL in the "Page address" question; the app swaps those two words for the real values. Leave '' for none.
// SUGGEST_FORM is the plain link to a suggestion form. Leave '' for none.
const REPORT_FORM = '';
const SUGGEST_FORM = '';
const REPORT_ISSUES = 'https://github.com/CHarper25/tokyo-performing-arts/issues/new';
const issueUrl = (template, fields) => REPORT_ISSUES + '?template=' + template + Object.entries(fields).filter(f => f[1]).map(f => '&' + f[0] + '=' + encodeURIComponent(f[1])).join('');
function reportUrl(id, name) {
  const page = location.origin + location.pathname + location.hash;
  if (REPORT_FORM) return REPORT_FORM.replace('LISTING_ID', encodeURIComponent(id || '')).replace('PAGE_URL', encodeURIComponent(page));
  return issueUrl('mistake-report.yml', { title: 'Mistake report: ' + (id ? id + ' ' : '') + (name || ''), listing: id, page });
}
const reportLink = (id, name, label) => `<a class="report" href="${esc(reportUrl(id, name))}" target="_blank" rel="noopener">${label} ↗</a>`;
const suggestLink = label => `<a class="report" href="${esc(SUGGEST_FORM || issueUrl('suggest-a-show.yml', {}))}" target="_blank" rel="noopener">${label} ↗</a>`;
const IMG_TBC = ['Image: source and permission to be confirmed before public launch.', '画像：出典と使用許諾は公開前に確認します。'];
const FORM_IMG = {"noh": {"src": "img/noh.jpg", "pos": "50% 40%", "alt": ["Two masked Noh performers on stage, one in a white wig", "舞台に立つ面をつけた二人の演者"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Noh_Man.jpg\" rel=\"noopener\">Jim Epler</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Noh_Man.jpg\" rel=\"noopener\">Jim Epler</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/noh.jpg"}, "kyogen": {"src": "img/kyogen.jpg", "pos": "50% 40%", "alt": ["Three Kyogen actors on stage in front of a painted pine", "松の鏡板の前で演じる三人の狂言師"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:%E7%A5%87%E5%9C%92%E8%A7%92%E7%8B%82%E8%A8%80%E8%A1%A8%E6%BC%94_Kyogen_Performance_at_Goin_Corner_-_panoramio.jpg\" rel=\"noopener\">lienyuan lee</a>, <a href=\"https://creativecommons.org/licenses/by/3.0/\" rel=\"noopener license\">CC BY 3.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:%E7%A5%87%E5%9C%92%E8%A7%92%E7%8B%82%E8%A8%80%E8%A1%A8%E6%BC%94_Kyogen_Performance_at_Goin_Corner_-_panoramio.jpg\" rel=\"noopener\">lienyuan lee</a>、<a href=\"https://creativecommons.org/licenses/by/3.0/\" rel=\"noopener license\">CC BY 3.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/kyogen.jpg"}, "kabuki": {"src": "img/kabuki.jpg", "pos": "50% 20%", "alt": ["An 1862 woodblock print of a Kabuki actor holding a yellow umbrella", "黄色い傘を持つ歌舞伎役者を描いた1862年の錦絵"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Acteur_de_kabuki_Ichimura_Uzaemon_-_btv1b10053465g.jpg\" rel=\"noopener\">Actor print, 1862. Bibliothèque nationale de France (Gallica)</a>, Public domain, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Acteur_de_kabuki_Ichimura_Uzaemon_-_btv1b10053465g.jpg\" rel=\"noopener\">役者絵（1862年）。フランス国立図書館（Gallica）蔵</a>、パブリックドメイン（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/kabuki.jpg"}, "bunraku": {"src": "img/bunraku.jpg", "pos": "50% 35%", "alt": ["A Bunraku puppet of Sanbaso in a tall black hat", "黒い烏帽子をかぶった三番叟の文楽人形"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:%E6%96%87%E6%A8%82%E4%B8%89%E7%95%AA%E5%8F%9F%E6%88%B2%E5%81%B6.jpg\" rel=\"noopener\">氏子</a>, <a href=\"https://creativecommons.org/publicdomain/zero/1.0/\" rel=\"noopener license\">CC0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:%E6%96%87%E6%A8%82%E4%B8%89%E7%95%AA%E5%8F%9F%E6%88%B2%E5%81%B6.jpg\" rel=\"noopener\">氏子</a>、<a href=\"https://creativecommons.org/publicdomain/zero/1.0/\" rel=\"noopener license\">CC0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/bunraku.jpg"}, "gagaku": {"src": "img/gagaku.jpg", "pos": "50% 45%", "alt": ["Two Bugaku dancers in orange robes on an outdoor stage, musicians behind", "野外の舞台で舞う朱色の装束の舞人と楽人"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Manyo_Gagaku_Performance_Festival_at_the_Manyo_Botanical_Garden%2C_Nara_-_P1580485_DATE_2019-11-03.jpg\" rel=\"noopener\">Josep Panadero</a>, <a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Manyo_Gagaku_Performance_Festival_at_the_Manyo_Botanical_Garden%2C_Nara_-_P1580485_DATE_2019-11-03.jpg\" rel=\"noopener\">Josep Panadero</a>、<a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/gagaku.jpg"}, "hogaku": {"src": "img/hogaku.jpg", "pos": "50% 25%", "alt": ["A koto player in a kimono, hands on the strings", "着物姿で箏を弾く奏者"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Kin-Yu-Kai_koto_player.JPG\" rel=\"noopener\">U.S. Air Force photo by Staff Sgt. Josh Voyles</a>, Public domain, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Kin-Yu-Kai_koto_player.JPG\" rel=\"noopener\">米空軍撮影（Staff Sgt. Josh Voyles）</a>、パブリックドメイン（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/hogaku.jpg"}, "buyo": {"src": "img/buyo.jpg", "pos": "50% 35%", "alt": ["A dancer in a red kimono holding a fan before a gold screen", "金屏風の前で扇を持って舞う赤い着物の踊り手"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Nihon-Buyo_Gen%C3%A8ve_2018_%2844870171094%29.jpg\" rel=\"noopener\">Stéphane Gallay</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Nihon-Buyo_Gen%C3%A8ve_2018_%2844870171094%29.jpg\" rel=\"noopener\">Stéphane Gallay</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/buyo.jpg"}, "kagura": {"src": "img/kagura.jpg", "pos": "50% 40%", "alt": ["A masked Kagura dancer with a gold fan on a shrine stage", "神楽殿で金の扇を持って舞う面をつけた舞い手"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Matsudo_20151017_165906.jpg\" rel=\"noopener\">Ka23 13</a>, <a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Matsudo_20151017_165906.jpg\" rel=\"noopener\">Ka23 13</a>、<a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/kagura.jpg"}, "folk": {"src": "img/folk.jpg", "pos": "50% 40%", "alt": ["Awa Odori dancers in pink kimono and straw hats, seen from behind", "後ろ姿の阿波おどりの踊り手たち"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Koenji_Awaodori_%289588929561%29.jpg\" rel=\"noopener\">Takashi Hososhima</a>, <a href=\"https://creativecommons.org/licenses/by-sa/2.0/\" rel=\"noopener license\">CC BY-SA 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Koenji_Awaodori_%289588929561%29.jpg\" rel=\"noopener\">Takashi Hososhima</a>、<a href=\"https://creativecommons.org/licenses/by-sa/2.0/\" rel=\"noopener license\">CC BY-SA 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/folk.jpg"}, "taiko": {"src": "img/taiko.jpg", "pos": "50% 40%", "alt": ["A taiko group mid-strike on an outdoor stage at night", "夜の野外舞台で演奏する和太鼓のグループ"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Taiko_stage_after_Futako-Tamagawa_fireworks_2.jpg\" rel=\"noopener\">Syced</a>, <a href=\"https://creativecommons.org/publicdomain/zero/1.0/\" rel=\"noopener license\">CC0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Taiko_stage_after_Futako-Tamagawa_fireworks_2.jpg\" rel=\"noopener\">Syced</a>、<a href=\"https://creativecommons.org/publicdomain/zero/1.0/\" rel=\"noopener license\">CC0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/taiko.jpg"}, "rakugo": {"src": "img/rakugo.jpg", "pos": "50% 55%", "alt": ["A rakugo storyteller seated on a red cushion before gold screens", "金屏風の前、高座に座る落語家"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Rakugo-sanmafestival.jpg\" rel=\"noopener\">vera46</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Rakugo-sanmafestival.jpg\" rel=\"noopener\">vera46</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/rakugo.jpg"}, "yose": {"src": "img/yose.jpg", "pos": "50% 50%", "alt": ["The front of the Shinjuku Suehirotei variety hall", "新宿末廣亭の正面"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Shinjuku_suehirotei.jpg\" rel=\"noopener\">Kentin</a>, <a href=\"https://creativecommons.org/licenses/by-sa/3.0/\" rel=\"noopener license\">CC BY-SA 3.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Shinjuku_suehirotei.jpg\" rel=\"noopener\">Kentin</a>、<a href=\"https://creativecommons.org/licenses/by-sa/3.0/\" rel=\"noopener license\">CC BY-SA 3.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/yose.jpg"}, "ballet": {"src": "img/ballet.jpg", "pos": "60% 50%", "alt": ["The Star, a pastel of a ballerina on stage by Edgar Degas", "エドガー・ドガのパステル画「エトワール」"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Edgar_Degas_-_Ballet_%28L%27%C3%89toile%29.jpg\" rel=\"noopener\">Edgar Degas, c. 1876</a>, Public domain, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Edgar_Degas_-_Ballet_%28L%27%C3%89toile%29.jpg\" rel=\"noopener\">エドガー・ドガ、1876年頃</a>、パブリックドメイン（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/ballet.jpg"}, "classical": {"src": "img/classical.jpg", "pos": "50% 60%", "alt": ["The main hall of Suntory Hall before a concert", "開演前のサントリーホール大ホール"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Main_hall_of_Suntory_Hall_before_a_concert_in_November_2023.jpg\" rel=\"noopener\">Nick-D</a>, <a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Main_hall_of_Suntory_Hall_before_a_concert_in_November_2023.jpg\" rel=\"noopener\">Nick-D</a>、<a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/classical.jpg"}, "university": {"src": "img/university.jpg", "pos": "50% 65%", "alt": ["A choir on stage in the Sogakudo concert hall, Tokyo University of the Arts", "東京藝術大学奏楽堂の舞台に立つ合唱団"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Interior_of_Sogakudo_Concert_Hall%2C_Tokyo_University_of_the_Arts_-_Sep_9%2C_2006.jpg\" rel=\"noopener\">hatch.m</a>, <a href=\"https://creativecommons.org/licenses/by-sa/2.0/\" rel=\"noopener license\">CC BY-SA 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Interior_of_Sogakudo_Concert_Hall%2C_Tokyo_University_of_the_Arts_-_Sep_9%2C_2006.jpg\" rel=\"noopener\">hatch.m</a>、<a href=\"https://creativecommons.org/licenses/by-sa/2.0/\" rel=\"noopener license\">CC BY-SA 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/university.jpg"}, "livehouse": {"src": "img/livehouse.jpg", "pos": "45% 40%", "alt": ["A band playing at a live house in Shimokitazawa", "下北沢のライブハウスで演奏するバンド"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:The_50kaitenz_%2847569994221%29.jpg\" rel=\"noopener\">Masao Nakagami</a>, <a href=\"https://creativecommons.org/licenses/by-sa/2.0/\" rel=\"noopener license\">CC BY-SA 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:The_50kaitenz_%2847569994221%29.jpg\" rel=\"noopener\">Masao Nakagami</a>、<a href=\"https://creativecommons.org/licenses/by-sa/2.0/\" rel=\"noopener license\">CC BY-SA 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/livehouse.jpg"}, "takarazuka": {"src": "img/takarazuka.jpg", "pos": "60% 45%", "alt": ["The Takarazuka Grand Theater seen across the river", "川越しに見た宝塚大劇場"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Takarazuka_grand_theater03s3200.jpg\" rel=\"noopener\">663highland</a>, <a href=\"https://creativecommons.org/licenses/by/2.5/\" rel=\"noopener license\">CC BY 2.5</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Takarazuka_grand_theater03s3200.jpg\" rel=\"noopener\">663highland</a>、<a href=\"https://creativecommons.org/licenses/by/2.5/\" rel=\"noopener license\">CC BY 2.5</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/takarazuka.jpg"}, "free": {"src": "img/free.jpg", "pos": "40% 50%", "alt": ["A street performer at work in Ueno Park", "上野公園の大道芸人"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Street_Performer_%2810491956056%29.jpg\" rel=\"noopener\">Yoshikazu TAKADA</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Street_Performer_%2810491956056%29.jpg\" rel=\"noopener\">Yoshikazu TAKADA</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/free.jpg"}, "butoh": {"src": "img/butoh.jpg", "pos": "50% 35%", "alt": ["Butoh dancers of Dairakudakan, painted gold, posing on temple steps at a street festival in Nagoya", "名古屋・大須観音の石段でポーズをとる大駱駝艦の金粉ショウの踊り手たち"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:%E5%A4%A7%E9%A7%B1%E9%A7%9D%E8%89%A6%E3%81%AE%E9%87%91%E7%B2%89%E3%82%B7%E3%83%A7%E3%82%A6%EF%BC%88%E5%A4%A7%E9%A0%88%E5%A4%A7%E9%81%93%E7%94%BA%E4%BA%BA%E7%A5%AD%EF%BC%89_-_12.jpg\" rel=\"noopener\">Kyu3</a>, <a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:%E5%A4%A7%E9%A7%B1%E9%A7%9D%E8%89%A6%E3%81%AE%E9%87%91%E7%B2%89%E3%82%B7%E3%83%A7%E3%82%A6%EF%BC%88%E5%A4%A7%E9%A0%88%E5%A4%A7%E9%81%93%E7%94%BA%E4%BA%BA%E7%A5%AD%EF%BC%89_-_12.jpg\" rel=\"noopener\">Kyu3</a>、<a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/butoh.jpg"}, "dance": {"src": "img/dance.jpg", "pos": "50% 40%", "alt": ["Four dancers in orange and red dresses balancing on one leg on a lit stage", "照明の中、片脚でバランスをとるオレンジと赤の衣装の四人のダンサー"], "credit": ["Image: <a href=\"https://unsplash.com/photos/j-7qHj6_GKs\" rel=\"noopener\">Rojan Maharjan</a>, <a href=\"https://unsplash.com/license\" rel=\"noopener license\">Unsplash License</a>, via Unsplash. Resized.", "画像：<a href=\"https://unsplash.com/photos/j-7qHj6_GKs\" rel=\"noopener\">Rojan Maharjan</a>、<a href=\"https://unsplash.com/license\" rel=\"noopener license\">Unsplashライセンス</a>（Unsplashより）。サイズを変更。"], "thumb": "img/thumb/dance.jpg"}, "opera": {"src": "img/opera.jpg", "pos": "50% 50%", "alt": ["An orchestra rehearsing in the pit for an opera in Sagamihara", "相模原でのオペラ公演に向けてリハーサルをするピットのオーケストラ"], "credit": ["Image: <a href=\"https://www.flickr.com/photos/masaka/3800467073/\" rel=\"noopener\">Masahide Kanzaki</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Flickr. Resized.", "画像：<a href=\"https://www.flickr.com/photos/masaka/3800467073/\" rel=\"noopener\">Masahide Kanzaki</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（Flickrより）。サイズを変更。"], "thumb": "img/thumb/opera.jpg"}, "jazz": {"src": "img/jazz.jpg", "pos": "50% 50%", "alt": ["A saxophone, double bass and drums trio playing on the street in Shinjuku", "新宿の路上で演奏するサックス、コントラバス、ドラムのトリオ"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Shinjuku_jazz_-_Playing_Caravan_(2009-05-16_12.27.44_by_Tristan_Ferne).jpg\" rel=\"noopener\">Tristan Ferne</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Shinjuku_jazz_-_Playing_Caravan_(2009-05-16_12.27.44_by_Tristan_Ferne).jpg\" rel=\"noopener\">Tristan Ferne</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/jazz.jpg"}, "theatre": {"src": "img/theatre.jpg", "pos": "50% 60%", "alt": ["The entrance of the Honda Theater in Shimokitazawa, Tokyo", "東京・下北沢の本多劇場の入口"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Honda_theater_shimokitazawa_2009.JPG\" rel=\"noopener\">Kamemaru2000</a>, <a href=\"https://creativecommons.org/licenses/by-sa/3.0/\" rel=\"noopener license\">CC BY-SA 3.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Honda_theater_shimokitazawa_2009.JPG\" rel=\"noopener\">Kamemaru2000</a>、<a href=\"https://creativecommons.org/licenses/by-sa/3.0/\" rel=\"noopener license\">CC BY-SA 3.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/theatre.jpg"}, "musical": {"src": "img/musical.jpg", "pos": "50% 50%", "alt": ["The audience taking their seats before a musical at Tokyu Theatre Orb, Shibuya", "渋谷の東急シアターオーブで開演を待つ客席"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Shibuya_Hikarie_Tokyu_Theatre_Orb_(49333555166).jpg\" rel=\"noopener\">Dick Thomas Johnson</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Shibuya_Hikarie_Tokyu_Theatre_Orb_(49333555166).jpg\" rel=\"noopener\">Dick Thomas Johnson</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/musical.jpg"}, "puppet": {"src": "img/puppet.jpg", "pos": "50% 35%", "alt": ["A puppet in a red kimono worked by hooded puppeteers of the Imada Puppet Troupe", "黒衣の人形遣いが操る赤い着物の人形（今田人形座）"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Imada_Puppet_Troupe_performance_at_Princeton_University.jpg\" rel=\"noopener\">Boonrock</a>, Public domain, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Imada_Puppet_Troupe_performance_at_Princeton_University.jpg\" rel=\"noopener\">Boonrock</a>、パブリックドメイン（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/puppet.jpg"}, "drag": {"src": "img/drag.jpg", "pos": "50% 30%", "alt": ["The main stage of Tokyo Rainbow Pride in Yoyogi Park, hung with rainbow banners", "虹色の幕が掛かる代々木公園の東京レインボープライドのステージ"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Tokyo_2013_Rainbow_Pride_(9409312304).jpg\" rel=\"noopener\">Rob Young</a>, <a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Tokyo_2013_Rainbow_Pride_(9409312304).jpg\" rel=\"noopener\">Rob Young</a>、<a href=\"https://creativecommons.org/licenses/by/2.0/\" rel=\"noopener license\">CC BY 2.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/drag.jpg"}, "backstage": {"src": "img/backstage.jpg", "pos": "50% 50%", "alt": ["The wooden mechanism under the revolving stage of the Yachiyo-za playhouse", "芝居小屋「八千代座」の廻り舞台の下にある木製の仕掛け"], "credit": ["Image: <a href=\"https://commons.wikimedia.org/wiki/File:Yachiyoza_backyard_ac_(3).jpg\" rel=\"noopener\">Asturio Cantabrio</a>, <a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>, via Wikimedia Commons. Resized.", "画像：<a href=\"https://commons.wikimedia.org/wiki/File:Yachiyoza_backyard_ac_(3).jpg\" rel=\"noopener\">Asturio Cantabrio</a>、<a href=\"https://creativecommons.org/licenses/by-sa/4.0/\" rel=\"noopener license\">CC BY-SA 4.0</a>（ウィキメディア・コモンズより）。サイズを変更。"], "thumb": "img/thumb/backstage.jpg"}};
const thumb = f => (FORM_IMG[f] ? `<div class="thumb photo" aria-hidden="true" style="background-image:url(${FORM_IMG[f].thumb || FORM_IMG[f].src});background-position:${FORM_IMG[f].pos}${FORM_IMG[f].contain ? ';background-size:78%;background-color:#fff' : ''}"></div>` : `<div class="thumb" aria-hidden="true">${GLYPH[f]}</div>`);
function card(l) {
  const f = l.forms[0], v = D.venueBy[l.venue], s = nextSale(l, 14);
  const price = l.minPrice != null ? fromPrice(l.minPrice) : T('price not announced', '料金未発表');
  return `<a class="card f-${f}" href="#listing-${l.id}">
    ${thumb(f)}
    <div class="body">
      <div class="meta"><span class="tag">${esc(formLabel(l))}</span><span>${esc(l.open ? T(`Open run · dates to ${fmt(l.end)}`, `ロングラン・${fmt(l.end)}まで発表`) : fmtRange(l))}</span></div>
      <h3>${esc(title(l))}</h3>
      ${S.lang === 'en' && l.en ? `<div class="sub ja" lang="ja">${esc(l.ja)}</div>` : ''}
      <div class="where">${esc(venueName(v))}${l.station ? ' · ' + esc(J(l, 'station')) : ''}</div>
      <div class="facts"><span>${esc(price)}</span>${l.hasStudent ? `<span>· ${T('student price', '学生料金あり')}</span>` : ''}${badge(l)}${farTag(l)}
        ${l.verified ? '' : `<span class="badge b-unv">${T('Unverified', '未確認')}</span>`}${daysKnown(l) || l.days === 'none' ? '' : `<span class="badge b-days">${T('Days not confirmed', '公演日未確認')}</span>`}</div>
      ${s ? `<div class="sale">${esc(T(KIND[s.kind][0], KIND[s.kind][1]))} ${esc(s.date < TODAY ? T('open now', '受付中') : s.n === 0 ? T('opens today', '本日開始') : T('opens ', '') + inDays(s.n))}${s.date >= TODAY && s.time ? ' · ' + esc(saleTime(s)) : ''}</div>` : ''}
    </div></a>`;
}
// On phones, blocks of controls sit behind one button, so that listings start on the first screen.
const fold = (name, label, inner, count) => (PHONE() ? `<details class="fold" data-fold="${name}"${S.fold[name] ? ' open' : ''}><summary>${label}${count ? ` <span class="badge b-on">${T(count + ' on', count + '件適用中')}</span>` : ''}</summary>${inner}</details>` : inner);
// A long list shows its first few items and a button for the rest. S.more remembers the button for the visit.
const showAll = (key, total) => `<button class="btn showall" type="button" data-act="showall" data-k="${key}">${T(`Show all ${total}`, `全${total}件を表示`)}</button>`;
const capCards = (key, list, empty, n, always) => ((always || PHONE()) && !S.more[key] && list.length > n ? cards(list.slice(0, n), empty) + showAll(key, list.length) : cards(list, empty));
const cards = (list, empty) => (list.length ? `<div class="cards">${list.map(card).join('')}</div>` : `<p class="empty">${esc(empty || T('Nothing matches these filters.', '条件に合う公演はありません。'))}</p>`);
function lensChips() {
  return `<div class="chips" role="group" aria-label="${T('Audience filters', '絞り込み')}">${Object.entries(LENSES).map(([k, x]) =>
    `<button type="button" class="chip" data-act="lens" data-k="${k}" aria-pressed="${S.lens.has(k)}">${esc(T(x.en, x.ja))}</button>`).join('')}</div>${[...S.lens].map(k =>
    `<p class="lens-note meta" role="status"><b>${esc(T('Showing only: ' + LENSES[k].en, LENSES[k].ja + 'のみ表示中'))}.</b> ${esc(T(LENSES[k].whyEn, LENSES[k].whyJa))} ${T('Press the button again to show everything.', 'もう一度押すと解除されます。')}</p>`).join('')}`;
}
function followBanner() {
  if (!S.follow) return '';
  const x = S.follow.type === 'person' ? D.personBy[S.follow.id] : D.playBy[S.follow.id];
  const name = S.follow.type === 'person' ? personName(x) : playTitle(x);
  return `<div class="following"><span>${T('Following', 'フォロー中')}: <a href="#${S.follow.type === 'person' ? 'performer' : 'play'}-${x.id}"><b>${esc(name)}</b></a></span>
    <button type="button" class="chip" data-act="unfollow">${T('Show everything again', 'すべて表示に戻す')} ✕</button></div>`;
}
const followBtn = (type, id) => `<button type="button" class="btn" data-act="follow" data-type="${type}" data-id="${id}">${T('Follow on the calendar', 'カレンダーで追う')}</button>`;
const PAST_EMPTY = () => T('Nothing yet. The database starts in January 2027. Ended performances are kept, so this record builds up over time.', 'まだありません。データは2027年1月からです。終了した公演は記録として残ります。');
// Art form picker: a drop-down list of checkboxes, so several art forms can be chosen at once.
// A listing passes when it belongs to any one of the ticked forms. Nothing ticked means all forms.
function formPicker(scope, formsIn, set) {
  const keys = Object.keys(FORMS).filter(k => formsIn.includes(k) || set.has(k));
  const label = !set.size ? T('All art forms', 'すべての種別') : set.size <= 2 ? keys.filter(k => set.has(k)).map(formName).join(T(', ', '・')) : T(`${set.size} art forms`, `${set.size}種別`);
  return `<details class="multi" id="fp-${scope}" data-scope="${scope}"${S.fpOpen === scope ? ' open' : ''}><summary>${T('Art form', '種別')}: <b>${esc(label)}</b></summary>
    <div class="multi-panel"><div class="multi-list" role="group" aria-label="${T('Art forms', '種別')}">${keys.map(k => `<label class="check"><input type="checkbox" data-change="formpick" data-scope="${scope}" data-k="${k}"${set.has(k) ? ' checked' : ''}> ${esc(formName(k))}</label>`).join('')}</div>
      <div class="multi-foot"><button type="button" class="chip" data-act="formclear" data-scope="${scope}"${set.size ? '' : ' disabled'}>${T('Clear all', 'すべて解除')}</button><button type="button" class="chip multi-done" data-act="formdone">${T('Done', '閉じる')}</button></div></div></details>`;
}
const formSet = scope => (scope === 'stu' ? S.stu.forms : S.forms);
function filterBar() {
  const formsIn = [...new Set(pool().flatMap(l => l.forms))];
  const opt = (v, label, cur) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
  return followBanner() + fold('filters', T('Filters', '絞り込み'), `<div class="filters">
    ${formPicker('main', formsIn, S.forms)}
    <select id="f-area" data-change="area" aria-label="${T('Area', 'エリア')}">${opt('', T('Tokyo area and day trips', '首都圏と日帰り圏'), S.area)}${Object.entries(AREAS).map(([k, a]) => opt(k, T(a[0], a[1]), S.area)).join('')}</select>
    <select id="f-price" data-change="band" aria-label="${T('Price point', '価格帯')}">${opt('', T('Any price (cheapest seat)', '価格帯指定なし（最安席）'), S.band)}${Object.entries(BANDS).map(([k, b]) => opt(k, T(b[0], b[1]), S.band)).join('')}</select>
  </div>${lensChips()}`, S.forms.size + (S.area ? 1 : 0) + (S.band ? 1 : 0) + S.lens.size);
}
// An accordion section: the heading itself opens and closes the text (closed until the visitor opens it; the choice is kept for the visit).
const foldSec = (name, head, body) => `<section class="sec"><details class="acc" data-fold="${name}"${S.fold[name] ? ' open' : ''}><summary class="sec-head"><h2>${esc(head)}</h2><span class="acc-ic" aria-hidden="true"></span></summary>${body}</details></section>`;
// Shows performed (or taught) in English, going by the art form or by how the Language access text begins.
// Advice on following a show without Japanese is left off these.
const inEnglish = l => l.forms.includes('english') || /^(rakugo )?(performed|taught) in english\b/i.test(l.lang || '');
const section = (head, body, more) => `<section class="sec"><div class="sec-head"><h2>${esc(head)}</h2>${more || ''}</div>${body}</section>`;
const kv = pairs => `<dl class="kv">${pairs.filter(p => p[1]).map(p => `<dt>${esc(p[0])}</dt><dd>${p[2] ? p[1] : esc(p[1])}</dd>`).join('')}</dl>`;
const crumb = (...parts) => `<div class="crumb">${parts.map(p => (p[1] ? `<a href="#${p[1]}">${esc(p[0])}</a>` : esc(p[0]))).join(' › ')}</div>`;

// Glossary links: escape the text, then turn the first mention of each glossary term into a link.
const GLOSS_OF = { noh: 'noh', kyogen: 'noh', bunraku: 'bunraku', kabuki: 'kabuki' };
// Plays named inside a text become links to that play's page.
// Japanese: a title is linked only when it stands alone inside quotation brackets (「鉄輪」『勧進帳』《石橋》), which is
// how the texts mark a play; a bare word is never linked, so character names and place names are left alone.
// English has no such marker, so a title is linked only (a) when the Japanese version of the same passage names that play
// in brackets, or (b) right after the words "Noh play", "kyogen", "kabuki dance" and the like.
const FORM_CUE = { noh: /(?:能|謡曲)$/, kyogen: /狂言$/, kabuki: /(?:歌舞伎|歌舞伎舞踊|長唄|常磐津|清元)$/, bunraku: /(?:文楽|人形浄瑠璃|浄瑠璃|義太夫)$/ };
const flat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let TITLES = null;
function titleIndex() {
  if (TITLES) return TITLES;
  const ja = {}, en = {}, put = (m, k, p) => { if (k && k.length > 1) (m[k] = m[k] || []).includes(p) || m[k].push(p); };
  for (const p of D.plays) {
    const parts = p.ja.split(/[\s　]+/);
    [p.ja, ...p.ja.split('・'), ...(p.form === 'kabuki' || p.form === 'bunraku' ? parts : [])].forEach(t => put(ja, t.replace(/[（(].*?[）)]/g, '').trim(), p));
    p.romaji.split(/\s*\/\s*/).forEach(t => put(en, flat(t), p));
  }
  // a whole title wins over a part of a longer one: 「義経千本桜」 is the full play, not its Yoshinoyama scene
  for (const k in ja) { const whole = ja[k].filter(p => p.ja === k || p.ja.split('・').includes(k)); if (whole.length) ja[k] = whole; }
  return (TITLES = { ja, en });
}
function pickPlay(cands, form, before) {
  if (!cands) return null;
  const cued = Object.keys(FORM_CUE).find(f => FORM_CUE[f].test(before));
  const want = cued || form, same = cands.filter(p => p.form === want || (want === 'noh' && p.form === 'kyogen' && !cued));
  return same.length === 1 ? same[0] : null; // another art form's play needs its cue word in front: 能「安宅」, 狂言「花子」
}
// every bracketed play title in a Japanese text: [{ index, length, play }]
function jaMentions(text, form, selfId) {
  const out = [], re = /[「『《]([^「『《」』》\n]{2,24})[」』》]/g, ix = titleIndex().ja; let m;
  while ((m = re.exec(text || ''))) {
    if (/遺産$/.test(text.slice(Math.max(0, m.index - 4), m.index)) || /^の面/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 2))) continue; // a place or a mask of that name
    if (/^(?:の|之)?[巻段場]/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 2))) continue; // a chapter or scene name, not a play
    const p = pickPlay(ix[m[1].trim()], form, text.slice(Math.max(0, m.index - 6), m.index));
    if (p && p.id !== selfId) out.push({ index: m.index + 1, length: m[1].length, play: p });
  }
  return out;
}
const EN_CUE = /\b(Noh|N[oō]|[Kk]y[oō]gen|[Kk]abuki|[Bb]unraku|puppet)(?: (?:play|plays|dance|dance drama|piece|version of|comedy))?s? $/;
const CUE_FORM = { n: 'noh', k: 'kyogen', b: 'bunraku', p: 'bunraku' };
function enMentions(text, jaText, form, selfId) {
  const out = [], taken = [], f = flat(text), free = (i, n) => !taken.some(t => i < t[0] + t[1] && t[0] < i + n);
  const add = (i, n, play) => { if (free(i, n)) { taken.push([i, n]); out.push({ index: i, length: n, play }); } };
  const find = (name, from) => { // whole-word, capitalised occurrence of a title
    const n = flat(name); let i = from - 1;
    while ((i = f.indexOf(n, i + 1)) >= 0) if (!/[a-z]/.test(f[i - 1] || '') && !/[a-z]/.test(f[i + n.length] || '') && /[A-ZĀ-Ž]/.test(text[i])) return i;
    return -1;
  };
  if (f.length !== text.length) return out; // positions would not line up; leave the text unlinked
  // (b) "the Noh play Ataka": a title straight after a cue word
  const ix = titleIndex().en, cue = /\b(?:Noh|[Kk]y[oō]gen|[Kk]abuki|[Bb]unraku|puppet)(?: (?:play|plays|dance|dance drama|piece|comedy))? (?=[A-ZĀ-Ž])/g; let m;
  while ((m = cue.exec(text))) {
    const start = m.index + m[0].length, words = text.slice(start, start + 60).match(/^(?:[A-ZĀ-Ž][\wĀ-ž'’-]*|no|ga|to|wa)(?: (?:[A-ZĀ-Ž][\wĀ-ž'’-]*|no|ga|to|wa))*/);
    if (!words) continue;
    const ws = words[0].split(' '), key = m[0][0].toLowerCase(), want = key === 'k' ? (/^k[yY]/i.test(m[0]) && /^.y/.test(m[0]) ? 'kyogen' : 'kabuki') : CUE_FORM[key];
    for (let n = Math.min(ws.length, 5); n > 0; n--) {
      const name = ws.slice(0, n).join(' '), c = (ix[flat(name)] || []).filter(p => p.form === want && p.id !== selfId);
      if (c.length === 1) { add(start, name.length, c[0]); break; }
    }
  }
  // (a) plays the Japanese version of this passage names in brackets
  const seen = new Set();
  for (const j of jaMentions(jaText, form, selfId)) {
    if (seen.has(j.play.id)) continue; seen.add(j.play.id);
    if (out.some(o => o.play === j.play)) continue;
    const r = j.play.romaji.split(/\s*\/\s*/)[0].split(':').pop().trim();
    for (const name of [j.play.romaji.split(/\s*\/\s*/)[0], r, r.replace(/ /g, ''), r.replace(/ /g, '-'), j.play.en].filter(Boolean)) {
      let i = -1, hit = -1; while ((i = find(name, i + 1)) >= 0) if (free(i, name.length)) { hit = i; break; }
      if (hit >= 0) { add(hit, name.length, j.play); break; }
    }
  }
  return out;
}
// gloss(text, form, { ja, self }): `ja` is the Japanese version of the same passage (used to find play titles in English),
// `self` is the play whose own page this is, so a play never links to itself.
function gloss(text, form, opt = {}) {
  text = String(text == null ? '' : text);
  const held = [], want = GLOSS_OF[form]; let out = '', at = 0;
  const ms = (S.lang === 'ja' ? jaMentions(text, form, opt.self) : enMentions(text, opt.ja || '', form, opt.self)).sort((a, b) => a.index - b.index);
  // authors and source works: the first mention of each in this passage becomes a link (never to the page we are on)
  const seenRef = new Set([opt.ref]);
  for (const r of refMentions(text).sort((a, b) => a.index - b.index)) {
    if (seenRef.has(r.ref.id) || ms.some(m => r.index < m.index + m.length && m.index < r.index + r.length)) continue;
    seenRef.add(r.ref.id); ms.push(r);
  }
  ms.sort((a, b) => a.index - b.index);
  for (const m of ms) {
    const end = m.index + m.length, own = m.ref ? null : text.slice(end).match(/^([」』》]?)\s*[（(]((?:PLAY|REP)-[A-Z]{3}-\d{4})[）)]/);
    held.push(`<a class="pl" href="${m.ref ? m.ref.href : '#play-' + m.play.id}">${esc(text.slice(m.index, end))}</a>`);
    out += esc(text.slice(at, m.index)) + `\u0000${held.length - 1}\u0000`; at = end;
    if (own && own[2] === m.play.id) { out += esc(own[1]); at = end + own[0].length; } // the title is the link now; drop the "(ID)" after it
  }
  out += esc(text.slice(at));
  const words = D.glossary.filter(g => !want || g.form === want).flatMap(g => g.words.map(w => [w, g])).sort((a, b) => b[0].length - a[0].length);
  for (const [w, g] of words) {
    const latin = /^[\x00-\u024f]+$/.test(w), safe = esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(latin ? `(?<![A-Za-z\u00c0-\u024f-])${safe}(?![A-Za-z\u00c0-\u024f])` : safe, latin ? 'i' : '');
    out = out.replace(re, m => { held.push(`<a class="gl" href="#term-${g.id}" title="${esc(T(g.defEn, g.defJa))}">${m}</a>`); return `\u0000${held.length - 1}\u0000`; });
  }
  return out.replace(/\u0000(\d+)\u0000/g, (m, i) => held[+i]);
}

// ---------- views ----------
const V = {};

// ---------- authors and source works ----------
// The Sheet's "Authors" and "Source Works" tabs give each playwright and each major source (The Tale of Genji, The Tale
// of the Heike...) a page of its own. Each row lists its "link words": the spellings that stand for it. The same words do
// two jobs: they connect plays to the page (through a play's own author and source fields) and they turn the name into
// a link wherever it appears in a text.
const GEN_BEFORE = /(?:初|[二三四五六七八九十]+)(?:世|代目?)$/, KANJI = /[\u3400-\u9fff]/;
let REFS = null;
function refs() {
  if (REFS) return REFS;
  const mk = (kind, x) => ({ ...x, kind, href: `#${kind}-${x.id}` });
  const all = [...(D.authors || []).map(x => mk('author', x)), ...(D.works || []).map(x => mk('work', x))];
  const words = all.flatMap(r => r.words.map(w => [w, r])).sort((a, b) => b[0].length - a[0].length);
  return (REFS = { all, words, by: Object.fromEntries(all.map(r => [r.id, r])) });
}
// Every place a link word stands in a text: [{ index, length, ref }], longest word first, never overlapping.
// A word is passed over when it is part of something else: a longer Latin word, a different holder of a stage name
// ("Tsuruya Nanboku V", 五世鶴屋南北) or, for a work, a longer title (碁太平記白石噺 is not the Taiheiki).
function refMentions(text) {
  const out = [], free = (i, n) => !out.some(t => i < t.index + t.length && t.index < i + n);
  for (const [w, ref] of refs().words) {
    const latin = /^[\x00-\u024f]+$/.test(w); let i = -1;
    while ((i = text.indexOf(w, i + 1)) >= 0) {
      const b = text.slice(Math.max(0, i - 4), i), a = text.slice(i + w.length, i + w.length + 5);
      if (latin ? /[A-Za-z\u00c0-\u024f-]$/.test(b) || /^[A-Za-z\u00c0-\u024f]/.test(a) || /^ [IVX]+\b/.test(a) : GEN_BEFORE.test(b) || (ref.kind === 'work' && KANJI.test(b.slice(-1)))) continue;
      if (free(i, w.length)) out.push({ index: i, length: w.length, ref });
    }
  }
  return out;
}
const refPlays = r => D.plays.filter(p => refMentions(String((r.kind === 'author' ? p.author : p.material) || '')).some(m => m.ref === r));
const refName = r => T(r.en, r.ja);
const refCard = r => { const n = refPlays(r).length; return `<a class="pcard" href="${r.href}"><span class="avatar sq" aria-hidden="true">${esc(r.ja[0])}</span><span><b>${esc(refName(r))}</b><small>${esc([S.lang === 'en' ? r.ja : r.kana, r.kind === 'author' ? r.dates : T(r.byEn, r.byJa), n + T(n === 1 ? ' play' : ' plays', '曲')].filter(Boolean).join(' · '))} →</small></span></a>`; };
V.authors = () => {
  const R = refs().all, a = R.filter(r => r.kind === 'author'), w = R.filter(r => r.kind === 'work');
  return `<div class="sec">${crumb([T('Repertoire', '演目'), 'plays'], [T('Playwrights and sources', '作者と典拠')])}<h1>${T('Playwrights and sources', '作者と典拠')}</h1>
    <p class="lead">${T('Who wrote the plays, and the older books the plays draw on. Each page has a short account and the plays in this guide that connect to it.', '演目の作者と、演目のもとになった古典の紹介です。各ページに短い解説と、この案内に載っている関連演目の一覧があります。')}</p></div>
  ${section(T('Playwrights', '作者') + ` (${a.length})`, `<div class="proglist">${a.map(refCard).join('')}</div>`)}
  ${section(T('Source works', '典拠となる作品') + ` (${w.length})`, `<div class="proglist">${w.map(refCard).join('')}</div>`)}`;
};
function refPage(r) {
  if (!r) return V.missing();
  const au = r.kind === 'author', ps = refPlays(r), m = soonByPlay(), text = au ? T(r.bioEn, r.bioJa) : T(r.sumEn, r.sumJa);
  const forms = ['noh', 'kyogen', 'bunraku', 'kabuki'].filter(f => ps.some(p => p.form === f));
  // each play is shown with its own author or source line, word for word, so "attributed to" and "by tradition" stay visible
  const item = p => `<a class="pcard f-${p.form}" href="#play-${p.id}"><span class="avatar sq" aria-hidden="true">${GLYPH[p.form] || '演'}</span><span><b>${esc(playTitle(p))}</b><small>${esc([S.lang === 'en' ? p.ja : p.kana, m[p.id] ? T('on stage soon', '上演予定あり') : ''].filter(Boolean).join(' · '))} →</small></span></a>
    <p class="meta relnote">${T(au ? 'Author as recorded for this play: ' : 'Source as recorded for this play: ', au ? 'この曲の作者欄：' : 'この曲の典拠欄：')}${esc(au ? p.author : p.material)}${p.unverified ? T(' (not yet verified)', '（未確認）') : ''}</p>`;
  return `<div class="sec">${crumb([T('Repertoire', '演目'), 'plays'], [T('Playwrights and sources', '作者と典拠'), 'authors'], [refName(r)])}<h1>${esc(refName(r))}</h1>
    <p class="jatitle ja" lang="ja" style="font-family:var(--display);color:var(--muted)">${esc(r.ja)}${r.kana ? '（' + esc(r.kana) + '）' : ''}</p></div>
  <div class="detail"><div>
    ${section(au ? T('Biography', '略歴') : T('About this work', '作品について'), `<p class="prose">${gloss(text, '', { ja: au ? r.bioJa : r.sumJa, ref: r.id })}</p>`)}
    ${section(T(au ? 'Plays in this guide' : 'Plays in this guide that draw on it', au ? 'この案内に載っている作品' : 'この作品に取材した演目') + ` (${ps.length})`, ps.length ? forms.map(f => `<h3 class="parthead">${esc(formName(f))} (${ps.filter(p => p.form === f).length})</h3><div class="proglist">${ps.filter(p => p.form === f).map(item).join('')}</div>`).join('')
      + `<p class="meta">${T(au ? 'The list is made from the author recorded on each play page. Where that record says "attributed to" or "by tradition", the play is listed here with the same wording.' : 'The list is made from the source recorded on each play page, so plays whose page does not name a source yet are missing.', au ? '各演目のページに記録された作者をもとにした一覧です。「伝」「推定」などとある曲は、その表記のまま掲げています。' : '各演目のページに記録された典拠をもとにした一覧です。典拠が未記入の演目は含まれません。')}</p>` : `<p class="empty">${T('No play in the catalogue names this yet.', '該当する演目はまだありません。')}</p>`)}
  </div><div>
    <div class="facts-box">${kv(au ? [[T('Name in Japanese', '日本語名'), r.ja], [T('Reading', '読み'), r.kana], [T('Dates', '生没年'), r.dates], [T('Art forms', '種別'), r.forms]] : [[T('Title in Japanese', '日本語題'), r.ja], [T('Reading', '読み'), r.kana], [T('Author and date', '作者・成立'), T(r.byEn, r.byJa)]])}</div>
    ${r.learn ? section(T('Read more', 'さらに読む'), `<ul class="linklist"><li><b>${T('Encyclopedia entries (in Japanese)', '事典の項目')}:</b> ${linkify(r.learn)}</li></ul>`) : ''}
    <p class="trust">${T('Source: ', '出典：')}${esc(r.src)}</p>
  </div></div>`;
}
V.author = id => refPage(refs().by[id] && refs().by[id].kind === 'author' ? refs().by[id] : null);
V.work = id => refPage(refs().by[id] && refs().by[id].kind === 'work' ? refs().by[id] : null);


// ---------- the shared front door: Tokyo by Curiosity ----------
// The themes are kept in the museums Sheet's Themes tab (THM-01 to THM-09); this copy must follow that tab.
const CURIO = [
  ['THM-01', 'Art and Design', '美術とデザイン', 'Arts and Humanities', '芸術・人文学', 'Painting, craft, photography, architecture and gardens.', '絵画、工芸、写真、建築、庭園。', '美'],
  ['THM-02', 'Stage and Stories', '舞台と物語', 'Arts and Humanities', '芸術・人文学', 'Theatre, literature, manga, animation and film.', '演劇、文学、漫画、アニメ、映画。', '舞'],
  ['THM-03', 'History and Memory', '歴史と記憶', 'Arts and Humanities', '芸術・人文学', 'Archaeology, castles, old Tokyo, and the memory of war and peace.', '考古、城、昔の東京、戦争と平和の記憶。', '史'],
  ['THM-04', 'Faith and Ideas', '祈りと思想', 'Arts and Humanities', '芸術・人文学', 'Buddhist art, shrines, Zen and schools of thought.', '仏教美術、神社、禅、さまざまな思想。', '祈'],
  ['THM-05', 'Politics, Policy, and Society', '政治・政策・社会', 'Social Sciences', '社会科学', 'Everyday life, migration, the press and public services.', '暮らし、移民、報道、公共のしごと。', '社'],
  ['THM-06', 'Business, Marketing, and Finance', 'ビジネス・マーケティング・金融', 'Business', 'ビジネス', 'Money, trade, logistics and the history of companies.', 'お金、貿易、物流、企業のあゆみ。', '商'],
  ['THM-07', 'Technology and Computing', '技術と計算科学', 'Computational Sciences', '計算科学', 'Trains, machines, engineering, maps and cameras.', '鉄道、機械、土木、地図、カメラ。', '技'],
  ['THM-08', 'Natural Sciences', '自然科学', 'Natural Sciences', '自然科学', 'Fossils, volcanoes, medicine, plants and animals.', '化石、火山、医学、植物、動物。', '理'],
  ['THM-09', 'Games and Gaming', '遊戯', 'Arts and Humanities, Computational Sciences', '芸術・人文学、計算科学', 'Video games, arcades, esports, and board and card games.', 'ビデオゲーム、アーケードゲーム、eスポーツ、ボードゲーム、カードゲーム。', '遊'],
];
// The four subjects, each with its own list page.
const DOORS = {
  home: { en: 'Shows', ja: '公演', glyph: '舞', live: true,
    line: ['Noh, Kabuki, music, dance and theatre, with sale dates and official booking links.', '能・歌舞伎・音楽・舞踊・演劇を、発売日と公式予約リンクつきで。'] },
  museums: { en: 'Museums and exhibitions', ja: '美術館・博物館と展覧会', glyph: '館', live: true, go: ['Browse museums and exhibitions', '美術館・博物館と展覧会を見る'],
    line: ['What is on now, what closes soon, and a page for every museum.', '開催中の展覧会、まもなく終了する展示、各館の案内。'],
    will: [['Exhibitions on now, opening soon and closing soon', '開催中・近日開幕・まもなく終了の展覧会'], ['A page for each museum and gallery: hours, closed days, prices, student prices and how to get there', '各館のページ：開館時間、休館日、料金、学生料金、アクセス'], ['Short guides to Japanese art for first-time visitors', 'はじめての方のための日本美術ガイド']] },
  events: { en: 'Talks and events in English', ja: '英語のトーク・イベント', glyph: '話', live: true, go: ['Browse talks and events', 'トーク・イベントを見る'],
    line: ['Public talks, seminars and meet-ups you can follow in English.', '英語で参加できる公開トーク、セミナー、交流会。'],
    will: [['Public lectures, seminars and conferences held in English or with interpreting', '英語または通訳つきの公開講演、セミナー、会議'], ['Meet-ups and networking events open to students', '学生が参加できる交流会・ネットワーキングイベント'], ['Dates, prices, how to sign up and the organiser\u2019s own page', '日程、料金、申込方法、主催者の公式ページ']] },
  sites: { en: 'Temples, shrines and historic sites', ja: '寺社と史跡', glyph: '社', live: true, go: ['Browse historic sites', '寺社と史跡を見る'],
    line: ['Places to walk into history, with what to look for when you get there.', '歴史を歩いて感じる場所と、その見どころ。'],
    will: [['Temples, shrines, castles, gardens and old streets in and around Tokyo', '東京とその近郊の寺院、神社、城、庭園、古い町並み'], ['What to look for, how to visit politely, hours and entry fees', '見どころ、参拝の作法、拝観時間と拝観料'], ['Festivals and special openings through the year', '年中行事と特別公開']] },
};
const doorTile = k => { const d = DOORS[k]; return `<a class="door${d.live ? ' live' : ''}" href="#${k}"><span class="door-glyph" aria-hidden="true">${d.glyph}</span><b>${T(d.en, d.ja)}</b><span>${T(d.line[0], d.line[1])}</span><span class="door-state">${d.go ? T(d.go[0], d.go[1]) + ' ›' : d.live ? `${pool().filter(upcoming).length} ${T('upcoming shows', '件の公演予定')} ›` : T('Coming soon', '準備中')}</span></a>`; };
V.start = () => {
  const list = pool().filter(upcoming);
  const sat = addDays(TODAY, (5 - dow(TODAY) + 7) % 7), sun = addDays(sat, 1);
  const wkStart = dow(TODAY) === 6 ? TODAY : sat, wkEnd = dow(TODAY) === 6 ? TODAY : sun;
  const weekend = list.filter(l => playsOn(l, wkStart) !== false || playsOn(l, wkEnd) !== false).sort((a, b) => runDays(a) - runDays(b) || a.start.localeCompare(b.start)).slice(0, 3);
  // The museums file is fetched after the first paint, so the home page never waits for it.
  if (!D.mus && !D.musAsk) setTimeout(musLoad, 0);
  const closing = D.mus ? D.mus.exhibitions.filter(exLast).slice(0, 4) : [];
  return `<div class="sec hero"><p class="hero-kicker">${T('A student guide to exploring Tokyo', '学生のための東京探訪ガイド')}</p>
    <h1>${T('Tokyo by Curiosity', '好奇心でめぐる東京')}</h1>
    <p class="hero-sub" lang="${S.lang === 'ja' ? 'en' : 'ja'}">${T('好奇心でめぐる東京', 'Tokyo by Curiosity')}</p>
    <p class="lead">${T('Start from what you are curious about. Shows, museums, talks and historic places in and around Tokyo, each checked against its official page.', '気になることから始めましょう。東京とその近郊の公演、美術館・博物館、トークイベント、史跡を、公式ページで確認してご案内します。')}</p></div>
  ${section(T('Choose what to explore', 'さがしたいものを選ぶ'), `<div class="doors">${Object.keys(DOORS).map(doorTile).join('')}</div>`)}
  ${section(T('Or follow a theme', 'テーマからたどる'), `<p class="lead">${T('Nine themes cut across every section, so one interest can lead you to a play, an exhibition and a temple.', '9つのテーマはすべての分野にまたがります。ひとつの関心から、舞台にも展覧会にも寺社にもたどりつけます。')}</p>
    <div class="tiles curio">${CURIO.map(t => `<a class="tile" href="#topic-${t[0]}"><b><span class="curio-glyph" aria-hidden="true">${t[7]}</span>${T(t[1], t[2])}</b><span>${T(t[5], t[6])}</span></a>`).join('')}</div>`)}
  ${weekend.length ? section(T('On stage this weekend', '今週末の舞台') + ` (${fmt(wkStart)}${wkEnd !== wkStart ? ' – ' + fmt(wkEnd) : ''})`, `<div class="cards">${weekend.map(card).join('')}</div>`, `<a class="more" href="#home">${T('All shows', '公演をすべて見る')}</a>`) : ''}
  ${closing.length ? section(T('Exhibitions closing soon', 'まもなく終了する展覧会'), tiles(closing.map(exTile), ''), `<a class="more" href="#museums">${T('All museums and exhibitions', '美術館・博物館と展覧会')}</a>`) : ''}
  ${section(T('Students', '学生の方へ'), `<div class="tiles"><a class="tile" href="#students"><b>${T('For students in Japan', '留学生・学生の方へ')}</b><span>${T('Student and youth prices next to full prices, with language support.', '学生・若者料金と一般料金、言語サポートを一覧で。')}</span><span>${list.filter(l => l.hasStudent).length} ${T('upcoming listings', '件の公演')}</span></a>${S.lang === 'ja' ? '' : `<a class="tile" href="#learn-booking"><b>Booking tickets without Japanese</b><span>A step-by-step guide to the main ticket sites.</span></a>`}</div>`)}`;
};
const comingPage = k => () => { const d = DOORS[k]; return `<div class="sec coming">${crumb([T('Home', 'ホーム'), 'start'], [T(d.en, d.ja)])}<h1>${T(d.en, d.ja)}</h1>
    <p class="coming-flag"><span class="badge b-ann">${T('Coming soon', '準備中')}</span> ${T('This section is being prepared. It is not in the guide yet.', 'このセクションは準備中で、まだ公開していません。')}</p>
    <p class="lead">${T(d.line[0], d.line[1])}</p>
    <h2>${T('What you will find here', 'ここで見られるようになるもの')}</h2><ul class="coming-list">${d.will.map(w => `<li>${T(w[0], w[1])}</li>`).join('')}</ul>
    <p>${T('Every entry will be checked against an official page before it appears, as the shows are.', '公演と同じく、掲載前に公式ページで確認します。')}</p>
    <p><a class="btn primary" href="#home">${T('See shows, which are ready now', '公開中の公演を見る')}</a> <a class="btn" href="#start">${T('Back to the home page', 'ホームへ戻る')}</a></p></div>`; };
// ---------- talks and events in English (events.json, built by build/events.py) ----------
const talkLoad = () => {
  if (D.tlk) return true;
  if (!D.tlkAsk) D.tlkAsk = getJson('events.json' + (MY_V ? '?v=' + MY_V : '')).then(m => { m.events.forEach(x => { x.themes = x.themes || []; }); D.tlk = m; render(true); },
    e => { console.error(e); D.tlk = { failed: true, events: [] }; render(true); });
  return false;
};
const TALK_KIND = { 'Talk or lecture': '講演・トーク', Seminar: 'セミナー', Panel: 'パネル討論', 'Book talk': 'ブックトーク', 'Conference or symposium': '会議・シンポジウム', 'Hackathon or competition': 'ハッカソン・コンペ', 'Pitch or demo day': 'ピッチ・デモデイ', 'Networking or meetup': '交流会', 'Workshop or course': 'ワークショップ・講座' };
const TALK_SUBJ = { 'Technology and AI': 'テクノロジー・AI', 'Startups and venture': 'スタートアップ', 'Science and medicine': '科学・医学', 'Finance and business': '金融・ビジネス', 'Policy and international relations': '政策・国際関係', 'History and culture': '歴史・文化', 'Sustainability and cities': '持続可能性・都市', 'Careers and life in Japan': 'キャリア・日本での生活', Mixed: '複合' };
const TALK_FORMAT = { 'In person': '対面', Online: 'オンライン', Hybrid: '対面とオンライン' };
const TALK_WHO = { 'Open to all': 'どなたでも', 'Students welcome': '学生歓迎', 'Guest route only': '会員の同伴が必要', 'Application required': '申込み・審査あり', 'Not stated': '参加条件の記載なし' };
const talkOpen = v => (/^\d{4}-/.test(v.end || '') ? v.end : v.start) >= TODAY || (v.record === 'Series' && !/^\d{4}-/.test(v.end || ''));
const talkFree = v => /^free\b/i.test(v.cost || '');
const talkCard = v => { const limited = v.who === 'Application required' || v.who === 'Guest route only' || /^(Waitlist|Full)$/.test(v.status), dl = (k, val) => (val ? `<dt>${k}</dt><dd>${val}</dd>` : '');
  const when = fmt(v.start, true) + (/^\d{4}-/.test(v.end || '') && v.end !== v.start ? ' – ' + fmt(v.end, true) : '') + (v.from ? ' · ' + esc(v.from) + (v.to ? '–' + esc(v.to) : '') : '');
  const where = v.format === 'Online' ? T('Online', 'オンライン') : [v.venue, v.city].filter(Boolean).map(esc).join(', ') + (v.format === 'Hybrid' ? T(' · also online', ' · オンライン参加可') : '') || T('Venue not announced', '会場未発表');
  return `<div class="gd-item talk" id="${v.id}"><b>${esc(v.title)}</b> <span class="badge b-ann">${esc(T(v.kind, TALK_KIND[v.kind] || v.kind))}</span>${v.record === 'Series' ? ` <span class="badge">${T('Series', 'シリーズ')}</span>` : ''}${limited ? ` <span class="badge b-unv">${esc(/^(Waitlist|Full)$/.test(v.status) ? T(v.status, v.status === 'Full' ? '満席' : 'キャンセル待ち') : T(v.who, TALK_WHO[v.who]))}</span>` : ''}
    ${v.en ? `<span class="gd-meta">${esc(v.en)}</span>` : ''}
    <span class="gd-meta">${when} · ${where}</span>
    ${v.note ? `<span>${esc(v.note)}</span>` : ''}
    <dl class="talk-facts">${dl(T('Organiser', '主催'), esc(v.org || v.host || ''))}${dl(T('Speakers', '登壇者'), esc(v.speakers || ''))}${dl(T('Language', '言語'), esc(v.lang || ''))}
      ${dl(T('Cost', '参加費'), esc(v.cost || T('Not announced', '未発表')) + (v.student ? T(' · student ', ' · 学生 ') + esc(v.student) : ''))}
      ${dl(T('Who may attend', '参加できる方'), esc(T(v.who || 'Not stated', TALK_WHO[v.who] || v.who || '記載なし')) + (v.details ? ' · ' + esc(v.details) : ''))}
      ${dl(T('Sign-up', '申込み'), esc(v.reg === 'Yes' ? T('Required', '必要') : v.reg === 'No' ? T('Not needed', '不要') : T('Not announced', '未発表')) + (v.deadline ? T(' · by ', ' · 締切 ') + fmt(v.deadline, true) : '') + (v.capacity ? T(` · ${esc(v.capacity)} places`, ` · 定員${esc(v.capacity)}名`) : ''))}
      ${dl(T('Getting there', 'アクセス'), v.format === 'Online' ? '' : esc([v.addr, v.station, v.access].filter(Boolean).join(' · ')))}</dl>
    <span class="gd-meta">${/^https?:/.test(v.regUrl || '') ? `<a href="${esc(v.regUrl)}" rel="noopener">${T('Sign up', '申込みページ')} ↗</a> · ` : ''}${/^https?:/.test(v.source || '') ? `<a href="${esc(v.source)}" rel="noopener">${T('Official page', '公式ページ')} ↗</a> · ` : ''}${T('Checked ', '確認日 ')}${fmt(v.checked, true)}</span></div>`; };
const talkList = vs => `<div class="gd-list">${vs.map(talkCard).join('')}</div>`;
V.events = () => {
  const d = DOORS.events, head = `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T(d.en, d.ja)])}<h1>${T(d.en, d.ja)}</h1>
    <p class="lead">${T('Public talks, seminars, conferences and meet-ups in and around Tokyo, or online, that you can follow in English. Each one was confirmed on the organiser’s own page. Check that page again before you go, because times and places change.', '東京とその近郊、またはオンラインで開かれる、英語で参加できる公開トーク、セミナー、会議、交流会。いずれも主催者のページで確認しています。日時や会場は変わることがあるため、お出かけ前に公式ページをご確認ください。')}</p></div>`;
  if (!talkLoad()) return head + musWait();
  const f = S.tlk, opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const all = D.tlk.events.filter(talkOpen), has = (k, m) => Object.keys(m).filter(x => all.some(v => v[k] === x));
  const list = all.filter(v => (!f.kind || v.kind === f.kind) && (!f.subject || v.subject === f.subject) && (!f.format || v.format === f.format || (f.format === 'Online' && v.format === 'Hybrid')) && (!f.free || talkFree(v)) && (!f.open || v.who === 'Open to all' || v.who === 'Students welcome'));
  const picked = f.kind || f.subject || f.format || f.free || f.open;
  return head + (D.tlk.failed ? `<p class="empty">${T('The events list could not be loaded. Reload the page to try again.', 'イベント一覧を読み込めませんでした。ページを再読み込みしてください。')}</p>` : '') + `<div class="sec"><div class="filters">
    <select id="tlk-subject" data-change="tlk.subject" aria-label="${T('Subject', '分野')}">${opt('', T('All subjects', 'すべての分野'), f.subject)}${has('subject', TALK_SUBJ).map(k => opt(k, T(k, TALK_SUBJ[k]), f.subject)).join('')}</select>
    <select id="tlk-kind" data-change="tlk.kind" aria-label="${T('Kind of event', '種類')}">${opt('', T('All kinds', 'すべての種類'), f.kind)}${has('kind', TALK_KIND).map(k => opt(k, T(k, TALK_KIND[k]), f.kind)).join('')}</select>
    <select id="tlk-format" data-change="tlk.format" aria-label="${T('In person or online', '参加方法')}">${opt('', T('In person or online', '対面・オンライン'), f.format)}${opt('In person', T('In person', '対面'), f.format)}${opt('Online', T('Can join online', 'オンライン参加可'), f.format)}</select>
    <label class="check"><input type="checkbox" id="tlk-free" data-change="tlk.free"${f.free ? ' checked' : ''}> ${T('Free only', '無料のみ')}</label>
    <label class="check"><input type="checkbox" id="tlk-open" data-change="tlk.open"${f.open ? ' checked' : ''}> ${T('Open to all or students welcome', 'どなたでも・学生歓迎のみ')}</label>
    ${picked ? `<button class="btn" type="button" data-act="tlkclear">${T('Clear filters', '絞り込みを解除')}</button>` : ''}</div>
    <p class="meta" role="status">${T(`${list.length} of ${all.length} events, soonest first`, `${all.length}件中 ${list.length}件（日付順）`)}</p>
    ${list.length ? talkList(list) : `<p class="empty">${T('No events match. Try clearing a filter.', '該当するイベントがありません。絞り込みを解除してお試しください。')}</p>`}
    <p class="note">${T('"Free" is shown only when the organiser says so. "Not announced" means the page we checked did not give that detail. Events whose details we could not fully confirm are left out.', '「無料」は主催者が明記している場合のみ表示しています。「未発表」は確認したページに記載がなかったという意味です。内容を十分に確認できなかったイベントは掲載していません。')}</p></div>`;
};
// ---- Historic sites: verified rows of the historic sites Sheet, built by build/sites.py into sites.json ----
const siteLoad = () => {
  if (D.sit) return true;
  if (!D.sitAsk) D.sitAsk = getJson('sites.json' + (MY_V ? '?v=' + MY_V : '')).then(m => { m.by = {}; m.sites.forEach(x => { m.by[x.id] = x; }); D.sit = m; render(true); },
    e => { console.error(e); D.sit = { failed: true, sites: [], by: {} }; render(true); });
  return false;
};
const SITE_KIND = { Temple: '寺院', Shrine: '神社', Castle: '城', 'Palace or villa': '宮殿・御用邸', 'Burial mound': '古墳', 'Prehistoric site': '先史時代の遺跡', Ruins: '遺跡', 'Fort or gun battery': '砲台', 'Graveyard or memorial': '墓地・慰霊碑', 'Road or post town': '街道・宿場町', Battlefield: '古戦場', Other: 'その他' };
const SITE_LEFT = { 'Original structures': ['Originals survive', '当初のものが残る'], 'Originals and reconstructions': ['Some originals, some rebuilt', '当初の建物と再建が混在'], Reconstructions: ['Rebuilt', '再建'], 'Earthworks or foundations': ['Earthworks and foundations', '土塁・石垣・基礎が残る'], 'Marker only': ['Only a marker is left', '碑のみ'] };
const SITE_OPEN = { 'Grounds and interiors': ['Grounds and interiors', '境内・敷地と建物内部'], 'Grounds only': ['Grounds only', '敷地のみ'], 'Seen from outside only': ['Seen from outside only', '外観のみ'], 'By booking only': ['By booking only', '要予約'], 'Temporarily closed': ['Temporarily closed', '一時閉鎖中'] };
const siteName = x => T(x.en || x.ja, x.ja || x.en);
const siteTile = x => `<a class="tile mus-tile" href="#site-${x.id}"><span class="mus-kind">${esc(T(x.kind, SITE_KIND[x.kind] || x.kind))}</span><b>${esc(siteName(x))}</b><span>${esc(x.city || '')}${J(x, 'built') ? ' · ' + esc(J(x, 'built')) : ''}</span>${x.adult != null ? `<span>${x.adult === 0 ? T('Free entry', '無料') : (x.freeGrounds ? (/Temple|Shrine/.test(x.kind) ? T('Grounds and main hall free · paid areas from ', '境内・本堂は無料 · 有料エリア 一般 ') : T('Grounds free · paid areas from ', '敷地は無料 · 有料エリア 一般 ')) : T('Adult from ', '一般 ')) + yen(x.adult)}${stuBit(x, true)}</span>` : ''}</a>`;
V.sites = () => {
  if (!siteLoad()) return musWait();
  const d = DOORS.sites, areas = [...new Set(D.sit.sites.map(x => x.area))];
  return `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T(d.en, d.ja)])}<h1>${T(d.en, d.ja)}</h1>
    <p class="lead">${T('Temples, shrines, castle sites, palaces and burial mounds you can visit, with what is left to see today, hours, prices and how to get there. Each page is checked against the place\u2019s own official page.', '訪れることのできる寺社、城跡、宮殿、古墳。いま何が見られるか、時間、料金、行き方を、それぞれの公式ページで確認して掲載しています。')}</p>
    <p class="note">${T(`This section has just begun: ${D.sit.sites.length} places so far, with more being added.`, `このセクションは始まったばかりです。現在${D.sit.sites.length}か所、順次追加します。`)}</p></div>
  ${D.sit.failed ? `<p class="empty">${T('The list could not be loaded. Reload the page to try again.', '一覧を読み込めませんでした。ページを再読み込みしてください。')}</p>` : ''}
  ${areas.map(a => section(T(a, MUS_AREA[a] || a), tiles(D.sit.sites.filter(x => x.area === a).map(siteTile), ''))).join('')}`;
};
V.site = id => {
  if (!siteLoad()) return musWait();
  const x = D.sit.by[id]; if (!x) return V.missing();
  const d = DOORS.sites, pair = (o, k) => (o[x[k]] ? T(o[x[k]][0], o[x[k]][1]) : '');
  const notice = J(x, 'notice') && (!x.noticeEnds || x.noticeEnds >= TODAY) ? `<p class="note mus-notice">${esc(J(x, 'notice'))}</p>` : '';
  const links = [[T('Official site', '公式サイト'), x.site], [T('Getting there', 'アクセス'), x.access]].filter(l => /^https?:/.test(l[1] || ''));
  const mus = (x.museums || []).map(i => D.mus && D.mus.by[i]).filter(Boolean); if (x.museums && !D.mus) musLoad();
  return `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T(d.en, d.ja), 'sites'], [siteName(x)])}<p><span class="badge b-ann">${esc(T(x.kind, SITE_KIND[x.kind] || x.kind))}</span></p><h1>${esc(siteName(x))}</h1>${S.lang === 'en' && x.ja ? `<p class="jatitle ja" lang="ja">${esc(x.ja)}</p>` : ''}
    ${notice}${themeChips(x.themes)}</div>
  ${J(x, 'history') ? section(T('History', '歴史'), `<p class="lead">${esc(J(x, 'history'))}</p>`) : ''}
  ${J(x, 'legend') ? section(T('Legend and tradition', '伝承'), `<p class="lead">${esc(J(x, 'legend'))}</p>`) : ''}
  ${section(T('What you can see today', 'いま見られるもの'), `<div class="facts-box">${kv([[T('What is left', '現存状況'), pair(SITE_LEFT, 'survives')], [T('On the spot', '見どころ'), J(x, 'see')], [T('Founded or built', '創建・築造'), J(x, 'built')], [T('Designations', '指定'), J(x, 'desig')], [T('Open to visitors', '公開範囲'), pair(SITE_OPEN, 'open')]])}</div>`)}
  ${section(T('Plan your visit', '訪問の計画'), `<div class="facts-box">${kv([[T('Grounds', '境内・敷地'), J(x, 'grounds')], [T('Opening hours', '拝観・開館時間'), J(x, 'hours')], [T('Last entry', '最終入場'), J(x, 'last')], [T('Closed', '休み'), J(x, 'closed')], [T('Seasonal limits', '季節による制限'), J(x, 'season')],
    [T('Admission', '料金'), J(x, 'price')], stuRow(x, true), [T('Free entry', '無料になる場合'), J(x, 'free')], [T('Booking', '予約'), J(x, 'bookHow')],
    [T('Nearest station', '最寄り駅'), J(x, 'station')], [T('From central Tokyo', '都心から'), J(x, 'travel')], [T('Address', '住所'), [x.postal ? '〒' + x.postal : '', T(x.addrEn || x.addrJa, x.addrJa || x.addrEn)].filter(Boolean).join(' ') + (S.lang === 'en' && x.addrJa && x.addrEn ? '\n' + x.addrJa : '')],
    [T('Map', '地図'), /^https?:/.test(x.maps || '') ? `<a href="${esc(x.maps)}" rel="noopener">${T('Open in Google Maps', 'Googleマップで開く')} ↗</a>` : '', true],
    [T('On foot', '歩きやすさ'), J(x, 'terrain')], [T('Wheelchair access', '車椅子'), J(x, 'wheel')], [T('Toilets', 'トイレ'), x.toilets === 'Yes' ? T('Yes', 'あり') : ''], [T('Language', '言語サポート'), J(x, 'lang')], [T('Tours', 'ガイド'), J(x, 'tours')],
    [T('Photography', '写真撮影'), J(x, 'photo')], [T('Manners', '参拝・見学のマナー'), J(x, 'manners')], [T('Stamp', '御朱印・御城印'), J(x, 'stampHow')],
    [T('Links', 'リンク'), links.map(l => `<a href="${esc(l[1])}" rel="noopener">${esc(l[0])} ↗</a>`).join(' · '), true]])}</div>`)}
  ${checkedLine(x)}
  ${mus.length ? section(T('Museum on the same site', '同じ場所にある博物館'), tiles(mus.map(musTile), '')) : ''}`;
};

// ---- Museums and exhibitions -------------------------------------------------------------------------------
// These come from the museums Sheet through build/museums.py into museums.json: only records that Sheet marks
// as verified on an official page. The file is fetched the first time a page needs it, not on every visit.
const musLoad = () => {
  if (D.mus) return true;
  if (!D.musAsk) D.musAsk = getJson('museums.json' + (MY_V ? '?v=' + MY_V : '')).then(m => {
    m.by = {}; m.museums.forEach(x => { m.by[x.id] = x; x.themes = x.themes || []; });
    m.exBy = {}; m.exhibitions.forEach(x => { m.exBy[x.id] = x; x.themes = x.themes || []; });
    D.mus = m; render(true);
  }, e => { console.error(e); D.mus = { failed: true, museums: [], exhibitions: [], by: {}, exBy: {} }; render(true); });
  return false;
};
const musWait = () => `<p class="loading" role="status">${T('Loading…', '読み込み中…')}</p>`;
const musFail = () => (D.mus.failed ? `<p class="empty">${T('The museums list could not be loaded. Reload the page to try again.', '美術館・博物館の一覧を読み込めませんでした。ページを再読み込みしてください。')}</p>` : '');
const musName = m => T(m.en || m.ja, m.ja || m.en);
const exOn = e => e.start <= TODAY && e.end >= TODAY, exNext = e => e.start > TODAY;
const exLast = e => exOn(e) && e.end <= addDays(TODAY, 14);
const exBadge = e => (e.end < TODAY ? `<span class="badge b-end">${T('Ended', '終了')}</span>` : exLast(e) ? `<span class="badge b-lim">${T('Closing soon', 'まもなく終了')}</span>` : exOn(e) ? `<span class="badge b-on">${T('On now', '開催中')}</span>` : `<span class="badge b-ann">${T('Opens ', '開幕 ')}${fmt(e.start)}</span>`);
// The student part of a price line. A museum or exhibition that charges adults but publishes no student price says so,
// so that a blank is never read as "students pay nothing".
const stuBit = (x, uni) => (x.student != null ? (x.student !== x.adult ? (uni ? T(' · university student ', ' · 大学生 ') : T(' · student ', ' · 学生 ')) + (x.student === 0 ? T('free', '無料') : yen(x.student)) : '') : x.adult > 0 ? T(' · no student price listed', ' · 学生料金の記載なし') : '');
const stuRow = (x, uni) => [uni ? T('University student price', '大学生料金') : T('Student price', '学生料金'), x.student != null ? (x.student === 0 ? T('Free', '無料') : T('From ', '') + yen(x.student) + (x.student === x.adult ? T(' (same as adults)', '（一般と同額）') : '')) : x.adult > 0 ? T('No student price listed', '学生料金の記載なし') : ''];
const exPrice = e => (e.adult === 0 ? T('Free', '無料') : e.adult ? T('Adult from ', '一般 ') + yen(e.adult) + stuBit(e) : /^not announced/i.test(e.price || '') ? T('Price not announced', '料金未発表') : '');
const exTile = e => { const m = D.mus.by[e.ins]; return `<a class="tile mus-tile" href="#exhibition-${e.id}"><span class="mus-kind">${T('Exhibition', '展覧会')} ${exBadge(e)}</span><b>${esc(T(e.en || e.ja, e.ja || e.en))}</b><span>${esc(m ? musName(m) : '')}</span><span>${fmt(e.start)} – ${fmt(e.end, true)}${exPrice(e) ? ' · ' + esc(exPrice(e)) : ''}</span></a>`; };
const musTile = m => `<a class="tile mus-tile" href="#museum-${m.id}"><span class="mus-kind">${esc(T(m.kind, MUS_KIND[m.kind] || m.kind))}</span><b>${esc(musName(m))}</b><span>${esc(T(m.city, m.city))} · ${esc(J(m, 'station') || '')}</span>${m.adult != null ? `<span>${m.adult === 0 ? T('Free entry', '入館無料') : T('Adult from ', '一般 ') + yen(m.adult)}${stuBit(m)}</span>` : ''}</a>`;
const MUS_KIND = { 'Art museum': '美術館', 'History museum': '歴史博物館', 'Historic house or garden': '歴史的建造物・庭園', 'Science museum': '科学館', 'Industry or technology museum': '産業・技術博物館', 'Craft or design museum': '工芸・デザイン', 'University museum': '大学博物館', 'Photography museum': '写真美術館', 'Architecture museum': '建築', 'Department store gallery': '百貨店ギャラリー', 'Temple or shrine museum': '寺社の宝物館', 'Sculpture park': '彫刻庭園', 'Event hall': 'イベントホール', 'Commercial gallery': 'ギャラリー', 'Alternative space': 'オルタナティブ・スペース' };
const MUS_AREA = { 'Tokyo 23 wards': '東京23区', Tama: '多摩', Kanagawa: '神奈川', Chiba: '千葉', Saitama: '埼玉', Ibaraki: '茨城', Tochigi: '栃木', Gunma: '群馬', Yamanashi: '山梨', 'Shizuoka (Atami)': '静岡（熱海）', 'Shizuoka (Mishima)': '静岡（三島）' };
const tiles = (list, empty) => (list.length ? `<div class="tiles">${list.join('')}</div>` : `<p class="empty">${empty}</p>`);
const themeChips = ids => (ids && ids.length ? `<div class="chips">${ids.map(id => CURIO.find(x => x[0] === id)).filter(Boolean).map(x => `<a class="chip" href="#topic-${x[0]}">${T(x[1], x[2])}</a>`).join('')}</div>` : '');
const EV_KIND = { Talk: 'トーク', 'Guided tour': 'ギャラリーツアー', Workshop: 'ワークショップ', 'Late opening': '夜間開館', Fair: 'フェア・即売会', Tournament: '大会', Other: 'イベント' };
const evList = evs => (evs.length ? `<div class="gd-list">${evs.map(v => `<div class="gd-item"><b>${esc(T(v.en || v.ja, v.ja || v.en))}</b> <span class="badge b-ann">${esc(T(v.kind, EV_KIND[v.kind] || v.kind))}</span>
    <span class="gd-meta">${fmt(v.start, true)}${v.end && v.end !== v.start ? ' – ' + fmt(v.end, true) : ''}${J(v, 'times') ? ' · ' + esc(J(v, 'times')) : ''}</span>
    ${v.venue ? `<span class="gd-meta">${esc(J(v, 'venue'))}</span>` : ''}${v.note ? `<span class="gd-meta">${esc(J(v, 'note'))}</span>` : ''}
    <span class="gd-meta">${esc([J(v, 'price'), J(v, 'booking')].filter(x => x && !/^not (stated|on the page)/i.test(x) && x !== '記載なし').join(' · '))}</span>
    ${/^https?:/.test(v.bookUrl || v.source || '') ? `<a href="${esc(v.bookUrl || v.source)}" rel="noopener">${T('Official page', '公式ページ')} ↗</a>` : ''}</div>`).join('')}</div>` : '');
const evOpen = v => (v.end || v.start) >= TODAY;
const evsFor = (k, id) => (D.mus.events || []).filter(v => v[k] === id && (v.end || v.start) >= TODAY);
const guideChips = e => { if (!D.gd) { gdLoad(); return ''; } const a = (e.types || []).map(i => D.gd.typeBy[i]).filter(Boolean).map(t => `<a class="chip" href="#artguide-${t.id}">${esc(T(t.en, t.ja))}</a>`), b = (e.periods || []).filter(i => D.gd.eraBy[i]).map(i => `<a class="chip" href="#era-${i}">${esc(T(D.gd.perBy[i].en, D.gd.perBy[i].ja))}</a>`); return a.length + b.length ? section(T('Read before you go', '行く前に読む'), `<div class="chips">${a.concat(b).join('')}</div>`) : ''; };
const onNowFor = (k, id) => { if (!musLoad()) return ''; const ex = D.mus.exhibitions.filter(e => (e[k] || []).includes(id) && e.end >= TODAY && e.start <= addDays(TODAY, 30)); return ex.length ? section(T('Exhibitions on now and soon', '開催中・まもなく開幕の展覧会') + ` (${ex.length})`, tiles(ex.slice(0, 8).map(exTile), ''), ex.length > 8 ? `<a class="more" href="#exhibitions">${T('All exhibitions', '展覧会をすべて見る')}</a>` : '') : ''; };
const checkedLine = o => `<p class="note">${T('Checked against the official page on ', '公式ページで確認：')}${fmt(o.checked, true)}. ${/^https?:/.test(o.source || '') ? `<a href="${esc(o.source)}" rel="noopener">${T('Official page', '公式ページ')} ↗</a>` : ''}</p>`;

// Filters shared by the museum list and the exhibition list. `key` is 'mus' or 'exh'; `kinds` are the kinds present.
const MUS_PRICE = { free: ['Free entry', '無料'], student: ['Has a student price', '学生料金あり'], u1000: ['¥1,000 or less', '1,000円以下'] };
const EXH_KIND = { 'Special exhibition': '特別展・企画展', 'Collection rotation': 'コレクション展', Festival: '芸術祭', 'Gallery show': 'ギャラリー展' };
const musFilter = (key, kinds, kindJa, areas) => { const f = S[key], opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  return `<div class="filters">
    <select id="${key}-area" data-change="${key}.area" aria-label="${T('Area', 'エリア')}">${opt('', T('All areas', 'すべてのエリア'), f.area)}${areas.map(a => opt(a, T(a, MUS_AREA[a] || a), f.area)).join('')}</select>
    <select id="${key}-kind" data-change="${key}.kind" aria-label="${T('Kind', '種類')}">${opt('', T('All kinds', 'すべての種類'), f.kind)}${kinds.map(k => opt(k, T(k, kindJa[k] || k), f.kind)).join('')}</select>
    <select id="${key}-theme" data-change="${key}.theme" aria-label="${T('Theme', 'テーマ')}">${opt('', T('Any theme', 'テーマ指定なし'), f.theme)}${CURIO.map(t => opt(t[0], T(t[1], t[2]), f.theme)).join('')}</select>
    <select id="${key}-price" data-change="${key}.price" aria-label="${T('Price', '料金')}">${opt('', T('Any price', '料金指定なし'), f.price)}${Object.entries(MUS_PRICE).map(([k, v]) => opt(k, T(v[0], v[1]), f.price)).join('')}</select>
    ${f.area || f.kind || f.theme || f.price ? `<button class="btn" type="button" data-act="musclear" data-k="${key}">${T('Clear filters', '絞り込みを解除')}</button>` : ''}</div>`; };
// The lowest price a student pays: the student price where one is published, otherwise the adult price.
const stuPays = x => (x.student != null ? x.student : x.adult);
const musPass = (f, x, area) => (!f.area || area === f.area) && (!f.kind || x.kind === f.kind) && (!f.theme || x.themes.includes(f.theme)) &&
  (!f.price || (f.price === 'free' ? x.adult === 0 || x.student === 0 : f.price === 'student' ? x.student != null && (x.student < x.adult || x.adult == null) : stuPays(x) != null && stuPays(x) <= 1000));
V.museums = () => {
  const head = `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T('Museums and exhibitions', '美術館・博物館と展覧会')])}<h1>${T('Museums and exhibitions', '美術館・博物館と展覧会')}</h1>
    <p class="lead">${T('What is on now, what closes soon, and a page for every museum, each checked against its official page.', '開催中の展覧会、まもなく終了する展示、各館の案内。いずれも公式ページで確認しています。')}</p></div>`;
  if (!musLoad()) return head + musWait();
  const ex = D.mus.exhibitions, last = ex.filter(exLast), on = ex.filter(e => exOn(e) && !exLast(e)), next = ex.filter(e => exNext(e) && e.start <= addDays(TODAY, 30)).sort((a, b) => a.start.localeCompare(b.start));
  const f = S.mus, picked = f.area || f.kind || f.theme || f.price, allAreas = Object.keys(MUS_AREA).filter(a => D.mus.museums.some(m => m.area === a));
  const shown = D.mus.museums.filter(m => musPass(f, m, m.area)), areas = allAreas.filter(a => shown.some(m => m.area === a));
  const kinds = Object.keys(MUS_KIND).filter(k => D.mus.museums.some(m => m.kind === k));
  const all = `<a class="more" href="#exhibitions">${T('All exhibitions', '展覧会をすべて見る')}</a>`;
  return head + musFail() + `
  <p class="sec"><a class="more" href="#guides">${T('New to Japanese art or history? Start with the guides', '日本の美術や歴史がはじめての方は、ガイドからどうぞ')} →</a></p>
  ${last.length ? section(T('Closing in the next two weeks', '2週間以内に終了') + ` (${last.length})`, tiles(last.slice(0, 9).map(exTile), ''), last.length > 9 ? all : '') : ''}
  ${section(T('On now', '開催中') + ` (${on.length + last.length})`, tiles(on.slice(0, 9).map(exTile), T('No exhibitions on record are open today.', '本日開催中の展覧会は登録されていません。')), all)}
  ${next.length ? section(T('Opening in the next 30 days', '30日以内に開幕') + ` (${next.length})`, tiles(next.slice(0, 6).map(exTile), ''), all) : ''}
  ${section(T('Museums by area', 'エリア別の美術館・博物館') + ` (${picked ? shown.length + T(' of ', ' / ') : ''}${D.mus.museums.length})`, musFilter('mus', kinds, MUS_KIND, allAreas) + (shown.length ? '' : `<p class="empty">${T('No museums match. Try clearing a filter.', '該当する館がありません。絞り込みを解除してお試しください。')}</p>`) + areas.map(a => { const ms = shown.filter(m => m.area === a); return `<details class="acc"${picked || a === 'Tokyo 23 wards' ? ' open' : ''}><summary class="sec-head"><h3>${T(a, MUS_AREA[a])} (${ms.length})</h3><span class="acc-ic" aria-hidden="true"></span></summary>${tiles(ms.map(musTile), '')}</details>`; }).join(''))}`;
};
V.exhibitions = () => {
  const head = `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T('Museums and exhibitions', '美術館・博物館と展覧会'), 'museums'], [T('All exhibitions', '展覧会一覧')])}<h1>${T('All exhibitions', '展覧会一覧')}</h1></div>`;
  if (!musLoad()) return head + musWait();
  const f = S.exh, areaOf = e => (D.mus.by[e.ins] || {}).area, all = D.mus.exhibitions.filter(e => exOn(e) || exNext(e)), ex = all.filter(e => musPass(f, e, areaOf(e)));
  const on = ex.filter(exOn), next = ex.filter(exNext).sort((a, b) => a.start.localeCompare(b.start));
  const bar = `<div class="sec">${musFilter('exh', Object.keys(EXH_KIND).filter(k => all.some(e => e.kind === k)), EXH_KIND, Object.keys(MUS_AREA).filter(a => all.some(e => areaOf(e) === a)))}
    <p class="meta" role="status">${T(`${ex.length} of ${all.length} exhibitions`, `${all.length}件中 ${ex.length}件`)}</p></div>`;
  return head + musFail() + bar + section(T('On now, soonest to close first', '開催中（終了日の近い順）') + ` (${on.length})`, tiles(on.map(exTile), T('None on record.', '登録なし。'))) + section(T('Coming up', '今後の展覧会') + ` (${next.length})`, tiles(next.map(exTile), T('None on record.', '登録なし。')));
};
V.museum = id => {
  if (!musLoad()) return musWait();
  const m = D.mus.by[id]; if (!m) return V.missing();
  const ex = D.mus.exhibitions.filter(e => e.ins === id && e.end >= TODAY);
  const shut = m.closedUntil && (m.closedUntil > TODAY || !/^\d{4}-/.test(m.closedUntil));
  const notice = J(m, 'notice') && (!m.noticeEnds || m.noticeEnds >= TODAY) ? `<p class="note mus-notice">${esc(J(m, 'notice'))}</p>` : '';
  const links = [[T('Official site', '公式サイト'), m.site], [T('Getting there', 'アクセス'), m.access]].filter(x => /^https?:/.test(x[1] || ''));
  return `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T('Museums and exhibitions', '美術館・博物館と展覧会'), 'museums'], [musName(m)])}<h1>${esc(musName(m))}</h1>${S.lang === 'en' && m.ja ? `<p class="jatitle ja" lang="ja">${esc(m.ja)}</p>` : ''}
    <p class="lead">${esc(J(m, 'about') || '')}</p>${shut ? `<p><span class="badge b-lim">${/^\d{4}-/.test(m.closedUntil) ? T('Closed until ', '休館中：') + fmt(m.closedUntil, true) + T('', 'まで') : T('Closed for now', '休館中')}</span></p>` : ''}${notice}${themeChips(m.themes)}</div>
  <div class="facts-box">${kv([[T('Kind', '種別'), T(m.kind, MUS_KIND[m.kind] || m.kind)], [T('Opening hours', '開館時間'), J(m, 'hours')], [T('Closed', '休館日'), J(m, 'closed')], [T('Late opening', '夜間開館'), J(m, 'late')],
    [T('Admission', '観覧料'), J(m, 'price')], stuRow(m), [T('Free entry', '無料になる場合'), J(m, 'free')], [T('Timed tickets', '日時指定'), m.timed === 'Yes' ? T('Usually needed: book a time slot before you go', '通常は必要（事前に日時指定予約）') : m.timed === 'Sometimes' ? T('Needed for some exhibitions', '展覧会により必要') : ''],
    [T('Nearest station', '最寄り駅'), J(m, 'station')], [T('Address', '住所'), [m.postal ? '〒' + m.postal : '', T(m.addrEn || m.addrJa, m.addrJa || m.addrEn)].filter(Boolean).join(' ') + (S.lang === 'en' && m.addrJa && m.addrEn ? '\n' + m.addrJa : '')],
    [T('Map', '地図'), /^https?:/.test(m.maps || '') ? `<a href="${esc(m.maps)}" rel="noopener">${T('Open in Google Maps', 'Googleマップで開く')} ↗</a>` : '', true],
    [T('Language', '言語サポート'), J(m, 'lang')], [T('Accessibility', 'バリアフリー'), J(m, 'accessib')], [T('Photography', '写真撮影'), J(m, 'photo')], [T('Facilities', '施設'), J(m, 'facil')],
    [T('Links', 'リンク'), links.map(x => `<a href="${esc(x[1])}" rel="noopener">${esc(x[0])} ↗</a>`).join(' · '), true]])}</div>
  ${checkedLine(m)}
  ${(evs => (evs.length ? section(T('Talks, tours and workshops', 'トーク・ツアー・ワークショップ') + ` (${evs.length})`, evList(evs)) : ''))(evsFor('ins', id))}
  ${section(T('Exhibitions here', 'この館の展覧会') + ` (${ex.length})`, tiles(ex.map(exTile), T('No current or coming exhibitions on record. The collection displays may still be open: see the official site.', '開催中・今後の展覧会は登録されていません。常設展は公式サイトでご確認ください。')))}`;
};
V.exhibition = id => {
  if (!musLoad()) return musWait();
  const e = D.mus.exBy[id]; if (!e) return V.missing();
  const m = D.mus.by[e.ins], title = T(e.en || e.ja, e.ja || e.en);
  const notice = J(e, 'notice') && (!e.noticeEnds || e.noticeEnds >= TODAY) ? `<p class="note mus-notice">${esc(J(e, 'notice'))}</p>` : '';
  return `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T('Museums and exhibitions', '美術館・博物館と展覧会'), 'museums'], [musName(m), 'museum-' + m.id], [title])}<p>${exBadge(e)}</p><h1>${esc(title)}</h1>${S.lang === 'en' && e.ja && e.ja !== e.en ? `<p class="jatitle ja" lang="ja">${esc(e.ja)}</p>` : ''}
    ${S.lang === 'en' && e.en && !e.enOfficial ? `<p class="note">${T('The English title is our translation, not an official one.', '')}</p>` : ''}
    <p class="lead">${esc(J(e, 'note') || '')}</p>${notice}${themeChips(e.themes)}</div>
  <div class="facts-box">${kv([[T('Where', '会場'), `<a href="#museum-${m.id}">${esc(musName(m))}</a>${J(e, 'room') ? ' · ' + esc(J(e, 'room')) : ''}`, true], [T('Dates', '会期'), `${fmt(e.start, true)} – ${fmt(e.end, true)}`], [T('About', '内容'), J(e, 'about')], [T('Artists', '出品作家'), e.artists],
    [T('Hours', '開館時間'), J(e, 'hours')], [T('Closed', '休館日'), J(e, 'closed')], [T('Display changes', '展示替え'), J(e, 'rotation')], [T('Admission', '観覧料'), J(e, 'price')], stuRow(e),
    [T('Timed tickets', '日時指定'), e.timed === 'Yes' ? T('Needed: book a time slot before you go', '必要（事前に日時指定予約）') : e.timed === 'Some days' ? T('Needed on some days', '一部の日は必要') : e.timed === 'Not announced' ? T('Not announced yet', '未発表') : T('Not needed', '不要')],
    [T('Tickets on sale from', '発売開始'), e.saleOpens ? fmt(e.saleOpens, true) : ''], [T('How to book', '購入方法'), J(e, 'booking')],
    [T('Booking', '予約'), /^https?:/.test(e.bookUrl || '') ? `<a href="${esc(e.bookUrl)}" rel="noopener">${T('Official booking page', '公式予約ページ')} ↗</a>` : '', true], [T('Language', '言語サポート'), J(e, 'lang')]])}</div>
  ${checkedLine(e)}
  ${(evs => (evs.length ? section(T('Talks, tours and workshops', 'トーク・ツアー・ワークショップ') + ` (${evs.length})`, evList(evs)) : ''))(evsFor('exh', id))}
  ${guideChips(e)}`;
};

// ---- Learning guides: art types, periods of history, glossary ------------------------------------------------
// From the museums Sheet through build/museums.py into guides.json. A guide Cole has not yet read and approved
// is marked "Draft" in the Sheet and carries a draft label here.
const gdLoad = () => {
  if (D.gd) return true;
  if (!D.gdAsk) D.gdAsk = getJson('guides.json' + (MY_V ? '?v=' + MY_V : '')).then(g => {
    g.typeBy = {}; g.types.forEach(x => { g.typeBy[x.id] = x; });
    g.perBy = {}; g.periods.forEach(x => { g.perBy[x.id] = x; });
    g.eraBy = {}; g.eras.forEach(x => { g.eraBy[x.id] = x; });
    g.eras.sort((a, b) => Number((g.perBy[a.id] || {}).from || 0) - Number((g.perBy[b.id] || {}).from || 0));
    g.types.sort((a, b) => Number(a.order || 99) - Number(b.order || 99));
    D.gd = g; render(true);
  }, e => { console.error(e); D.gd = { failed: true, types: [], periods: [], eras: [], people: [], works: [], glossary: [], links: [], typeBy: {}, perBy: {}, eraBy: {} }; render(true); });
  return false;
};
const isDraft = g => g.status !== 'Reviewed';
const draftBadge = g => (isDraft(g) ? `<span class="badge b-unv">${T('Draft', '下書き')}</span>` : '');
const draftNote = g => (isDraft(g) ? `<p class="note mus-notice">${T('Draft: this guide has not had its final read-through yet, so details may change.', '下書き：この解説は最終確認前のため、内容が変わることがあります。')}</p>` : '');
const proseSec = (head, text) => (text ? section(head, text.split(/\n\s*\n/).map(x => `<p class="prose">${esc(x.trim())}</p>`).join('')) : '');
const GD_GROUP = { 'Painting and prints': '絵画・版画', Craft: '工芸', Sculpture: '彫刻', 'Modern and contemporary': '近現代', 'Architecture and gardens': '建築・庭園' };
const GD_CAT = { 'History and society': '歴史と社会', Technique: '技法', Format: '形式', 'People and roles': '人と役割', Subject: '画題', Material: '素材', 'Museum visiting': '鑑賞の手引き', 'Period or style': '時代・様式' };
const GD_RANK = { 'National Treasure': '国宝', 'Important Cultural Property': '重要文化財', 'Historic Site': '史跡', 'Special Historic Site': '特別史跡', 'Special Place of Scenic Beauty': '特別名勝', 'Place of Scenic Beauty': '名勝' };
const gdTile = (href, kind, name, sub, g) => `<a class="tile mus-tile" href="#${href}"><span class="mus-kind">${esc(kind)} ${g ? draftBadge(g) : ''}</span><b>${esc(name)}</b><span>${esc(sub || '')}</span></a>`;
const firstLine = t => { const x = (t || '').split(/(?<=[.。])\s*/)[0]; return x.length > 130 ? x.slice(0, 128) + '…' : x; };
const whereSee = ids => { if (!ids || !ids.length) return ''; if (!musLoad()) return section(T('Where to see it', '見られる場所'), musWait()); const ms = ids.map(i => D.mus.by[i]).filter(Boolean); return ms.length ? section(T('Where to see it', '見られる場所') + ` (${ms.length})`, tiles(ms.map(musTile), '')) : ''; };
const workList = ws => (ws.length ? `<div class="gd-list">${ws.map(w => { const m = D.mus && D.mus.by[w.ins], rank = GD_RANK[w.rank]; return `<div class="gd-item"><b>${esc(T(w.en || w.ja, w.ja || w.en))}</b>${S.lang === 'en' && w.ja ? ` <span class="ja" lang="ja">${esc(w.ja)}</span>` : ''}${rank ? ` <span class="badge b-far">${T(w.rank, rank)}</span>` : ''}
    <span class="gd-meta">${[T(w.artistEn || w.artistJa, w.artistJa || w.artistEn), w.date, m ? `<a href="#museum-${m.id}">${esc(musName(m))}</a>` : esc(w.holder || '')].filter(Boolean).map((x, i) => (i === 2 ? x : esc(x))).join(' · ')}</span>
    <p>${esc(J(w, 'why') || '')}</p>${w.shown && S.lang === 'en' ? `<span class="gd-meta">${T('On show: ', '')}${esc(w.shown)}</span>` : ''}</div>`; }).join('')}</div>` : '');
const linkList = ls => (ls.length ? `<ul class="gd-links">${ls.map(l => `<li>${l.url ? `<a href="${esc(l.url)}" rel="noopener">${esc(l.title)} ↗</a>` : `<b>${esc(l.title)}</b>`} <span class="gd-meta">${esc([l.by, T(l.kind, l.kind), T(l.lang, { English: '英語', Japanese: '日本語', Both: '日英' }[l.lang] || l.lang)].filter(Boolean).join(' · '))}</span>${J(l, 'why') ? `<br>${esc(J(l, 'why'))}` : ''}</li>`).join('')}</ul>` : '');
const termList = ts => (ts.length ? `<dl class="gd-terms">${ts.map(t => `<dt id="t-${t.id}">${esc(T(t.en || t.ja, t.ja || t.en))}${S.lang === 'en' && t.ja ? ` <span class="ja" lang="ja">${esc(t.ja)}</span>` : ''}${t.kana && S.lang === 'ja' ? ` <span class="gd-meta">${esc(t.kana)}</span>` : ''}</dt><dd>${esc(J(t, 'def') || '')}</dd>`).join('')}</dl>` : '');
const gdCrumb = (...rest) => crumb([T('Home', 'ホーム'), 'start'], [T('Museums and exhibitions', '美術館・博物館と展覧会'), 'museums'], ...rest);

V.guides = () => {
  const head = `<div class="sec">${gdCrumb([T('Art and history guides', '美術と歴史のガイド')])}<h1>${T('Art and history guides', '美術と歴史のガイド')}</h1>
    <p class="lead">${T('Short guides for first-time visitors: what each kind of Japanese art is, how to look at it, the periods of Japanese history, and the words on the labels.', 'はじめての方のための短いガイド。日本美術の種類と見かた、日本史の時代、解説パネルに出てくる言葉をまとめました。')}</p></div>`;
  if (!gdLoad()) return head + musWait();
  const g = D.gd, groups = Object.keys(GD_GROUP).filter(k => g.types.some(t => t.group === k));
  const drafts = g.types.filter(isDraft).length + g.eras.filter(isDraft).length;
  return head + (drafts ? `<p class="note mus-notice">${T(`${drafts} of these ${g.types.length + g.eras.length} guides are drafts that have not had their final read-through. Each one is labelled.`, `全${g.types.length + g.eras.length}本のうち${drafts}本は最終確認前の下書きです。それぞれに表示があります。`)}</p>` : '')
  + section(T('Kinds of Japanese art', '日本美術の種類') + ` (${g.types.length})`, groups.map(k => `<h3 class="gd-h3">${T(k, GD_GROUP[k])}</h3>` + tiles(g.types.filter(t => t.group === k).map(t => gdTile('artguide-' + t.id, T('Art guide', '美術ガイド'), T(t.en, t.ja), firstLine(J(t, 'intro')), t)), '')).join(''))
  + section(T('Periods of Japanese history', '日本史の時代') + ` (${g.eras.length})`, tiles(g.eras.map(e => { const p = g.perBy[e.id] || {}; return gdTile('era-' + e.id, p.dates || '', T(p.en, p.ja), firstLine(J(e, 'intro')), e); }), ''))
  + section(T('Words on the labels', '解説に出てくる言葉'), `<div class="tiles">${gdTile('labelwords', T('Glossary', '用語集'), T(`${g.glossary.length} terms explained`, `${g.glossary.length}語を解説`), T('Techniques, formats, materials, people and museum words.', '技法、形式、素材、人と役割、鑑賞の言葉。'))}</div>`);
};
V.artguide = id => {
  if (!gdLoad()) return musWait();
  const g = D.gd, t = g.typeBy[id]; if (!t) return V.missing();
  const works = g.works.filter(w => w.type === id), schools = g.periods.filter(p => p.kind === 'School' && (p.types || []).includes(id)), terms = g.glossary.filter(x => (x.types || []).includes(id)), links = g.links.filter(l => l.about === id);
  return `<div class="sec">${gdCrumb([T('Art and history guides', '美術と歴史のガイド'), 'guides'], [T(t.en, t.ja)])}<p>${draftBadge(t)}</p><h1>${esc(T(t.en, t.ja))}</h1>${S.lang === 'en' ? `<p class="jatitle ja" lang="ja">${esc(t.ja)}${t.kana ? '（' + esc(t.kana) + '）' : ''}</p>` : ''}${draftNote(t)}
    ${(J(t, 'intro') || '').split(/\n\s*\n/).map(x => `<p class="prose">${esc(x)}</p>`).join('')}</div>
  ${proseSec(T('History in brief', '歴史のあらまし'), J(t, 'history'))}${proseSec(T('Materials and making', '素材と作り方'), J(t, 'making'))}${proseSec(T('What to observe', '観察のポイント'), J(t, 'look'))}${proseSec(T('What to notice in a gallery', '展示室で注目したいところ'), J(t, 'notice'))}
  ${onNowFor('types', id)}
  ${whereSee(t.where)}
  ${works.length ? foldSec('gd-works', T('Key works', '代表的な作品') + ` (${works.length})`, workList(works)) : ''}
  ${schools.length ? foldSec('gd-schools', T('Schools and movements', '流派と運動') + ` (${schools.length})`, `<dl class="gd-terms">${schools.map(p => `<dt>${esc(T(p.en, p.ja))}${S.lang === 'en' && p.ja ? ` <span class="ja" lang="ja">${esc(p.ja)}</span>` : ''} <span class="gd-meta">${esc(p.dates || '')}</span></dt><dd>${esc(J(p, 'traits') || '')}</dd>`).join('')}</dl>`) : ''}
  ${terms.length ? foldSec('gd-terms', T('Words to know', '知っておきたい言葉') + ` (${terms.length})`, termList(terms)) : ''}
  ${links.length ? foldSec('gd-links', T('Learn more', 'もっと知る') + ` (${links.length})`, linkList(links)) : ''}`;
};
V.era = id => {
  if (!gdLoad()) return musWait();
  const g = D.gd, e = g.eraBy[id], p = g.perBy[id]; if (!e || !p) return V.missing();
  const people = g.people.filter(x => (x.periods || []).includes(id)), works = g.works.filter(w => w.period === id), terms = g.glossary.filter(x => (x.periods || []).includes(id)), links = g.links.filter(l => l.about === id);
  const i = g.eras.indexOf(e), prev = g.eras[i - 1], next = g.eras[i + 1], nm = x => T(g.perBy[x.id].en, g.perBy[x.id].ja);
  return `<div class="sec">${gdCrumb([T('Art and history guides', '美術と歴史のガイド'), 'guides'], [T(p.en, p.ja)])}<p>${draftBadge(e)}</p><h1>${esc(T(p.en, p.ja))}</h1><p class="jatitle">${S.lang === 'en' ? `<span class="ja" lang="ja">${esc(p.ja)}</span> · ` : ''}${esc(p.dates || '')}</p>${draftNote(e)}
    ${(J(e, 'intro') || '').split(/\n\s*\n/).map(x => `<p class="prose">${esc(x)}</p>`).join('')}</div>
  ${proseSec(T('History in brief', '歴史のあらまし'), J(e, 'history'))}${proseSec(T('How people lived', '人びとの暮らし'), J(e, 'lived'))}${proseSec(T('What to observe', '観察のポイント'), J(e, 'look'))}${proseSec(T('What to notice in a history museum', '歴史博物館で注目したいところ'), J(e, 'notice'))}
  ${onNowFor('periods', id)}
  ${whereSee(e.where)}
  ${people.length ? foldSec('gd-people', T('People to know', '知っておきたい人物') + ` (${people.length})`, `<dl class="gd-terms">${people.map(x => `<dt>${esc(T(x.en || x.ja, x.ja || x.en))}${S.lang === 'en' && x.ja ? ` <span class="ja" lang="ja">${esc(x.ja)}</span>` : ''} <span class="gd-meta">${esc([x.born, x.died].filter(Boolean).join('–'))} · ${esc(J(x, 'role') || '')}</span></dt><dd>${esc(J(x, 'profile') || '')}</dd>`).join('')}</dl>`) : ''}
  ${works.length ? foldSec('gd-works', T('Key works and places', '代表的な作品と場所') + ` (${works.length})`, workList(works)) : ''}
  ${terms.length ? foldSec('gd-terms', T('Words to know', '知っておきたい言葉') + ` (${terms.length})`, termList(terms)) : ''}
  ${links.length ? foldSec('gd-links', T('Learn more', 'もっと知る') + ` (${links.length})`, linkList(links)) : ''}
  <p class="sec gd-nav">${prev ? `<a class="more" href="#era-${prev.id}">← ${esc(nm(prev))}</a>` : '<span></span>'}${next ? `<a class="more" href="#era-${next.id}">${esc(nm(next))} →</a>` : ''}</p>`;
};
V.labelwords = () => {
  const head = `<div class="sec">${gdCrumb([T('Art and history guides', '美術と歴史のガイド'), 'guides'], [T('Glossary', '用語集')])}<h1>${T('Museum glossary', '美術館・博物館の用語集')}</h1>
    <p class="lead">${T('The words you meet on museum labels, in plain language.', '解説パネルで出会う言葉を、やさしく説明します。')}</p></div>`;
  if (!gdLoad()) return head + musWait();
  const g = D.gd, cats = Object.keys(GD_CAT).filter(c => g.glossary.some(t => t.cat === c));
  const key = t => (S.lang === 'ja' ? t.kana || t.ja || '' : (t.en || '').toLowerCase());
  return head + cats.map(c => { const ts = g.glossary.filter(t => t.cat === c).sort((a, b) => key(a).localeCompare(key(b), S.lang)); return foldSec('gl-' + c, T(c, GD_CAT[c]) + ` (${ts.length})`, termList(ts)); }).join('');
};
V.topic = id => {
  const t = CURIO.find(x => x[0] === id); if (!t) return V.missing();
  const n = pool().filter(upcoming).length;
  // One mixed list per theme: what is happening now, then places to visit, whatever kind of thing each is.
  // Shows all sit in Stage and Stories (Cole, 30 Dec 2026); museums and exhibitions carry their own theme tags.
  const ready = musLoad();
  const has = o => o.themes.includes(id), main = o => (o.themes[0] === id ? 0 : 1);
  const ex = ready ? D.mus.exhibitions.filter(e => has(e) && e.end >= TODAY && e.start <= addDays(TODAY, 30)).sort((x, y) => main(x) - main(y) || x.end.localeCompare(y.end)) : [];
  const places = ready ? D.mus.museums.filter(has).sort((x, y) => main(x) - main(y)) : [];
  const evs = ready ? (D.mus.events || []).filter(v => (v.themes || []).includes(id) && evOpen(v)) : [];
  const talks = talkLoad() ? D.tlk.events.filter(v => v.themes.includes(id) && talkOpen(v)) : [];
  const spots = siteLoad() ? D.sit.sites.filter(has).sort((x, y) => main(x) - main(y)) : [];
  const showsTile = id === 'THM-02' ? `<a class="tile mus-tile" href="#home"><span class="mus-kind">${T('Shows', '公演')}</span><b>${n} ${T('upcoming shows', '件の公演予定')}</b><span>${T('Noh, Kabuki, music, dance and theatre, with sale dates and booking links.', '能・歌舞伎・音楽・舞踊・演劇。発売日と予約リンクつき。')}</span></a>` : '';
  const guides = id === 'THM-02' ? `<p><a href="#plays">${T('Repertoire', '演目')}</a> · <a href="#art-forms">${T('Art forms guide', '芸能ガイド')}</a></p>` : '';
  const body = !ready ? musWait() : musFail() + section(T('Happening now and soon', '開催中・まもなく') + ` (${ex.length + (showsTile ? 1 : 0)})`, tiles([showsTile, ...ex.slice(0, 12).map(exTile)].filter(Boolean), T('Nothing on record for this theme right now.', 'このテーマで現在登録されているものはありません。')) + guides, ex.length > 12 ? `<a class="more" href="#exhibitions">${T('All exhibitions', '展覧会をすべて見る')}</a>` : '')
    + (evs.length ? section(T('Fairs, tournaments and talks', 'フェア・大会・トーク') + ` (${evs.length})`, evList(evs)) : '')
    + (talks.length ? section(T('Talks and events in English', '英語のトーク・イベント') + ` (${talks.length})`, talkList(talks.slice(0, 6)), `<a class="more" href="#events">${T('All talks and events', 'トーク・イベントをすべて見る')}</a>`) : '')
    + section(T('Places to visit', '訪れる場所') + ` (${places.length + spots.length})`, tiles(spots.map(siteTile).concat(places.map(musTile)), T('No places on record for this theme yet.', 'このテーマの場所はまだ登録されていません。')))
    + `<p class="note">${T('More temples, shrines, historic sites and talks that fit this theme will join the same lists as they are added.', 'このテーマに合う寺社、史跡、トークも、追加され次第おなじ一覧に並びます。')}</p>`;
  return `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T('Themes', 'テーマ')], [T(t[1], t[2])])}<h1>${T(t[1], t[2])}</h1>
    <p class="lead">${T(t[5], t[6])}</p>
    <p class="topic-major">${T('Fits students of: ', '関連する専攻：')}${T(t[3], t[4])}</p></div>
  ${body}
  ${section(T('Other themes', 'ほかのテーマ'), `<div class="chips">${CURIO.filter(x => x !== t).map(x => `<a class="chip" href="#topic-${x[0]}">${T(x[1], x[2])}</a>`).join('')}</div>`)}`;
};

V.home = () => {
  const list = visible().filter(upcoming);
  const sat = addDays(TODAY, (5 - dow(TODAY) + 7) % 7), sun = addDays(sat, 1);
  const wkStart = dow(TODAY) === 6 ? TODAY : sat, wkEnd = dow(TODAY) === 6 ? TODAY : sun;
  // One-off events first, months-long runs last: a visitor asking about this weekend wants what is only on this weekend.
  const weekend = list.filter(l => playsOn(l, wkStart) !== false || playsOn(l, wkEnd) !== false).sort((a, b) => runDays(a) - runDays(b) || a.start.localeCompare(b.start));
  const two = addDays(TODAY, 14);
  const soon = list.filter(l => l.start <= two);
  const picks = weekPicks();
  const sales = list.filter(l => nextSale(l, 14)).sort((a, b) => nextSale(a).date.localeCompare(nextSale(b).date));
  const first = list[0];
  return `<div class="sec">${crumb([T('Home', 'ホーム'), 'start'], [T('Shows', '公演')])}<h1>${T('What to see soon', '近日の公演')}</h1>
    <p class="lead">${T('Noh, Kyogen and other live performing arts in and around Tokyo, with sale dates and official booking links.', '東京とその近郊の能・狂言などの公演を、発売日と公式予約リンクつきでご案内します。')}</p>
    ${filterBar()}</div>
  ${PHONE() ? '' : weekBanner() + learnBanner()}
  ${section(T('This weekend', '今週末') + ` (${fmt(wkStart)}${wkEnd !== wkStart ? ' – ' + fmt(wkEnd) : ''})`, capCards('weekend', weekend,
    first ? T(`Nothing listed this weekend. The next listing is on ${fmt(first.start, true)}.`, `今週末の掲載公演はありません。次の公演は${fmt(first.start, true)}です。`) : '', 4))}
  ${PHONE() ? weekBanner() + learnBanner() : ''}
  ${section(T('In the next two weeks', '今後2週間'), capCards('soon', soon, T('Nothing in the next two weeks with these filters.', 'この条件では今後2週間の公演はありません。'), 6), `<a class="more" href="#calendar">${T('Open the calendar', 'カレンダーを開く')}</a>`)}
  ${section(T('Going on sale in the next 14 days', '14日以内に発売'), capCards('sales', sales, T('No sale dates in the next 14 days.', '14日以内の発売はありません。'), 4), `<a class="more" href="#book-soon">${T('All sale dates', '発売日一覧')}</a>`)}
  ${section(T('Students', '学生の方へ'), `<div class="tiles"><a class="tile" href="#students"><b>${T('For students in Japan', '留学生・学生の方へ')}</b><span>${T('Student and youth prices next to full prices, with language support.', '学生・若者料金と一般料金、言語サポートを一覧で。')}</span><span>${pool().filter(l => upcoming(l) && l.hasStudent).length} ${T('upcoming listings', '件の公演')}</span></a></div>`)}
  ${picks.length ? section(T('Picks this week', '今週のおすすめ'), pickList(picks), `<a class="more" href="#this-week">${T('This week in full', '今週のダイジェスト')}</a>`) : ''}`;
};

V.calendar = () => {
  const list = visible(), c = S.cal;
  if (!c.cursor) { const nx = list.find(upcoming); c.cursor = (nx && nx.start > TODAY ? nx.start : TODAY).slice(0, 8) + '01'; }
  const first = c.cursor, last = addDays(addDays(first, 31).slice(0, 8) + '01', -1);
  let from = first, to = last;
  if (c.view === 'week') { const base = c.sel && c.sel >= first && c.sel <= last ? c.sel : (TODAY >= first && TODAY <= last ? TODAY : first); from = addDays(base, -dow(base)); to = addDays(from, 6); }
  // A run shows on the days it plays. Runs whose days are not on record are kept apart and marked "not confirmed".
  const on = d => list.filter(l => playsOn(l, d) === true), unsure = d => list.filter(l => playsOn(l, d) === null);
  const runrow = (l, q) => `<a class="runrow f-${l.forms[0]}${q ? ' q' : ''}" href="#listing-${l.id}"><b>${esc(title(l))}</b><small>${esc([venueName(D.venueBy[l.venue]), l.open ? T('open run', 'ロングラン') : T('until ', '') + fmt(l.end) + T('', 'まで')].filter(Boolean).join(' · '))}</small></a>`;
  const salesOn = d => (c.sales ? list.flatMap(l => l.sales.filter(s => s.date === d).map(s => ({ l, s }))) : []);
  const tabs = [['month', T('Month', '月')], ['week', T('Week', '週')], ['list', T('List', 'リスト')]];
  const agenda = (a, b, showEmpty, full) => {
    let out = '';
    for (let d = a; d <= b; d = addDays(d, 1)) {
      const all = on(d), sl = salesOn(d), qs = unsure(d);
      // A run of a week or more is listed in full on its first and last day; in between, phones show it as one short line.
      const runs = full || !PHONE() ? [] : all.filter(l => diffDays(l.start, l.end) >= 7 && l.start !== d && l.end !== d);
      const ev = runs.length ? all.filter(l => !runs.includes(l)) : all;
      if (!all.length && !sl.length && !qs.length && !showEmpty) continue;
      const more = (runs.length ? `<div class="runrows"><span class="runhead">${T('Long runs also playing today', 'この日も上演中のロングラン公演')}</span>${runs.map(l => runrow(l)).join('')}</div>` : '')
        + (qs.length ? `<div class="runrows"><span class="runhead">${T('Running in this period, but we have not confirmed that it plays on this day', '期間中の公演（この日の上演は未確認）')}</span>${qs.map(l => runrow(l, true)).join('')}</div>` : '');
      out += `<div class="agenda-day" id="d-${d}"><div class="agenda-date">${esc(fmt(d))}${d === TODAY ? `<small>${T('Today', '本日')}</small>` : ''}</div><div class="agenda-items">
        ${sl.map(x => `<a class="salerow" href="#listing-${x.l.id}"><b>◆ ${esc(T(KIND[x.s.kind][0], KIND[x.s.kind][1]))}</b><span>${esc(title(x.l))} (${esc(fmtRange(x.l))})</span>${saleTimeHtml(x.s, x.l)}</a>`).join('')}
        ${ev.map(card).join('') || (sl.length || more ? '' : `<span class="empty">${T('No listings', '掲載なし')}</span>`)}${more}</div></div>`;
    }
    return out ? `<div class="agenda">${out}</div>` : `<p class="empty">${T('No listings in this period with these filters.', 'この期間・条件の公演はありません。')}</p>`;
  };
  let body, allDates = false;
  if (c.view === 'month') {
    const gridStart = addDays(first, -dow(first)), gridEnd = addDays(last, 6 - dow(last));
    let cells = DOW[S.lang].map(x => `<div class="dow">${x}</div>`).join('');
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) {
      if (d < first || d > last) { cells += `<div class="day out"><span class="num">${+d.slice(8)}</span></div>`; continue; }
      const ev = on(d), sl = salesOn(d), qn = unsure(d).length;
      cells += `<button type="button" class="day${d === TODAY ? ' today' : ''}${d === c.sel ? ' sel' : ''}" data-act="day" data-d="${d}" aria-label="${esc(fmt(d))}: ${ev.length} ${T('listings', '件')}${qn ? T(`, ${qn} more not confirmed for this day`, `、ほか未確認${qn}件`) : ''}">
        <span class="num">${+d.slice(8)}</span>
        ${ev.slice().sort((x, y) => diffDays(x.start, x.end) - diffDays(y.start, y.end)).slice(0, 3).map(l => `<span class="pill f-${l.forms[0]}">${esc(title(l))}</span>`).join('')}
        ${ev.length > 3 || qn ? `<span class="morepill">${ev.length > 3 ? '+' + (ev.length - 3) : ''}${qn ? ` <span class="qmark">?${qn}</span>` : ''}</span>` : ''}
        ${sl.length ? `<span class="salemark">◆ ${sl.length} ${T(sl.length > 1 ? 'sales' : 'sale', '発売')}</span>` : ''}</button>`;
    }
    const sel = c.sel && c.sel >= first && c.sel <= last ? c.sel : '';
    // Long runs this month: one line each, with a mark for every day of the month, so days off are plain to see.
    // An open run stays on the list for two months after the last date we know of.
    const inMonth = l => l.start <= last && (l.end >= first || (l.open && addDays(l.end, 62) >= first));
    const nDays = +last.slice(8), dayIso = n => first.slice(0, 8) + String(n).padStart(2, '0');
    // A run with gaps is left off in a month where it has no performance at all.
    const anyDay = l => Array.from({ length: nDays }, (_, i) => dayIso(i + 1)).some(d => (l.open && d > l.end) || playsOn(l, d) !== false);
    const long = list.filter(l => inMonth(l) && l.days !== 'none' && (diffDays(l.start, l.end) >= 7 || l.open) && anyDay(l)).sort((x, y) => x.start.localeCompare(y.start) || x.id.localeCompare(y.id));
    const loose = list.filter(l => inMonth(l) && l.days === 'none');
    const strip = l => { let h = ''; for (let n = 1; n <= nDays; n++) { const d = dayIso(n), p = playsOn(l, d), k = d < l.start || (d > l.end && !l.open) ? 'x' : d > l.end ? 'q' : p === true ? 'on' : p === null ? 'q' : 'off'; h += `<i class="${k}${d === TODAY ? ' now' : ''}" title="${esc(fmt(d))}"></i>`; } return h; };
    const some = k => long.some(l => { for (let n = 1; n <= nDays; n++) { const d = dayIso(n); if (k === 'q' ? (d >= l.start && (playsOn(l, d) === null || d > l.end)) : (d >= l.start && d <= l.end && playsOn(l, d) === false)) return true; } return false; });
    const longBox = long.length || loose.length ? section(T('Long runs this month', '今月のロングラン公演'), (long.length ? `<div class="longruns" style="--n:${nDays}">
        <div class="lr-head"><span></span><div class="lr-days">${Array.from({ length: nDays }, (_, i) => `<i>${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</i>`).join('')}</div></div>
        ${long.map(l => `<div class="lr f-${l.forms[0]}"><a href="#listing-${l.id}"><b>${esc(title(l))}</b><small>${esc(l.open ? T(`open run, dates known to ${fmt(l.end)}`, `ロングラン（${fmt(l.end)}まで発表）`) : fmtRange(l))}</small></a><div class="lr-days" role="img" aria-label="${esc(daysText(l) || fmtRange(l))}">${strip(l)}</div></div>`).join('')}</div>
        <div class="legend lr-legend"><span><i class="on"></i>${T('plays', '公演あり')}</span>${some('off') ? `<span><i class="off"></i>${T('no performance', '休演')}</span>` : ''}${some('q') ? `<span><i class="q"></i>${T('running, but days not confirmed: check the official calendar', '上演期間中（公演日は未確認：公式カレンダーをご確認ください）')}</span>` : ''}</div>` : '')
      + (loose.length ? `<p class="note">${T('No fixed days (by appointment, or a schedule that changes): ', '決まった公演日なし（予約制など）：')}${loose.map(l => `<a href="#listing-${l.id}">${esc(title(l))}</a>`).join(T(', ', '、'))}</p>` : '')) : '';
    body = `<div class="grid">${cells}</div>
      <div class="legend">${[...new Set(list.flatMap(l => l.forms[0]))].map(k => `<span class="f-${k}"><i></i>${esc(formName(k))}</span>`).join('')}<span>◆ ${T('ticket sale date', '発売日')}</span>${list.some(l => !daysKnown(l) && l.days !== 'none' && l.start <= last && l.end >= first) ? `<span><span class="qmark">?</span> ${T('a run in progress whose days are not confirmed', '上演期間中で公演日が未確認の公演')}</span>` : ''}</div>
      ${sel ? section(fmt(sel, true), agenda(sel, sel, true, true)) : `<p class="note">${T('Select a day to see its listings.', '日付を選ぶとその日の公演が表示されます。')}</p>`}${longBox}`;
  } else if (c.view === 'list' && S.follow && list.length) { allDates = true; body = agenda(list[0].start, list.reduce((m, l) => (l.end > m ? l.end : m), ''), false); }
  else {
    // On phones the list for the current month starts today; a button brings back the earlier days.
    const cut = c.view === 'list' && PHONE() && !S.more.calpast && TODAY > first && TODAY <= last;
    body = (cut ? `<button class="btn showall earlier" type="button" data-act="showall" data-k="calpast">${T('Show earlier days this month', '今月のこれまでの日を表示')}</button>` : '') + agenda(cut ? TODAY : from, to, c.view === 'week');
  }
  return `<div class="sec"><h1>${T('Calendar', 'カレンダー')}</h1>${filterBar()}</div>
    <div class="cal-bar">
      <div class="cal-nav"><button class="btn" type="button" data-act="month" data-n="-1" aria-label="${T('Previous month', '前の月')}">‹</button>
        <h2>${esc(allDates ? T('All dates', '全日程') : c.view === 'week' ? `${fmt(from)} – ${fmt(to)}` : monthName(first))}</h2>
        <button class="btn" type="button" data-act="month" data-n="1" aria-label="${T('Next month', '次の月')}">›</button>
        <button class="btn todaybtn" type="button" data-act="today">${T('Today', '今日')}</button></div>
      <div class="filters"><label class="check"><input type="checkbox" id="cal-sales" data-change="calSales"${c.sales ? ' checked' : ''}> ◆ ${PHONE() ? T('Sale dates', '発売日') : T('Show sale dates', '発売日を表示')}</label>
        <div class="tabs">${tabs.map(t => `<button type="button" data-act="calview" data-v="${t[0]}" aria-pressed="${c.view === t[0]}">${t[1]}</button>`).join('')}</div></div>
    </div>${body}`;
};

V['book-soon'] = () => {
  const list = visible().filter(upcoming);
  const ev = list.flatMap(l => l.sales.filter(s => okDate(s.date) && (s.end || s.date) >= TODAY).map(s => ({ l, s, n: Math.max(0, diffDays(TODAY, s.date)) }))).sort((a, b) => a.s.date.localeCompare(b.s.date));
  const row = x => `<div class="soon"><div class="count${x.n > 14 ? ' later' : ''}"><b>${x.n === 0 ? (x.s.date < TODAY ? T('Open', '受付中') : T('Today', '本日')) : x.n}</b><span>${x.n === 0 ? '' : T(x.n === 1 ? 'day' : 'days', '日後')}</span>
      <span>${esc(T(KIND[x.s.kind][0], KIND[x.s.kind][1]))}</span><span>${esc(fmt(x.s.date))}</span></div>
      <div class="soon-main">${card(x.l)}<div class="salebar"><span><b>◆ ${esc(x.s.date < TODAY ? T(KIND[x.s.kind][0] + ' opened', KIND[x.s.kind][1] + '受付開始') : T(OPENS[x.s.kind][0], OPENS[x.s.kind][1]))}</b> ${esc(fmt(x.s.date))}${x.s.end ? ' – ' + esc(fmt(x.s.end)) : ''} · ${saleTimeHtml(x.s, x.l)}</span>${addCal(x.l, x.s)}</div></div></div>`;
  const near = ev.filter(x => x.n <= 14), later = ev.filter(x => x.n > 14);
  const unknown = list.filter(l => statusOf(l) === 'Announced' && !l.sales.some(s => (s.end || s.date) >= TODAY));
  return `<div class="sec"><h1>${T('Book soon', 'まもなく発売')}</h1>
    <p class="lead">${T('Presale, lottery and general sale dates, soonest first. Popular performances can sell out in the presale, so the date to remember is often well before the show.', '先行販売・抽選・一般発売の日程を近い順に並べています。人気公演は先行で売り切れることもあります。')}</p>
    ${fold('subscribe', `◆ ${T('Get reminders in your calendar', 'カレンダーで発売日を受け取る')}`, `<div class="subscribe"><b>◆ ${T('Get reminders in your calendar', 'カレンダーで発売日を受け取る')}</b>
      <div class="chips"><a class="chip" href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent('webcal://' + FEED)}" target="_blank" rel="noopener">Google Calendar</a><a class="chip" href="webcal://${FEED}">${T('Apple Calendar or Outlook', 'Appleカレンダー・Outlook')}</a><a class="chip" href="https://${FEED}" download>${T('Download the file (.ics)', 'ファイルをダウンロード (.ics)')}</a></div>
      <p class="note">${T('Subscribing adds every sale date for verified listings to your own calendar, with a reminder the day before, and it updates by itself after each weekly check. Calendar apps fetch updates about once a day. Times are Tokyo time. Always confirm on the official page.', '確認済み公演の発売日がご自身のカレンダーに追加され、前日に通知されます。毎週の確認後に自動で更新されます（反映は1日程度かかることがあります）。時刻は日本時間です。必ず公式ページでご確認ください。')}</p></div>`)}${filterBar()}</div>
  ${section(T('In the next 14 days', '14日以内'), near.length ? `<div class="soon-list">${near.map(row).join('')}</div>` : `<p class="empty">${T('No sale dates in the next 14 days.', '14日以内の発売はありません。')}</p>`)}
  ${section(T('Later', 'それ以降'), later.length ? `<div class="soon-list">${(S.more.later ? later : later.slice(0, 10)).map(row).join('')}</div>${later.length > 10 && !S.more.later ? showAll('later', later.length) : ''}` : `<p class="empty">${T('No later sale dates recorded.', '以降の発売日は未登録です。')}</p>`)}
  ${section(T('Announced, sale date not published yet', '発売日未発表'), capCards('unknown', unknown, T('None.', 'ありません。'), 6, true))}`;
};

// ---------- This week: a short digest ----------
// Openings, ticket sales and last chances are worked out from the listings each time the page opens, so they stay
// right between weekly updates. Picks are hand-written (Weekly Picks tab of the Sheet). Verified listings only.
const weekStart = () => addDays(TODAY, -dow(TODAY)); // this week's Monday, Japan time
function weekPicks() {
  const live = (D.picks || []).map(p => Object.assign({ l: D.listingBy[p.id] }, p)).filter(p => p.l && shown(p.l) && p.week <= weekStart() && upcoming(p.l) && statusOf(p.l) !== 'Cancelled');
  const week = live.map(p => p.week).sort().pop();
  return live.filter(p => p.week === week);
}
const pickList = picks => `<div class="picks">${picks.map(p => `<div class="pick">${card(p.l)}<p class="why"><b>${T('Why', 'おすすめの理由')}</b> ${esc(T(p.en, p.ja))}</p></div>`).join('')}</div>`;
const weekBanner = () => `<a class="learnbar weekbar" href="#this-week"><span class="ico" aria-hidden="true">週</span><span><b>${T('This week: a five-minute digest', '今週のダイジェスト（5分で読めます）')}</b><small>${T('What opens, which tickets go on sale, last chances and a few picks.', '初日を迎える公演、チケット発売、まもなく終了の公演、おすすめをまとめました。')}</small></span></a>`;
V['this-week'] = () => {
  const end = addDays(TODAY, 14), mon = weekStart();
  const list = D.listings.filter(l => shown(l) && upcoming(l) && statusOf(l) !== 'Cancelled' && !isFar(l));
  const price = l => (l.minPrice != null ? fromPrice(l.minPrice) : '');
  const row = (l, when, extra, act) => `<div class="wk f-${l.forms[0]}"><span class="when">${esc(when)}</span><span class="what"><a href="#listing-${l.id}"><b>${esc(title(l))}</b></a>
      <small>${esc([formLabel(l), venueName(D.venueBy[l.venue]), price(l)].filter(Boolean).join(' · '))}${extra || ''}</small></span>
      <span class="act">${act || ''}${badge(l)}${l.bookUrl ? `<a class="chip" href="${esc(bookTarget(l).url)}" rel="noopener">${T('Official page', '公式ページ')} ↗</a>` : ''}</span></div>`;
  const rows = (items, empty) => (items.length ? `<div class="wklist">${items.join('')}</div>` : `<p class="empty">${esc(empty)}</p>`);
  const picks = weekPicks();
  const opening = list.filter(l => l.start >= TODAY && l.start <= end).sort((a, b) => a.start.localeCompare(b.start));
  const sales = list.flatMap(l => l.sales.filter(s => okDate(s.date) && s.date >= TODAY && s.date <= end).map(s => ({ l, s }))).sort((a, b) => (a.s.date + a.s.time).localeCompare(b.s.date + b.s.time));
  const last = list.filter(l => l.start < TODAY && l.end <= end && l.end >= TODAY && !l.open).sort((a, b) => a.end.localeCompare(b.end));
  const toDay = d => (d === TODAY ? T('Today', '本日') : fmt(d));
  return `<div class="sec"><h1>${T('This week', '今週のダイジェスト')}</h1>
    <p class="lead">${T(`Week of ${fmt(mon, true)}. A five-minute read on the next 14 days: what opens, which tickets go on sale, and what is about to close.`, `${fmt(mon, true)}の週。今後14日間に初日を迎える公演、チケット発売、まもなく終了する公演を5分でまとめます。`)}</p>
    <p class="note">${T(`Only listings confirmed on an official page are shown. The lists are worked out from today's date (${fmt(TODAY)}, Tokyo time); the picks are chosen by hand each Monday. Data checked up to ${D.built}. Always confirm on the official page before you book.`, `公式ページで確認できた公演のみ掲載しています。一覧は本日（${fmt(TODAY)}・日本時間）を基準に自動で作成し、おすすめは毎週月曜に選んでいます。データ確認日：${D.built}。予約の前に必ず公式ページでご確認ください。`)}</p></div>
  ${picks.length ? section(T('Picks', 'おすすめ'), (picks[0].week !== mon ? `<p class="note">${T(`Chosen in the week of ${fmt(picks[0].week)} and still to come.`, `${fmt(picks[0].week)}の週に選んだ公演のうち、これから観られるものです。`)}</p>` : '') + pickList(picks)) : ''}
  ${section(T('Tickets going on sale', 'チケット発売') + ` (${sales.length})`, rows(sales.map(x => row(x.l, toDay(x.s.date) + (x.s.time ? ' ' + x.s.time : ''), ` · <b class="salekind">${esc(T(KIND[x.s.kind][0], KIND[x.s.kind][1]))}</b> · ${saleTimeHtml(x.s, x.l)} · ${T('performance', '公演日')} ${esc(fmtRange(x.l))}`, addCal(x.l, x.s))), T('No sale dates in the next 14 days.', '14日以内の発売はありません。')), `<a class="more" href="#book-soon">${T('All sale dates and reminders', '発売日一覧と通知')}</a>`)}
  ${section(T('Opening in the next two weeks', '今後2週間に始まる公演') + ` (${opening.length})`, rows(opening.map(l => row(l, toDay(l.start), l.end !== l.start ? ` · ${T('until ', '')}${esc(fmt(l.end))}${T('', 'まで')}` : '')), T('Nothing opens in the next two weeks.', '今後2週間に始まる公演はありません。')), `<a class="more" href="#calendar">${T('Open the calendar', 'カレンダーを開く')}</a>`)}
  ${section(T('Last chances', 'まもなく終了') + ` (${last.length})`, `<p class="note">${T('Already running and closing within 14 days. The date is the final day.', '上演中で、14日以内に終了する公演です。日付は最終日です。')}</p>` + rows(last.map(l => row(l, T('Ends ', '') + (l.end === TODAY ? T('today', '本日') : fmt(l.end)) + T('', 'まで'))), T('Nothing closes in the next two weeks.', '今後2週間に終了する公演はありません。')))}`;
};

// Venue location: a Google Maps search link built from the official Japanese name, so no coordinates are needed.
const gmaps = (name, city) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ' ' + city.replace(/\s*\(.*?\)/g, ''));
const mapLink = (name, city) => `<a href="${esc(gmaps(name, city))}" rel="noopener">${T('Open in Google Maps', 'Googleマップで開く')} ↗</a>`;

V.explore = () => {
  const tile = (h, en, ja, den, dja, n) => `<a class="tile" href="#${h}"><b>${T(en, ja)}</b><span>${T(den, dja)}</span><span>${n}</span></a>`;
  return `<div class="sec"><h1>${T('Explore', 'さがす')}</h1><div class="tiles">
    ${tile('this-week', 'This week', '今週のダイジェスト', 'Openings, ticket sales, last chances and a few picks for the next 14 days.', '今後14日間の初日・発売・まもなく終了とおすすめ。', '')}
    ${tile('learn', 'Introductions', '入門ガイド', 'Noh, Kyogen, Bunraku, Kabuki, Butoh and more for first-timers: history, performers, what you see on stage and your first visit.', '能・狂言・文楽・歌舞伎・舞踏などの入門。歴史・演者・舞台・初めての鑑賞。', D.learn.length + T(' chapters', '章'))}
    ${tile('art-forms', 'Art forms guide', '芸能ガイド', 'New to Noh or Kyogen? Start here.', 'はじめての方はこちらから。', D.forms.length + T(' forms', '種'))}
    ${tile('plays', 'Repertoire', '演目', 'Noh, Kyogen, Bunraku and Kabuki plays, with deep dives and upcoming performances.', '能・狂言・文楽・歌舞伎の演目。解説と上演予定つき。', D.plays.length + T(' plays', '曲'))}
    ${tile('authors', 'Playwrights and sources', '作者と典拠', 'Zeami, Chikamatsu, Mokuami and the books the plays come from, such as The Tale of Genji.', '世阿弥・近松・黙阿弥などの作者と、源氏物語など演目のもとになった作品。', (D.authors || []).length + (D.works || []).length + T(' pages', 'ページ'))}
    ${tile('performers', 'Performers', '演者', 'Profiles, schools and where they perform next.', '流儀・経歴と出演予定。', D.performers.length + T(' people', '名'))}
    ${tile('venues', 'Venues', '会場', 'Theatres, temples and halls, with access and booking routes.', '能楽堂・寺社・ホールの情報。', D.venues.length + T(' venues', '会場'))}
    ${tile('stages', 'Famous stages', '名舞台・名劇場', 'Historic stages and theatres across Japan, from the Noh stage over the sea at Itsukushima to the oldest Kabuki playhouse.', '嚴島神社の海上の能舞台から現存最古の芝居小屋まで、全国の名高い舞台と劇場。', (D.stages || []).length + T(' stages', '件'))}
    ${tile('glossary', 'Glossary', '用語集', 'Shite, waki, tayu, kashira and other stage words explained.', 'シテ、ワキ、太夫、かしらなど舞台の言葉。', D.glossary.length + T(' terms', '語'))}
    ${tile('themes', 'Seasons and themes', '季節とテーマ', 'Browse by season or by the kind of story.', '季節や物語の種類からさがす。', '')}
  </div></div>
  ${section(T('For you', '目的からさがす'), `<div class="tiles"><a class="tile" href="#students"><b>${T('For students in Japan', '留学生・学生の方へ')}</b><span>${T('Student and youth prices next to full prices, with language support.', '学生・若者料金と一般料金、言語サポートを一覧で。')}</span><span>${pool().filter(l => upcoming(l) && l.hasStudent).length} ${T('upcoming listings', '件の公演')}</span></a>${Object.entries(LENSES).map(([k, x]) => `<a class="tile" href="#for-${k}"><b>${esc(T(x.en, x.ja))}</b><span>${pool().filter(l => upcoming(l) && x.test(l)).length} ${T('upcoming listings', '件の公演')}</span></a>`).join('')}</div>`)}
  <p><a href="#about">${T('About this guide', 'このサイトについて')}</a></p>`;
};

// ---------- famous stages (Famous Stages tab) ----------
// Profiles of historic stages and theatres anywhere in Japan. A stage that is also one of our venues links both ways.
const stageName = s => T(s.en, s.ja);
const stageForms = s => s.forms.map(f => f.toLowerCase()).filter(f => FORMS[f]);
V.stages = () => {
  const all = D.stages || [], groups = [['noh', T('Noh and Kyogen stages', '能・狂言の舞台')], ['kabuki', T('Kabuki theatres', '歌舞伎の劇場')], ['bunraku', T('Bunraku theatres', '文楽の劇場')]];
  const card = s => `<a class="pcard f-${stageForms(s)[0] || 'other'}" href="#stage-${s.id}"><span class="avatar sq" aria-hidden="true">${GLYPH[stageForms(s)[0]] || '舞'}</span><span><b>${esc(stageName(s))}</b><small>${esc([S.lang === 'en' ? s.ja : s.kana, T(s.placeEn, s.placeJa), s.built, T(s.desigEn, s.desigJa)].filter(Boolean).join(' · '))} →</small></span></a>`;
  const used = new Set(), blocks = groups.map(([f, head]) => { const xs = all.filter(s => !used.has(s.id) && stageForms(s).includes(f)); xs.forEach(s => used.add(s.id)); return xs.length ? section(head + ` (${xs.length})`, `<div class="proglist">${xs.map(card).join('')}</div>`) : ''; });
  const rest = all.filter(s => !used.has(s.id));
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Famous stages', '名舞台・名劇場')])}<h1>${T('Famous stages', '名舞台・名劇場')}</h1>
    <p class="lead">${T('Historic stages and theatres across Japan: what makes each one special, and when you can see a performance there. Many are far from Tokyo. Stages where this guide lists performances link to their venue page.', '全国の名高い舞台と劇場を紹介します。それぞれの見どころと、公演を観られる機会をまとめました。東京から離れた場所も多く含みます。当サイトに公演情報がある舞台は、会場ページにリンクしています。')}</p></div>
  ${blocks.join('')}${rest.length ? section(T('Other stages', 'そのほか'), `<div class="proglist">${rest.map(card).join('')}</div>`) : ''}`;
};
V.stage = id => {
  const s = (D.stages || []).find(x => x.id === id); if (!s) return V.missing();
  const v = s.venue && D.venueBy[s.venue], fs = stageForms(s);
  const lines = t => t.split('\n').filter(Boolean).map(p => { const i = p.search(/[:：]/); return `<p>${i > 0 && i < 60 ? `<b>${esc(p.slice(0, i + 1))}</b>${esc(p.slice(i + 1))}` : esc(p)}</p>`; }).join('');
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Famous stages', '名舞台・名劇場'), 'stages'], [stageName(s)])}<h1>${esc(stageName(s))}</h1>
    <p class="jatitle ja" lang="ja" style="font-family:var(--display);color:var(--muted)">${esc(s.ja)}${s.kana ? '（' + esc(s.kana) + '）' : ''}</p></div>
  <div class="detail"><div>
    ${section(T('About this stage', 'この舞台について'), T(s.profEn, s.profJa).split(/\n\s*\n/).map(p => `<p class="prose">${esc(p)}</p>`).join(''))}
    ${section(T('Seeing a performance there', 'ここで公演を観るには'), `<div class="follow-box">${lines(T(s.seeEn, s.seeJa))}${v ? `<p><a class="more" href="#venue-${v.slug}">${T('Performances listed at ', '会場ページ：')}${esc(venueName(v))} →</a></p>` : ''}
      <p class="meta">${T('Dates and prices change from year to year. Confirm on the official page before you travel.', '日程や料金は年によって変わります。お出かけ前に必ず公式ページでご確認ください。')}</p></div>`)}
  </div><div>
    <div class="facts-box">${kv([[T('Name in Japanese', '日本語名'), s.ja], [T('Reading', '読み'), s.kana], [T('Kind of stage', '種類'), s.kind], [T('Art forms', '芸能'), fs.map(f => `<a href="#art-${f}">${esc(formName(f))}</a>`).join(' · '), true],
      [T('Place', '所在地'), T(s.placeEn, s.placeJa)], [T('Built', '建築'), s.built], [T('Designation', '文化財指定'), T(s.desigEn, s.desigJa)],
      [T('Map', '地図'), mapLink(s.ja.replace(/（.*?）/g, ''), s.placeJa), true],
      [T('Official page', '公式ページ'), /^https?:/.test(s.site) ? linkify(s.site) : '', true]])}</div>
    <p class="trust">${T('Written from these pages, read ', '下記のページをもとに作成（確認日 ')}${esc(s.read)}${T(': ', '）：')}${linkify(s.src)}</p>
    <p class="meta">${T('Spotted a mistake? ', '誤りに気づいたら ')}${reportLink(s.id, s.ja, T('Tell us', 'お知らせください'))}</p>
  </div></div>`;
};

V.venues = () => {
  const up = pool().filter(upcoming), n = s => up.filter(l => l.venue === s).length;
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Venues', '会場')])}<h1>${T('Venues', '会場')}</h1><p class="lead">${T('Theatres, temples and halls by area. Each venue page has a Google Maps link.', 'エリア別の会場一覧です。各会場ページにGoogleマップへのリンクがあります。')}</p></div>` +
    Object.entries(AREAS).map(([k, a]) => { const vs = D.venues.filter(v => v.area === k); return vs.length ? section(T(a[0], a[1]), `<div class="rows">${vs.map(v =>
      `<a class="row" href="#venue-${v.slug}"><span class="t">${esc(venueName(v))}${S.lang === 'en' ? `<small lang="ja">${esc(v.ja)}</small>` : ''}</span><span class="m">${esc(J(v, 'city'))}${v.station ? ' · ' + esc(J(v, 'station')) : ''}</span><span class="r">${n(v.slug)} ${T('upcoming', '件')}</span></a>`).join('')}</div>`) : ''; }).join('');
};
V.venue = slug => {
  const v = D.venueBy[slug]; if (!v) return V.missing();
  const ls = pool().filter(l => l.venue === slug), up = ls.filter(upcoming);
  const links = [[T('Official site', '公式サイト'), v.site], [T('Schedule', '公演スケジュール'), v.schedule], [T('Tickets', 'チケット'), v.ticketing]].filter(x => /^https?:/.test(x[1]));
  return `<div class="sec">${crumb([T('Venues', '会場'), 'venues'], [venueName(v)])}<h1>${esc(venueName(v))}</h1>${S.lang === 'en' ? `<p class="jatitle ja" lang="ja">${esc(v.ja)}</p>` : ''}</div>
  <div class="facts-box">${kv([[T('Area', 'エリア'), J(v, 'city')], [T('Nearest station', '最寄り駅'), J(v, 'station')], [T('Address', '住所'), [v.postal ? '〒' + v.postal : '', T(v.addrEn || v.addrJa, v.addrJa || v.addrEn)].filter(Boolean).join(' ') + (S.lang === 'en' && v.addrJa && v.addrEn ? '\n' + v.addrJa : '')],
    [T('Map', '地図'), v.maps ? `<a href="${esc(v.maps.replace(/[^!-~]/g, encodeURIComponent))}" rel="noopener">${T('Open in Google Maps', 'Googleマップで開く')} ↗</a>` : mapLink(v.ja, v.city), true],
    [T('Links', 'リンク'), links.map(x => `<a href="${esc(x[1])}" rel="noopener">${esc(x[0])}</a>`).join(' · '), true]])}</div>
  ${v.addrJa || v.addrEn ? '' : `<p class="note">${T('The street address has not been checked on the venue’s own page yet. The map link searches on the venue’s name.', '住所は公式ページで未確認です。地図リンクは会場名で検索します。')}</p>`}
  ${(D.stages || []).filter(s => s.venue === v.slug).map(s => `<p class="sec"><a class="more" href="#stage-${s.id}">${T('The story of this stage: ', 'この舞台の歴史：')}${esc(stageName(s))} →</a></p>`).join('')}
  ${v.guide && S.lang === 'en' ? foldSec('guide', 'Visiting without Japanese', guideBox(v)) : ''}
  ${section(T('Upcoming here', 'この会場の今後の公演') + ` (${up.length})`, cards(up, T('No upcoming listings recorded.', '今後の公演は未登録です。')))}`;
};

// ---------- English for Japanese text (English view only) ----------
// Official Japanese titles, names and terms stay on the page, but never alone: enPair() puts a romanised
// or translated reading in front of them. Readings come from three places, in this order:
//   1. the "English Lookup" tab of the Sheet (D.enMap: Japanese text -> English), for anything written by hand;
//   2. names already in the database (performers, plays, glossary terms, venues);
//   3. the small rules below for dates, eras, generations and family or teacher phrases.
// Text with no reading yet is shown as it is, so nothing is ever hidden.
const JA_RE = /[\u3040-\u30ff\u3400-\u9fff]/;
let EN = null, EN_TITLES = null, EN_PHRASES = [], EN_PREF = '';
function enIndex() {
  EN = new Map(); EN_TITLES = new Map();
  const put = (k, v) => { k = String(k || '').trim(); if (k && v && JA_RE.test(k) && !EN.has(k)) EN.set(k, v); };
  Object.entries(D.enMap || {}).forEach(([k, v]) => put(k, v));
  // When the data comes in two files, the first one carries these names as plain pairs (enNames), so readings are right from the start.
  const N = D.enNames || { performers: D.performers.map(p => [p.ja, p.romaji]), plays: D.plays.map(p => [p.ja, p.romaji]), glossary: D.glossary.map(g => [g.ja, g.term]) };
  N.performers.forEach(([ja, romaji]) => { if (romaji) { put(ja, romaji); put(ja.replace(/[\s\u3000]|[（(].*?[）)]/g, ''), romaji); } });
  N.plays.forEach(([ja, romaji]) => { put(ja, romaji); if (romaji) EN_TITLES.set(ja, romaji); });
  N.glossary.forEach(([ja, term]) => put(ja, term));
  D.venues.forEach(v => put(v.ja, v.en));
  EN_PHRASES = [...EN.keys()].filter(k => EN_SEP.test(k)).sort((a, b) => b.length - a.length); // lookup entries with a space or bracket inside
}
const KANJI_NUM = s => { if (/^\d+$/.test(s)) return +s; if (s === '元') return 1; let n = 0, cur = 0; for (const ch of s) { const d = '〇一二三四五六七八九'.indexOf(ch); if (d >= 0) cur = d; else if (ch === '十') { n += (cur || 1) * 10; cur = 0; } else if (ch === '百') { n += (cur || 1) * 100; cur = 0; } else return NaN; } return n + cur; };
const ORD = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const NUM = '[0-9〇一二三四五六七八九十百元]+';
const ERA = { 明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988, 令和: 2018, 宝暦: 1750, 明和: 1763, 安永: 1771, 天明: 1780, 寛政: 1788, 享和: 1800, 文化: 1803, 文政: 1817, 天保: 1829, 弘化: 1843, 嘉永: 1847, 安政: 1853, 万延: 1859, 文久: 1860, 元治: 1863, 慶応: 1864, 元禄: 1687, 宝永: 1703, 正徳: 1710, 享保: 1715, 元文: 1735, 寛保: 1740, 延享: 1743, 寛延: 1747 };
const KIN = { 長男: 'eldest son', 次男: 'second son', 二男: 'second son', 三男: 'third son', 四男: 'fourth son', 長女: 'eldest daughter', 次女: 'second daughter', 子: 'child', 孫: 'grandchild', 嫡男: 'son and heir', 養子: 'adopted son', 養嗣子: 'adopted heir', 甥: 'nephew', 弟: 'younger brother', 父: 'father', 祖父: 'grandfather', 伯父: 'uncle', 叔父: 'uncle', 門下: 'pupil' };
// One piece of text with no spaces or brackets in it. Returns English, or '' when there is no reading yet.
function enTok(t, depth) {
  if (!t || !JA_RE.test(t)) return t;
  if (EN_PREF === 'title' && EN_TITLES.has(t)) return EN_TITLES.get(t); // a programme line: 昆布売 is the play, not the role
  if (EN.has(t)) return EN.get(t);
  if ((depth || 0) > 4) return '';
  const r = x => enTok(x, (depth || 0) + 1), nameOr = x => r(x) || x;
  let m;
  if ((m = t.match(new RegExp(`^(${Object.keys(ERA).join('|')})(${NUM})年(?:(${NUM})月)?(?:(${NUM})日)?$`)))) { const y = ERA[m[1]] + KANJI_NUM(m[2]); return [m[4] ? KANJI_NUM(m[4]) : '', m[3] ? MON[KANJI_NUM(m[3]) - 1] : '', y].filter(Boolean).join(' '); }
  if ((m = t.match(new RegExp(`^(?:(\\d{4})年)?(${NUM})月(?:(${NUM})日)?$`)))) { const mo = MON[KANJI_NUM(m[2]) - 1]; if (mo) return [m[3] ? KANJI_NUM(m[3]) : '', mo, m[1] || ''].filter(Boolean).join(' '); }
  if ((m = t.match(/^(\d{4})年$/))) return m[1];
  if ((m = t.match(new RegExp(`^(${NUM})日$`)))) return 'on the ' + ORD(KANJI_NUM(m[1]));
  if ((m = t.match(new RegExp(`^第?(${NUM})(部|幕|場|夜|回|番|期|弾)$`)))) { const w = { 部: 'Part', 幕: 'Act', 場: 'Scene', 夜: 'Night', 回: 'No.', 番: 'No.', 期: 'Term', 弾: 'Part' }[m[2]]; return w + ' ' + KANJI_NUM(m[1]); }
  if ((m = t.match(/^(.+)のみ$/)) && r(m[1])) return r(m[1]) + ' only';
  if ((m = t.match(/^(.+)より$/)) && r(m[1])) return 'from ' + r(m[1]);
  if ((m = t.match(/^(.+)(?:に師事|門下)$/))) return 'studied under ' + m[1].split(/、|及び/).map(x => nameOr(x.trim())).join(', ');
  if ((m = t.match(/^(.+)に入門$/))) return 'became a pupil of ' + nameOr(m[1]);
  if ((m = t.match(/^国立劇場文楽第(\d+)期研修生$/))) return `National Theatre Bunraku trainee (intake ${m[1]})`;
  if ((m = t.match(/^同年(\d+)月$/))) return MON[m[1] - 1] + ' the same year';
  if ((m = t.match(/^(父|祖父)は(.+)$/))) return KIN[m[1]] + ': ' + nameOr(m[2]);
  if ((m = t.match(/^(.+)と名のり初舞台$/))) return 'took the name ' + nameOr(m[1]) + ' and made a stage debut';
  if ((m = t.match(new RegExp(`^(${NUM})世(.+)宗家$`))) && r(m[2])) return `${ORD(KANJI_NUM(m[1]))} head of the ${r(m[2])} school`;
  if ((m = t.match(/^(.+方)(.+流)$/)) && r(m[1]) && r(m[2])) return `${r(m[1])}, ${r(m[2])}`;
  if ((m = t.match(/^(.+)と名の[るり]$/))) return 'took the name ' + nameOr(m[1]);
  if ((m = t.match(/^(.+)を襲名$/))) return 'succeeded to the name ' + nameOr(m[1]);
  if ((m = t.match(new RegExp(`^(.+)の(${Object.keys(KIN).join('|')})$`)))) return KIN[m[2]] + ' of ' + nameOr(m[1]);
  if ((m = t.match(/^(父|祖父|伯父|叔父)(.+)$/))) return KIN[m[1]] + ' ' + nameOr(m[2]);
  if ((m = t.match(/^(?:故|先代)(.+)$/))) return (t[0] === '故' ? 'the late ' : 'the previous ') + nameOr(m[1]);
  if ((m = t.match(/^(現)(.+)$/)) && r(m[2])) return 'now ' + r(m[2]);
  // generation numbers in front of a name: 二十六世観世清和, 十九代宗家宝生英照, 六代目竹本織太夫
  if ((m = t.match(new RegExp(`^(${NUM})(世|代目|代)(宗家)?(.*)$`))) && KANJI_NUM(m[1])) { const g = ORD(KANJI_NUM(m[1])) + (m[3] ? ' head of the school' : m[2] === '世' ? ' generation' : ''), nm = m[4] ? nameOr(m[4]) : ''; return nm ? (m[3] || m[2] === '世' ? `${nm} (${g})` : `${nm} ${toRoman(KANJI_NUM(m[1]))}`) : g; }
  if ((m = t.match(/^(.+)の[段場]$/)) && r(m[1])) return r(m[1]) + ' scene';
  if ((m = t.match(/^(.+)流$/)) && r(m[1])) return r(m[1]) + ' school';
  if ((m = t.match(/^(.+)方$/)) && r(m[1])) return r(m[1]) + ' player';
  return '';
}
const toRoman = n => { let s = ''; [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].forEach(([v, r]) => { while (n >= v) { s += r; n -= v; } }); return s; };
const EN_SEP = /([\s\u3000（）()／\/・「」『』《》〈〉＜＞［］\[\]:：;；、,，。＝=]+)/;
const SEP_EN = { '（': ' (', '）': ') ', '／': ' / ', '・': ' · ', '「': ' “', '」': '” ', '『': ' “', '』': '” ', '《': ' “', '》': '” ', '〈': ' ‘', '〉': '’ ', '＜': ' (', '＞': ') ', '［': ' [', '］': '] ', '：': ': ', '；': '; ', '、': ', ', '，': ', ', '。': '. ', '＝': ' = ', '\u3000': ' ' };
// A whole value. Returns { text, any, all }: any = at least one piece got a reading, all = every piece did.
// pref 'title' reads a piece as a play title first.
function en(s, pref) {
  EN_PREF = pref || '';
  s = String(s == null ? '' : s);
  if (!JA_RE.test(s)) return { text: s, any: false, all: true };
  if (!EN) enIndex();
  const whole = (EN_SEP.test(s.trim()) ? EN.get(s.trim()) : enTok(s.trim())) || EN.get(s.replace(/\s+/g, '')); if (whole) return { text: whole, any: true, all: true };
  let any = false, all = true, src = s; const held = [];
  EN_PHRASES.forEach(k => { if (src.includes(k)) { src = src.split(k).join(`\uE000${held.length}\uE001`); held.push(EN.get(k)); any = true; } });
  const text = src.split(EN_SEP).map((part, i) => {
    if (i % 2) return part.replace(/[^\s]/g, c => SEP_EN[c] || c);
    if (!JA_RE.test(part)) return part;
    const e = enTok(part); if (e) { any = true; return e; }
    if (part.includes('・')) return part.split('・').map(x => { const y = enTok(x); if (y && JA_RE.test(x)) any = true; else if (!y) all = false; return y || x; }).join(' · ');
    all = false; return part;
  }).join('').replace(/\s+([)”’\],.;:])/g, '$1').replace(/([(“‘\[])\s+/g, '$1').replace(/\s{2,}/g, ' ').replace(/\uE000(\d+)\uE001/g, (x, i) => held[i]).trim();
  return { text, any, all };
}
// English reading followed by the original Japanese (as HTML). Japanese view: the text unchanged.
function enPair(s, sep, pref) {
  if (S.lang !== 'en' || !JA_RE.test(s || '')) return esc(s);
  const e = en(s, pref);
  return e.any ? `${esc(e.text)}${sep == null ? ' ' : sep}<span class="orig" lang="ja">${esc(s)}</span>` : `<span lang="ja">${esc(s)}</span>`;
}
// English reading only (plain text), for tight places such as filters; falls back to the Japanese.
const enOnly = s => (S.lang === 'en' && JA_RE.test(s || '') ? en(s).text : s);
// English sentences that quote a Japanese name or term: adds the reading in brackets after it, when one is known
// and the sentence has not already given it.
function enInline(s) {
  if (!JA_RE.test(s || '')) return s;
  if (!EN) enIndex();
  return s.replace(/[\u3040-\u30ff\u3400-\u9fff々ー・]{2,}/g, (run, i) => {
    const before = s.slice(Math.max(0, i - 2), i), after = s.slice(i + run.length, i + run.length + 2);
    if (/[(（]\s?$/.test(before) || /^\s?[(（][A-Z]/.test(after)) return run;
    const e = (enTok(run) || '').split(' (')[0]; if (!e) return run;
    const head = e.split(' ')[0].toLowerCase(); if (head.length > 3 && s.toLowerCase().includes(head)) return run;
    return `${run} (${e})`;
  });
}
// A fact that may be all Japanese (gets a reading in front) or an English sentence quoting Japanese (gets readings inline).
const enField = (s, sep) => (S.lang !== 'en' || !JA_RE.test(s || '') ? esc(s) : /[A-Za-z]{3}/.test(s) ? esc(enInline(s)) : enPair(s, sep));
// English fields that quote Japanese names or terms get their readings once, when the data loads.
const EN_FIELDS = { listings: ['station', 'times', 'runtime', 'prices', 'student', 'presale', 'general', 'where', 'lang', 'group', 'noteEn', 'compEn'], venues: ['station', 'addrEn'],
  plays: ['synEn', 'watchEn', 'bgEn', 'author', 'material', 'setting', 'roles'], performers: ['profEn'], forms: ['synEn'], glossary: ['defEn'], learn: ['sumEn', 'bodyEn'] };
function enPrepare(src) { Object.entries(EN_FIELDS).forEach(([tab, fields]) => (src[tab] || []).forEach(row => fields.forEach(f => { if (typeof row[f] === 'string' && JA_RE.test(row[f])) row[f] = enInline(row[f]); }))); }

// One line of a cast list: role, then the performer (linked when they have a profile).
function castLine(c) {
  const p = D.personBy[c.id], name = p ? `<a href="#performer-${p.id}">${esc(S.lang === 'en' && p.romaji ? p.romaji : p.ja)}</a>${S.lang === 'en' && p.romaji ? ` <span lang="ja">${esc(c.name)}</span>` : ''}` : enPair(c.name);
  return `<li>${c.role ? `<span class="role">${enPair(c.role)}</span> ` : ''}${name}${c.shows ? ` <small>(${esc(enOnly(c.shows))})</small>` : ''}</li>`;
}
const hasDive = p => !!(p.synEn && (p.watchEn || p.bgEn));
const learnBanner = () => `<a class="learnbar" href="#learn"><span class="ico" aria-hidden="true">入</span><span><b>${T('New to an art form? Start with an introduction', '初めての芸能なら、入門ガイドからどうぞ')}</b><small>${T('Short chapters on the history, the performers and what you see on stage, with videos to watch and tips for a first visit.', '歴史・演者・舞台の見どころを短い章で紹介します。映像へのリンクと、初めての鑑賞のコツも。')}</small></span></a>`;
function playRow(p, soonMap) {
  const n = (soonMap[p.id] || []).length;
  return `<a class="row" href="#play-${p.id}"><span class="t">${esc(playTitle(p))}${S.lang === 'en' ? `<small lang="ja">${esc(p.ja)}</small>` : `<small>${esc(p.kana)}</small>`}</span>
    <span class="m">${esc(formName(p.form))}${p.catEn ? ' · ' + esc(T(p.form === 'noh' ? 'Category ' + p.catEn : p.catEn, p.catJa)) : ''}</span>
    <span class="r">${hasDive(p) ? `<span class="badge b-dive">${T('Deep dive', '解説あり')}</span> ` : ''}${n ? `<span class="badge b-on">${T('On stage soon', '上演予定あり')}</span>` : ''}</span></a>`;
}
function soonByPlay() { const m = {}; pool().filter(upcoming).forEach(l => l.prog.forEach(p => { if (p.play) (m[p.play] = m[p.play] || []).includes(l) || m[p.play].push(l); })); return m; }
function playResults() {
  const f = S.plays, m = soonByPlay(), q = f.q.trim().toLowerCase();
  const list = D.plays.filter(p => (!f.form || p.form === f.form) && (!f.theme || p.themes.includes(f.theme)) && (!f.season || p.seasons.includes(f.season)) &&
    (!f.school || p.schools.includes(f.school)) && (!f.soon || m[p.id]) && (!f.dive || hasDive(p)) && (!q || [p.ja, p.kana, p.romaji, p.en, p.alt].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => (m[b.id] ? 2 : 0) + (hasDive(b) ? 1 : 0) - (m[a.id] ? 2 : 0) - (hasDive(a) ? 1 : 0));
  return `<p class="meta">${list.length} ${T('plays', '曲')}</p>${list.length ? `<div class="rows">${list.slice(0, f.limit).map(p => playRow(p, m)).join('')}</div>` : `<p class="empty">${T('No plays match.', '該当する演目はありません。')}</p>`}
    ${list.length > f.limit ? `<button class="btn" type="button" data-act="more" data-k="plays">${T('Show more', 'もっと見る')}</button>` : ''}`;
}
const themeName = k => (THEMES[k] ? T(THEMES[k][0], THEMES[k][1]) : (() => { const p = D.plays.find(x => x.themes.includes(k)); return p ? 'Kyogen: ' + T(p.catEn, p.catJa) : k; })());
V.plays = () => {
  const f = S.plays, opt = (v, l, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const themes = [...new Set(D.plays.flatMap(p => p.themes))].sort();
  const nDive = D.plays.filter(hasDive).length, m = soonByPlay();
  const kinds = Object.keys(THEMES).map(k => { const ps = D.plays.filter(x => x.themes.includes(k)); return `<a class="tile" href="#theme-${k}"><b>${esc(themeName(k))}</b><span>${ps.length} ${T('plays', '曲')}${ps.some(x => m[x.id]) ? ` · <span class="soonmark">${ps.filter(x => m[x.id]).length} ${T('on stage soon', '曲が上演予定')}</span>` : ''}</span></a>`; }).join('');
  return `<div class="sec"><h1>${T('Repertoire', '演目')}</h1>
    <p class="lead">${T(`All ${D.plays.length} plays in the catalogue: the Noh and Kyogen repertoire, plus the Bunraku and Kabuki plays staged in the listings. ${nDive} have a full deep dive so far (story, background and what to watch for); every play page shows its category, season, schools and upcoming performances.`, `カタログに登録された全${D.plays.length}作品（能・狂言の演目と、公演情報に出てくる文楽・歌舞伎の演目）です。現在${nDive}曲に詳しい解説（あらすじ・背景・見どころ）があります。各曲のページで分類・季節・流儀・上演予定を確認できます。`)}</p></div>
  ${learnBanner()}
  <p class="sec"><a class="more" href="#authors">${T('Playwrights and source works: who wrote the plays and what they draw on', '作者と典拠：だれが書き、何をもとにしたか')} →</a></p>
  ${section(T('Noh: five kinds of story', '能：五つの分類'), `<div class="tiles f-noh">${kinds}</div>`, `<a class="more" href="#themes">${T('Seasons and Kyogen types', '季節・狂言の分類')}</a>`)}
  <div class="sec"><h2>${T('Find a play', '演目をさがす')}</h2><p class="meta">${T('Search in English, romaji, kana or kanji.', '漢字・かな・ローマ字・英語で検索できます。')}</p>
    <div class="filters"><input type="search" id="p-q" data-input="plays.q" value="${esc(f.q)}" placeholder="${T('Search plays', '演目を検索')}" aria-label="${T('Search plays', '演目を検索')}">
      <select id="p-form" data-change="plays.form" aria-label="${T('Art form', '種別')}">${opt('', T('All art forms', 'すべての芸能'), f.form)}${['noh', 'kyogen', 'bunraku', 'kabuki'].filter(k => D.plays.some(x => x.form === k)).map(k => opt(k, formName(k), f.form)).join('')}</select>
      <select id="p-theme" data-change="plays.theme" aria-label="${T('Theme', 'テーマ')}">${opt('', T('Any theme', 'テーマ指定なし'), f.theme)}${themes.map(k => opt(k, themeName(k), f.theme)).join('')}</select>
      <select id="p-season" data-change="plays.season" aria-label="${T('Season', '季節')}">${opt('', T('Any season', '季節指定なし'), f.season)}${Object.entries(SEASONS).map(([k, s]) => opt(k, T(s[0], s[1]), f.season)).join('')}</select>
      <select id="p-school" data-change="plays.school" aria-label="${T('School', '流儀')}">${opt('', T('Any school', '流儀指定なし'), f.school)}${['Kanze', 'Hosho', 'Komparu', 'Kongo', 'Kita'].map(k => opt(k, k, f.school)).join('')}</select>
      <label class="check"><input type="checkbox" id="p-soon" data-change="plays.soon"${f.soon ? ' checked' : ''}> ${T('On stage soon', '上演予定あり')}</label>
      <label class="check"><input type="checkbox" id="p-dive" data-change="plays.dive"${f.dive ? ' checked' : ''}> ${T('Has a deep dive', '詳しい解説あり')}</label></div></div>
    <div class="sec" id="results">${playResults()}</div>`;
};
// The deep dive: fixed sections, each filled from its own column in the sheet, or marked as not written yet.
// Tells the reader when unverified listings exist but are hidden from the public view.
function hiddenNote(test) {
  const n = S.preview ? 0 : D.listings.filter(l => !shown(l) && upcoming(l) && test(l)).length;
  return n ? `<p class="note">${T(`${n} more ${n === 1 ? 'listing is' : 'listings are'} hidden, either not yet confirmed or waiting for a recheck. Tick the preview box at the top of the page to see ${n === 1 ? 'it' : 'them'}.`, `未確認または再確認待ちの公演が${n}件あります。上部のスイッチで表示できます。`)}</p>` : '';
}
// Related plays (the Sheet's "Play Links" tab). A link is stored once, from one play to another, and shown on both pages:
// the first label is used on the "from" play's page, the second on the "to" play's page.
const REL = {
  'adapted-from': [['Adapted from', 'もとになった作品'], ['Adapted as', 'この作品をもとにした作品']],
  'draws-on': [['Draws on', '取り入れている作品'], ['Drawn on by', 'この作品を取り入れた作品']],
  'scene-of': [['Part of the longer work', '全体の作品'], ['Scenes staged on their own', '独立して上演される場面']],
  'version-of': [['A version of', 'もとの作品'], ['Other versions', '別の版']],
  'same-work': [['Same work in another art form', '他の芸能での同じ作品']],
  'same-legend': [['Tells the same legend', '同じ伝説を扱う作品']] };
function relatedPlays(p) {
  const groups = {};
  (D.links || []).forEach(k => {
    const side = k.from === p.id ? 0 : k.to === p.id ? 1 : -1, o = D.playBy[side ? k.from : k.to], lab = REL[k.rel];
    if (side < 0 || !o || !lab) return;
    const key = k.rel + (lab[1] ? side : ''); (groups[key] = groups[key] || { n: Object.keys(REL).indexOf(k.rel) * 2 + side, label: lab[lab[1] ? side : 0], items: [] }).items.push([o, k]);
  });
  const gs = Object.values(groups).sort((a, b) => a.n - b.n);
  if (!gs.length) return '';
  return section(T('Related works', '関連する作品'), gs.map(g => `<h3 class="parthead">${T(g.label[0], g.label[1])}</h3><div class="proglist">${g.items.map(([o, k]) =>
    `<a class="pcard f-${o.form}" href="#play-${o.id}"><span class="avatar sq" aria-hidden="true">${GLYPH[o.form] || '演'}</span><span><b>${esc(playTitle(o))}</b><small>${esc([formName(o.form), S.lang === 'en' ? o.ja : o.kana].filter(Boolean).join(' · '))} →</small></span></a>
    <p class="meta relnote">${esc(T(k.en, k.ja))} ${k.src ? T('Source: ', '出典：') + esc(k.src) : ''}</p>`).join('')}</div>`).join(''));
}
function deepDive(p, syn) {
  const parts = [
    [T('The story', 'あらすじ'), syn, p.synJa],
    [T('Characters', '登場人物'), (p.roles || '').replace(/;\s*/g, '\n')],
    [T('Author and sources', '作者と典拠') + (p.unverified && p.author ? T(' (not yet verified)', '（未確認）') : ''), [p.author, p.material].filter(Boolean).join('\n')],
    [T('Setting', '場所'), p.setting],
    [T('What to watch for', '見どころ'), T(p.watchEn || '', p.watchJa || ''), p.watchJa],
    [T('Background and history', '背景と歴史'), T(p.bgEn || '', p.bgJa || ''), p.bgJa],
    [p.form === 'noh' || p.form === 'kyogen' ? T('Masks, props and running time', '面・作り物・上演時間') : T('Props and running time', '道具・上演時間'), [[T('Masks', '面'), p.masks], [T('Stage props', p.form === 'noh' ? '作り物' : '道具'), p.props], [T('Running time', '上演時間'), p.time]].filter(x => x[1]).map(x => x[0] + T(': ', '：') + x[1]).join('\n')]];
  const done = parts.filter(x => x[1]).length;
  return `<div class="dive"><div class="dive-head"><h2>${T('Deep dive', '作品を深く知る')}</h2><span class="meta">${T(`${done} of ${parts.length} sections written`, `${parts.length}項目中${done}項目を掲載`)}</span></div>
    ${parts.map(x => `<section><h3>${x[0]}</h3>${x[1] ? `<p class="prose">${gloss(x[1], p.form, { ja: x[2], self: p.id })}</p>` : `<p class="empty">${T('Not written yet.', '準備中です。')}</p>`}</section>`).join('')}
    <p class="meta">${T('Underlined words open the ', '下線の語は')}<a href="#glossary">${T('glossary', '用語集')}</a>${T('.', 'に移動します。')}</p></div>`;
}
const avatar = (p, big) => p.mask ? `<img class="avatar${big ? ' big' : ''}" src="placeholder-noh-mask.svg" alt="">` : `<span class="avatar${big ? ' big' : ''}" aria-hidden="true">${esc((p.ja || '?').trim()[0])}</span>`;
const personCard = p => `<a class="pcard" href="#performer-${p.id}">${avatar(p)}<span><b>${esc(personName(p))}</b><small>${esc([S.lang === 'en' ? p.ja : '', T(p.roleEn, p.roleJa), enOnly(p.school)].filter(Boolean).join(' · '))}</small></span></a>`;
V.play = id => {
  const p = D.playBy[id]; if (!p) return V.missing();
  const ls = soonByPlay()[id] || [], pastP = pool().filter(l => !upcoming(l) && l.prog.some(x => x.play === id)).reverse(), same = (p.sameAs || '').split(/[,\s]+/).map(x => D.playBy[x]).filter(Boolean);
  const all = ['Kanze', 'Hosho', 'Komparu', 'Kongo', 'Kita'];
  const syn = T(p.synEn, p.synJa);
  return `<div class="sec">${crumb([T('Repertoire', '演目'), 'plays'], [playTitle(p)])}<h1>${esc(playTitle(p))}</h1>
    <p class="jatitle ja" lang="ja" style="font-family:var(--display);color:var(--muted)">${esc(p.ja)}${p.kana ? '（' + esc(p.kana) + '）' : ''} ${esc(p.romaji)}</p></div>
  <div class="detail"><div>
    ${deepDive(p, syn)}
    ${relatedPlays(p)}
    ${section(T('Upcoming performances', '上演予定') + ` (${ls.length})`, `<div>${followBtn('play', p.id)}</div>` + cards(ls, T('No verified upcoming performance of this play.', '確認済みの上演予定はありません。')) + hiddenNote(l => l.prog.some(x => x.play === id)))}
    ${section(T('Past performances', 'これまでの上演') + ` (${pastP.length})`, cards(pastP, PAST_EMPTY()))}
  </div><div>
    <div class="facts-box">${kv([[T('Art form', '種別'), formName(p.form)], [T('English title', '英題'), p.en ? p.en + (/^yes/i.test(p.enOfficial) ? '' : T(' (unofficial translation)', '（非公式訳）')) : ''],
      [T('Category', '分類'), p.catEn ? T(p.form === 'noh' ? 'Category ' + p.catEn : p.catEn, p.catJa) + (p.unverified ? T(' (not yet verified)', '（未確認）') : '') : ''], [T('Season', '季節'), enField(p.season), true], [T('Other titles', '別名'), enField(p.alt), true], [T('First performed', '初演'), enField(p.first && p.unverified ? p.first + T(' (not yet verified)', '（未確認）') : p.first), true], [T('Scenes staged in 2027', '2027年の上演段'), (p.scenes || '').split('\n').map(x => enField(x)).join('\n'), true], [T('Famous scenes', '名場面'), enField(p.famous), true], [T('Music', '音楽'), enField(p.music), true], [T('Status', '区分'), enField(p.status), true],
      [T('Themes', 'テーマ'), p.themes.map(k => `<a href="#theme-${k}">${esc(themeName(k))}</a>`).join(', '), true],
      [T('Same play as', '同一曲'), same.map(x => `<a href="#play-${x.id}">${esc(playTitle(x))}</a>${S.lang === 'en' && playTitle(x) !== x.ja ? ` <span class="orig" lang="ja">${esc(x.ja)}</span>` : ''}`).join(', '), true]])}</div>
    ${p.form === 'noh' && p.schoolsKnown ? section(T('Schools that perform it', '上演する流儀'), `<div class="schools">${all.map(s => `<span class="school${p.schools.includes(s) ? ' y' : ''}">${s}${p.schools.includes(s) ? ' ✓' : ''}</span>`).join('')}</div>`) : ''}
    ${p.learn || p.scriptOrig || p.scriptTrans ? section(T('Read more', 'さらに読む'), `<ul class="linklist">${[[T('Background', '解説'), p.learn], [T('Original text', '原文'), p.scriptOrig], [T('Translation', '翻訳'), p.scriptTrans]].filter(x => x[1]).map(x => `<li><b>${x[0]}:</b> ${linkify(x[1])}</li>`).join('')}</ul>`) : ''}
    ${p.unverified ? `<p class="note">${T('Author, first-performance date and category on this page come from general reference knowledge and have not yet been checked against a source.', 'このページの作者・初演年・分類は一般的な知識によるもので、まだ出典で確認していません。')}</p>` : ''}
    <p class="trust">${p.src === 'nohgaku' ? T("Catalogue data: Nohgaku Performers' Association play database.", '出典：能楽協会 曲目データベース') : p.src === 'nipponica' ? T('Catalogue data: Nipponica encyclopedia list of current Kyogen plays.', '出典：日本大百科全書「狂言現行曲一覧」') : p.srcText ? T('Source: ', '出典：') + esc(p.srcText) : ''}</p>
  </div></div>`;
};

function soonByPerson() { const m = {}; pool().filter(upcoming).forEach(l => l.people.forEach(id => (m[id] = m[id] || []).push(l))); return m; }
function peopleResults() {
  const f = S.people, m = soonByPerson(), q = f.q.trim().toLowerCase();
  const list = D.performers.filter(p => (!f.form || p.form === f.form) && (!f.role || p.roleEn === f.role) && (!f.school || p.school === f.school) && (!f.lnt || /各個認定|人間国宝/.test(p.honours)) && (!f.soon || m[p.id]) &&
    (!q || [p.ja, p.ja.replace(/\s/g, ''), p.kana, p.romaji].join(' ').toLowerCase().includes(q)));
  return `<p class="meta">${list.length} ${T('people', '名')}</p>${list.length ? `<div class="rows">${list.slice(0, f.limit).map(p =>
    `<a class="row" href="#performer-${p.id}"><span class="t">${esc(personName(p))}${S.lang === 'en' ? `<small lang="ja">${esc(p.ja)}</small>` : `<small>${esc(p.kana)}</small>`}</span>
      <span class="m">${esc([T(p.roleEn, p.roleJa), enOnly(p.school)].filter(Boolean).join(' · ') || T('Details to be verified', '詳細確認中'))}</span>
      <span class="r">${m[p.id] ? `<span class="badge b-on">${m[p.id].length} ${T('upcoming', '件')}</span>` : ''}</span></a>`).join('')}</div>` : `<p class="empty">${T('No performers match.', '該当する演者はいません。')}</p>`}
    ${list.length > f.limit ? `<button class="btn" type="button" data-act="more" data-k="people">${T('Show more', 'もっと見る')}</button>` : ''}`;
}
V.performers = () => {
  const f = S.people, opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const inForm = D.performers.filter(p => !f.form || p.form === f.form), roles = [...new Set(inForm.map(p => p.roleEn).filter(Boolean))], schools = [...new Set(inForm.map(p => p.school).filter(Boolean))];
  const PF = { noh: ['Noh and Kyogen', '能・狂言'], bunraku: FORMS.bunraku, kabuki: FORMS.kabuki };
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Performers', '演者')])}<h1>${T('Performers', '演者')}</h1>
    <div class="filters"><input type="search" id="pe-q" data-input="people.q" value="${esc(f.q)}" placeholder="${T('Search by name', '名前で検索')}" aria-label="${T('Search by name', '名前で検索')}">
      <select id="pe-form" data-change="peopleForm" aria-label="${T('Art form', '種別')}">${opt('', T('All art forms', 'すべての芸能'), f.form)}${Object.keys(PF).filter(k => D.performers.some(p => p.form === k)).map(k => opt(k, T(PF[k][0], PF[k][1]), f.form)).join('')}</select>
      <select id="pe-role" data-change="people.role" aria-label="${T('Role', '役籍')}">${opt('', T('Any role', '役籍指定なし'), f.role)}${roles.map(r => opt(r, T(r, (D.performers.find(p => p.roleEn === r) || {}).roleJa || r), f.role)).join('')}</select>
      <select id="pe-school" data-change="people.school" aria-label="${T('School', '流儀')}">${opt('', T('Any school or guild', '流儀・屋号指定なし'), f.school)}${schools.map(s => opt(s, enOnly(s), f.school)).join('')}</select>
      <label class="check"><input type="checkbox" id="pe-lnt" data-change="people.lnt"${f.lnt ? ' checked' : ''}> ${T('Living National Treasure', '人間国宝')}</label>
      <label class="check"><input type="checkbox" id="pe-soon" data-change="people.soon"${f.soon ? ' checked' : ''}> ${T('Performing soon', '出演予定あり')}</label></div></div>
    <div class="sec" id="results">${peopleResults()}</div>`;
};
V.performer = id => {
  const p = D.personBy[id]; if (!p) return V.missing();
  const mine = pool().filter(l => l.people.includes(id)), ls = mine.filter(upcoming), past = mine.filter(l => !upcoming(l)).reverse(), prof = T(p.profEn, p.profJa);
  return `<div class="sec">${crumb([T('Performers', '演者'), 'performers'], [personName(p)])}
    <div class="hero person">${avatar(p, true)}<div class="hgroup"><h1>${esc(personName(p))}</h1>
      <div class="jatitle ja" lang="ja">${esc(p.ja)}${p.kana ? '（' + esc(p.kana) + '）' : ''}</div>
      <div class="meta">${esc([T(p.roleEn, p.roleJa), enOnly(p.school)].filter(Boolean).join(' · '))}</div>
      <div class="meta">${p.photo ? `<a href="${esc(p.photo)}" rel="noopener">${T('Official profile photo', '公式プロフィール写真')}</a>${p.photoCredit ? ' · ' + T('Photo: ', '写真：') + esc(p.photoCredit) : ''}` : p.mask ? T('No official photo found yet. The mask is our own placeholder drawing.', '公式写真は未確認です。能面の絵は当サイトの仮画像です。') : T('Profile photo: none recorded yet.', 'プロフィール写真は未登録です。')}</div></div></div></div>
  <div class="detail"><div>
    ${section(T('Profile', 'プロフィール'), prof ? `<p class="prose">${esc(prof)}</p>` : `<p class="empty">${T('Profile coming soon.', 'プロフィールは準備中です。')}</p>`)}
    ${section(T('Performing next', '出演予定') + ` (${ls.length})`, `<div>${followBtn('person', p.id)}</div><p class="note">${T('Taken from the cast links recorded for each listing. Cast lists that end in “and others” are incomplete, so some appearances may be missing.', '各公演に記録した出演者リンクに基づいています。「ほか」で終わる出演者欄は不完全なため、未掲載の出演がある場合があります。')}</p>` + cards(ls, T('No verified upcoming appearance.', '確認済みの出演予定はありません。')) + hiddenNote(l => l.people.includes(id)))}
    ${section(T('Past performances', 'これまでの出演') + ` (${past.length})`, cards(past, PAST_EMPTY()))}
  </div><div><div class="facts-box">${kv([[T('Role', '役籍'), gloss(T(p.roleEn, p.roleJa), p.form), true], [p.form === 'kabuki' ? T('Guild name (yagō)', '屋号') : T('School', '流儀'), enField(p.school), true], [T('Family or group', '家・会'), enField(p.group, '\n'), true], [T('Born', '生年'), p.born],
      [T('Based in', '所属支部'), p.branch], [T('Titles and honours', '認定・受賞'), S.lang === 'en' && !/[A-Za-z]{3}/.test(p.honours) ? enPair(p.honours) : gloss(p.honours, p.form), true], [T('Teacher and lineage', '師事・系譜'), enField(p.lineage, '\n'), true],
      [T('Official site', '公式サイト'), /^https?:/.test(p.site) ? `<a href="${esc(p.site)}" rel="noopener">${esc(host(p.site))}</a>` : '', true],
      [T('Official profile page', '公式プロフィール'), p.link ? `<a href="${esc(p.link)}" rel="noopener">${esc(host(p.link))}</a>` : '', true]])}</div>
    <p class="trust">${T('Source: ', '出典：')}${esc(p.source)}</p></div></div>`;
};

V['art-forms'] = () => `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Art forms guide', '芸能ガイド')])}<h1>${T('Art forms guide', '芸能ガイド')}</h1>
  <p class="lead">${T('A short introduction to each form, then straight into what is on.', '各芸能の短い紹介と、上演中・上演予定の公演です。')}</p>
  <div class="tiles">${D.forms.map(f => { const n = pool().filter(l => upcoming(l) && l.forms.includes(f.key)).length; return `<a class="tile f-${f.key}${FORM_IMG[f.key] ? ' hasimg' : ''}" href="#art-${f.key}">${FORM_IMG[f.key] ? `<img class="tileimg" src="${FORM_IMG[f.key].thumb || FORM_IMG[f.key].src}" alt="" loading="lazy" decoding="async" style="object-position:${FORM_IMG[f.key].pos}${FORM_IMG[f.key].contain ? ';object-fit:contain;background:#fff' : ''}">` : ''}<b>${esc(T(f.en, f.ja))}</b><span lang="ja">${esc(T(f.ja, f.en))}</span><span>${n ? n + T(' upcoming listings', '件の公演') : T('Listings paused', '掲載休止中')}</span></a>`; }).join('')}</div></div>`;
V.art = key => {
  const f = D.forms.find(x => x.key === key); if (!f) return V.missing();
  const ls = pool().filter(l => upcoming(l) && l.forms.includes(key));
  const hasPlays = D.plays.some(p => p.form === key);
  return `<div class="sec f-${key}">${crumb([T('Art forms guide', '芸能ガイド'), 'art-forms'], [T(f.en, f.ja)])}<h1>${esc(T(f.en, f.ja))} <span lang="ja" style="color:var(--muted);font-size:1.1rem">${esc(T(f.ja, ''))}</span></h1>
    ${FORM_IMG[key] ? `<figure class="formfig${FORM_IMG[key].contain ? ' icon' : ''}"><img src="${FORM_IMG[key].src}" alt="${esc(T(FORM_IMG[key].alt[0], FORM_IMG[key].alt[1]))}"><figcaption>${T(FORM_IMG[key].credit[0], FORM_IMG[key].credit[1])}</figcaption></figure>` : ''}
    <p class="prose">${gloss(T(f.synEn, f.synJa), key, { ja: f.synJa })}</p>
    ${easyText(f) ? foldSec('easy', T('Enjoying it without Japanese', '言葉が聞き取れなくても楽しむには'), easyBox(f)) : ''}
    ${f.etqEn ? foldSec('etq', T('Etiquette and dress code', '鑑賞マナーと服装'), etqBox(f)) : ''}
    <div class="chips">${hasPlays ? `<button class="chip" type="button" data-act="formplays" data-k="${key}">${T('Browse plays', '演目を見る')}</button>` : ''}${MODS[key] && D.learn.some(c => c.form === key) ? `<a class="chip" href="#learn-${key}">${T(MODS[key][0], MODS[key][1])}</a>` : ''}${D.glossary.some(g => g.form === GLOSS_OF[key]) ? `<a class="chip" href="#glossary-${GLOSS_OF[key]}">${T('Glossary of terms', '用語集')}</a>` : ''}<button class="chip" type="button" data-act="formcal" data-k="${key}">${T('See on the calendar', 'カレンダーで見る')}</button></div></div>
  ${section(T('Coming up', '今後の公演') + ` (${ls.length})`, cards(ls.slice(0, 12), T('No upcoming listings recorded for this form.', 'この芸能の今後の公演は未登録です。')))}`;
};

V.themes = () => {
  const m = soonByPlay(), cnt = fn => { const ps = D.plays.filter(fn); return `${ps.length} ${T('plays', '曲')}${ps.some(p => m[p.id]) ? ` · <span class="soonmark">${ps.filter(p => m[p.id]).length} ${T('on stage soon', '曲が上演予定')}</span>` : ''}`; };
  const kyo = [...new Set(D.plays.filter(p => p.form === 'kyogen').flatMap(p => p.themes))].sort();
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Seasons and themes', '季節とテーマ')])}<h1>${T('Seasons and themes', '季節とテーマ')}</h1>
    <p class="lead">${T('Noh plays are tied to seasons, and tradition sorts them into five kinds of story. Many plays belong to more than one group.', '能の演目には季節があり、伝統的に五つの種類に分けられます。複数の分類に入る曲もあります。')}</p></div>
  ${section(T('Seasons', '季節'), `<div class="tiles">${Object.entries(SEASONS).map(([k, s]) => `<a class="tile" href="#theme-season-${k}"><b>${T(s[0], s[1])}</b><span>${cnt(p => p.seasons.includes(k))}</span></a>`).join('')}</div>`)}
  ${section(T('Noh: five kinds of story', '能：五番立'), `<div class="tiles f-noh">${Object.keys(THEMES).map(k => `<a class="tile" href="#theme-${k}"><b>${esc(themeName(k))}</b><span>${cnt(p => p.themes.includes(k))}</span></a>`).join('')}</div>`)}
  ${section(T('Kyogen: by type of character', '狂言：分類別'), `<div class="tiles f-kyogen">${kyo.map(k => `<a class="tile" href="#theme-${k}"><b>${esc(themeName(k).replace('Kyogen: ', ''))}</b><span>${cnt(p => p.themes.includes(k))}</span></a>`).join('')}</div>`)}`;
};
V.theme = key => {
  const season = key.startsWith('season-') ? key.slice(7) : '';
  const ps = D.plays.filter(p => (season ? p.seasons.includes(season) : p.themes.includes(key)));
  if (!ps.length) return V.missing();
  const m = soonByPlay(), name = season ? T(SEASONS[season][0], SEASONS[season][1]) : themeName(key);
  const ls = [...new Set(ps.flatMap(p => m[p.id] || []))].sort((a, b) => a.start.localeCompare(b.start));
  return `<div class="sec">${crumb([T('Seasons and themes', '季節とテーマ'), 'themes'], [name])}<h1>${esc(name)}</h1>
    ${THEMES[key] ? `<p class="lead">${esc(T(THEMES[key][2], THEMES[key][3]))}</p>` : ''}</div>
  ${section(T('On stage soon', '上演予定') + ` (${ls.length})`, cards(ls.slice(0, 12), T('No upcoming performance of these plays is recorded.', '上演予定は未登録です。')))}
  ${section(T('Plays', '演目') + ` (${ps.length})`, `<div class="rows">${ps.sort((a, b) => (m[b.id] ? 1 : 0) - (m[a.id] ? 1 : 0)).map(p => playRow(p, m)).join('')}</div>`)}`;
};

// View for study abroad and other students in Japan: student or youth prices and language access side by side.
// "Easy first shows" for students: confirmed on an official page, in English or with English support,
// and a seat (student price if there is one, otherwise full price) at EASY_MAX yen or less. One card per show title.
const EASY_MAX = 4000;
const easyPrice = l => (isFree(l) || l.minPrice === 0 ? 0 : Math.min(...[l.studentMin, l.minPrice].filter(x => x != null)));
const easyFirst = l => l.verified && (inEnglish(l) || LENSES.english.test(l)) && easyPrice(l) <= EASY_MAX;
const hasBookGuide = () => S.lang === 'en' && (D.partial || (D.learn || []).some(c => c.form === 'booking'));
// Museums, exhibitions and historic places on the students page: what a student pays, cheapest first.
const stuMuseums = () => {
  const mOk = musLoad(), sOk = siteLoad(); if (!mOk || !sOk) return `<section class="sec"><div class="sec-head"><h2>${T('Museums, exhibitions and historic places', '美術館・展覧会・史跡')}</h2></div>${musWait()}</section>`;
  const cheap = x => x.student != null && (x.adult == null || x.student < x.adult), byPay = (a, b) => a.student - b.student;
  const ex = D.mus.exhibitions.filter(e => exOn(e) && cheap(e)).sort((a, b) => byPay(a, b) || a.end.localeCompare(b.end)), ms = D.mus.museums.filter(cheap), free = D.mus.museums.filter(m => m.adult === 0), hs = D.sit.sites.filter(cheap).sort(byPay);
  const none = D.mus.museums.filter(m => m.adult > 0 && m.student == null).length;
  return `<section class="sec"><div class="sec-head"><h2>${T('Museums, exhibitions and historic places', '美術館・展覧会・史跡')}</h2></div>
    <p class="note">${T(`${ms.length} museums publish a student price lower than the adult price and ${free.length} are free for everyone. ${none} charge adults and list no student price, and their pages say so. Prices are for university students unless the page says otherwise. Carry your student ID.`, `学生料金が一般料金より安い館は${ms.length}館、どなたでも無料の館は${free.length}館です。一般料金があり学生料金の記載がない館は${none}館で、各ページにその旨を記しています。特記のない限り大学生の料金です。学生証をお持ちください。`)}</p>
    ${ex.length ? `<h3>${T('On now with a student price', '開催中・学生料金あり')} (${ex.length})</h3>${tiles(ex.slice(0, 6).map(exTile), '')}` : ''}
    ${hs.length ? `<h3>${T('Historic places with a university student price', '大学生料金のある史跡')} (${hs.length})</h3>${tiles(hs.slice(0, 3).map(siteTile), '')}` : ''}
    <p><a class="btn" href="#exhibitions" data-act="stupick" data-k="exh">${T('All exhibitions with a student price', '学生料金のある展覧会をすべて見る')}</a> <a class="btn" href="#museums" data-act="stupick" data-k="mus">${T('All museums with a student price', '学生料金のある館をすべて見る')}</a></p></section>`;
};
V.students = () => {
  const opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
  const f = S.stu, stated = t => t && !/^not (stated|announced)/i.test(t);
  const base = pool().filter(upcoming), formsIn = [...new Set(base.filter(l => l.hasStudent).flatMap(l => l.forms))];
  const list = base.filter(l => (f.all || l.hasStudent) && (!f.who || stuKinds(l).includes(f.who)) && (!f.max || (f.max === 'free' ? isFree(l) : isFree(l) || (l.studentMin != null && l.studentMin <= +f.max))) && (!f.eng || LENSES.english.test(l)) && (!f.forms.size || l.forms.some(k => f.forms.has(k))));
  const row = l => { const v = D.venueBy[l.venue]; return `<a class="stu f-${l.forms[0]}" href="#listing-${l.id}">
    <div class="meta"><span class="tag">${esc(formLabel(l))}</span><span>${esc(fmtRange(l))}</span>${badge(l)}${l.verified ? '' : `<span class="badge b-unv">${T('Unverified', '未確認')}</span>`}</div>
    <h3>${esc(title(l))}</h3>${S.lang === 'en' && l.en && l.ja !== title(l) ? `<div class="sub ja" lang="ja">${esc(l.ja)}</div>` : ''}
    <div class="where">${esc(venueName(v))}${l.station && !/^not /.test(l.station) ? ' · ' + esc(J(l, 'station')) : ''}</div>
    <dl><dt>${T('Student or youth price', '学生・若者料金')}</dt><dd>${l.hasStudent ? `${stuBadges(l)} <b>${esc(J(l, 'student'))}</b>` : T('None recorded', '記録なし')}</dd>
      <dt>${T('Full price', '一般料金')}</dt><dd>${l.minPrice != null ? esc(fromPrice(l.minPrice)) : T('not announced', '未発表')}</dd>
      <dt>${T('Language access', '言語サポート')}</dt><dd>${stated(l.lang) ? esc(J(l, 'lang')) : T('Not stated by the organiser', '主催者の記載なし')}</dd></dl></a>`; };
  const seen = new Set(), easy = base.filter(easyFirst).slice().sort((a, b) => a.start.localeCompare(b.start)).filter(l => { const k = l.ja + '|' + l.venue; return seen.has(k) ? false : seen.add(k); });
  // The six shown first: soonest first, but no more than two from one art form, so one busy club does not fill the row.
  const perForm = {}, easyTop = easy.filter(l => (perForm[l.forms[0]] = (perForm[l.forms[0]] || 0) + 1) <= 2).slice(0, 6);
  const easyRow = l => { const v = D.venueBy[l.venue], pr = easyPrice(l); return `<a class="stu f-${l.forms[0]}" href="#listing-${l.id}">
    <div class="meta"><span class="tag">${esc(formLabel(l))}</span><span>${esc(fmtRange(l))}</span>${badge(l)}</div>
    <h3>${esc(title(l))}</h3>${S.lang === 'en' && l.en && l.ja !== title(l) ? `<div class="sub ja" lang="ja">${esc(l.ja)}</div>` : ''}
    <div class="where">${esc(venueName(v))}${l.station && !/^not /.test(l.station) ? ' · ' + esc(J(l, 'station')) : ''}</div>
    <dl><dt>${T('Cheapest seat', '最安の席')}</dt><dd><b>${pr === 0 ? T('Free', '無料') : esc(fromPrice(pr))}</b>${l.studentMin != null && l.studentMin === pr && pr > 0 ? T(' (student or youth price)', '（学生・若者料金）') : ''}</dd>
      <dt>${T('Language', '言語')}</dt><dd>${esc(J(l, 'lang'))}</dd></dl></a>`; };
  const easySec = !easy.length ? '' : `<section class="sec easy"><div class="sec-head"><h2>${T('Easy first shows', 'はじめての方におすすめ')}</h2></div>
    <p class="note">${T(`New to Tokyo's stages? These ${easy.length} upcoming shows are performed in English or have English support stated by the organiser, have a seat at ${yen(EASY_MAX)} or less, and have been confirmed on an official page. ${f.easyAll ? 'Soonest first.' : 'The first six are the soonest, with no more than two from one art form.'}`, `英語で上演される、または主催者が英語サポートを明記している公演のうち、${yen(EASY_MAX)}以下の席があり、公式ページで確認済みの${easy.length}件です。日程の近い順に並べています。`)}</p>
    <div class="stulist">${(f.easyAll ? easy : easyTop).map(easyRow).join('')}</div>
    <p>${easy.length > 6 ? `<button class="btn" type="button" data-act="easyall">${f.easyAll ? T('Show fewer', '少なく表示') : T(`Show all ${easy.length}`, `${easy.length}件すべて表示`)}</button> ` : ''}${hasBookGuide() ? `<a class="btn" href="#learn-booking">How to book tickets without Japanese →</a>` : ''}</p></section>
    <div class="sec"><h2>${T('All shows with a student or youth price', '学生・若者料金のある公演')}</h2></div>`;
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('For students in Japan', '留学生・学生の方へ')])}
    <h1>${T('For students in Japan', '留学生・学生の方へ')}</h1>
    <p class="lead">${T('Studying abroad in Japan, or a student here? These upcoming performances list a student or youth price. Each one shows the reduced price next to the full price, and what the organiser says about English or other language support.', '日本に留学中の方、学生の方へ。学生料金・若者向け料金のある今後の公演を集めました。一般料金と並べて表示し、英語などの言語サポートについて主催者の記載も載せています。')}</p></div>
    ${stuMuseums()}${easySec}<div class="sec">
    <div class="filters">
      ${formPicker('stu', formsIn, f.forms)}
      <select id="s-max" data-change="stu.max" aria-label="${T('Student price', '学生料金')}">${opt('', T('Any student price', '学生料金の指定なし'), f.max)}${opt('free', T('Free for students', '学生無料'), f.max)}${['1000', '2000', '3000'].map(n => opt(n, T(`Student price ${yen(+n)} or less`, `学生料金${yen(+n)}以下`), f.max)).join('')}</select>
      <select id="s-who" data-change="stu.who" aria-label="${T('Who qualifies', '対象')}">${opt('', T('Any reduced price', '対象の指定なし'), f.who)}${opt('age', T('By age (U25, under 30 and so on)', '年齢で決まる（U25など）'), f.who)}${opt('stu', T('For students', '学生対象'), f.who)}</select>
      <label class="check"><input type="checkbox" id="s-eng" data-change="stu.eng"${f.eng ? ' checked' : ''}> ${T('English support only', '英語サポートありのみ')}</label>
      <label class="check"><input type="checkbox" id="s-all" data-change="stu.all"${f.all ? ' checked' : ''}> ${T('Also show listings with no student price', '学生料金のない公演も表示')}</label></div>
    <p class="note">${T(`${list.length} upcoming ${list.length === 1 ? 'listing' : 'listings'}. Prices are shown as the organiser wrote them.${f.max ? ' The price filter uses the lowest student or youth figure read from that text, so listings whose text has no clear figure are left out.' : ''}`, `今後の公演 ${list.length}件。料金は主催者の表記のままです。${f.max ? '絞り込みは表記から読み取った最安の学生・若者料金によるため、金額が読み取れない公演は表示されません。' : ''}`)}</p></div>
  ${list.length ? `<div class="stulist">${list.slice(0, f.limit).map(row).join('')}</div>${list.length > f.limit ? `<button class="btn" type="button" data-act="more" data-k="stu">${T('Show more', 'もっと見る')}</button>` : ''}` : `<p class="empty">${T('No upcoming listings match.', '該当する今後の公演はありません。')}</p>`}
  ${section(T('Before you book', '予約の前に'), `<ul class="tips">
    <li>${T('<b>"By age" or "For students"?</b> Each reduced price carries a label read from the organiser’s wording. "By age" tickets (U25, under 30 and so on) go by your age on the day, so the organiser asks for proof of age. "For students" tickets are for students, and the price text says where an ID is asked for. When a listing shows both labels, read the price text: some tickets need both, and some listings have one ticket of each kind.', '<b>「年齢で決まる」と「学生対象」</b> 割引料金には、主催者の表記から読み取ったラベルを付けています。「年齢で決まる」券（U25など）は公演日の年齢が基準で、年齢のわかる身分証を求められます。「学生対象」の券は学生向けで、学生証が必要な場合は料金の説明に書かれています。両方のラベルがある場合は料金の説明をご確認ください。両方の条件が必要な券と、別々の券がある公演があります。')}</li>
    <li>${T('<b>Overseas and exchange student cards.</b> Our data does not record whether an exchange student ID or an overseas student card is accepted for a student ticket, so check the official page or ask the box office.', '<b>留学生の学生証・海外の学生証</b> 学生券で使えるかどうかは当サイトのデータにないため、公式ページか窓口でご確認ください。')}</li>
    <li>${T('<b>Carry your student ID.</b> As a general rule, organisers ask to see it when you collect or use a student ticket.', '<b>学生証をお持ちください。</b>一般に、学生券の受け取りや入場の際に提示を求められます。')}</li>
    <li>${T('<b>"Not stated" does not mean "none".</b> It means the page we checked said nothing about language support.', '<b>「記載なし」は「サポートなし」という意味ではありません。</b>確認したページに言語サポートの記載がなかったという意味です。')}</li>
    ${hasBookGuide() ? `<li><b>Booking pages only in Japanese?</b> Read <a href="#learn-booking">How to book tickets without Japanese</a>: which theatres sell in English, what the big ticket agencies ask for, and how collecting a ticket at a convenience store works.</li>` : ''}
    <li>${T('<b>New to these art forms?</b> Start with the <a href="#learn">Introductions</a> and the <a href="#glossary">Glossary</a>, then read the deep dive for the play you are going to see in the <a href="#plays">Repertoire</a>.', '<b>はじめての方は</b><a href="#learn">入門ガイド</a>と<a href="#glossary">用語集</a>から。観る演目が決まったら<a href="#plays">演目</a>の詳しい解説をどうぞ。')}</li></ul>`)}`;
};

V.for = k => {
  const x = LENSES[k]; if (!x) return V.missing();
  const ls = pool().filter(l => upcoming(l) && x.test(l) && passes(l, { skipLens: true }));
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T(x.en, x.ja)])}<h1>${esc(T(x.en, x.ja))}</h1><p class="lead">${esc(T(x.whyEn, x.whyJa))}</p>
    <p class="note">${T('Worked out from the free-text notes in the sheet, so a few listings may be missed or wrongly included until the sheet has a dedicated column.', 'シートの自由記述から判定しているため、一部に漏れや誤りがある可能性があります。')}</p></div>
  ${cards(ls, T('No upcoming listings match.', '該当する今後の公演はありません。'))}`;
};

// Visitor guide for people who do not read Japanese. Drafted from the official pages listed under it,
// and labelled as unchecked until the Sheet names the person who vetted it.
function guideBox(v, short) {
  const g = v && v.guide; if (!g) return '';
  const paras = T(g.en, g.ja || g.en).split('\n').filter(Boolean).map(p => { const i = p.search(/[:：]/); return `<p>${i > 0 && i < 60 ? `<b>${esc(p.slice(0, i + 1))}</b>${esc(p.slice(i + 1))}` : esc(p)}</p>`; });
  const label = g.by ? `<span class="badge">${esc(T('Checked by ' + g.by, g.by + ' が確認') + (g.on ? T(' on ', '・') + g.on : ''))}</span>`
    : `<span class="badge b-unv">${T('Not yet checked by a person', '人による確認はまだです')}</span>`;
  const body = short ? paras.slice(0, 2).join('') + `<p><a href="#venue-${v.slug}">${T('Read the full venue guide', '会場ガイドをすべて読む')} →</a></p>` : paras.join('');
  return `<div class="follow-box guide"><p class="meta">${label} ${g.by ? '' : T('Written from the official pages below. Nobody has yet tested it on a real visit.', '下記の公式ページをもとに作成しました。実際の来場による確認はまだです。')}</p>${body}
    ${short ? '' : `<p class="meta">${T('Sources, read ', '出典（確認日 ')}${esc(g.read)}${T(': ', '）：')}${g.sources.map(u => `<a href="${esc(u)}" rel="noopener">${esc(host(u))}</a>`).join(' · ')}</p>
    <p class="meta">${T('Been there and something is wrong or missing? ', '実際に行って気づいた点があれば ')}${reportLink(g.id, v.ja, T('Tell us', 'お知らせください'))}</p>`}</div>`;
}

// The encouragement shown wherever we talk about language: a performance is more than its words.
const LOOK_BEYOND = () => T('You can enjoy a performance without following the words. Give your attention to everything else on stage: the music and the voices as sound, the dance and the way performers move, the costumes, masks and make-up, and how the audience around you reacts.',
  'せりふや詞章が聞き取れなくても、舞台は楽しめます。音楽や声の響き、舞や身のこなし、装束・面・化粧、そして客席の反応など、言葉以外のものに目と耳を向けてみてください。');
// The English view carries advice for people who do not know Japanese. The Japanese view carries only its own
// text, written for Japanese readers who cannot catch old or sung words, and never falls back to the English.
const easyText = f => (f && (S.lang === 'ja' ? f.easyJa : f.easyEn)) || '';
// Advice on enjoying an art form without understanding Japanese (Art Forms tab), with its sources.
function easyBox(f, short) {
  const t = easyText(f); if (!t) return '';
  const paras = t.split('\n').filter(Boolean).map(p => { const i = p.search(/[:：]/); return `<p>${i > 0 && i < 40 ? `<b>${esc(p.slice(0, i + 1))}</b>${esc(p.slice(i + 1))}` : esc(p)}</p>`; });
  const senses = paras.filter(p => /^<p><b>(What to (watch|listen)|How it works|見どころ|聴きどころ|しくみ)/.test(p));
  if (short) return (senses.length ? senses.join('') : paras[0]) + `<p><a href="#art-${f.key}">${esc(T('How to enjoy ' + f.en + ' without Japanese', f.ja + 'を楽しむヒント'))} →</a></p>`;
  return `<div class="follow-box"><p class="lead-in">${LOOK_BEYOND()}</p>${paras.join('')}${(f.easySrc || []).length ? `<p class="meta">${T('Drawn from, read ', '参考（確認日 ')}${esc(f.easyRead || '')}${T(': ', '）：')}${f.easySrc.map(u => `<a href="${esc(u)}" rel="noopener">${esc(host(u))}</a>`).join(' · ')}</p>` : ''}</div>`;
}

// Etiquette and dress code for an art form (Art Forms tab), one "Label: sentence" per line, with its sources.
function etqBox(f) {
  const t = f && T(f.etqEn, f.etqJa || f.etqEn); if (!t) return '';
  const paras = t.split('\n').filter(Boolean).map(p => { const i = p.search(/[:：]/); return `<p>${i > 0 && i < 60 ? `<b>${esc(p.slice(0, i + 1))}</b>${esc(p.slice(i + 1))}` : esc(p)}</p>`; });
  return `<div class="follow-box"><p class="lead-in">${T('House rules differ from venue to venue. These are what the pages named below say, so check your ticket and the venue as well.', '決まりは会場によって異なります。以下は下記のページに書かれている内容です。チケットや会場の案内もあわせて確認してください。')}</p>${paras.join('')}${(f.etqSrc || []).length ? `<p class="meta">${T('Drawn from, read ', '参考（確認日 ')}${esc(f.etqRead || '')}${T(': ', '）：')}${f.etqSrc.map(u => `<a href="${esc(u)}" rel="noopener">${esc(host(u))}</a>`).join(' · ')}</p>` : ''}</div>`;
}

// "Following the show without Japanese": what the organiser states about language, plus links to our story summaries.
// In the Japanese view the organiser's language note and the venue guide are left out (see easyText).
// Only facts already in the database are shown; nothing here rates a show by guesswork.
function followBox(l) {
  const said = l.lang && !/^(not (stated|announced)|no english support stated)/i.test(l.lang);
  const plays = [...new Set(l.prog.map(p => p.play))].map(id => D.playBy[id]).filter(pl => pl && T(pl.synEn, pl.synJa));
  const en = S.lang === 'en';
  // Japanese view: only forms with their own tips (old or sung language) get this box.
  if (!en && !D.forms.some(x => easyText(x) && l.forms.includes(x.key))) return '';
  const stated = `<div class="follow-box"><p>${said ? esc(J(l, 'lang')) : 'The organiser’s page does not mention English subtitles, an English guide or other language help.'}</p></div>`;
  // A show in English needs no advice on managing without Japanese: say what language it is in and stop.
  if (en && inEnglish(l)) return section('Language', stated);
  const tips = `<div class="follow-box">
    <h3>${T('Look and listen beyond the words', '言葉以外にも目と耳を')}</h3><p>${LOOK_BEYOND()}</p>
    ${(() => { const f = D.forms.find(x => easyText(x) && l.forms.includes(x.key)); return f ? easyBox(f, true) : ''; })()}
    ${plays.length ? `<h3>${T('Read the story first', '先にあらすじを読む')}</h3>
    <p>${T('If you know the plot before you sit down, you can follow the action on stage without following the words.', 'あらすじを知っておくと、言葉が聞き取れなくても舞台の流れを追えます。')}</p>
    <ul>${plays.map(pl => `<li><a href="#play-${pl.id}">${esc(S.lang === 'en' ? (pl.en || pl.romaji || pl.ja) : pl.ja)}</a>${S.lang === 'en' ? ` <span lang="ja">${esc(pl.ja)}</span>` : ''}</li>`).join('')}</ul>` : ''}
    ${en && D.venueBy[l.venue] && D.venueBy[l.venue].guide ? `<h3>${T('At the venue', '会場について')}</h3>${guideBox(D.venueBy[l.venue], true)}` : ''}
  </div>`;
  return en ? `<section class="sec"><div class="sec-head"><h2>Language</h2></div>${stated}<details class="fold" data-fold="follow"${S.fold.follow ? ' open' : ''}><summary>Following the show without Japanese</summary>${tips}</details></section>`
    : foldSec('follow', '言葉が聞き取れなくても', tips);
}

V.listing = id => {
  const l = D.listingBy[id]; if (!l || (!l.verified && !S.preview)) return V.missing();
  const f = l.forms[0], v = D.venueBy[l.venue];
  const tl = l.sales.slice().sort((a, b) => a.date.localeCompare(b.date)).map(s => ({ d: s.date, s, t: `${T(KIND[s.kind][0], KIND[s.kind][1])}: ${fmt(s.date, true)}${s.end ? ' – ' + fmt(s.end) : ''}` }))
    .concat([{ d: l.start, t: `${T('Performance', '公演日')}: ${fmtRange(l)}`, show: true }]);
  let nextDone = false;
  const timeline = `<div class="timeline">${tl.map(x => { const past = x.d < TODAY, nx = !past && !nextDone && !x.show; if (nx) nextDone = true; return `<div class="${past ? 'past' : nx ? 'next' : x.show ? 'now' : ''}">${esc(x.t)}${x.s && (!past || x.s.time) ? ' · ' + saleTimeHtml(x.s, l) : ''}${past ? ' ✓' : nx ? ' · ' + inDays(diffDays(TODAY, x.d)) : ''}${x.s ? addCal(l, x.s) : ''}</div>`; }).join('')}</div>`;
  const people = l.people.map(pid => D.personBy[pid]).filter(Boolean);
  return `<div class="sec f-${f}">${crumb([T('Calendar', 'カレンダー'), 'calendar'], [l.id])}
    <div class="hero">${thumb(f)}<div class="hgroup">
      <div class="meta"><span class="tag">${esc(formLabel(l))}</span>${badge(l)}${l.verified ? '' : `<span class="badge b-unv">${T('Unverified: not yet confirmed on an official page', '未確認：公式ページで未確認')}</span>`}</div>
      <h1>${esc(title(l))}</h1>
      ${S.lang === 'en' ? `<div class="jatitle ja" lang="ja">${esc(l.ja)}</div>${l.en && !l.enOfficial ? `<div class="meta">${T('English title is our own translation, not an official one.', '')}</div>` : ''}` : ''}
      ${l.bookUrl ? `<div>${bookBtn(l)}</div>` : ''}
    </div></div></div>
  <div class="detail"><div>
    <div class="facts-box">${kv([[T('Dates', '日程'), T(fmtRange(l) + ' ' + l.start.slice(0, 4), l.start.slice(0, 4) + '年' + fmtRange(l)) + (l.open ? '\n' + openText(l) : '') + (l.runNote ? '\n' + T('Note on dates: ', '日程の注記：') + l.runNote : '')], [T('Performance days', '公演日'), daysText(l)], [T('Times', '時間'), J(l, 'times')], [T('Running time', '上演時間'), J(l, 'runtime')],
      [T('Venue', '会場'), `<a href="#venue-${v.slug}">${esc(T(l.venueEn, l.venueJa))}</a>${S.lang === 'en' ? ' <span lang="ja">' + esc(l.venueJa) + '</span>' : ''}<br>${esc(J(l, 'city'))}${l.station ? ' · ' + esc(J(l, 'station')) : ''}<br>${mapLink(l.venueJa.split(/[（(〈]/)[0], l.city)}`, true],
      [T('Prices', '料金'), J(l, 'prices')], [T('Student and under-25', '学生・U25'), l.hasStudent ? `${stuBadges(l)} ${esc(J(l, 'student')).replace(/\n/g, '<br>')}` : J(l, 'student'), l.hasStudent],
      [T('Company and artists', '出演・主催'), T(l.compEn, l.compJa) + (S.lang === 'en' && l.compJa ? '\n' + l.compJa : '')]])}</div>
    ${T(l.noteEn, l.noteJa) ? section(T('Our note', 'ひとこと'), `<p class="prose">${gloss(T(l.noteEn, l.noteJa), l.forms[0], { ja: l.noteJa })}</p>`) : ''}
    ${followBox(l)}
    ${l.prog.length ? section(T('Programme', '番組'), '<div class="proglist">' + l.prog.map((p, i) => { const pl = D.playBy[p.play], head = p.part && (i === 0 || l.prog[i - 1].part !== p.part) ? `<h3 class="parthead">${enPair(p.part)}</h3>` : '';
      const sub = [p.kind && S.lang === 'en' && p.kind !== 'Not stated' ? p.kind : '', pl ? (S.lang === 'en' ? pl.en || pl.romaji : pl.kana) : ''].filter(Boolean).join(' · ');
      const cast = (p.cast || []).length ? `<ul class="castlist">${p.cast.map(castLine).join('')}</ul>` : '';
      return head + (pl
        ? `<a class="pcard f-${pl.form}" href="#play-${pl.id}"><span class="avatar sq" aria-hidden="true">${GLYPH[pl.form] || '演'}</span><span><b>${enPair(p.text, ' ', 'title')}</b><small>${esc([sub, T('Story and background', 'あらすじと解説')].filter(Boolean).join(' · '))} →</small></span></a>`
        : `<div class="pcard plain"><span><b>${enPair(p.text, ' ', 'title')}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`) + cast; }).join('') + '</div>') : ''}
    ${people.length || (l.cast || []).length ? section(T('Performers', '出演者') + ` (${people.length + (l.cast || []).filter(c => !c.id).length})`, `<div class="pcards">${people.map(personCard).join('')}</div>
      ${(l.cast || []).some(c => !c.id || c.role) ? `<ul class="castlist">${l.cast.filter(c => !c.id || c.role).map(castLine).join('')}</ul>` : ''}
      <p class="note">${T('Who plays which role is shown only where the organiser has published it and we have recorded it. Names without a link have no profile in the database yet.', '配役は主催者が発表し、当データベースに記録済みのもののみ表示します。リンクのない名前はプロフィール未登録です。')}${S.lang === 'en' && (l.cast || []).concat(...l.prog.map(p => p.cast || [])).some(c => JA_RE.test(c.name) && !(D.personBy[c.id] || {}).romaji && !en(c.name).any) ? ' A name shown only in Japanese is one whose reading we have not yet confirmed from an official source, so we do not guess it.' : ''}</p>`) : ''}
  </div><div>
    <div class="panel">
      ${l.bookUrl ? bookBtn(l) : l.minPrice === 0 ? `<p><b>${T('This event is free.', 'この催しは無料です。')}</b>${l.source ? ` <a href="${esc(l.source)}" rel="noopener">${T('Official page', '公式ページ')} ↗</a>` : ''}</p>` : `<span class="empty">${T('No official booking link recorded yet.', '公式予約リンクは未登録です。')}</span>`}
      ${(b => b && b.front ? `<p class="meta">${T('Tickets are sold through ', 'チケット販売：')}<a href="${esc(b.front)}" rel="noopener">${esc(new URL(b.front).hostname.replace(/^www\./, ''))} ↗</a></p>` : b && b.frontOnly ? `<p class="meta">${T('We have no page for this event yet, so this link opens the organiser’s or seller’s front page.', 'この公演の個別ページは未登録のため、主催者または販売サイトのトップページが開きます。')}</p>` : '')(bookTarget(l))}
      ${l.where ? `<p class="meta">${esc(J(l, 'where'))}</p>` : ''}
      ${l.bookUrl && hasBookGuide() ? `<p class="meta"><a href="#learn-booking">How to book tickets without Japanese →</a></p>` : ''}
      <h3>${T('Sale timeline', '発売スケジュール')}</h3>${timeline}
      ${l.presale && !/^(none|not )/i.test(l.presale) ? `<p class="meta">${esc(J(l, 'presale'))}</p>` : ''}
      ${!/^\d{4}/.test(l.general) && l.general ? `<p class="meta">${T('General sale: ', '一般発売：')}${esc(J(l, 'general'))}</p>` : ''}
    </div>
    <div class="panel"><h3>${T('Flyer', 'チラシ')}</h3>${l.img ? `<p><a href="${esc(l.img)}" rel="noopener">${T('View the flyer on the organiser’s site', '主催者サイトでチラシを見る')} ↗</a></p><p class="meta">${T('Image credit: ', '画像提供：')}${enField(l.credit)}</p>` : `<p class="empty">${T('No flyer recorded.', 'チラシは未登録です。')}</p>`}</div>
    ${staleState(l) === 'hidden' ? `<p class="note stale-note">${T(`We have not been able to recheck this listing since ${fmt(l.checked, true)}, so it has been left out of the lists. Confirm every detail on the official page.`, `${fmt(l.checked, true)}以降、この公演を再確認できていないため、一覧から外しています。内容は必ず公式ページでご確認ください。`)}</p>`
      : staleState(l) === 'confirm' ? `<p class="note stale-note">${T('It has been a while since we last checked this listing. Details may have changed, so please confirm on the official page.', '最終確認から時間が経っています。内容が変わっている可能性がありますので、公式ページでご確認ください。')}</p>` : ''}
    <p class="trust">${T('Last checked ', '最終確認日 ')}${esc(fmt(l.checked, true))}${l.source ? ` · ${T('Source', '出典')}: <a href="${esc(l.source)}" rel="noopener">${esc(host(l.source))}</a>` : ''}</p>
    <p class="trust">${T('Is a date, price or link wrong? ', '日程・料金・リンクに誤りがありましたら ')}${reportLink(l.id, l.ja, T('Report a mistake in this listing', 'この公演の誤りを報告'))}</p>
  </div></div>`;
};

V.search = () => {
  const q = S.q.trim().toLowerCase(); if (!q) return `<div class="sec"><h1>${T('Search', '検索')}</h1><p class="empty">${T('Type a show, play, performer, venue, museum, exhibition or historic place in the search box.', '検索欄に公演名・演目・演者・会場・美術館・展覧会・史跡を入力してください。')}</p></div>`;
  // Every word typed must appear somewhere in the text, in any order (so "noh shibuya" works).
  const words = q.split(/\s+/), has = (...xs) => { const t = xs.join(' ').toLowerCase(); return words.every(w => t.includes(w)); }, m = soonByPlay();
  const ls = pool().filter(l => has(l.ja, l.en, l.compJa, l.compEn, l.venueJa, l.venueEn, l.prog.map(p => p.text).join(' '))).sort((a, b) => upcoming(b) - upcoming(a)); // upcoming first, ended last
  const ps = D.plays.filter(p => has(p.ja, p.kana, p.romaji, p.en, p.alt)), pe = D.performers.filter(p => has(p.ja, p.ja.replace(/\s/g, ''), p.kana, p.romaji)), vs = D.venues.filter(v => has(v.en, v.ja, v.city, v.cityJa)), gs = D.glossary.filter(g => has(g.term, g.ja, g.kana)), rs = refs().all.filter(r => has(r.ja, r.kana, r.en, r.words.join(' ')));
  // Museums, exhibitions and historic places are loaded on demand; the page draws again when they arrive.
  const mOk = musLoad(), sOk = siteLoad(), nm = id => { const x = D.mus.by[id]; return x ? [x.ja, x.en] : []; };
  const ms = mOk ? D.mus.museums.filter(x => has(x.ja, x.en, x.city, x.station, x.stationJa, x.kind, MUS_KIND[x.kind])) : [];
  const es = mOk ? D.mus.exhibitions.filter(x => (exOn(x) || exNext(x)) && has(x.ja, x.en, x.enOfficial, JSON.stringify(x.artists || ''), ...nm(x.ins))).sort((a, b) => a.end.localeCompare(b.end)) : [];
  const vts = mOk ? (D.mus.events || []).filter(v => evOpen(v) && has(v.ja, v.en, v.venue, v.venueJa, v.kind, EV_KIND[v.kind], ...nm(v.ins))) : [];
  const tOk = talkLoad(), tks = tOk ? D.tlk.events.filter(v => talkOpen(v) && has(v.title, v.en, v.org, v.host, v.speakers, v.venue, v.city, v.subject, v.kind, v.note)) : [];
  const hs = sOk ? D.sit.sites.filter(x => has(x.ja, x.en, x.kana, x.city, x.kind, SITE_KIND[x.kind])) : [];
  const total = ls.length + ps.length + pe.length + vs.length + gs.length + rs.length + ms.length + es.length + hs.length + vts.length + tks.length;
  return `<div class="sec"><h1>${T('Search', '検索')}: ${esc(S.q)}</h1>
    <p class="meta" role="status">${total ? T(`${total} ${total === 1 ? 'result' : 'results'}`, `${total}件`) : T('Nothing found. Try fewer or shorter words.', '見つかりませんでした。語を減らすか短くしてお試しください。')}</p></div>
    ${ls.length || !total ? section(T('Listings', '公演') + ` (${ls.length})`, cards(ls.slice(0, 12), T('No listings.', '該当なし'))) : ''}
    ${ps.length ? section(T('Plays', '演目') + ` (${ps.length})`, `<div class="rows">${ps.slice(0, 15).map(p => playRow(p, m)).join('')}</div>`) : ''}
    ${rs.length ? section(T('Playwrights and sources', '作者と典拠') + ` (${rs.length})`, `<div class="chips">${rs.map(r => `<a class="chip" href="${r.href}">${esc(refName(r))}</a>`).join('')}</div>`) : ''}
    ${pe.length ? section(T('Performers', '演者') + ` (${pe.length})`, `<div class="chips">${pe.slice(0, 30).map(p => `<a class="chip" href="#performer-${p.id}">${esc(personName(p))}</a>`).join('')}</div>`) : ''}
    ${gs.length ? section(T('Glossary', '用語集') + ` (${gs.length})`, `<div class="chips">${gs.map(g => `<a class="chip" href="#term-${g.id}">${esc(S.lang === 'ja' ? g.ja : g.term)}</a>`).join('')}</div>`) : ''}
    ${vs.length ? section(T('Venues', '会場') + ` (${vs.length})`, `<div class="chips">${vs.map(v => `<a class="chip" href="#venue-${v.slug}">${esc(venueName(v))}</a>`).join('')}</div>`) : ''}
    ${es.length ? section(T('Exhibitions', '展覧会') + ` (${es.length})`, tiles(es.slice(0, 12).map(exTile), '')) : ''}
    ${ms.length ? section(T('Museums', '美術館・博物館') + ` (${ms.length})`, tiles(ms.slice(0, 12).map(musTile), '')) : ''}
    ${vts.length ? section(T('Talks, fairs and tournaments', 'トーク・フェア・大会') + ` (${vts.length})`, evList(vts.slice(0, 12))) : ''}
    ${tks.length ? section(T('Talks and events in English', '英語のトーク・イベント') + ` (${tks.length})`, talkList(tks.slice(0, 8)), tks.length > 8 ? `<a class="more" href="#events">${T('All talks and events', 'トーク・イベントをすべて見る')}</a>` : '') : ''}
    ${hs.length ? section(T('Historic places', '寺社と史跡') + ` (${hs.length})`, tiles(hs.slice(0, 12).map(siteTile), '')) : ''}
    ${mOk && sOk && tOk ? '' : musWait()}`;
};

V.glossary = sel => {
  if (/^\d+$/.test(sel || '') || FORMS[sel]) sel = '';
  const GF = { noh: ['Noh and Kyogen', '能・狂言'], bunraku: FORMS.bunraku, kabuki: FORMS.kabuki };
  const forms = Object.keys(GF).filter(k => D.glossary.some(g => g.form === k));
  const cats = []; D.glossary.forEach(g => { if (!cats.some(c => c.form === g.form && c.en === g.catEn)) cats.push({ form: g.form, en: g.catEn, ja: g.catJa }); });
  cats.forEach((c, i) => { c.n = i + 1; });
  const term = g => `<article class="term${sel === g.id ? ' hit' : ''}" id="t-${g.id}"><h3>${esc(S.lang === 'ja' ? g.ja : g.term)} <small lang="${S.lang === 'ja' ? 'en' : 'ja'}">${esc(S.lang === 'ja' ? g.term : g.ja + '（' + g.kana + '）')}</small></h3>
      <p>${esc(T(g.defEn, g.defJa))}</p><p class="trust">${/not yet checked/.test(g.source) ? `<span class="badge b-warn">${T('Not yet sourced', '出典未確認')}</span> ` : ''}${T('Source: ', '出典：')}${linkify(g.source)}</p></article>`;
  return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [T('Glossary', '用語集')])}<h1>${T('Glossary', '用語集')}</h1>
    <p class="lead">${T('The words you will meet in programmes and on play pages, in plain language.', '番組や演目ページに出てくる言葉を、やさしく説明します。')}</p>
    <div class="chips">${forms.map(k => `<a class="chip" href="#glossary-${k}">${T(GF[k][0], GF[k][1])} (${D.glossary.filter(g => g.form === k).length})</a>`).join('')}</div></div>
  ${forms.map(k => `<div class="sec f-${k}" id="gf-${k}"><h2 class="formhead">${T(GF[k][0], GF[k][1])}</h2>
    <div class="chips">${cats.filter(c => c.form === k).map(c => `<a class="chip" href="#glossary-${c.n}">${esc(T(c.en, c.ja))}</a>`).join('')}</div></div>
    ${cats.filter(c => c.form === k).map(c => section(T(c.en, c.ja), `<div class="terms" id="cat-${c.n}">${D.glossary.filter(g => g.form === k && g.catEn === c.en).map(term).join('')}</div>`)).join('')}`).join('')}`;
};
V.term = id => V.glossary(id);

// Introductions: all modules at #learn, one module at #learn-bunraku, a chapter at #learn-3 (Noh) or #learn-bunraku-3.
// Text comes from the Learn tab; the "Module (art form)" column says which introduction a chapter belongs to.
// The order here is the order the introductions are shown in. To add one, add chapters to the Learn tab with a new
// module name and add a line here.
const MODS = { noh: ['Introduction to Noh', '能入門'], kyogen: ['Introduction to Kyogen', '狂言入門'], bunraku: ['Introduction to Bunraku', '文楽入門'],
  kabuki: ['Introduction to Kabuki', '歌舞伎入門'], gagaku: ['Introduction to Gagaku and Bugaku', '雅楽・舞楽入門'], kagura: ['Introduction to Kagura', '神楽入門'],
  rakugo: ['Introduction to Rakugo', '落語入門'], yose: ['Introduction to Yose', '寄席入門'], butoh: ['Introduction to Butoh', '舞踏入門'],
  booking: ['Booking tickets without Japanese', '日本語なしでチケットを取る'] };
// Practical guides: not an art form, and written for readers of the English view only.
const GUIDE_MODS = ['booking'];
// The art form's cleared picture, with its credit, at the top of an introduction and of its first chapter.
const modFig = k => FORM_IMG[k] ? `<figure class="formfig modfig${FORM_IMG[k].contain ? ' icon' : ''}"><img src="${FORM_IMG[k].src}" alt="${esc(T(FORM_IMG[k].alt[0], FORM_IMG[k].alt[1]))}"><figcaption>${T(FORM_IMG[k].credit[0], FORM_IMG[k].credit[1])}</figcaption></figure>` : '';
// Videos and pictures to look at (Learn tab, Media column). These are links out to the makers' own pages:
// nothing is copied or embedded, so no outside site is loaded until the visitor chooses to open one.
const mediaBox = c => !(c.media || []).length ? '' : section(T('See it for yourself', '映像で見る'), `<ul class="media">${c.media.map(m => `<li><a href="${esc(m.url)}" target="_blank" rel="noopener"><span class="play" aria-hidden="true">${m.kind === 'video' ? '▶' : '↗'}</span><span><b>${esc(T(m.en, m.ja))}</b><small>${esc(m.credit)} · ${T('opens in a new tab', '新しいタブで開きます')}</small></span></a></li>`).join('')}</ul>
    <p class="trust">${T('These links go to videos published by the organisations named. Nothing is copied onto this site.', '記載の団体が公開している映像へのリンクです。当サイトに映像は転載していません。')}</p>`);
const modsHave = () => Object.keys(MODS).filter(k => D.learn.some(c => c.form === k) && (S.lang === 'en' || !GUIDE_MODS.includes(k)));
const chapHref = c => '#learn-' + (c.form === 'noh' ? '' : c.form + '-') + c.n;
const chapList = k => `<ol class="chapters f-${k}">${D.learn.filter(c => c.form === k).map(c => `<li><a href="${chapHref(c)}"><span class="num">${c.n}</span><span><b>${esc(T(c.en, c.ja))}</b><small>${esc(T(c.sumEn, c.sumJa))}</small></span></a></li>`).join('')}</ol>`;
V.learn = arg => {
  const top = [T('Introductions', '入門ガイド'), 'learn'];
  if (!arg) return `<div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], [top[0]])}<h1>${top[0]}</h1>
    <p class="lead">${T('Short chapters for a first-time visitor. Read them in order or jump to what you need. Underlined words open the glossary, and each chapter points to plays you can read about and see.', '初めて観る方のための短い章です。順に読んでも、気になる章だけ読んでも構いません。下線の語は用語集に、各章の終わりは関連する演目につながります。')}</p>
    <div class="chips">${modsHave().map(k => `<a class="chip" href="#learn-${k}">${T(MODS[k][0], MODS[k][1])}</a>`).join('')}</div></div>
    ${modsHave().map(k => `<section class="sec" id="mod-${k}"><h2>${T(MODS[k][0], MODS[k][1])}</h2>${chapList(k)}</section>`).join('')}
    <p><a class="btn" href="#glossary">${T('Open the glossary', '用語集を開く')}</a></p>`;
  const m0 = arg.match(/^(?:([a-z]+)-?)?(\d+)?$/) || [], form = m0[1] || 'noh', num = m0[2];
  const cs = D.learn.filter(c => c.form === form); if (!cs.length) return V.missing();
  const home = [T(MODS[form][0], MODS[form][1]), 'learn-' + form];
  if (!num) return `<div class="sec f-${form}">${crumb([T('Explore', 'さがす'), 'explore'], top, [home[0]])}<h1>${home[0]}</h1>
    <p class="lead">${T(`${cs.length} short chapters. Read them in order or jump to what you need.`, `${cs.length}つの短い章です。順に読んでも、気になる章だけ読んでも構いません。`)}</p>${modFig(form)}</div>
    ${chapList(form)}
    <p><a class="btn primary" href="${chapHref(cs[0])}">${T('Start with chapter 1', '第1章から読む')}</a>${D.glossary.some(g => g.form === GLOSS_OF[form]) ? ` <a class="btn" href="#glossary-${GLOSS_OF[form]}">${T('Open the glossary', '用語集を開く')}</a>` : ''} <a class="btn" href="#${GUIDE_MODS.includes(form) ? 'students' : 'art-' + form}">${GUIDE_MODS.includes(form) ? T('Shows for students', '学生向けの公演') : T('See what is on', '公演を見る')}</a></p>`;
  const i = cs.findIndex(c => String(c.n) === num), c = cs[i]; if (!c) return V.missing();
  const prev = cs[i - 1], next = cs[i + 1], m = soonByPlay();
  const plays = c.plays.map(id => D.playBy[id]).filter(Boolean);
  return `<article class="chapter f-${form}"><div class="sec">${crumb([T('Explore', 'さがす'), 'explore'], home, [T(`Chapter ${c.n}`, `第${c.n}章`)])}
    <p class="meta">${T(`Chapter ${c.n} of ${cs.length}`, `全${cs.length}章の第${c.n}章`)}</p><h1>${esc(T(c.en, c.ja || c.en))}</h1><p class="lead">${esc(T(c.sumEn, c.sumJa || c.sumEn))}</p>${i === 0 ? modFig(form) : ''}</div>
    <div class="sec">${T(c.bodyEn, c.bodyJa || c.bodyEn).split(/\n\s*\n/).map(x => `<p class="prose">${gloss(x.trim(), form, { ja: c.bodyJa })}</p>`).join('')}</div>
    ${mediaBox(c)}
    ${plays.length ? section(T('Plays to read about next', '関連する演目'), `<div class="rows">${plays.map(p => playRow(p, m)).join('')}</div>`) : ''}
    ${c.pages.length ? section(T('Go further in the app', 'さらにさがす'), `<div class="chips">${c.pages.map(x => `<a class="chip" href="#${esc(x.to)}">${esc(T(x.en, x.ja))}</a>`).join('')}</div>`) : ''}
    <nav class="prevnext" aria-label="${T('Chapters', '章')}">${prev ? `<a href="${chapHref(prev)}"><small>${T('Previous', '前の章')}</small><b>${esc(T(prev.en, prev.ja))}</b></a>` : '<span></span>'}${next ? `<a class="nx" href="${chapHref(next)}"><small>${T('Next', '次の章')}</small><b>${esc(T(next.en, next.ja))}</b></a>` : (D.plays.some(p => p.form === form) ? `<a class="nx" href="#plays"><small>${T('Finished', '読み終えたら')}</small><b>${T('Browse the repertoire', '演目をさがす')}</b></a>` : GUIDE_MODS.includes(form) ? `<a class="nx" href="#book-soon"><small>${T('Finished', '読み終えたら')}</small><b>${T('See what goes on sale soon', 'まもなく発売の公演')}</b></a>` : `<a class="nx" href="#art-${form}"><small>${T('Finished', '読み終えたら')}</small><b>${T('See what is on', '公演を見る')}</b></a>`)}</nav>
    <p class="trust">${T('Sources: ', '出典：')}${linkify(c.sources)} · ${T('Last checked ', '最終確認 ')}${esc(c.checked)}</p></article>`;
};

V.about = () => {
  const ver = D.listings.filter(l => l.verified).length, un = D.listings.length - ver;
  const part = (h, body) => `<h2>${h}</h2><p class="prose">${body}</p>`;
  return `<div class="sec about"><h1>${T('About The Tokyo Stage Guide', '東京舞台案内について')}</h1>
  ${part(T('What this is', 'このサイトについて'), T(
`The Tokyo Stage Guide is a bilingual guide to live performing arts in and around Tokyo: Noh, Kyogen, Kabuki and Bunraku, and also music, dance, theatre and comedy. Each listing gives the dates, prices, ticket sale dates and a link to the official booking page, with a short note in our own words on what it is.

It is an independent guide. It does not sell tickets and is not connected to any venue, company or ticket agency.`,
`東京舞台案内は、東京とその近郊の舞台公演を日本語と英語で紹介するガイドです。能・狂言・歌舞伎・文楽をはじめ、音楽、ダンス、演劇、演芸まで幅広く掲載しています。各公演の日程、料金、チケット発売日、公式予約ページへのリンクに、内容を自分たちの言葉でまとめた短い紹介を添えています。

当サイトは独立したガイドです。チケットの販売は行っておらず、劇場・団体・プレイガイドとの関係はありません。`))}
  ${part(T('How listings are checked', '掲載内容の確認方法'), T(
`A listing appears here once its details have been confirmed on the organiser's, the venue's or an official ticketing page. Every listing page shows that source and the date it was last checked. The data is refreshed every week; this copy was made on ${fmt(D.built, true)}. ${ver} listings are confirmed at present. An upcoming listing that we have not rechecked for more than ${STALE().label} days carries a "Please confirm" label, and after ${STALE().hide} days it is left out of the lists until it has been checked again.

Dates, casts and prices change, and popular performances sell out. Always confirm on the official page before you book or travel.`,
`主催者・会場・公式チケットサイトのいずれかで内容を確認できた公演を掲載しています。各公演ページに、確認に使ったページと最終確認日を記しています。データは毎週更新しており、現在の内容は${fmt(D.built, true)}時点のものです。確認済みの公演は現在${ver}件です。${STALE().label}日を超えて再確認できていない今後の公演には「要確認」のラベルを付け、${STALE().hide}日を超えると、再確認できるまで一覧から外します。

日程・出演者・料金は変更されることがあり、人気公演は売り切れることもあります。ご予約やお出かけの前に、必ず公式ページでご確認ください。`))}
  ${part(T('Listings not yet confirmed', '未確認の公演'), T(
`We also know of ${un} listings found through other sources, such as fan calendars and press coverage, that have not yet been confirmed on an official page. They are hidden unless you tick the box at the top of the page, and each one carries an "Unverified" label. Treat them as leads to check, not as facts.`,
`ファンサイトの公演カレンダーや報道などで見つけたものの、公式ページではまだ確認できていない公演が${un}件あります。ページ上部のチェックボックスを入れると表示され、「未確認」のラベルが付きます。確定情報ではなく、手がかりとしてご利用ください。`))}
  ${part(T('Titles and translations', '題名と翻訳'), T(
`Japanese titles, company names and venue names are kept exactly as the organiser writes them, because that is what you need in order to search and book. Where no official English title exists we give our own translation and say so on the listing page.`,
`公演名・団体名・会場名は、検索や予約に必要なため、主催者の表記のまま掲載しています。公式の英語題名がない場合は当サイトで訳し、その旨を公演ページに記しています。`))}
  ${part(T('Pictures', '画像について'), T(
`The picture for each art form is openly licensed or in the public domain, and its maker and licence are credited on that art form's page. Flyers are not copied to this site; listing pages link to the organiser's own image.`,
`各芸能の紹介画像は、オープンライセンスまたはパブリックドメインのものを使用し、作者とライセンスをその芸能のページに明記しています。公演チラシは当サイトに転載せず、主催者の画像へのリンクを掲載しています。`))}
  ${part(T('Found a mistake?', '誤りを見つけたら'), typeof reportLink === 'function'
    ? T('If a date, price or link is wrong, please tell us: ', '日程・料金・リンクなどに誤りがありましたら、お知らせください：') + reportLink('', '', T('Report a mistake', '誤りを報告'))
    : T('If a date, price or link is wrong, please check the official page and rely on what it says. A way to report mistakes is being added.', '日程・料金・リンクなどに誤りがあった場合は、公式ページの内容を優先してください。誤りを報告する窓口を準備中です。'))}
  ${part(T('Know a show we are missing?', '掲載されていない公演をご存じですか'), T('Students, venues and organisers are welcome to suggest a show. Each suggestion is checked against the official page before it is added, usually in the next Monday update: ', '学生の方、会場・主催者の方からのご提案を歓迎します。公式ページで確認したうえで、通常は次の月曜の更新時に掲載します：') + suggestLink(T('Suggest a show', '公演を提案')))}
  </div>`;
};

V.missing = () => `<div class="sec"><h1>${T('Page not found', 'ページが見つかりません')}</h1><p class="empty">${T('This page does not exist, or the listing has not yet been confirmed on an official page and is hidden.', 'ページが存在しないか、公式ページで未確認の公演のため非表示です。')}</p><p><a class="btn" href="#start">${T('Go to the home page', 'ホームへ')}</a></p></div>`;

// ---------- router ----------
const NAV = [['home', 'Shows', '公演', '舞'], ['calendar', 'Calendar', 'カレンダー', '暦'], ['book-soon', 'Book soon', '発売日', '券'], ['plays', 'Repertoire', '演目', '曲'], ['explore', 'Explore', 'さがす', '探']];
const PREFIX = ['topic', 'site', 'museum', 'exhibition', 'artguide', 'era', 'learn', 'term', 'glossary', 'listing', 'venue', 'play', 'performer', 'art', 'theme', 'for', 'author', 'work', 'stage'];
const GROUP = { stages: 'explore', stage: 'explore', venues: 'explore', venue: 'explore', learn: 'explore', glossary: 'explore', term: 'explore', play: 'plays', authors: 'plays', author: 'plays', work: 'plays', performers: 'explore', performer: 'explore', 'art-forms': 'explore', art: 'explore', themes: 'explore', theme: 'explore', for: 'explore', students: 'explore', about: 'explore', listing: 'calendar', 'this-week': 'home', topic: 'start', artguide: 'start', era: 'start', 'guides': 'start', 'labelwords': 'start', museum: 'start', exhibition: 'start', exhibitions: 'start', museums: 'start', events: 'start', sites: 'start', site: 'start' };
function parse() {
  const h = route();
  if (h === 'glossary' || h === 'learn') return [h, ''];
  if (V[h] && !PREFIX.includes(h)) return [h, ''];
  const p = PREFIX.find(x => h.startsWith(x + '-'));
  return p ? [p, h.slice(p.length + 1)] : ['missing', ''];
}
// The four visual directions put to Cole on 21 Dec 2026. Each is a block of rules in style.css keyed on <html data-look>.
const LOOKS = [['editorial', '1. Modern editorial magazine', '1. マガジン風'], ['print', '2. Traditional Japanese print', '2. 和の版画風'], ['city', '3. Bold city guide', '3. シティガイド風'], ['refined', '4. Calm green, refined', '4. グリーン（改良）'], ['classic', 'Current look, unchanged', '現在のデザイン']];
function chrome(view) {
  const cur = GROUP[view] || view;
  $('nav').innerHTML = NAV.map(n => `<a href="#${n[0]}"${cur === n[0] ? ' aria-current="page"' : ''}><span class="ico" aria-hidden="true">${n[3]}</span>${T(n[1], n[2])}</a>`).join('');
  $('lang').textContent = S.lang === 'ja' ? 'English' : '日本語';
  $('brand-text').textContent = T('Tokyo by Curiosity', '好奇心でめぐる東京');
  $('proto').hidden = (GROUP[view] || view) === 'start';
  $('q').placeholder = T('Search', '検索');
  $('q').setAttribute('aria-label', T('Search shows, museums, exhibitions and historic places', '公演・美術館・展覧会・史跡を検索'));
  $('skip').textContent = T('Skip to the page content', '本文へ移動');
  $('proto').setAttribute('aria-label', T('About these listings', '掲載情報について'));
  document.documentElement.lang = S.lang;
  document.documentElement.dataset.look = S.look; $('app').dataset.view = view;
  const ver = D.listings.filter(l => l.verified).length, un = D.listings.length - ver;
  $('proto').innerHTML = `<span>${T(`<b>${ver} listings</b> confirmed on official pages`, `公式ページで確認済みの公演 <b>${ver}件</b>`)}</span>
    <label><input type="checkbox" id="preview" data-change="preview"${S.preview ? ' checked' : ''}> ${T(`Also show ${D.listings.filter(l => !shown(l)).length} not yet confirmed or waiting for a recheck`, `未確認・再確認待ちの${D.listings.filter(l => !shown(l)).length}件も表示`)}</label>
    <a href="#about">${T('About this guide', 'このサイトについて')}</a>`;
  const here = (route().match(/^listing-(.+)$/) || [])[1], hl = here && D.listings.find(l => l.id === here);
  $('foot').innerHTML = T(`Data snapshot ${D.built}. Always confirm details on the official booking page.`, `データ取得日 ${D.built}。詳細は必ず公式ページでご確認ください。`)
    + `<br>${T('Spotted something wrong on this page? ', 'このページに誤りを見つけたら ')}${reportLink(hl ? hl.id : '', hl ? hl.ja : '', T('Report a mistake', '誤りを報告'))}`
    + `<br>${T('Know a show we are missing? ', '掲載されていない公演をご存じですか？ ')}${suggestLink(T('Suggest a show', '公演を提案'))}`;
}
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
function tagJapanese() {
  if (S.lang === 'ja') return;
  document.body.querySelectorAll('*:not([lang])').forEach(el => {
    for (const n of el.childNodes) if (n.nodeType === 3 && CJK.test(n.nodeValue)) { el.lang = 'ja'; break; }
  });
}
// Record IDs written inside notes ("see YOS-2027-01-01", "Kanjinchō (PLAY-KAB-0025)") are shown as links that carry the
// title of the play or listing, never the bare ID. Runs on the finished page, so it covers every text field.
const REF = /(?:PLAY|REP)-[A-Z]{3}-\d{4}|[A-Z]{3}-20\d\d-\d\d-\d\d/;
const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function linkRefs(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) if (REF.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const inLink = !!node.parentElement.closest('a'), frag = document.createDocumentFragment();
    let rest = node.nodeValue, before = '', m;
    while ((m = REF.exec(rest))) {
      const id = m[0], play = D.playBy[id], l = D.listingBy[id], head = rest.slice(0, m.index);
      frag.append(head); before = plain(before + head).slice(-80); rest = rest.slice(m.index + id.length);
      if (!play && !l) { frag.append(id); continue; }
      const names = play ? [play.en, play.romaji, play.ja] : [l.en, l.ja], said = names.some(n => n && before.includes(plain(n)));
      const name = play ? playTitle(play) : title(l), open = play || S.preview || l.verified;
      const text = said && open && !inLink ? (play ? T('play page', '演目ページ') : T('listing page', '公演ページ')) : name;
      if (!open || inLink) { frag.append(said ? name : text); continue; }
      const a = document.createElement('a'); a.href = '#' + (play ? 'play-' : 'listing-') + id; a.textContent = text; frag.append(a);
    }
    frag.append(rest); node.replaceWith(frag);
  }
}
// Back button: the app keeps its own list of pages visited (and how far down each was scrolled),
// so Back works the same wherever the site is embedded.
const HIST = []; let CUR = '', BACKING = null;
// Real page addresses. On the public site each show, play, art form, venue, performer and famous stage has a
// page of its own (show/ID/, play/ID/ and so on, written by build/pages.py), so a link pasted into a chat
// shows a preview and search engines can find it. Older "#listing-ID" links keep working: a # in the address
// wins, and the address bar is then tidied to the real address. Where those pages do not exist (the private
// preview, which has no "tsg-pages" line in index.html), everything stays on # links exactly as before.
const PAGED = { listing: 'show', play: 'play', art: 'art', venue: 'venue', performer: 'performer', stage: 'stage' };
let PAGES = !!document.querySelector('meta[name="tsg-pages"]');
const ROOT = new URL('.', document.baseURI).href;
// Pictures and data files are named from the site's top folder; this keeps that true on show/ID/ pages too.
if (PAGES && !document.querySelector('base')) { const b = document.createElement('base'); b.href = ROOT; document.head.prepend(b); }
const pagedKind = r => (!V[r] && Object.keys(PAGED).find(k => r.startsWith(k + '-') && r.length > k.length + 1)) || '';
function pathRoute(href) {
  if (!PAGES || !href.startsWith(ROOT)) return '';
  const m = href.slice(ROOT.length).split(/[?#]/)[0].match(/^([a-z]+)\/([^/]+)\/?(?:index\.html)?$/);
  const k = m && Object.keys(PAGED).find(x => PAGED[x] === m[1]);
  try { return k ? k + '-' + decodeURIComponent(m[2]) : ''; } catch (e) { return ''; }
}
// Address words that carry the show filters. An old link to the front page with filters in it opens the shows page.
const FILTER_KEYS = ['art', 'area', 'price', 'show'];
function routeOf(u) { let h = u.hash.replace(/^#/, ''); try { h = decodeURIComponent(h); } catch (e) {} return h || pathRoute(u.href) || (FILTER_KEYS.some(k => new URLSearchParams(u.search).has(k)) ? 'home' : 'start'); }
const route = () => routeOf(location);
function urlFor(r) {
  const k = PAGES && pagedKind(r);
  return ROOT + (k ? PAGED[k] + '/' + encodeURIComponent(r.slice(k.length + 1)) + '/' : r === 'start' ? '' : '#' + r);
}
// The shared pages (home, themes, the sections still to come) carry no show filters in their address,
// so that reloading the home page stays on the home page.
const SHARED = ['start', 'topic', 'artguide', 'era', 'guides', 'labelwords', 'museum', 'exhibition', 'exhibitions', 'museums', 'events', 'sites', 'site'];
// Chosen filters ride in the address of the list pages only; a show's own address stays clean for sharing.
function addr(r) {
  const rest = location.search.replace(/^\?/, '').split('&').filter(x => x && !FILTER_KEYS.includes(x.split('=')[0]));
  const q = pagedKind(r) || SHARED.includes(r.split('-')[0]) ? '' : filterQuery(), all = rest.concat(q ? [q] : []).join('&');
  const u = urlFor(r), i = u.indexOf('#');
  return (i < 0 ? u : u.slice(0, i)) + (all ? '?' + all : '') + (i < 0 ? '' : u.slice(i));
}
// Move to another page of the guide.
function go(r) {
  if (!PAGES) { location.hash = r; return; }
  if (r === route() && !BACKING) return;
  try { history.pushState(null, '', addr(r)); } catch (e) { PAGES = false; location.hash = r; return; }
  moved();
}
// The address changed (a link, the browser's Back button, or an older # link): tidy it and draw the page.
function moved() {
  const r = route(), h = '#' + r;
  if (PAGES && addr(r) !== location.href) { try { history.replaceState(history.state, '', addr(r)); } catch (e) { PAGES = false; } }
  if (h === CUR && !BACKING) return;
  if (!BACKING) { HIST.push({ hash: CUR, y: scrollY }); if (HIST.length > 50) HIST.shift(); }
  CUR = h; MOVED = true; render();
}
// Links inside the page are written as "#listing-ID"; give them their real address, so "copy link" and
// "open in a new tab" hand out the address that has a preview.
function realLinks(root) {
  if (!PAGES) return;
  root.querySelectorAll('a[href^="#"]').forEach(a => { let r = a.getAttribute('href').slice(1); try { r = decodeURIComponent(r); } catch (e) {} if (pagedKind(r)) a.setAttribute('href', urlFor(r)); });
}
document.addEventListener('click', e => {
  if (!PAGES || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest('a[href]'); if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
  let u; try { u = new URL(a.href); } catch (x) { return; }
  if (!u.href.startsWith(ROOT)) return;
  const file = u.href.slice(ROOT.length).split(/[?#]/)[0];
  if (file && file !== 'index.html' && !pathRoute(u.href)) return; // a file of its own, such as the calendar feed
  e.preventDefault(); go(routeOf(u));
});
addEventListener('popstate', () => moved());
CUR = '#' + route();
// The data arrives in two files. Pages built from listings alone are drawn as soon as the first file is in;
// the others (plays, performers, glossary and so on) show a short wait message until the second file arrives.
const FIRST_VIEWS = ['start', 'topic', 'artguide', 'era', 'guides', 'labelwords', 'museum', 'exhibition', 'exhibitions', 'museums', 'events', 'sites', 'site', 'home', 'calendar', 'book-soon', 'students', 'about', 'missing'];
let LAST_HTML = '';
const pageHtml = (view, arg) => (D.partial && !FIRST_VIEWS.includes(view)
  ? `<p class="${D.partial === 'failed' ? 'empty' : 'loading'}" role="status">${D.partial === 'failed' ? T('The rest of the guide could not be loaded. Reload the page to try again.', '残りのデータを読み込めませんでした。ページを再読み込みしてください。') : T('Loading…', '読み込み中…')}</p>` : drawSafely(view, arg));
// One page's code failing must not leave a blank screen: say so, and offer a way on.
function drawSafely(view, arg) {
  try { return V[view](arg); }
  catch (e) {
    console.error(e);
    return `<div class="sec"><h1>${T('Something went wrong on this page', 'このページを表示できませんでした')}</h1>
      <p class="empty">${T('The rest of the guide still works. Reload the page to try again, or go to the home page.', 'ほかのページはご覧いただけます。再読み込みするか、ホームへお戻りください。')}</p>
      <p><a class="btn" href="#start">${T('Go to the home page', 'ホームへ')}</a> ${reportLink('', view + (arg ? '-' + arg : ''), T('Tell us about it', '不具合を知らせる'))}</p></div>`;
  }
}
let MOVED = false; // true when the next draw is a move to another page
function render(keepScroll) {
  if (!keepScroll) S.fpOpen = '';
  saveFilters();
  const [view, arg] = parse();
  chrome(view);
  const back = view === 'start' ? '' : `<button type="button" class="backbtn" data-act="back">‹ ${HIST.length ? T('Back', '戻る') : T('Home', 'ホーム')}</button>`;
  $('app').innerHTML = back + (LAST_HTML = pageHtml(view, arg));
  linkRefs($('app'));
  realLinks($('app'));
  tagJapanese();
  // The browser tab, bookmarks and history show the page's own heading, e.g. "Calendar · The Tokyo Stage Guide".
  const h1 = $('app').querySelector('h1'), site = T('Tokyo by Curiosity', '好奇心でめぐる東京');
  document.title = h1 && view !== 'start' ? h1.textContent.trim() + ' · ' + site : T('Tokyo by Curiosity 好奇心でめぐる東京', '好奇心でめぐる東京 Tokyo by Curiosity');
  // After moving to another page, focus goes to its heading, so a screen reader reads it and Tab continues from there.
  // Not while someone is typing in the search box, and not on the first page of a visit.
  if (MOVED && h1 && document.activeElement !== $('q')) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  MOVED = false;
  if (!keepScroll) scrollTo(0, 0);
  if (BACKING) { const y = BACKING.y; BACKING = null; scrollTo(0, y); return; }
  const jump = view === 'term' ? $('t-' + arg) : view === 'glossary' && /^\d+$/.test(arg) ? $('cat-' + arg) : view === 'glossary' && arg ? $('gf-' + arg) : null;
  if (jump) jump.scrollIntoView({ block: view === 'term' ? 'center' : 'start' });
}
function refreshResults() { if (['students', 'museums', 'exhibitions', 'events'].includes(parse()[0])) return render(true); const r = $('results'); if (r) { r.innerHTML = parse()[0] === 'plays' ? playResults() : peopleResults(); linkRefs(r); realLinks(r); tagJapanese(); } }

// ---------- events ----------
function setPath(path, value) { const [a, b] = path.split('.'); if (b) { S[a][b] = value; S[a].limit = 60; } else S[a] = value; }
document.addEventListener('toggle', e => {
  // Remember whether the art form list is open, so it stays open while boxes are being ticked.
  const d = e.target; if (d.matches && d.matches('details.fold, details.acc')) { S.fold[d.dataset.fold] = d.open; return; }
  if (!d.matches || !d.matches('details.multi')) return;
  if (d.open) S.fpOpen = d.dataset.scope; else if (S.fpOpen === d.dataset.scope) S.fpOpen = '';
}, true);
document.addEventListener('click', e => {
  if (S.fpOpen && !e.target.closest('details.multi')) { S.fpOpen = ''; document.querySelectorAll('details.multi[open]').forEach(d => { d.open = false; }); }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, c = S.cal;
  if (a === 'skip') { const t = $('app').querySelector('h1') || $('app'); t.tabIndex = -1; t.focus(); return; }
  if (a === 'ics') { downloadSaleIcs(el.dataset.id, +el.dataset.i); return; }
  if (a === 'back') { const b = HIST.pop(); BACKING = b || { y: 0 }; const h = b ? b.hash : '#start'; MOVED = true; if (h === '#' + route()) { CUR = h; render(); } else go(h.slice(1)); return; }
  if (a === 'lang') { S.lang = S.lang === 'ja' ? 'en' : 'ja'; try { localStorage.setItem('tsg-lang', S.lang); } catch (x) {} }
  else if (a === 'lens') { S.lens.has(el.dataset.k) ? S.lens.delete(el.dataset.k) : S.lens.add(el.dataset.k); }
  else if (a === 'day') c.sel = c.sel === el.dataset.d ? '' : el.dataset.d;
  else if (a === 'calview') c.view = el.dataset.v;
  else if (a === 'month') {
    if (c.view === 'week') { const base = c.sel || c.cursor; c.sel = addDays(base, 7 * +el.dataset.n); c.cursor = c.sel.slice(0, 8) + '01'; }
    else { c.cursor = addDays(c.cursor, +el.dataset.n > 0 ? 32 : -1).slice(0, 8) + '01'; c.sel = ''; }
  }
  else if (a === 'showall') S.more[el.dataset.k] = true;
  else if (a === 'stupick') { Object.assign(S[el.dataset.k], { area: '', kind: '', theme: '', price: 'student' }); if (route() === (el.dataset.k === 'exh' ? 'exhibitions' : 'museums')) render(true); return; } // the link itself opens the list; draw again if it already has
  else if (a === 'tlkclear') { Object.assign(S.tlk, { kind: '', subject: '', format: '', free: false, open: false }); render(true); return; }
  else if (a === 'musclear') { Object.assign(S[el.dataset.k], { area: '', kind: '', theme: '', price: '' }); render(true); return; }
  else if (a === 'easyall') { S.stu.easyAll = !S.stu.easyAll; render(true); return; }
  else if (a === 'more') { S[el.dataset.k].limit += 120; refreshResults(); return; }
  else if (a === 'formplays') { S.plays.form = el.dataset.k; S.plays.limit = 60; go('plays'); return; }
  else if (a === 'follow') { S.follow = { type: el.dataset.type, id: el.dataset.id }; c.cursor = ''; c.sel = ''; c.view = 'list'; go('calendar'); return; }
  else if (a === 'today') {
    // Jump to this month, select today, then scroll to today's listings (or the next day that has any).
    c.cursor = TODAY.slice(0, 8) + '01'; c.sel = TODAY; render(true);
    const day = [...document.querySelectorAll('.agenda-day')].find(x => x.id.slice(2) >= TODAY);
    if (day) scrollTo(0, scrollY + day.getBoundingClientRect().top - document.querySelector('.top').offsetHeight - 8);
    return;
  }
  else if (a === 'formclear') { formSet(el.dataset.scope).clear(); if (el.dataset.scope === 'stu') S.stu.limit = 40; }
  else if (a === 'formdone') S.fpOpen = '';
  else if (a === 'unfollow') { S.follow = null; c.cursor = ''; }
  else if (a === 'formcal') { S.forms = new Set([el.dataset.k]); go('calendar'); return; }
  render(true);
});
document.addEventListener('change', e => {
  const el = e.target, k = el.dataset.change; if (!k) return;
  const val = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'preview') { S.preview = val; try { localStorage.setItem('tsg-preview', val ? '1' : '0'); } catch (x) {} }
  else if (k === 'look') { S.look = val; try { localStorage.setItem('tsg-look2', val); } catch (x) {} }
  else if (k === 'calSales') S.cal.sales = val;
  else if (k === 'formpick') {
    const set = formSet(el.dataset.scope); val ? set.add(el.dataset.k) : set.delete(el.dataset.k);
    if (el.dataset.scope === 'stu') S.stu.limit = 40;
    S.fpOpen = el.dataset.scope; render(true);
    const box = document.querySelector(`#fp-${el.dataset.scope} input[data-k="${el.dataset.k}"]`); if (box) box.focus({ preventScroll: true });
    return;
  }
  else if (k === 'peopleForm') { S.people = Object.assign(S.people, { form: val, role: '', school: '', limit: 60 }); render(true); return; }
  else setPath(k, val);
  if (k.includes('.')) refreshResults(); else render(true);
});
document.addEventListener('input', e => { const k = e.target.dataset.input; if (k) { setPath(k, e.target.value); refreshResults(); } });
// Results appear while typing: a short pause after the last key, then the search page is drawn. Focus stays in the box.
let TYPING = 0;
$('q').addEventListener('input', () => {
  clearTimeout(TYPING);
  TYPING = setTimeout(() => {
    const q = $('q').value; if (q === S.q) return;
    S.q = q;
    if (route() === 'search') render(); else if (q.trim().length >= 2) go('search');
  }, 200);
});
$('search-form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(TYPING); S.q = $('q').value; if (route() === 'search') render(); else go('search'); });
addEventListener('hashchange', () => moved());

// Put a data file into D. Called once for a single data.json, twice when build/split.py has split it in two.
const LATER = ['plays', 'performers', 'glossary', 'learn', 'links', 'authors', 'works', 'stages'];
function adopt(d) {
  if (D) Object.assign(D, d); else { D = d; LATER.forEach(k => { if (!D[k]) D[k] = []; }); }
  const index = (arr, key) => Object.fromEntries(arr.map(x => [x[key], x]));
  D.listingBy = index(D.listings, 'id'); D.playBy = index(D.plays, 'id'); D.personBy = index(D.performers, 'id'); D.venueBy = index(D.venues, 'slug');
  TITLES = null; REFS = null; // lookups made from plays, authors and works are rebuilt when next needed
  enPrepare(d);
}
// Chosen filters go into the address (?art=noh,kyogen&area=...&price=...&show=english), so a filtered view can be
// bookmarked or sent to someone, and into the browser's memory for this visit, so they survive a reload.
let LAST_Q = null;
function filterQuery() {
  const q = [];
  if (S.forms.size) q.push('art=' + [...S.forms].join(','));
  if (S.area) q.push('area=' + S.area);
  if (S.band) q.push('price=' + S.band);
  if (S.lens.size) q.push('show=' + [...S.lens].join(','));
  return q.join('&');
}
function saveFilters() {
  const q = filterQuery();
  if (PAGES) { try { sessionStorage.setItem('tsg-filters', q); if (addr(route()) !== location.href) history.replaceState(history.state, '', addr(route())); } catch (e) {} return; }
  if (q === LAST_Q) return; LAST_Q = q;
  try { sessionStorage.setItem('tsg-filters', q); } catch (e) {}
  try {
    const rest = location.search.replace(/^\?/, '').split('&').filter(x => x && !FILTER_KEYS.includes(x.split('=')[0]));
    const all = rest.concat(q && !SHARED.includes(route().split('-')[0]) ? [q] : []).join('&');
    history.replaceState(history.state, '', location.pathname + (all ? '?' + all : '') + location.hash);
  } catch (e) {} // some embedded pages may not change their address; the visit memory above still works
}
function loadFilters() {
  let q = new URLSearchParams(location.search);
  if (!FILTER_KEYS.some(k => q.has(k))) { try { q = new URLSearchParams(sessionStorage.getItem('tsg-filters') || ''); } catch (e) {} }
  const list = k => (q.get(k) || '').split(',').filter(Boolean);
  S.forms = new Set(list('art').filter(k => FORMS[k]));
  S.lens = new Set(list('show').filter(k => LENSES[k]));
  if (AREAS[q.get('area')]) S.area = q.get('area');
  if (BANDS[q.get('price')]) S.band = q.get('price');
}
loadFilters();
// An older # link, once its filters are read, is tidied to the real address.
if (PAGES && addr(route()) !== location.href) { try { history.replaceState(history.state, '', addr(route())); } catch (e) { PAGES = false; } }
const getJson = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
// Browsers keep the site's files for a few minutes, so just after a publish a visitor can hold code from one
// publish and data from another. version.json is tiny and always fetched afresh; it names the current stamps.
// Old data: fetch it again. Old code: load the whole page afresh once (the "fresh" mark in the address stops a
// second try). If version.json cannot be read (offline, or the private preview), carry on with what we have.
const getVersion = () => (MY_V ? fetch('version.json', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null));
const loadFirst = () => Promise.all([getJson('data.json'), getVersion()]).then(([d, ver]) => {
  if (!ver) return d;
  d.moreV = ver.more;
  if (ver.app && ver.app !== MY_V) {
    const q = new URLSearchParams(location.search);
    if (q.get('fresh') !== ver.app) {
      q.set('fresh', ver.app);
      location.replace(location.pathname + '?' + q + location.hash);
      return new Promise(() => {}); // the page is being replaced; draw nothing
    }
  }
  if (ver.data && d.dataV !== ver.data) return fetch('data.json', { cache: 'reload' }).then(r => r.json()).then(f => { f.moreV = ver.more; return f; }, () => d);
  return d;
});
loadFirst().then(d => {
  const more = d.more && d.moreV ? d.more + '?v=' + d.moreV : d.more; delete d.more;
  adopt(d); D.partial = !!more;
  render();
  if (!more) return;
  // The first page is on screen; now fetch the rest and redraw only if the page in view changes because of it.
  const redraw = () => { const [view, arg] = parse(); if (pageHtml(view, arg) !== LAST_HTML) render(true); };
  return getJson(more).then(m => { adopt(m); D.partial = false; redraw(); }, e => { console.error(e); D.partial = 'failed'; redraw(); });
}).catch(e => { console.error(e); $('app').innerHTML = '<p class="empty">The data file could not be loaded. Reload the page to try again.</p>'; });
