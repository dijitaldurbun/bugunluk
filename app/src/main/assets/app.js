'use strict';
// Bugünlük'ün ekranları. Kayıt, kilit, fotoğraf, yedek ve bildirim için "Yerel" (Kopru, MainActivity.kt) çağrılır.
const $ = s => document.querySelector(s), app = $('#app'), main = $('#main');
const B = JSON.parse(Yerel.baslangic());

// --- tarih ---
let T, today;
const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const gunKur = () => { T = new Date(); T.setHours(12, 0, 0, 0); today = key(T) };
gunKur();
const day = o => { const d = new Date(T); d.setDate(d.getDate() + o); return d };
const ayEkle = n => { const d = new Date(T.getFullYear(), T.getMonth() + n, 1, 12), son = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(T.getDate(), son)); return key(d) };
const dt = k => new Date(k + 'T12:00:00'), f = (k, o) => dt(k).toLocaleDateString('tr-TR', o);
const fark = k => Math.round((dt(k) - T) / 864e5);
const DM = { day: 'numeric', month: 'long' }, WD = { weekday: 'long' }, FULL = { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// --- veri ---
let E = {}, L = [], D = { hatirlat: false, saat: '21:30', izin: false, yedek: { oto: false, son: '', hata: false } };
const BOS = { m: -1, a: '', t: '', q: '', s: false, ps: [] };
const get = k => E[k] || (E[k] = { ...BOS, ps: [] });
const has = k => { const e = E[k]; return !!e && (e.m >= 0 || !!e.a.trim() || !!e.t.trim() || e.ps.length > 0) };
const keys = () => Object.keys(E).filter(has).sort().reverse();
let degisti = false;
const kaydet = k => { degisti = true; Yerel.gunYaz(k, JSON.stringify(E[k] || BOS)) };
function yukle() {
  const s = Yerel.veri(); if (!s) return false;
  const v = JSON.parse(s); E = {};
  for (const k in v.gunler) E[k] = { ...BOS, ps: [], ...v.gunler[k] };
  L = v.mektuplar; D = { hatirlat: v.hatirlat, saat: v.saat, izin: v.izin, yedek: v.yedek };
  return true;
}
const sira = k => { const d = dt(k); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) };
const qOf = k => E[k]?.q || SORULAR[sira(k) % SORULAR.length];

// --- görünüm ayarları ---
const PL = [
  ['Hardal', '#fdf7e3 #ffffff #2e2713 #6c6246 #ebdfb9 #f8ebc0 #f3bd2f #2b220a', '#1b180e #282416 #f6efda #bdb394 #443d27 #363019 #f3c54b #2b220a'],
  ['Gece', '#eff3fa #ffffff #17233b #55627c #d3dcea #dfe7f4 #27457e #ffffff', '#101827 #1a2438 #e6ecf8 #a3b0c8 #2f3c55 #233049 #9dbcf5 #10203f'],
  ['Adaçayı', '#eff5f0 #ffffff #1b2d23 #55695d #d1dfd5 #dfebe2 #356349 #ffffff', '#111a15 #1b2720 #e4efe7 #a2b5a8 #304137 #24332a #98d1ae #10291b'],
  ['Kiremit', '#fbf2ee #ffffff #38201a #7a5a50 #ecd6cd #f6e2da #a8452b #ffffff', '#1e1411 #2b1e1a #f7e8e2 #c5aaa1 #483630 #382722 #f5a085 #3c140a'],
  ['Mürdüm', '#f8f1f7 #ffffff #321c2e #725a6d #e6d5e2 #f0e0ec #7a3564 #ffffff', '#1b121a #281b26 #f4e6f0 #bfa8b9 #443240 #352531 #eba3d3 #3b1030'],
  ['Deniz', '#ebf6f6 #ffffff #0f2c30 #4c686b #c9dfe0 #d7ebec #0e6670 #ffffff', '#0c1a1c #15272a #def0f1 #9bb7ba #294144 #1d3437 #7ad3dd #06292d'],
].map(([n, l, d]) => ({ n, l: l.split(' '), d: d.split(' ') }));
const VK = ['bg', 'card', 'ink', 'mut', 'line', 'soft', 'acc', 'on'], UCRETSIZ_TEMA = 3;
const WF = [['inherit', 'Düz', 1], ['Defter', 'Defter', 1], ['Elyazi', 'El yazısı', 1.3]], WS = [15, 16, 20];
const ui = { gm: 'oto', pi: 0, wf: 0, ws: 1, plus: false, hsor: false, ynot: '', ...B.arayuz };
const PLUS = () => B.deneme && ui.plus;
const uiKaydet = () => Yerel.arayuzYaz(JSON.stringify(ui));
let sis = B.koyu;
function boya() {
  const koyu = ui.gm === 'koyu' || ui.gm === 'oto' && sis, p = koyu ? PL[ui.pi].d : PL[ui.pi].l, s = document.body.style;
  VK.forEach((v, i) => s.setProperty('--' + v, p[i]));
  s.setProperty('--wf', WF[ui.wf][0]); s.setProperty('--wk', WF[ui.wf][2]); s.setProperty('--ws', WS[ui.ws] + 'px');
  document.body.classList.toggle('k', koyu);
  Yerel.renk(p[0], p[1], koyu);
}

