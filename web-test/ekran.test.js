// Ekranları gerçek tarayıcıda dener: node web-test/ekran.test.js [ekran görüntüsü klasörü]
// Android tarafı (Yerel) burada basit bir taklitle değiştirilir; gerçeği UygulamaTest.kt'de denenir.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const KOK = path.join(__dirname, '../app/src/main/assets'), CIK = process.argv[2];
const TUR = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
const taklit = bas => {
  const oku = () => JSON.parse(localStorage.d || 'null') || { gunler: {}, mektuplar: [], hatirlat: false, saat: '21:30', izin: true, yedek: { oto: false, son: '', hata: false }, pin: '', arayuz: {}, ...bas };
  let d = oku(), acik = !d.pin; window.cagri = []; const yaz = () => localStorage.d = JSON.stringify(d), bug = () => { const t = new Date(); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
  yaz();
  const M = {
    baslangic: () => JSON.stringify({ kilitli: !acik, pin: !!d.pin, parmak: false, parmakVar: true, koyu: matchMedia('(prefers-color-scheme:dark)').matches, deneme: true, surum: '0.1.0', arayuz: d.arayuz }),
    veri: () => acik ? JSON.stringify({ ...d, mektuplar: d.mektuplar.map(m => m.o <= bug() ? m : { ...m, t: undefined }) }) : '',
    gunYaz(k, v) { const e = JSON.parse(v); if (e.m < 0 && !e.a.trim() && !e.t.trim() && !e.ps.length) delete d.gunler[k]; else d.gunler[k] = e; yaz() },
    gunSil(k) { delete d.gunler[k]; yaz() }, arayuzYaz(v) { d.arayuz = JSON.parse(v); yaz() },
    mektupEkle(o, t) { if (o <= bug()) return '{"tamam":false}'; d.mektuplar.push({ id: 'm' + d.mektuplar.length, w: bug(), o, t, r: false }); yaz(); return JSON.stringify({ tamam: true, l: JSON.parse(M.veri()).mektuplar }) },
    mektupOkundu(i) { d.mektuplar.find(m => m.id === i).r = true; yaz() }, mektupSil(i) { d.mektuplar = d.mektuplar.filter(m => m.id !== i); yaz() },
    pinDene(p) { const t = p === d.pin; if (t) acik = true; return JSON.stringify({ tamam: t, bekle: 0 }) }, kodDene(k) { const t = k === 'ABCD EFGH JKLM'; if (t) { acik = true; d.pin = ''; yaz() } return JSON.stringify({ tamam: t, bekle: 0 }) },
    pinKur(p) { d.pin = p; yaz(); return 'ABCD EFGH JKLM' }, pinKaldir() { d.pin = ''; yaz() }, yeniKod: () => 'NPQR STUV WXYZ', hatirlat(a, s) { d.hatirlat = a; d.saat = s; yaz() },
  };
  window.Yerel = new Proxy({}, { get: (_, n) => (...a) => { window.cagri.push([n, ...a]); return M[n]?.(...a) } });
};
const F = '00000000-0000-0000-0000-00000000000', gun = (t, o) => ({ m: 3, a: '', t, q: '', s: false, ps: [], ...o });
const DOLU = { gunler: { '2026-06-14': gun('İŞ YOĞUN ama güzeldi', { m: 1 }), '2027-06-14': gun('Dün sahilde yürüdük.', { ps: [F + 1, F + 2] }), '2027-06-10': gun('<img src=x onerror=window.xss=1>', { a: '<b>cevap</b>', s: true }), '2027-01-20': gun('Kar yağdı.', { m: 4 }) }, mektuplar: [{ id: 'z', w: '2026-06-15', o: '2027-06-15', t: 'Merhaba ben', r: false }] };

(async () => {
  const b = await chromium.launch(), hatalar = [];
  const ac = async (bas = {}, o = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', ...o }), p = await c.newPage();
    p.setDefaultTimeout(5000); p.on('pageerror', e => hatalar.push(e.message)); p.on('console', m => m.type() === 'error' && hatalar.push(m.text()));
    await c.route('**/*', r => {
      const y = new URL(r.request().url()).pathname.slice(1);
      if (y.startsWith('p/')) return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#7fb0c9"/><circle cx="800" cy="250" r="120" fill="#fbe3a0"/></svg>' });
      const f = path.join(KOK, y); return fs.existsSync(f) && y ? r.fulfill({ contentType: TUR[y.split('.').pop()], body: fs.readFileSync(f) }) : (y === 'favicon.ico' ? r.fulfill({ status: 204 }) : r.fulfill({ status: 404 }));
    });
    await p.clock.install({ time: new Date('2027-06-15T18:00:00+03:00') });
    await p.addInitScript(taklit, bas); await p.goto('https://bugunluk.local/index.html');
    p.a = async (a, v) => { await p.locator(`[data-a="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`).last().click(); await tasma(p) };
    p.kay = () => p.evaluate(() => JSON.parse(localStorage.d)); p.say = s => p.locator(s).count(); p.geri = () => p.evaluate(() => window.geri());
    p.pin = async s => { for (const x of s) await p.a('pn', x); await p.clock.runFor(100) };
    return p;
  };
  const tasma = async p => { const t = await p.evaluate(() => [...document.querySelectorAll('.scroll,#app,#sh,#lock,nav')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => (e.id || e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth + ' ' + [...e.querySelectorAll('*')].filter(x => x.getBoundingClientRect().right > innerWidth + 1).map(x => x.outerHTML.slice(0, 80)).slice(0, 3))); assert.equal(t.join(), '', 'yatay taşma') };
  const cek = async (p, ad) => { if (CIK) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(CIK, ad + '.png') }) } };
  const t = async (ad, fn) => { await fn(); console.log('tamam:', ad) };

  await Promise.all([
    t('ilk açılış, yazma, otomatik kayıt ve yeniden açma', async () => {
      const p = await ac(); await cek(p, '1-bos');
      await p.locator('.ask').click(); await p.a('cq'); const soru = await p.textContent('#qt');
      await p.fill('[data-f=a]', 'Cevabım'); assert.equal((await p.kay()).gunler['2027-06-15'].a, 'Cevabım'); assert.equal((await p.kay()).gunler['2027-06-15'].q, soru);
      assert(!await p.locator('.cq').isVisible()); await p.fill('[data-f=t]', '\nİlk satır boş\n' + 'uzun satır\n'.repeat(40)); await p.a('mood', 4); await p.a('star'); await cek(p, '2-yazi');
      assert((await p.locator('[data-f=t]').boundingBox()).height > 600, 'alan yazıyla büyür');
      await p.a('close'); assert(await p.locator('#sh').isVisible(), 'hatırlatma bir kez sorulur'); await p.a('no'); assert.equal(await p.say('.ask'), 0);
      await p.reload(); await p.locator('.it').click(); assert.equal(await p.inputValue('[data-f=a]'), 'Cevabım'); assert((await p.inputValue('[data-f=t]')).startsWith('\nİlk'));
      await p.a('gunSil'); await p.a('evet'); assert.deepEqual((await p.kay()).gunler, {}); await p.context().close();
    }),
    t('akış', async () => {
      const p = await ac({ ...DOLU, gunler: { ...DOLU.gunler, '2026-06-15': gun('Bir yıl önce') } }); await cek(p, '3-akis');
      assert.match(await p.textContent('.mem'), /Geçen yıl bugün.*Bir yıl önce/); assert.match(await p.textContent('.top'), /5 gün yazdın.*bu ay 2/); await p.context().close();
    }),
    t('takvim ve arama', async () => {
      const p = await ac({ ...DOLU, gunler: { ...DOLU.gunler, '2026-06-15': gun('Bir yıl önce') } });
      await p.a('tab', 'cal'); await cek(p, '4-takvim'); assert.equal(await p.locator('.cal button:disabled').count(), 15); await p.a('cm', 1); await p.a('cm', -1); assert.match(await p.textContent('.calh'), /Mayıs/);
      await p.a('tab', 'find'); await p.fill('#q', 'iş yoğun'); assert.equal(await p.say('#r .res'), 1); await p.fill('#q', 'ocak'); assert.equal(await p.say('#r .res'), 1); await p.fill('#q', ''); await cek(p, '5-ara');
      await p.a('stars'); assert.equal(await p.say('#ov .res'), 1); assert(await p.geri()); await p.a('rnd'); await cek(p, '6-ani'); await p.a('rnd'); await p.locator('#ov [data-a=day]').click(); assert(await p.geri()); assert(await p.geri()); assert(!await p.geri(), 'akışta geri çıkar');
      assert.equal(await p.evaluate(() => window.xss), undefined); await p.context().close();
    }),
    t('mektuplar', async () => {
      const p = await ac(DOLU); await p.a('lo'); assert.match(await p.textContent('.pap'), /Merhaba ben/); await p.a('lw'); await p.a('ls'); assert(await p.locator('#lt').isVisible(), 'boş mektup kilitlenmez');
      await p.fill('#lt', 'gizli mektup'); await p.a('ld', 1); assert.equal(await p.inputValue('#ldi'), '2027-07-15'); await cek(p, '7-mektup');
      await p.fill('#ldi', '2027-06-15'); assert.equal(await p.inputValue('#ldi'), '2027-07-15'); await p.fill('#ldi', '2027-06-16'); await p.a('ls'); await cek(p, '8-mektuplar');
      assert(!(await p.content()).includes('gizli mektup')); await p.locator('.seal').last().click(); assert.match(await p.textContent('#toast'), /1 gün sonra/);
      await p.geri(); assert.equal(await p.say('.lt'), 0);
      await p.clock.setFixedTime(new Date('2027-06-16T09:00:00+03:00')); await p.evaluate(() => yerelden('don', { koyu: false, izin: true })); await p.locator('.lt').click(); assert.match(await p.textContent('.pap'), /gizli mektup/); await p.geri();
      await p.locator('[data-a=ldel]').first().click(); await p.a('evet'); assert.equal((await p.kay()).mektuplar.length, 1); await p.context().close();
    }),
    t('kilit ve kurtarma', async () => {
      const p = await ac(DOLU); await p.a('tab', 'set'); await p.a('pin'); await p.pin('1234'); await p.pin('1235'); assert.match(await p.textContent('#lock'), /aynı değildi/); await p.pin('1234'); await p.pin('1234'); await cek(p, '9-kod'); await p.a('ox');
      await p.reload(); await cek(p, '10-kilit'); assert(!(await p.textContent('body')).includes('sahilde')); await p.pin('0000'); assert.match(await p.textContent('#lock'), /yanlış/); await p.pin('1234'); assert.equal(await p.say('#lock'), 0);
      await p.locator('.it').first().click(); await p.fill('[data-f=t]', 'yarım'); await p.evaluate(() => yerelden('kilitlen', {})); assert(!await p.geri()); await p.evaluate(() => yerelden('foto', { k: '2027-06-14', l: ['x'] })); assert.equal((await p.kay()).gunler['2027-06-14'].t, 'yarım');
      await p.pin('1234'); assert.equal(await p.inputValue('[data-f=t]'), 'yarım'); await p.a('close'); await p.reload(); await p.a('unuttum'); await p.fill('#kg', 'yanlis'); await p.a('kodDene'); assert.match(await p.textContent('#km'), /yanlış/); await p.fill('#kg', 'ABCD EFGH JKLM'); await p.a('kodDene'); assert.equal(await p.say('#lock'), 0); await p.context().close();
    }),
    t('fotoğraf, Plus ve PDF', async () => {
      const p = await ac({ gunler: { ...DOLU.gunler } }); await p.locator('.it').first().click(); await p.a('foto'); assert.deepEqual(await p.evaluate(() => cagri.at(-1)), ['fotoSec', '2027-06-14', 1]);
      await p.evaluate(f => yerelden('foto', { k: '2027-06-14', l: [f] }), F + 3); assert.equal(await p.say('.pg img'), 3); await cek(p, '11-foto'); await p.a('foto'); assert(await p.locator('#sh').isVisible()); await p.geri();
      await p.locator('.pg img').first().click(); await cek(p, '12-foto-buyuk'); await p.a('fsil'); await p.a('evet'); assert.equal((await p.kay()).gunler['2027-06-14'].ps.length, 2); await p.a('close'); if (await p.say('#sh')) await p.a('no');
      await p.a('tab', 'set'); await cek(p, '13-ayarlar'); await p.a('pal', 5); await p.a('no'); assert.equal((await p.kay()).arayuz.pi ?? 0, 0); await p.a('wf', 2); await p.a('plus'); await cek(p, '14-plus'); await p.a('buy'); await p.a('wf', 2); await p.a('pal', 4); await p.a('ws', 2); await p.a('tab', 'cal'); await p.a('year'); await cek(p, '15-yil'); await p.geri(); await p.a('tab', 'set');
      await p.a('pdf'); await p.a('pdfYap', '2027'); const [, ad, html] = await p.evaluate(() => cagri.findLast(x => x[0] === 'pdf')); assert.equal(ad, 'Bugünlük 2027'); assert(html.includes('&lt;img src=x') && !html.includes('<img src=x'));
      const q = await p.context().newPage(); await q.goto('https://bugunluk.local/index.html'); await q.setContent(html); await q.waitForTimeout(400); if (CIK) await q.pdf({ path: path.join(CIK, 'gunluk.pdf'), format: 'A5', preferCSSPageSize: false });
      await p.geri(); await p.a('tab', 'akis'); await cek(p, '16-murdum'); await p.reload(); assert.equal((await p.kay()).arayuz.pi, 4); await p.a('tab', 'set'); await p.a('tst'); assert.equal((await p.kay()).arayuz.pi, 0); await p.context().close();
    }),
    t('ayarlar, yedek, gece yarısı, koyu ve küçük ekran', async () => {
      const p = await ac(DOLU, { viewport: { width: 320, height: 568 }, colorScheme: 'dark' }); await cek(p, '17-koyu-kucuk'); await p.a('tab', 'set'); await p.a('ws', 2); await p.a('hat'); assert((await p.kay()).hatirlat); await p.fill('#saat', '20:15'); assert.equal((await p.kay()).saat, '20:15');
      await p.a('oto'); await p.a('otoAc'); assert.deepEqual(await p.evaluate(() => cagri.at(-1)), ['otoYedek', true]); await p.evaluate(() => yerelden('yedek', { oto: true, son: '2027-06-15', hata: false })); assert.match(await p.textContent('#main'), /Son yedek: bugün/);
      await p.a('yedekYukle'); await cek(p, '18-geri-yukle'); await p.a('yukKlasor'); await p.evaluate(() => yerelden('yuklendi', { yeni: 2, guncel: 0, mektup: 1 })); assert.match(await p.textContent('#toast'), /2 gün ve 1 mektup/);
      await p.a('pin'); await cek(p, '19-pin-kucuk'); await p.geri(); await p.a('tab', 'cal'); await p.a('tab', 'akis'); await p.clock.setFixedTime(new Date('2027-07-01T00:01:00+03:00')); await p.evaluate(() => yerelden('don', { koyu: true, izin: true })); assert.match(await p.textContent('.top'), /1 Temmuz 2027/); await p.context().close();
    }),
    t('binlerce gün', async () => {
      const g = {}; for (let i = 0; i < 3650; i++) g[new Date(Date.UTC(2027, 5, 14) - i * 864e5).toISOString().slice(0, 10)] = gun('Bugün uzun bir gündü. '.repeat(40), { m: i % 5 });
      const p = await ac({ gunler: g }), z = Date.now(); await p.a('tab', 'cal'); await p.a('tab', 'find'); await p.fill('#q', 'uzun'); await p.a('tab', 'akis'); assert(Date.now() - z < 4000, 'yavaş ' + (Date.now() - z)); assert((await p.say('.it')) <= 30); await p.context().close();
    }),
  ]);
  await b.close(); assert.deepEqual(hatalar, [], 'sayfa hatası');
  console.log('Bütün ekran denemeleri geçti');
})().catch(e => { console.error(e); process.exit(1) });