// --- çizimler ---
const MN = ['Kötü', 'Durgun', 'Orta', 'İyi', 'Harika'];
const face = (m, s = 26) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M8.6 9.6v.6M15.4 9.6v.6M8 ${15.5 - (m - 2) * .7}Q12 ${15.5 + (m - 2) * 1.9} 16 ${15.5 - (m - 2) * .7}"/></svg>`;
const P = { star: 'M12 4l2.500 5.200 5.700.7-4.200 3.900 1.100 5.700L12 16.700 6.900 19.500 8 13.800 3.800 9.900l5.700-.7z', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', dice: 'M4 8h3c5 0 5 8 10 8h3M17 13l3 3-3 3M4 16h3c2 0 3-1 4-2.500M14 9.500c1-1 2-1.500 3-1.500h3M17 5l3 3-3 3', turn: 'M5 12a7 7 0 0 1 12-5l2 2M19 4v5h-5M19 12a7 7 0 0 1-12 5l-2-2M5 20v-5h5', key: 'M7 11h10v9H7zM9 11V8a3 3 0 0 1 6 0v3', book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM9 4v16', list: 'M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', find: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.800v4.400M9 14.800v4.400', plus: 'M12 5v14M5 12h14', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', cam: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6', x: 'M6 6l12 12M18 6L6 18', del: 'M9 6h11v12H9l-5-6zM12 10l4 4M16 10l-4 4', ask: 'M4 5h16v11H11l-4 4v-4H4zM9 10h6', save: 'M12 4v10M8 10l4 4 4-4M5 19h14' };
const ic = (n, s = 24) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const LOGO = `<svg viewBox="18 18 72 72" aria-hidden="true"><rect width="108" height="108" fill="#f3bd2f"/><path d="M50 36h6a9 9 0 0 1 0 18h-6M50 54h9a10 10 0 0 1 0 20h-9" fill="none" stroke="#2b220a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><path d="M34 30h12v50l-6-5.500-6 5.500z" fill="#fffaf0"/></svg>`;
const src = id => `/p/${id}.jpg`;
const rozet = () => PLUS() ? '' : ' <span class="plus">Plus</span>';

// --- ortak parçalar ---
let tt; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600) };
const ekle = h => app.insertAdjacentHTML('beforeend', h);
let hayir = null;
function sheet(t, s, dugmeler, iptal = null) {
  sheetKapat(); hayir = iptal;
  ekle(`<div class="scrim" data-a="no"></div><section id="sh" role="dialog" aria-label="${esc(t)}" class="${dugmeler.length > 2 ? 'full' : ''}"><h2>${t}</h2><p class="mut">${s}</p><div>${dugmeler.map(([a, y, ana, v]) => `<button class="btn ${ana ? '' : 'gh'}" data-a="${a}" data-v="${v ?? ''}">${y}</button>`).join('')}</div></section>`);
}
const sheetKapat = () => { $('#sh')?.remove(); $('.scrim')?.remove() };
const vazgec = () => { sheetKapat(); const g = hayir; hayir = null; g?.() };
const plusSor = (t, s, iptal) => sheet(t, s, [['no', 'Şimdi değil'], ['plus', "Plus'a bak", 1]], iptal);
let evet = null;
const onay = (t, s, y, fn) => { sheet(t, s, [['no', 'Vazgeç'], ['evet', y, 1]]); evet = fn };
function over(ad, t, b, ft = '') {
  $('#ov')?.remove();
  ekle(`<div id="ov" data-ad="${ad}" role="dialog" aria-label="${esc(t)}"><header><button class="ib" data-a="ox" aria-label="Geri">${ic('back')}</button><h2>${t}</h2></header><div class="scroll">${b}</div>${ft ? `<div class="ft">${ft}</div>` : ''}</div>`);
}
const row = k => `<button class="res" data-a="day" data-k="${k}"><b>${f(k, DM)}</b> <span class="mut sm">${f(k, { weekday: 'long', year: 'numeric' })}</span><p>${esc(E[k].t || E[k].a || (E[k].ps.length ? 'Fotoğraf' : MN[E[k].m]))}</p></button>`;

// --- akış ---
let v = 'akis', ed = null, adet = 30, qv = '', cm = [T.getFullYear(), T.getMonth()];
const item = k => {
  const e = E[k], eski = k.slice(0, 4) !== today.slice(0, 4);
  return `<button class="it" data-a="day" data-k="${k}"><span class="dd"><b>${dt(k).getDate()}</b><span>${f(k, { month: 'short' })}${eski ? '<br>' + k.slice(0, 4) : ''}</span></span><span><span class="hd">${e.m >= 0 ? face(e.m, 18) + MN[e.m] + ', ' : ''}${f(k, WD)}${e.s ? `<span class="sm1" role="img" aria-label="Yıldızlı">${ic('star', 18)}</span>` : ''}</span><span style="white-space:pre-line">${esc(kisalt(e.t || e.a))}</span>${e.ps.length ? `<img class="ph" loading="lazy" src="${src(e.ps[0])}" alt="Günün fotoğrafı">` : ''}${e.ps.length > 1 ? `<span class="mut sm">${e.ps.length} fotoğraf</span>` : ''}</span></button>`;
};
const kisalt = s => s.length > 400 ? s.slice(0, 400).trimEnd() + '…' : s;
function gecenYillar() {
  const l = [];
  for (let n = 1; n <= 20; n++) { const k = (T.getFullYear() - n) + today.slice(4); if (has(k)) l.push([n, k]) }
  return l.slice(0, 3).map(([n, k]) => `<button class="mem" data-a="day" data-k="${k}"><b>${n === 1 ? 'Geçen yıl bugün' : n + ' yıl önce bugün'}</b><br><span class="wr">${esc(kisalt(E[k].t || E[k].a || 'Fotoğrafına bak'))}</span></button>`).join('');
}
function yedekNotu(n) {
  const y = D.yedek;
  if (y.hata) return ['Otomatik yedek çalışmadı', 'Klasörü yeniden seç', 'oto'];
  const once = s => s ? -fark(s) : 999;
  if (!y.oto && n >= 7 && once(y.son) > 30 && once(ui.ynot) > 14) return ['Yazılarını güvene al', 'Yedek almadan telefon kaybolursa yazılar da kaybolur', 'yedekSor'];
}
function akis() {
  const ks = keys(), n = ks.length, ay = ks.filter(k => k.startsWith(today.slice(0, 7))).length, yn = yedekNotu(n);
  const mi = L.findIndex(x => x.o <= today && !x.r), yillar = gecenYillar();
  return `<div class="top"><span class="lg s">${LOGO}</span><h1>Bugünlük</h1><p class="mut">${f(today, FULL)}</p>${n ? `<p class="sm"><b>${n} gün yazdın</b>, bu ay ${ay}</p>` : ''}</div><div class="pad0">
${has(today) ? '' : `<button class="ask" data-a="day" data-k="${today}"><span>Günün sorusu</span><b>${esc(qOf(today))}</b><span>Yazmak için dokun</span></button>`}
${mi >= 0 ? `<button class="lt" data-a="lo" data-v="${esc(L[mi].id)}">${ic('mail', 30)}<span><b>Geçmişten mektubun var</b><br><span class="mut sm">${f(L[mi].w, FULL)} günü yazmıştın</span></span></button>` : ''}
${yn ? `<button class="nt" data-a="${yn[2]}">${ic('save')}<span><b>${yn[0]}</b><br>${yn[1]}</span></button>` : ''}
<div class="q2"><button data-a="letters">${ic('mail', 22)}Gelecekteki bana</button><button data-a="rnd">${ic('dice', 22)}Rastgele bir anı</button></div>
${ks.slice(0, 2).map(item).join('')}${yillar}${ks.slice(2, adet).map(item).join('')}
${n ? '' : '<p class="empty">Yazdığın günler burada alt alta sıralanacak. İlk sayfan için yukarıdaki soruya dokun.</p>'}
${n > adet ? '<button class="more" data-a="more">Daha eski günler</button>' : ''}</div>`;
}

// --- takvim ---
function cal() {
  const [y, m] = cm, a = new Date(y, m, 1, 12), off = (a.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  let h = `<div class="calh"><button class="ib" data-a="cm" data-v="-1" aria-label="Önceki ay">${ic('back')}</button><h2>${a.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}</h2><button class="ib" data-a="cm" data-v="1" aria-label="Sonraki ay">${ic('next')}</button></div><div class="cal">` + ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map(x => `<span>${x}</span>`).join('') + '<b></b>'.repeat(off);
  for (let i = 1; i <= n; i++) {
    const k = key(new Date(y, m, i, 12)), w = has(k);
    h += `<button data-a="day" data-k="${k}" ${k > today ? 'disabled' : ''} class="${k === today ? 'tod' : ''}" aria-label="${f(k, DM)}${w ? ', yazıldı' : ''}">${i}<i>${w ? (E[k].m >= 0 ? face(E[k].m, 18) : ic('book', 16)) : ''}</i></button>`;
  }
  const on = key(a).slice(0, 7), c = MN.map((_, j) => keys().filter(k => k.startsWith(on) && E[k].m === j).length), mx = Math.max(1, ...c);
  return h + `</div><h2>Ayın özeti</h2>` + (c.some(x => x) ? `<div class="mb">${[4, 3, 2, 1, 0].map(j => `<div>${face(j, 22)}<span>${MN[j]}</span><span><u style="width:${c[j] / mx * 100}%"></u></span><b>${c[j]}</b></div>`).join('')}</div>` : '<p class="mut">Bu ay ruh hâli seçilmiş bir gün yok.</p>')
    + `<button class="set" data-a="year"><span>Yılın özeti${rozet()}</span>${ic('next')}</button>`;
}

// --- ara ---
const ara = () => `<input class="find" id="q" type="search" placeholder="Yazılarında ara" aria-label="Yazılarında ara" value="${esc(qv)}"><div class="q2" style="margin:12px 0 4px"><button data-a="stars">${ic('star', 22)}Yıldızlı günler</button><button data-a="rnd">${ic('dice', 22)}Rastgele bir anı</button></div><div id="r">${sonuc()}</div>`;
function sonuc() {
  const q = qv.toLocaleLowerCase('tr').trim(), l = keys();
  if (!l.length) return '<p class="empty">Henüz yazdığın bir gün yok.</p>';
  if (!q) return l.slice(0, 10).map(row).join('');
  const r = l.filter(k => (E[k].t + ' ' + E[k].a + ' ' + f(k, FULL)).toLocaleLowerCase('tr').includes(q));
  return r.length ? `<p class="mut sm" style="padding-top:10px">${r.length} gün bulundu${r.length > 100 ? ', son 100 gösteriliyor' : ''}</p>` + r.slice(0, 100).map(row).join('') : '<p class="empty">Bu kelimeyle yazı bulunamadı.</p>';
}

// --- ayarlar ---
const sg = (a, o, c) => `<div class="seg sg3">${o.map(([d, t]) => `<button data-a="${a}" data-v="${d}" aria-pressed="${d === c}">${t}</button>`).join('')}</div>`;
const sw = (a, t, s, on) => `<button class="set" role="switch" aria-checked="${!!on}" data-a="${a}"><span>${t}<br><span class="mut sm">${s}</span></span><span class="sw"></span></button>`;
const rw = (a, t, s) => `<button class="set" data-a="${a}"><span>${t}<br><span class="mut sm">${s}</span></span>${ic('next')}</button>`;
const sonYedek = () => D.yedek.son ? 'Son yedek: ' + (fark(D.yedek.son) === 0 ? 'bugün' : f(D.yedek.son, { day: 'numeric', month: 'long', year: 'numeric' })) : 'Henüz yedek alınmadı';
const ayarlar = () => `<button class="pc" data-a="plus">${ic('book', 30)}<span><b>Bugünlük Plus</b><br>${PLUS() ? 'Açık, teşekkürler' : 'PDF, 10 fotoğraf, özel temalar'}</span></button>
<h2>Görünüm</h2>${sg('gm', [['oto', 'Telefona uy'], ['acik', 'Açık'], ['koyu', 'Koyu']], ui.gm)}
<h2>Tema rengi</h2><div class="th">${PL.map((p, i) => `<button data-a="pal" data-v="${i}" aria-pressed="${i === ui.pi}"><i style="background:linear-gradient(135deg,${p.l[6]} 50%,${p.l[5]} 50%)"></i><span>${p.n}</span>${i >= UCRETSIZ_TEMA ? rozet() : ''}</button>`).join('')}</div>
<h2>Yazı boyutu</h2>${sg('ws', [[0, 'Küçük'], [1, 'Orta'], [2, 'Büyük']], ui.ws)}
<h2>Günlük yazısı${rozet()}</h2>${sg('wf', WF.map((w, i) => [i, `<span style="font-family:${w[0]}">${w[1]}</span>`]), ui.wf)}<p class="wr" style="margin-top:12px">Bugün güzel bir gündü.</p>
<h2>Hatırlatma</h2>${sw('hat', 'Akşam hatırlatması', D.hatirlat && !D.izin ? 'Bildirim izni kapalı, açmak için dokun' : 'Yazmadığın akşamlar haber verir', D.hatirlat && D.izin)}
${D.hatirlat ? `<label class="set"><span>Saat</span><input class="tm" id="saat" type="time" value="${esc(D.saat)}"></label>` : ''}
<h2>Kilit</h2>${sw('pin', 'PIN', 'Uygulama açılırken sorulur', B.pin)}
${B.pin && B.parmakVar ? sw('parmak', 'Parmak izi veya yüz', 'PIN yerine kullanılabilir', B.parmak) : ''}
${B.pin ? rw('kod', 'Yeni kurtarma kodu', "PIN'ini unutursan gerekir") : ''}
<h2>Yedek</h2>${sw('oto', 'Otomatik yedek', D.yedek.hata ? 'Son yedek alınamadı, klasörü yeniden seç' : D.yedek.oto ? sonYedek() : 'Seçtiğin klasöre kendiliğinden kaydeder', D.yedek.oto)}
${rw('yedekAl', 'Yedek al', D.yedek.oto ? 'Hepsini tek dosyaya kaydet' : sonYedek())}${rw('yedekYukle', 'Yedekten geri yükle', 'Telefondaki yazıların silinmez')}
<p class="mut sm" style="padding:10px 0">Yedek dosyası şifresizdir. Yalnızca güvendiğin bir yerde sakla.</p>
${rw('pdf', 'PDF günlük' + rozet(), 'Ay veya yıl olarak kaydet')}
<h2>Hakkında</h2><p class="mut sm">Bugünlük ${esc(B.surum)}. Uygulamanın internet izni yoktur, yazıların telefonundan çıkmaz.</p>
${B.deneme ? '<h2>Deneme sürümü</h2>' + sw('tst', "Plus'ı aç, dene", 'Mağaza sürümünde bu düğme olmayacak', ui.plus) : ''}`;

// --- ana çizim ---
function draw() {
  const y = main.dataset.v === v ? $('#main .scroll')?.scrollTop || 0 : 0;
  const ic_ = v === 'akis' ? akis() : `<div class="top"><h1>${{ cal: 'Takvim', find: 'Ara', set: 'Ayarlar' }[v]}</h1></div><div class="pad0">${{ cal, find: ara, set: ayarlar }[v]()}</div>`;
  const b = (i, c, t) => `<button data-a="tab" data-v="${i}" ${v === i ? 'aria-current="page"' : ''}>${ic(c)}${t}</button>`;
  main.innerHTML = `<div class="scroll">${ic_}</div><nav id="bar">${b('akis', 'list', 'Akış')}${b('cal', 'cal', 'Takvim')}<button class="add" data-a="day" data-k="${today}" aria-label="Bugünü yaz">${ic('plus', 28)}</button>${b('find', 'find', 'Ara')}${b('set', 'set', 'Ayarlar')}</nav>`;
  main.dataset.v = v; $('#main .scroll').scrollTop = y;
}

// --- yazı sayfası ---
const LIM = () => PLUS() ? 10 : 3;
const moods = k => `<div class="moods">${MN.map((n, i) => `<button data-a="mood" data-v="${i}" aria-pressed="${E[k]?.m === i}">${face(i, 28)}${n}</button>`).join('')}</div>`;
const area = (k, fl, ph) => `<textarea data-f="${fl}" rows="1" placeholder="${ph}" aria-label="${ph}">${'\n' + esc(E[k]?.[fl])}</textarea>`;
const fotolar = k => { const l = E[k]?.ps || []; return `<div id="fo"><p class="mut sm" style="margin-bottom:8px">Fotoğraflar ${l.length}/${Math.max(LIM(), l.length)}</p><div class="pg">${l.map((s, i) => `<div><img src="${src(s)}" alt="Fotoğraf ${i + 1}" data-a="vw" data-v="${esc(s)}"></div>`).join('')}<button class="ad" data-a="foto">${ic('cam')}Ekle</button></div></div>` };
const yildiz = k => `<button class="ib ${E[k]?.s ? 'on' : ''}" id="st" data-a="star" aria-pressed="${!!E[k]?.s}" aria-label="Yıldızla">${ic('star')}</button>`;
function yaz(k) {
  $('#ed')?.remove(); $('#ov')?.remove(); ed = k; degisti = false;
  ekle(`<div id="ed" role="dialog" aria-label="Yazı sayfası"><header><button class="ib" data-a="close" aria-label="Kapat">${ic('x')}</button><b>${f(k, k.slice(0, 4) === today.slice(0, 4) ? { day: 'numeric', month: 'long', weekday: 'long' } : { day: 'numeric', month: 'short', year: 'numeric' })}</b><span style="display:flex;align-items:center">${yildiz(k)}<button class="btn" data-a="close">Tamam</button></span></header><div class="scroll"><p class="mut sm" id="qt">${esc(qOf(k))}</p>${E[k]?.a ? '' : `<button class="cq" data-a="cq">${ic('turn', 18)}Soruyu değiştir</button>`}${area(k, 'a', 'Cevabın')}<br>${area(k, 't', k === today ? 'Aklından geçenleri yaz' : 'Bu günü yaz')}<br>${fotolar(k)}<div id="dl">${has(k) ? '<button class="del" data-a="gunSil">Bu günü sil</button>' : ''}</div></div><div class="tool">${moods(k)}</div></div>`);
  document.querySelectorAll('#ed textarea').forEach(buyut);
}
// Yeni WebView'lar yazı alanını kendisi büyütür; eskilerde yükseklik elle ayarlanır, sayfa zıplamasın diye konum korunur.
const buyut = t => { if (CSS.supports('field-sizing', 'content')) return; const s = t.closest('.scroll'), y = s.scrollTop; t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; s.scrollTop = y };
function yazKapat() {
  const k = ed; ed = null; $('#ed')?.remove(); document.activeElement?.blur(); draw();
  if (!degisti || !has(k)) return;
  toast('Kaydedildi');
  if (!ui.hsor && !D.hatirlat) { ui.hsor = true; uiKaydet(); sheet('Akşamları haber verelim mi?', 'Yazmadığın akşamlar 21.30\'da kısa bir bildirim gelir. Saatini Ayarlar\'dan değiştirebilirsin.', [['no', 'Şimdi değil'], ['hat', 'Haber ver', 1]]) }
}

// --- mektuplar ---
let ld = '', lt = '';
const LD = [[1, '1 ay'], [6, '6 ay'], [12, '1 yıl']];
const ldUI = () => `<div class="seg sg4">${LD.map(([n, t]) => `<button data-a="ld" data-v="${n}" aria-pressed="${ld === ayEkle(n)}">${t}</button>`).join('')}</div><input type="date" id="ldi" value="${ld}" min="${key(day(1))}" aria-label="Açılacağı gün"><p class="mut sm" style="margin-top:8px">${f(ld, FULL)} günü açılır.</p>`;
function mektuplar() {
  const R = x => `<div style="display:flex;align-items:start;gap:4px"><button class="seal" data-a="lo" data-v="${esc(x.id)}">${ic(x.o > today ? 'key' : 'mail', 28)}<span><b>${x.o > today ? f(x.o, FULL) + ' günü açılacak' : f(x.w, { day: 'numeric', month: 'long', year: 'numeric' }) + ' tarihli mektup'}</b><br><span class="mut sm">${x.o > today ? fark(x.o) + ' gün kaldı' : x.r ? 'Okundu' : 'Açılmayı bekliyor'}</span></span></button><button class="ib" data-a="ldel" data-v="${esc(x.id)}" aria-label="Mektubu sil">${ic('x', 20)}</button></div>`;
  const a = L.filter(x => x.o > today), b = L.filter(x => x.o <= today).reverse();
  over('mektuplar', 'Gelecekteki bana', `<p class="mut">Kendine bir mektup yaz. Seçtiğin güne kadar kilitli kalır, sen bile okuyamazsın.</p>${b.length ? '<h3>Açılanlar</h3>' + b.map(R).join('') : ''}<h3>Kilitli mektuplar</h3>${a.map(R).join('') || '<p class="mut">Henüz kilitli mektubun yok.</p>'}`, `<button class="btn" data-a="lw">Yeni mektup yaz</button>`);
}

// --- kilit ekranı ---
let pin = '', pd = null;
/** tamam(pin): açıldıysa true, değilse gösterilecek hata yazısı döndürür. */
function pinEkran(o) { pd = o; pin = ''; pinCiz(o.alt || '') }
function pinCiz(m) {
  let l = $('#lock'); if (!l) { l = document.createElement('div'); l.id = 'lock'; app.append(l) }
  l.innerHTML = `<span class="lg">${LOGO}</span><h1>${pd.baslik}</h1><p class="mut" role="status">${m}</p><div class="dots" aria-label="${pin.length} rakam girildi">${[0, 1, 2, 3].map(i => `<i class="${i < pin.length ? 'f' : ''}"></i>`).join('')}</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="pn" data-v="${n}">${n}</button>`).join('')}${pd.parmak ? `<button data-a="parmakSor" aria-label="Parmak izi" style="font-size:13px;text-align:center;line-height:1.2">Parmak<br>izi</button>` : '<span></span>'}<button data-a="pn" data-v="0">0</button><button data-a="pn" data-v="x" aria-label="Sil">${ic('del')}</button></div>${pd.unuttum ? `<button class="lk" data-a="unuttum">PIN'imi unuttum</button>` : ''}${pd.iptal ? '<button class="lk" data-a="pinIptal">Vazgeç</button>' : ''}`;
}
const beklet = s => s > 0 ? `Çok fazla deneme. ${s > 90 ? Math.ceil(s / 60) + ' dakika' : s + ' saniye'} bekle.` : 'PIN yanlış, tekrar dene.';
const kilitEkrani = () => { document.activeElement?.blur(); pinEkran({ baslik: 'Bugünlük', unuttum: 1, parmak: B.parmak && B.parmakVar, tamam: p => { const r = JSON.parse(Yerel.pinDene(p)); if (r.tamam) { ac(); return true } return beklet(r.bekle) } }); if (B.parmak && B.parmakVar) Yerel.parmakSor() };
function ac() { pd = null; $('#lock')?.remove(); gunKur(); yukle(); if (!ed) draw(); else if (!$('#ed')) yaz(ed) }
const pinSor = (baslik, fn) => pinEkran({ baslik, alt: "Şimdiki PIN'ini gir", iptal: 1, tamam: p => { const r = JSON.parse(Yerel.pinDene(p)); if (!r.tamam) return beklet(r.bekle); setTimeout(fn); return true } });
function pinKur() {
  let ilk = '';
  pinEkran({
    baslik: 'Yeni PIN', alt: '4 rakam seç', iptal: 1, tamam: p => {
      if (!ilk) { ilk = p; pin = ''; pinCiz('Aynı PIN\'i bir kez daha gir'); return null }
      if (ilk !== p) { ilk = ''; return 'İki PIN aynı değildi. Yeniden seç.' }
      const kod = Yerel.pinKur(p); B.pin = true; draw(); kodGoster(kod); return true;
    }
  });
}
const kodGoster = kod => over('kod', 'Kurtarma kodu', `<p>PIN'ini unutursan uygulamayı yalnızca bu kodla açabilirsin. Bir kâğıda yaz ve güvenli bir yerde sakla.</p><div class="fr code sel" style="margin:20px 0">${esc(kod)}</div><p class="mut sm">Bu kod bir daha gösterilmez. Kaybedersen uygulama açıkken Ayarlar'dan yenisini alabilirsin.</p>`, '<button class="btn" data-a="ox">Yazdım</button>');

// --- plus ---
const li = (i, t, s) => `<div>${ic(i)}<span><b>${t}</b><br><span class="mut sm">${s}</span></span></div>`;
const plusEkran = () => over('plus', 'Bugünlük Plus', `<h1 style="font-family:Baloo;font-weight:400">Günlüğünü kendine göre güzelleştir</h1><div class="ls">${li('cam', 'Her güne 10 fotoğraf', 'Ücretsiz sürümde 3')}${li('book', 'PDF günlük', 'İstediğin ayı veya yılı kaydet, yazdır')}${li('list', 'Yılın özeti', '12 ayın ruh hâli tek sayfada')}${li('ask', 'Defter ve el yazısı', 'Yazıların için 2 özel yazı tipi')}${li('set', '3 özel tema', 'Kiremit, Mürdüm ve Deniz')}</div><div class="fr"><b>Bunlar hep ücretsiz</b><ul><li>Sınırsız yazı ve günün sorusu</li><li>PIN, parmak izi ve kurtarma kodu</li><li>Elle ve otomatik yedek</li><li>Takvim, arama, anılar ve mektuplar</li><li>Reklam yok</li></ul></div>`, PLUS() ? '<b>Plus açık, teşekkürler</b>' : `<button class="btn" data-a="buy">Plus'ı ücretsiz dene</button><span class="mut sm">Deneme sürümünde ödeme yok. Mağazada tek seferlik olacak, abonelik olmayacak.</span>`);
function plusAyarla(a) { ui.plus = a; if (!a) { ui.wf = 0; if (ui.pi >= UCRETSIZ_TEMA) ui.pi = 0 } uiKaydet(); boya(); draw(); if ($('#fo') && ed) $('#fo').outerHTML = fotolar(ed) }

// --- yıl özeti ve PDF ---
const yillar = () => [...new Set(keys().map(k => k.slice(0, 4)))];
function yil(y) {
  const l = keys().filter(k => k.startsWith(y)), N = ['O', 'Ş', 'M', 'N', 'M', 'H', 'T', 'A', 'E', 'E', 'K', 'A'], hepsi = yillar(), i = hepsi.indexOf(y);
  const ort = N.map((_, m) => { const x = l.filter(k => +k.slice(5, 7) === m + 1 && E[k].m >= 0); return x.length >= 3 ? x.reduce((t, k) => t + E[k].m, 0) / x.length : -1 }), en = ort.indexOf(Math.max(...ort));
  over('yil', y + ' özeti', `<div class="calh"><button class="ib" data-a="yil" data-v="${hepsi[i + 1] || ''}" ${hepsi[i + 1] ? '' : 'disabled style="opacity:.3"'} aria-label="Önceki yıl">${ic('back')}</button><span class="mut sm">Koyu kutu, daha mutlu gün</span><button class="ib" data-a="yil" data-v="${hepsi[i - 1] || ''}" ${hepsi[i - 1] ? '' : 'disabled style="opacity:.3"'} aria-label="Sonraki yıl">${ic('next')}</button></div><div class="yr">${N.map((n, m) => `<div>${n}${Array.from({ length: new Date(+y, m + 1, 0).getDate() }, (_, d) => { const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`; return `<i style="opacity:${!has(k) ? .07 : E[k].m < 0 ? .3 : [.25, .4, .6, .8, 1][E[k].m]}"></i>` }).join('')}</div>`).join('')}</div><div class="fr" style="margin-top:20px"><b>${l.length} gün yazdın</b>${ort[en] >= 0 ? `<br>En mutlu ayın: ${new Date(+y, en, 1).toLocaleDateString('tr-TR', { month: 'long' })}` : ''}</div>`);
}
function pdfSec() {
  const ks = keys(); if (!ks.length) return toast('Önce birkaç gün yaz');
  const ay = [...new Set(ks.map(k => k.slice(0, 7)))], ad = a => f(a + '-01', { month: 'long', year: 'numeric' }), say = o => ks.filter(k => k.startsWith(o)).length + ' gün';
  over('pdf', 'PDF günlük', `<p class="mut">Bir dönem seç. Açılan ekranda hedef olarak "PDF olarak kaydet"i seç ya da yazıcıya gönder.</p><h3>Yıllar</h3>${yillar().map(y => `<button class="set" data-a="pdfYap" data-v="${y}"><span>${y}<br><span class="mut sm">${say(y)}</span></span>${ic('next')}</button>`).join('')}<h3>Aylar</h3>${ay.map(a => `<button class="set" data-a="pdfYap" data-v="${a}"><span>${ad(a)}<br><span class="mut sm">${say(a)}</span></span>${ic('next')}</button>`).join('')}`);
}
function pdfHtml(o) {
  const ks = keys().filter(k => k.startsWith(o)).reverse(), ad = o.length === 4 ? o : f(o + '-01', { month: 'long', year: 'numeric' });
  const yf = WF[ui.wf][0] === 'inherit' ? 'serif' : WF[ui.wf][0];
  return ['Bugünlük ' + ad, `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><link rel="stylesheet" href="/app.css">${['baloo-2', 'young-serif', 'caveat'].flatMap(x => [x + '-latin', x + '-latin-ext']).map(x => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/${x}.woff2">`).join('')}<style>@page{margin:16mm 14mm}html,body{height:auto!important;overflow:visible!important;display:block!important;background:#fff!important;color:#222!important}body{font:${WF[ui.wf][2] * 11.5}pt/1.6 ${yf},serif}.kapak{height:150mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;break-after:page}.kapak .lg{width:28mm;height:28mm;margin-bottom:8mm}.kapak h1{font:400 30pt Baloo}h2{font:400 15pt Defter,serif;margin:0;break-after:avoid}.g{margin-bottom:12mm}.m{font:10pt sans-serif;color:#666;margin-bottom:3mm;break-after:avoid}p{white-space:pre-wrap;margin:0 0 3mm;orphans:3;widows:3}img{display:block;max-width:100%;max-height:90mm;margin:3mm 0;border-radius:2mm;break-inside:avoid}</style></head><body><div class="kapak"><span class="lg">${LOGO}</span><h1>Bugünlük</h1><div>${ad}</div></div>${ks.map(k => { const e = E[k]; return `<div class="g"><h2>${f(k, { day: 'numeric', month: 'long', year: 'numeric' })}</h2><div class="m">${f(k, WD)}${e.m >= 0 ? ', ' + MN[e.m] : ''}</div>${e.a.trim() ? `<div class="m">${esc(qOf(k))}</div><p>${esc(e.a)}</p>` : ''}${e.t.trim() ? `<p>${esc(e.t)}</p>` : ''}${e.ps.map(s => `<img src="${src(s)}">`).join('')}</div>` }).join('')}</body></html>`];
}

// --- dokunuşlar ---
let sonR = '';
const yenile = () => { boya(); draw() };
const A = {
  tab(b) { if (v !== b.dataset.v) { v = b.dataset.v; if (v === 'cal') cm = [T.getFullYear(), T.getMonth()]; qv = ''; adet = 30 } else $('#main .scroll').scrollTop = 0; draw() },
  day: b => yaz(b.dataset.k), close: yazKapat, more() { adet += 60; draw() },
  cm(b) { const d = new Date(cm[0], cm[1] + +b.dataset.v, 1); if (d > T) return toast('Gelecek aylar henüz boş'); cm = [d.getFullYear(), d.getMonth()]; draw() },
  mood(b) { const e = get(ed), i = +b.dataset.v; e.m = e.m === i ? -1 : i; kaydet(ed); $('#ed .moods').outerHTML = moods(ed); silCiz() },
  star() { const e = get(ed); e.s = !e.s; kaydet(ed); $('#st').outerHTML = yildiz(ed); toast(e.s ? 'Yıldızlı günlere eklendi' : 'Yıldız kaldırıldı') },
  cq() { const e = get(ed); e.q = SORULAR[(SORULAR.indexOf(qOf(ed)) + 1) % SORULAR.length]; kaydet(ed); $('#qt').textContent = e.q },
  gunSil() { const k = ed; onay('Bu gün silinsin mi?', f(k, DM) + ' yazısı ve fotoğrafları silinecek. Bu işlem geri alınamaz.', 'Sil', () => { delete E[k]; Yerel.gunSil(k); ed = null; $('#ed').remove(); draw(); toast('Gün silindi') }) },
  foto() { const n = LIM() - (E[ed]?.ps.length || 0); if (n > 0) return Yerel.fotoSec(ed, n); if (PLUS()) return toast('Bir güne en çok 10 fotoğraf eklenebilir'); plusSor('Bu günün 3 fotoğrafı doldu', 'Plus ile her güne 10 fotoğraf ekleyebilirsin. Eklediklerin olduğu gibi kalır.') },
  vw(b) { ekle(`<div id="vw"><div><button class="ib" data-a="vx" aria-label="Kapat">${ic('back')}</button><button class="ib" data-a="fsil" data-v="${esc(b.dataset.v)}" style="padding:0 12px;border-radius:12px">Sil</button></div><img src="${src(b.dataset.v)}" alt="Fotoğraf"></div>`) },
  vx: () => $('#vw').remove(),
  fsil(b) { onay('Fotoğraf silinsin mi?', 'Yalnızca günlükten silinir, galerindeki kalır.', 'Sil', () => { $('#vw')?.remove(); const e = get(ed); e.ps = e.ps.filter(x => x !== b.dataset.v); kaydet(ed); $('#fo').outerHTML = fotolar(ed); silCiz() }) },
  no: vazgec, evet() { sheetKapat(); hayir = null; const g = evet; evet = null; g?.() },
  ox() { const a = $('#ov').dataset.ad; $('#ov').remove(); if (a === 'mektup' || a === 'yeniMektup') mektuplar() },
  stars() { over('yildiz', 'Yıldızlı günler', keys().filter(k => E[k].s).map(row).join('') || '<p class="mut">Bir günü açıp üstteki yıldıza dokun, burada görünsün.</p>') },
  rnd() {
    let l = keys().filter(k => k !== today); if (!l.length) return toast('Önce birkaç gün yaz, sonra buradan anılarına dön');
    if (l.length > 1) l = l.filter(k => k !== sonR);
    const k = sonR = l[Math.floor(Math.random() * l.length)], e = E[k], g = -fark(k);
    over('ani', 'Rastgele bir anı', `<p class="mut">${g < 60 ? g + ' gün önce' : g < 350 ? Math.round(g / 30.4) + ' ay önce' : Math.round(g / 365.25) + ' yıl önce'}</p><h1 style="margin:2px 0 14px">${f(k, { day: 'numeric', month: 'long', year: 'numeric' })}</h1>${e.ps.length ? `<img class="ph" style="margin-bottom:14px" src="${src(e.ps[0])}" alt="Günün fotoğrafı">` : ''}<p class="wr" style="white-space:pre-wrap">${esc(e.t || e.a || MN[e.m])}</p>`, `<div class="two"><button class="btn gh" data-a="day" data-k="${k}">Günü aç</button><button class="btn" data-a="rnd">Başka bir anı</button></div>`);
  },
  letters: mektuplar,
  lo(b) { const x = L.find(m => m.id === b.dataset.v); if (x.o > today) return toast(`Bu mektup ${fark(x.o)} gün sonra açılacak`); if (x.t == null) yukle(); const y = L.find(m => m.id === x.id); if (!y.r) { y.r = true; Yerel.mektupOkundu(y.id); draw() } over('mektup', 'Geçmişten mektup', `<p class="mut">${f(y.w, FULL)} günü yazdın</p><div class="pap wr sel" style="margin-top:14px;white-space:pre-wrap">${esc(y.t)}</div>`, `<button class="btn" data-a="lw">Cevap yaz</button>`) },
  lw() { lt = ''; ld = ayEkle(6); over('yeniMektup', 'Yeni mektup', `<div class="pap wr"><textarea id="lt" placeholder="Sevgili gelecekteki ben..." aria-label="Mektup"></textarea></div><h3>Ne zaman açılsın?</h3><div id="ldu">${ldUI()}</div>`, `<button class="btn" data-a="ls">Mektubu kilitle</button>`) },
  ld(b) { ld = ayEkle(+b.dataset.v); $('#ldu').innerHTML = ldUI() },
  ls() { if (!lt.trim()) return toast('Önce birkaç satır yaz'); const r = JSON.parse(Yerel.mektupEkle(ld, lt)); if (!r.tamam) return toast('Yarın veya sonrası bir gün seç'); L = r.l; lt = ''; mektuplar(); toast('Mektup kilitlendi'); if (!D.izin) Yerel.izinIste() },
  ldel(b) { const x = L.find(m => m.id === b.dataset.v); onay('Mektup silinsin mi?', x.o > today ? 'Mektup okunmadan silinecek. Bu işlem geri alınamaz.' : 'Bu işlem geri alınamaz.', 'Sil', () => { L = L.filter(m => m !== x); Yerel.mektupSil(x.id); draw(); mektuplar() }) },
  gm(b) { ui.gm = b.dataset.v; uiKaydet(); yenile() }, ws(b) { ui.ws = +b.dataset.v; uiKaydet(); yenile() },
  pal(b) { const o = ui.pi; ui.pi = +b.dataset.v; yenile(); if (ui.pi < UCRETSIZ_TEMA || PLUS()) return uiKaydet(); plusSor(PL[ui.pi].n + ' temasını deniyorsun', 'Beğendiysen Plus ile kalıcı yapabilirsin.', () => { ui.pi = o; yenile() }) },
  wf(b) { const o = ui.wf; ui.wf = +b.dataset.v; yenile(); if (!ui.wf || PLUS()) return uiKaydet(); plusSor(`"${WF[ui.wf][1]}" yazısını deniyorsun`, 'Beğendiysen Plus ile kalıcı yapabilirsin.', () => { ui.wf = o; yenile() }) },
  plus() { vazgec(); plusEkran() }, buy() { $('#ov').remove(); plusAyarla(true); toast('Plus deneme için açıldı') }, tst() { plusAyarla(!ui.plus) },
  hat() { sheetKapat(); hayir = null; if (D.hatirlat && D.izin) D.hatirlat = false; else { D.hatirlat = true; if (!D.izin) Yerel.izinIste() } Yerel.hatirlat(D.hatirlat, D.saat); draw() },
  pin() { if (!B.pin) return pinKur(); pinSor('PIN\'i kapat', () => { Yerel.pinKaldir(); B.pin = B.parmak = false; draw(); toast('PIN kaldırıldı') }) },
  parmak() { B.parmak = !B.parmak; Yerel.parmakAyar(B.parmak); draw() }, parmakSor: () => Yerel.parmakSor(),
  kod() { pinSor('Yeni kurtarma kodu', () => kodGoster(Yerel.yeniKod())) },
  pn(b) { if (pin.length > 3) return; pin = b.dataset.v === 'x' ? pin.slice(0, -1) : pin + b.dataset.v; pinCiz(''); if (pin.length === 4) setTimeout(() => { const o = pd; if (!o) return; const r = o.tamam(pin); if (r === true) { if (pd === o) { pd = null; $('#lock')?.remove() } pin = '' } else if (r) { pin = ''; pinCiz(r) } }, 60) },
  pinIptal() { pd = null; pin = ''; $('#lock').remove() },
  unuttum() { $('#lock').innerHTML = `<span class="lg">${LOGO}</span><h1>Kurtarma kodu</h1><p class="mut" id="km" role="status">PIN kurarken yazdığın 12 harfli kodu gir.</p><input class="find" id="kg" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD EFGH JKLM" aria-label="Kurtarma kodu"><button class="btn" data-a="kodDene">Aç</button><button class="lk" data-a="kilitDon">Geri</button>` },
  kilitDon: () => pinCiz(''),
  kodDene() { const r = JSON.parse(Yerel.kodDene($('#kg').value)); if (!r.tamam) return $('#km').textContent = r.bekle > 0 ? beklet(r.bekle) : 'Kod yanlış, tekrar bak.'; B.pin = B.parmak = false; ac(); toast('PIN kaldırıldı, Ayarlar\'dan yenisini kurabilirsin') },
  yedekAl: () => Yerel.yedekAl(),
  oto() { if (D.yedek.oto && !D.yedek.hata) { D.yedek.oto = false; Yerel.otoYedek(false); return draw() } sheet('Otomatik yedek', 'Açılan ekranda bir klasör seç ya da yeni klasör oluştur, örneğin Belgeler içinde "Bugünlük". Yazdıkça oraya kaydedilir. Telefonunu kaybetmeye karşı ara sıra bu klasörü başka bir yere kopyala.', [['no', 'Vazgeç'], ['otoAc', 'Klasör seç', 1]]) },
  otoAc() { sheetKapat(); hayir = null; Yerel.otoYedek(true) },
  yedekSor() { ui.ynot = today; uiKaydet(); draw(); A.oto() },
  yedekYukle() { sheet('Yedekten geri yükle', 'Telefondaki yazıların silinmez. Aynı gün iki yerde de varsa en son değiştirilen kalır.', [['yukDosya', 'Yedek dosyasından', 1], ['yukKlasor', 'Otomatik yedek klasöründen', 1], ['no', 'Vazgeç']]) },
  yukDosya() { sheetKapat(); Yerel.yedekYukle(false) }, yukKlasor() { sheetKapat(); Yerel.yedekYukle(true) },
  year() { if (!PLUS()) return plusSor("Yılın özeti Plus'ta", '12 ayın ruh hâlini tek sayfada görürsün. Aylık özet hep ücretsiz.'); if (!keys().length) return toast('Önce birkaç gün yaz'); yil(yillar()[0]) },
  yil: b => yil(b.dataset.v),
  pdf() { PLUS() ? pdfSec() : plusSor("PDF günlük Plus'ta", 'Bir ayı veya yılı, fotoğraflarıyla birlikte kaydeder ya da yazdırırsın.') },
  pdfYap(b) { Yerel.pdf(...pdfHtml(b.dataset.v)); toast('Hazırlanıyor…') },
};
const silCiz = () => { const d = $('#dl'); if (d) d.innerHTML = has(ed) ? '<button class="del" data-a="gunSil">Bu günü sil</button>' : '' };
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a]?.(b) });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f && ed) { const x = get(ed); if (t.dataset.f === 'a' && !x.q) x.q = qOf(ed); x[t.dataset.f] = t.value; kaydet(ed); buyut(t); const c = $('.cq'); if (c) c.style.display = x.a ? 'none' : ''; silCiz() }
  if (t.id === 'q') { qv = t.value; $('#r').innerHTML = sonuc() }
  if (t.id === 'lt') lt = t.value;
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'ldi') { if (t.value > today) ld = t.value; else toast('Yarın veya sonrası bir gün seç'); $('#ldu').innerHTML = ldUI() }
  if (t.id === 'saat' && t.value) { D.saat = t.value; Yerel.hatirlat(D.hatirlat, D.saat); toast('Hatırlatma ' + t.value.replace(':', '.') + ' olarak ayarlandı') }
});

// --- Android'den gelenler ---
window.geri = () => {
  if ($('#lock')) { if (pd?.iptal) { A.pinIptal(); return true } return false }
  if ($('#sh')) vazgec(); else if ($('#vw')) A.vx(); else if ($('#ov')) A.ox(); else if (ed) yazKapat(); else if (v !== 'akis') { v = 'akis'; draw() } else return false;
  return true;
};
const gunDegisti = () => { if (key(new Date()) === today || $('#lock') || ed) return; gunKur(); cm = [T.getFullYear(), T.getMonth()]; yukle(); draw() };
window.yerelden = (o, x) => ({
  koyu() { sis = x.koyu; boya() },
  don() { sis = x.koyu; boya(); if (D.izin !== x.izin) { D.izin = x.izin; if (!$('#lock')) draw() } gunDegisti() },
  kilitlen: kilitEkrani, acildi: ac, mesaj: () => toast(x.s),
  foto() { if ($('#lock')) return; const e = get(x.k); x.l.forEach(i => { if (!e.ps.includes(i)) e.ps.push(i) }); kaydet(x.k); if (ed === x.k) { $('#fo').outerHTML = fotolar(x.k); silCiz() } else draw() },
  yedek() { D.yedek = x; if (!$('#lock')) draw() },
  izin() { D.izin = x.var; if (!x.var && D.hatirlat) toast('Bildirim izni verilmedi'); draw() },
  yuklendi() { if (yukle()) draw(); const n = x.yeni + x.guncel; toast(n || x.mektup ? `${n} gün${x.mektup ? ` ve ${x.mektup} mektup` : ''} geri yüklendi` : 'Yedekteki her şey zaten telefonda') },
}[o]?.());
setInterval(gunDegisti, 30000);

boya();
if (B.kilitli) kilitEkrani(); else { yukle(); draw() }
