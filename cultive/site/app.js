/* Cultive — logique de l'appli. */
"use strict";

// ═════════════════════════ Pont avec Android (ou simulation dans un navigateur) ═════════════════════════
const B = window.Cultive || (function mock() {
  let s = { status: "none" };
  return {
    getSession: () => JSON.stringify(Object.assign({ now: Date.now(), attempts: 0 }, s,
      s.status === "running" && Date.now() >= s.end ? { status: "done" } : {})),
    startSession: (m, id, name, prior, test) => { s = { status: "running", start: Date.now(), end: Date.now() + m * 60000, minutes: m, plantId: id, plantName: name, prior, attempts: 0, test }; return true; },
    ackSession: () => { s = { status: "none" }; },
    abandon: () => { s.status = "abandoned"; s.stopped = Date.now(); return "ok"; },
    sendSms: () => "ok",
    perms: () => JSON.stringify({ accessibility: true, usage: true, sms: true, notif: true, battery: false }),
    usageToday: () => JSON.stringify({ ok: true, lostMs: 4920000, usefulMs: 2700000, top: [{ label: "YouTube", ms: 2400000 }, { label: "Instagram", ms: 1500000 }, { label: "Leboncoin", ms: 1020000 }] }),
    openAccessibility() {}, openUsage() {}, openAppSettings() {}, openBattery() {}, requestSms() {}, requestNotif() {},
    pickContact() { setTimeout(() => window.onContactPicked("Maman", "06 12 34 56 78"), 300); },
    setSound() {}, previewSound() {}, stopPreview() {}, soundPlaying: () => false,
    updateWidget() {}, vibrate() {}, takeQuick: () => false, openApp() {},
    wiki(t) { setTimeout(() => window.onWiki(t, null), 400); },
    spotifyConnect() { setTimeout(() => window.onSpotify("connected"), 300); },
    spotifyPlay() { setTimeout(() => window.onSpotify("playing"), 300); },
    spotifyPause() { setTimeout(() => window.onSpotify("paused"), 200); },
    allowedApps: () => JSON.stringify([["Claude", "#D97757"], ["Chrome", "#4285F4"], ["Messages", "#3E8EF7"], ["Téléphone", "#34A853"], ["WhatsApp", "#25D366"], ["Horloge", "#555"], ["Appareil photo", "#888"]].map(([l, c]) => ({ label: l, pkg: l, icon: "", color: c }))),
    clipboard: () => "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc",
    spotifyResolve(l) { setTimeout(() => window.onSpotifyResolved({ uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC", type: "track", title: "Morceau test", image: "" }), 300); },
    version: () => "test",
  };
})();

// ═════════════════════════ État ═════════════════════════
const KEY = "cultive.v1";
const ABANDON_PHRASE = "J'abandonne ma session et je laisse mourir ma plante.";
const DURATIONS = [30, 45, 60, 90, 120, 240, 360, 480];
const TEST_MIN = 2;
const SOUNDS = [["aucun", "🔇", "Silence"], ["video", "🎧", "Mon bruit blanc"], ["blanc", "🌬️", "Bruit blanc doux"]];
const MUSIC_SLOTS = 4;

function defaults() {
  return { sessions: [], garden: [], witness: { name: "Maman", phone: "" }, sound: "video", volume: 1, music: [],
    duration: 30, chain: null, badges: {}, onboarded: false, record: 0 };
}
let S = (() => {
  try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || "{}")); }
  catch (e) { return defaults(); }
})();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  pushWidget();
}

// ═════════════════════════ Outils ═════════════════════════
const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pad = n => String(n).padStart(2, "0");
function dayKey(t) { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function weekKey(t) {
  const d = new Date(t); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d.getTime());
}
function fmtMin(m) {
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${pad(r)}` : `${h} h`;
}
function fmtClock(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`;
}
function hm(t) { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
function longDate(t) { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
function toast(msg, ms = 2800) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), ms);
}
function perms() { try { return JSON.parse(B.perms()); } catch (e) { return {}; } }
function norm(s) { return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").replace(/[.!\s]+/g, " ").trim(); }

// ═════════════════════════ Statistiques ═════════════════════════
function stats() {
  const now = Date.now(), today = dayKey(now), wk = weekKey(now);
  const byDay = {}, okByDay = {}, byWeek = {};
  let total = 0, xp = 0, ok = 0, ko = 0, longest = 0, runOk = 0, bestRunOk = 0;
  for (const s of S.sessions) {
    byDay[s.day] = (byDay[s.day] || 0) + s.min;
    const w = weekKey(s.start);
    byWeek[w] = (byWeek[w] || 0) + s.min;
    total += s.min;
    if (s.ok) { ok++; xp += s.min; okByDay[s.day] = (okByDay[s.day] || 0) + s.min; runOk++; bestRunOk = Math.max(bestRunOk, runOk); longest = Math.max(longest, s.min); }
    else { ko++; runOk = 0; }
  }
  // série de jours (au moins 10 min de session réussie)
  const valid = k => (okByDay[k] || 0) >= 10;
  let streak = 0;
  const d = new Date(); d.setHours(12, 0, 0, 0);
  if (!valid(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  while (valid(dayKey(d.getTime()))) { streak++; d.setDate(d.getDate() - 1); }
  let bestStreak = 0, cur = 0;
  const days = Object.keys(okByDay).filter(valid).sort();
  for (let i = 0; i < days.length; i++) {
    const prev = i && (new Date(days[i] + "T12:00").getTime() - new Date(days[i - 1] + "T12:00").getTime()) < 26 * 3600e3;
    cur = prev ? cur + 1 : 1; bestStreak = Math.max(bestStreak, cur);
  }
  let record = 0, recordWeek = null;
  for (const [w, m] of Object.entries(byWeek)) if (w !== wk && m > record) { record = m; recordWeek = w; }
  const lv = levelInfo(xp);
  const alive = S.garden.filter(g => !g.dead);
  const species = new Set(alive.map(g => g.id));
  return { today: byDay[today] || 0, todayOk: okByDay[today] || 0, week: byWeek[wk] || 0, record, recordWeek, byDay,
    total, xp, ok, ko, longest, streak, bestStreak, bestRunOk, lv, plants: alive.length, species,
    dead: S.garden.filter(g => g.dead).length };
}

const TITLES = [[1, "Graine"], [2, "Germe"], [3, "Pousse"], [4, "Bouture"], [5, "Jeune plant"], [7, "Apprenti jardinier"],
  [10, "Jardinier"], [14, "Horticulteur"], [18, "Botaniste"], [23, "Paysagiste"], [28, "Maître jardinier"], [35, "Légende verte"]];
function levelInfo(xp) {
  let L = 1, need = 60, acc = 0;
  while (xp >= acc + need) { acc += need; L++; need = 60 + 30 * (L - 1); }
  let title = TITLES[0][1];
  for (const [l, t] of TITLES) if (L >= l) title = t;
  return { L, into: xp - acc, need, title };
}

const BADGES = [
  ["premiere", "🌱", "Première pousse", "Terminer une première session", st => st.ok >= 1],
  ["h4", "🌳", "Longue haleine", "Une session de 4 h", st => st.longest >= 240],
  ["serie3", "🔥", "Sur sa lancée", "3 jours de suite", st => st.bestStreak >= 3],
  ["serie7", "📅", "Une semaine entière", "7 jours de suite", st => st.bestStreak >= 7],
  ["serie30", "🏆", "Un mois sans lâcher", "30 jours de suite", st => st.bestStreak >= 30],
  ["h10", "⌛", "10 heures", "10 h de travail au total", st => st.total >= 600],
  ["h50", "📚", "50 heures", "50 h de travail au total", st => st.total >= 3000],
  ["h100", "🎓", "100 heures", "100 h de travail au total", st => st.total >= 6000],
  ["marathon", "🏃", "Marathon", "Une session de 2 h", st => st.longest >= 120],
  ["nuit", "🦉", "Couche-tard", "Une session finie après 23 h", () => S.sessions.some(s => s.ok && new Date(s.start + s.min * 60000).getHours() >= 23)],
  ["serie_ok", "💪", "Jamais d'abandon", "10 sessions réussies d'affilée", st => st.bestRunOk >= 10],
  ["matin", "🌅", "Lève-tôt", "Une session commencée avant 8 h", () => S.sessions.some(s => s.ok && new Date(s.start).getHours() < 8)],
  ["jardin10", "🌻", "Beau jardin", "10 plantes dans le jardin", st => st.plants >= 10],
  ["communes", "🌼", "Les bases", "Toutes les plantes communes", st => PLANTS.filter(p => p.tier === 1).every(p => st.species.has(p.id))],
  ["rare", "💎", "Chasseur de raretés", "Une première plante rare", st => PLANTS.some(p => p.tier >= 4 && st.species.has(p.id))],
  ["legende", "👑", "Légendaire", "Une plante légendaire", st => PLANTS.some(p => p.tier === 5 && st.species.has(p.id))],
  ["record", "📈", "Record battu", "Battre sa meilleure semaine", st => st.record > 0 && st.week > st.record],
  ["botaniste", "🔬", "Botaniste accompli", "Les 40 espèces du jardin", st => st.species.size >= PLANTS.length],
];
function checkBadges() {
  const st = stats(), fresh = [];
  for (const [id, e, t, , ok] of BADGES) {
    if (!S.badges[id] && ok(st)) { S.badges[id] = Date.now(); fresh.push(`${e} ${t}`); }
  }
  return fresh;
}

function pushWidget() {
  try {
    const st = stats();
    B.updateWidget(st.streak, fmtMin(st.today), `Niveau ${st.lv.L} · ${st.lv.title}`);
  } catch (e) { }
}

// ═════════════════════════ Choix de la plante ═════════════════════════
function maxTierFor(minutes) {
  let t = 1;
  for (const k of [1, 2, 3, 4, 5]) if (minutes >= TIERS[k].min) t = k;
  return t;
}
function nextPlant(minutes) {
  // La durée fixe la rareté (30 min → commune … 8 h → légendaire) ;
  // dans cette rareté, on découvre les espèces dans l'ordre, puis elles repoussent.
  const owned = new Set(S.garden.filter(g => !g.dead).map(g => g.id));
  const t = maxTierFor(minutes);
  const list = PLANTS.filter(p => p.tier === t);
  const next = list.find(p => !owned.has(p.id));
  if (next) return { plant: next, isNew: true, locked: null };
  return { plant: list[(S.garden.length * 7 + 3) % list.length], isNew: false, locked: null };
}

// ═════════════════════════ Navigation ═════════════════════════
let tab = "home";
let pollTimer = null;
function setTab(t) {
  tab = t;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
  render();
  window.scrollTo(0, 0);
}
document.querySelectorAll("#tabs button").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));

function render() {
  stopPreviewSoon(0);
  const v = $("#view");
  document.body.classList.remove("immersive");
  if (!S.onboarded) { v.innerHTML = viewSetup(); bindSetup(); return; }
  const sess = session();
  if (sess.status === "running") { showSession(); return; }
  if (sess.status === "done" || sess.status === "abandoned") { finishSession(sess); return; }
  if (tab === "home") { v.innerHTML = viewHome(); bindHome(); }
  else if (tab === "garden") { v.innerHTML = viewGarden(); bindGarden(); }
  else if (tab === "progress") { v.innerHTML = viewProgress(); bindProgress(); }
  else { v.innerHTML = viewSettings(); bindSettings(); }
}
function session() { try { return JSON.parse(B.getSession()); } catch (e) { return { status: "none" }; } }

// ═════════════════════════ Accueil ═════════════════════════
function quoteOfDay() {
  const n = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  return QUOTES[n % QUOTES.length];
}
function quoteCard() {
  const [q, a, src] = quoteOfDay();
  return `<div class="card quote"><div class="q">« ${esc(q)} »</div><div class="a">${esc(a)} <span>· ${esc(src)}</span></div></div>`;
}
function tierTag(t) { return `<span class="tag" style="background:${TIERS[t].couleur}">${TIERS[t].nom}</span>`; }

function viewHome() {
  const st = stats(), h = new Date().getHours();
  const hello = h < 5 ? "Bonne nuit" : h < 18 ? "Bonjour" : "Bonsoir";
  const dur = S.duration;
  const earned = Math.floor(st.today / 2);
  const recordPct = st.record ? Math.min(100, st.week / st.record * 100) : (st.week ? 100 : 0);
  return `<div class="page">
    <div class="top">
      <div><h1>${hello} 👋</h1><div class="hello">${DAYS[new Date().getDay()]} ${longDate(Date.now())}</div></div>
      <div class="pills"><span class="pill fire">🔥 ${st.streak}</span><span class="pill">⭐ ${st.lv.L}</span></div>
    </div>
    ${quoteCard()}

    <div class="card">
      <div id="planBox">${planCard(dur)}</div>
      <div class="label" style="margin-top:16px">Durée de la session</div>
      ${wheelHtml(dur)}
      <div class="small muted center" style="margin-top:6px">Impossible de raccourcir une fois lancée</div>
      <div class="label" style="margin-top:16px">Ambiance sonore</div>
      <div class="chips" id="snds">${SOUNDS.map(([k, e, n]) => `<button class="chip sm ${k === S.sound ? "on" : ""}" data-k="${k}">${e} ${n}</button>`).join("")}</div>
      <div class="row between" style="margin-top:16px"><div class="label" style="margin:0">Ma musique pour les pauses</div><button class="link small" id="editMusic">Modifier</button></div>
      <div class="musicsum">${musicList().length ? musicList().map(m => `<span>🎵 ${esc(m.title)}</span>`).join("") : `<span class="empty">Aucun morceau choisi</span>`}</div>
      <div style="margin-top:18px">
        <button class="btn primary" id="go">▶ Lancer ${fmtMin(dur)}</button>
        <button class="btn ghost" id="quick">🧪 Session test</button>
      </div>
    </div>
    <div class="card">
      <div class="row between" style="margin-bottom:12px"><h3>Aujourd'hui</h3><span class="small muted">${st.todayOk >= 10 ? "✅ journée validée" : "10 min pour valider la journée"}</span></div>
      <div class="stats3">
        <div class="stat"><div class="v">${fmtMin(st.today)}</div><div class="k">de travail</div></div>
        <div class="stat"><div class="v" style="color:var(--green)">${fmtMin(earned)}</div><div class="k">de loisirs mérités</div></div>
        <div class="stat"><div class="v" id="lostV" style="color:var(--red)">–</div><div class="k">perdus sur d'autres applis</div></div>
      </div>
      <div id="lostBar" style="margin-top:14px"></div>
      <div class="row between small" style="margin:16px 0 6px"><b>Cette semaine : ${fmtMin(st.week)}</b><span class="muted">Record : ${st.record ? fmtMin(st.record) : "—"}</span></div>
      <div class="bar amber"><i style="width:${recordPct}%"></i></div>
      <div class="small muted" style="margin-top:6px">${st.record ? (st.week > st.record ? "🎉 Record battu !" : `Encore ${fmtMin(st.record - st.week)} pour battre ton record.`) : "Ta première semaine servira de record à battre."}</div>
    </div>
  </div>`;
}

/** Plante prévue pour la durée choisie (et ce qu'il faut pour la suivante). */
function planCard(dur) {
  const np = nextPlant(dur);
  const t = maxTierFor(dur);
  let hint = "";
  if (dur < TIERS[1].min) hint = `<div class="hint">⚠️ Moins de ${fmtMin(TIERS[1].min)} : aucune plante ne poussera pendant cette session.</div>`;
  else if (np.locked && np.locked.tier > t) {
    hint = `<div class="hint">🔒 Prochaine nouvelle plante : <b>${TIERS[np.locked.tier].nom}</b>. Choisis au moins <b>${fmtMin(TIERS[np.locked.tier].min)}</b> pour la découvrir.</div>`;
  }
  // Aucun spoil : on ne montre que la rareté, la plante se découvre en poussant.
  const none = dur < TIERS[1].min;
  return `<div class="next">
      <div class="pic">${mysterySvg()}</div>
      <div class="grow">
        <div class="small muted">${none ? "Pas de plante" : "Tu vas faire pousser"}</div>
        <div class="name">${none ? "—" : `Une plante ${TIERS[np.plant.tier].nom.toLowerCase()}`}</div>
        <div class="latin">${none ? "" : np.isNew ? "Espèce encore jamais vue : surprise !" : "Une espèce déjà dans ton jardin"}</div>
        <div style="margin-top:6px">${none ? "" : tierTag(np.plant.tier)} ${np.isNew && !none ? `<span class="tag" style="background:var(--amber);color:var(--deep)">Nouvelle !</span>` : ""}</div>
      </div>
    </div>${hint}`;
}

// ───────── Roulette heures / minutes (comme l'horloge) ─────────
const ROW = 44;
const MAX_H = 10;
function wheelHtml(dur) {
  const hs = [], ms = [];
  for (let h = 0; h <= MAX_H; h++) hs.push(`<div class="wi">${h}</div>`);
  for (let m = 0; m < 60; m++) ms.push(`<div class="wi">${pad(m)}</div>`);
  return `<div class="wheels"><div class="band"></div>
    <div class="wheel" id="wH" data-v="${Math.floor(dur / 60)}">${hs.join("")}</div><span class="unit">h</span>
    <div class="wheel" id="wM" data-v="${dur % 60}">${ms.join("")}</div><span class="unit">min</span></div>`;
}
function bindWheels() {
  const wH = $("#wH"), wM = $("#wM");
  if (!wH) return;
  const paint = w => {
    const c = w.scrollTop / ROW;
    w.querySelectorAll(".wi").forEach((el, i) => {
      const d = Math.min(3, Math.abs(i - c));
      el.style.opacity = String(1 - d * .28);
      el.style.transform = `scale(${1 - d * .12})`;
      el.classList.toggle("on", d < .5);
    });
  };
  const val = w => Math.max(0, Math.round(w.scrollTop / ROW));
  [wH, wM].forEach(w => {
    w.scrollTop = (+w.dataset.v) * ROW;
    paint(w);
    let t = null;
    w.addEventListener("scroll", () => {
      requestAnimationFrame(() => paint(w));
      clearTimeout(t);
      t = setTimeout(() => {
        let d = val(wH) * 60 + val(wM);
        if (d < 1) { d = 1; wM.scrollTo({ top: ROW, behavior: "smooth" }); }
        if (d !== S.duration) {
          S.duration = d; save();
          $("#planBox").innerHTML = planCard(d);
          $("#go").textContent = "▶ Lancer " + fmtMin(d);
          B.vibrate(8);
        }
      }, 140);
    }, { passive: true });
  });
}

function lostInfo() {
  try { return JSON.parse(B.usageToday()); } catch (e) { return { ok: false }; }
}
function bindHome() {
  bindWheels();
  document.querySelectorAll("#snds [data-k]").forEach(b => b.onclick = () => {
    S.sound = b.dataset.k; save();
    document.querySelectorAll("#snds .chip").forEach(c => c.classList.toggle("on", c === b));
    B.setSound(S.sound, S.volume);
    if (S.sound !== "aucun") { B.previewSound(S.sound, S.volume); stopPreviewSoon(6000); toast("Aperçu de l'ambiance (6 s)"); }
    else B.stopPreview();
  });
  $("#go").onclick = () => startSession(S.duration, false);
  $("#editMusic").onclick = openMusicEditor;
  $("#quick").onclick = () => startSession(TEST_MIN, false, true);
  const li = lostInfo(), st = stats();
  if (li.ok) {
    const lost = Math.round(li.lostMs / 60000), earned = Math.floor(st.today / 2);
    $("#lostV").textContent = fmtMin(lost);
    const pct = earned ? Math.min(100, lost / earned * 100) : (lost ? 100 : 0);
    $("#lostBar").innerHTML = `<div class="bar ${lost > earned ? "red" : ""}"><i style="width:${pct}%"></i></div>
      <div class="small muted" style="margin-top:6px">${lost > earned ? `⚠️ Tu as dépassé tes loisirs mérités de ${fmtMin(lost - earned)}.` : `Il te reste ${fmtMin(earned - lost)} de loisirs mérités.`}</div>`;
  } else {
    $("#lostBar").innerHTML = `<div class="small muted">Pour voir le temps perdu, <button class="link" id="askUsage">autorise l'accès à l'utilisation</button>.</div>`;
    $("#askUsage").onclick = () => B.openUsage();
  }
}
let previewT = null;
function stopPreviewSoon(ms) {
  clearTimeout(previewT);
  previewT = setTimeout(() => { try { B.stopPreview(); } catch (e) { } }, ms);
}

// ═════════════════════════ Session ═════════════════════════
function missingForSession() {
  const p = perms(), miss = [];
  if (!S.witness.phone) miss.push("witness");
  if (!p.accessibility) miss.push("accessibility");
  if (!p.sms) miss.push("sms");
  return miss;
}

function startSession(minutes, isContinue, test) {
  const miss = test ? [] : missingForSession();
  if (miss.length) { showMissing(miss); return; }
  const p = perms();
  if (!p.notif) B.requestNotif();
  let prior = 0, plant;
  if (isContinue && S.chain) {
    prior = S.chain.prior;
    plant = nextPlant(prior + minutes).plant;
  } else {
    S.chain = null;
    plant = test ? PLANT_BY_ID.tournesol : nextPlant(minutes).plant;   // session test : toujours le tournesol (aucun spoil)
  }
  B.setSound(S.sound, S.volume);
  if (!B.startSession(minutes, plant.id, "Ta plante " + TIERS[plant.tier].nom.toLowerCase(), prior, !!test)) { toast("Une session est déjà en cours"); }
  save();
  B.vibrate(60);
  showSession();
}

function showMissing(miss) {
  const items = {
    witness: ["👀", "Choisir ton témoin", "La personne qui reçoit un SMS si tu abandonnes.", "Réglages", () => { closeSheet(); setTab("settings"); }],
    accessibility: ["🔒", "Activer le mode prison", "Pour bloquer les autres applis pendant la session.", "Activer", () => showAccessHelp()],
    sms: ["✉️", "Autoriser l'envoi de SMS", "Pour prévenir ton témoin en cas d'abandon.", "Autoriser", () => B.requestSms()],
  };
  openSheet(`<div class="inner"><h2>Avant de commencer</h2><p class="muted small">Il manque ${miss.length > 1 ? "quelques réglages" : "un réglage"} :</p>
    ${miss.map(k => `<div class="perm"><div class="ic">${items[k][0]}</div><div class="grow"><div class="t">${items[k][1]}</div><div class="d">${items[k][2]}</div></div>
      <button class="act" data-k="${k}">${items[k][3]}</button></div>`).join("")}</div>`, () => {
    document.querySelectorAll("#sheet .act").forEach(b => b.onclick = () => items[b.dataset.k][4]());
  });
}

function showSession() {
  document.body.classList.add("immersive");
  const v = $("#view");
  v.innerHTML = `<div class="session">
      <div id="sTest"></div><div class="head"><span id="sTier"></span><div class="pname" id="sName"></div><div class="platin" id="sLatin"></div></div>
      <div class="stage" id="sStage"></div>
      <div class="sub" id="sStageName"></div>
      <div class="time" id="sTime">--:--</div>
      <div class="bar"><i id="sBar" style="width:0%"></i></div>
      <div class="sub" id="sEnd"></div>
      <div class="chips sounds" id="sSnds">${SOUNDS.map(([k, e, n]) => `<button class="chip sm ${k === S.sound && musicIdx < 0 ? "on" : ""}" data-k="${k}">${e} ${n}</button>`).join("")}</div>
      <div class="music" id="sMusic">${musicButtons()}</div>
      <div class="appgrid">${sessionApps().map(a => `<button class="appb" data-app="${esc(a.pkg)}">
        ${a.icon ? `<img src="${a.icon}" alt="">` : `<span class="noic" style="background:${a.color || "#2F6B4F"}">${esc(a.label[0])}</span>`}<span>${esc(a.label)}</span></button>`).join("")}</div>
      <div class="squote">« ${esc(quoteOfDay()[0])} »</div>
      <button class="quit" id="sQuit">Abandonner…</button>
    </div>`;
  document.querySelectorAll("#sSnds [data-k]").forEach(b => b.onclick = () => {
    if (musicIdx >= 0) { B.spotifyPause(); musicIdx = -1; refreshMusicButtons(); }
    S.sound = b.dataset.k; save(); B.setSound(S.sound, S.volume);
    document.querySelectorAll("#sSnds .chip").forEach(c => c.classList.toggle("on", c === b));
  });
  bindMusicButtons();
  document.querySelectorAll("[data-app]").forEach(b => b.onclick = () => B.openApp(b.dataset.app));
  $("#sQuit").onclick = showAbandon;
  lastDraw = "";
  tick();
  clearInterval(pollTimer);
  pollTimer = setInterval(tick, 1000);
}

let lastDraw = "";
function tick() {
  const s = session();
  if (s.status !== "running") { clearInterval(pollTimer); render(); return; }
  if (!$("#sTime")) { clearInterval(pollTimer); return; }
  const plant = PLANT_BY_ID[s.plantId] || PLANTS[0];
  const now = Date.now(), total = (s.prior + s.minutes) * 60000;
  const doneMs = s.prior * 60000 + (now - s.start);
  const g = Math.min(1, doneMs / total);
  const wilt = 0;
  $("#sTier").innerHTML = tierTag(plant.tier);
  $("#sTest").innerHTML = s.test ? `<div class="testband">🧪 Session test · rien n'est bloqué ni compté</div>` : "";
  $("#sQuit").textContent = s.test ? "Arrêter la session test" : "Abandonner…";
  $("#sName").textContent = g < .9 ? "Plante mystère" : "Elle va bientôt fleurir…";
  $("#sLatin").textContent = "Tu la découvriras à la fin de la session";
  $("#sTime").textContent = fmtClock(s.end - now);
  $("#sBar").style.width = (g * 100).toFixed(1) + "%";
  $("#sEnd").textContent = `Fin à ${hm(s.end)} · ${fmtMin(s.minutes)}${s.prior ? ` (+ ${s.prior} min déjà faites)` : ""}`;
  $("#sStageName").textContent = `${stageName(g)} · ${Math.floor(g * 100)} %`;
  const key = `${s.plantId}|${Math.round(g * 1000)}`;
  if (key !== lastDraw) { lastDraw = key; $("#sStage").innerHTML = drawPlant(plant, g, wilt, { sway: true }); }
}

function showAbandon() {
  const w = S.witness;
  if (session().test) {
    openSheet(`<div class="inner stack"><h2>Arrêter la session test ?</h2>
      <p class="muted" style="margin:0">C'est une session test : pas de SMS, rien n'est compté.</p>
      <button class="btn danger" id="tStop">Arrêter</button><button class="btn ghost" id="tNo">Continuer</button></div>`, () => {
      $("#tNo").onclick = closeSheet;
      $("#tStop").onclick = () => { B.abandon("", ""); closeSheet(); render(); };
    });
    return;
  }
  openSheet(`<div class="inner stack">
    <h2>Abandonner ?</h2>
    <p class="muted" style="margin:0">Ta plante va faner, ta session ne comptera pas, et <b>${esc(w.name || "ton témoin")}</b> recevra un SMS.</p>
    <div class="label">Recopie exactement cette phrase (sans copier-coller) :</div>
    <div class="phrase">${esc(ABANDON_PHRASE)}</div>
    <input class="field" id="abIn" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Tape la phrase ici">
    <button class="btn danger" id="abGo" disabled>Abandonner et laisser faner</button>
    <button class="btn amber" id="abNo">Non, je continue 💪</button></div>`, () => {
    const inp = $("#abIn"), go = $("#abGo");
    inp.addEventListener("paste", e => { e.preventDefault(); toast("Pas de copier-coller 😉"); });
    inp.addEventListener("input", () => { go.disabled = norm(inp.value) !== norm(ABANDON_PHRASE); });
    $("#abNo").onclick = closeSheet;
    go.onclick = () => {
      const s = session();
      const done = Math.floor((Date.now() - s.start) / 60000);
      const msg = `Message automatique de mon appli Cultive : je viens d'abandonner ma session de travail avant la fin (${done} min sur ${s.minutes}). Tu as le droit de me le reprocher !`;
      const r = B.abandon(w.phone, msg);
      closeSheet();
      S._smsResult = r;
      render();
    };
  });
}

function finishSession(s) {
  clearInterval(pollTimer);
  musicIdx = -1;
  const already = S.sessions.some(x => x.start === s.start);
  const plant = PLANT_BY_ID[s.plantId] || PLANTS[0];
  if (already) { B.ackSession(); render(); return; }
  if (s.test) {                                   // session test : rien n'est enregistré
    B.ackSession();
    if (s.status === "done") showTestResult(plant);
    else { toast("Session test arrêtée"); render(); }
    return;
  }
  const ok = s.status === "done";
  const doneMin = ok ? s.minutes : Math.max(0, Math.floor(((s.stopped || Date.now()) - s.start) / 60000));
  const lvBefore = stats().lv.L;
  S.sessions.push({ start: s.start, day: dayKey(s.start), min: doneMin, planned: s.minutes, ok, plant: s.plantId,
    attempts: s.attempts || 0, prior: s.prior || 0 });
  let kind;
  const total = (s.prior || 0) + doneMin;
  const owned = S.garden.some(g => g.id === plant.id && !g.dead);
  if (!ok) {
    S.garden.push({ id: plant.id, t: Date.now(), dead: true });
    S.chain = null; kind = "dead";
  } else if (total >= TIERS[1].min) {
    S.garden.push({ id: plant.id, t: Date.now(), dead: false, min: total });
    S.chain = null; kind = owned ? "again" : "new";
  } else { S.chain = null; kind = "short"; }
  const fresh = checkBadges();
  const lvAfter = stats().lv.L;
  save();
  B.ackSession();
  const sms = S._smsResult; delete S._smsResult;
  showResult(kind, plant, total, fresh, lvAfter > lvBefore ? lvAfter : 0, sms);
}

function burst() {
  const d = document.createElement("div"); d.className = "burst";
  const cols = ["#F2B24C", "#CFE8D8", "#F28DB0", "#FFFFFF", "#8E6CC4"];
  for (let i = 0; i < 60; i++) {
    const x = document.createElement("i");
    x.style.left = Math.random() * 100 + "vw"; x.style.background = cols[i % cols.length];
    x.style.animationDelay = Math.random() * .8 + "s"; x.style.animationDuration = 2 + Math.random() * 1.5 + "s";
    d.appendChild(x);
  }
  document.body.appendChild(d); setTimeout(() => d.remove(), 4000);
}

function showTestResult(plant) {
  document.body.classList.add("immersive");
  B.vibrate(200);
  setTimeout(burst, 150);
  $("#view").innerHTML = `<div class="session result" style="justify-content:center">
    <div class="testband">🧪 Session test</div>
    <div>${tierTag(plant.tier)}</div>
    <div class="stage">${drawPlant(plant, 1, 0, { glow: true })}</div>
    <div class="big">${esc(plant.nom)} a fleuri !</div>
    <p style="opacity:.85;margin:0 0 14px">C'était une session test : rien n'a été ajouté au jardin ni aux statistiques.</p>
    <button class="btn light" id="rHome">Retour</button></div>`;
  $("#rHome").onclick = () => setTab("home");
}

function showResult(kind, plant, total, fresh, newLevel, sms) {
  document.body.classList.add("immersive");
  const w = S.witness;
  let title, text, art;
  if (kind === "dead") {
    title = "Ta plante a fané… 🥀";
    text = sms === "ok" ? `Un SMS a été envoyé à ${esc(w.name)}.` :
      `Le SMS à ${esc(w.name)} n'a pas pu partir (${esc(sms || "?")}). Vérifie les réglages.`;
    art = drawPlant(plant, .8, 1, { dead: true });
  } else if (kind === "short") {
    title = "Session terminée"; text = `${fmtMin(total)} de travail. Il faut ${fmtMin(TIERS[1].min)} pour qu'une plante fleurisse.`;
    art = drawPlant(plant, .4, 0);
  } else {
    title = kind === "new" ? `${plant.nom} a fleuri !` : `${plant.nom} a refleuri !`;
    text = kind === "new" ? `Nouvelle espèce dans ton jardin 🎉 (${fmtMin(total)} de travail)` : `Un de plus pour ton jardin (${fmtMin(total)} de travail).`;
    art = drawPlant(plant, 1, 0, { glow: true });
    B.vibrate(200);
    setTimeout(burst, 150);
  }
  const extras = [];
  if (newLevel) extras.push(`⭐ Niveau ${newLevel} atteint : ${levelInfo(stats().xp).title} !`);
  fresh.forEach(b => extras.push(`Trophée débloqué : ${b}`));
  $("#view").innerHTML = `<div class="session result" style="justify-content:center">
    ${kind !== "dead" && kind !== "short" ? `<div>${tierTag(plant.tier)}</div>` : ""}
    <div class="stage">${art}</div>
    <div class="big">${title}</div>
    <p style="opacity:.85;margin:0 0 14px">${text}</p>
    ${extras.map(x => `<div class="card" style="background:rgba(255,255,255,.1);color:#fff;box-shadow:none;padding:12px;margin-bottom:8px;font-weight:700">${esc(x)}</div>`).join("")}
    ${kind === "new" || kind === "again" ? `<button class="btn amber" id="rFiche">🌿 Découvrir sa fiche</button>` : ""}
    <button class="btn light" id="rHome">${kind === "dead" ? "Recommencer" : "Retour"}</button></div>`;
  const f = $("#rFiche"); if (f) f.onclick = () => { setTab("garden"); openFiche(plant.id); };
  $("#rHome").onclick = () => setTab("home");
}

let appsCache = null;
function sessionApps() {
  if (!appsCache) { try { appsCache = JSON.parse(B.allowedApps()); } catch (e) { appsCache = []; } }
  return appsCache;
}

// ═════════════════════════ Musique (Spotify en arrière-plan) ═════════════════════════
let musicIdx = -1;            // morceau en cours (-1 : aucun)
function musicList() { return (S.music || []).filter(m => m && m.uri); }
function musicButtons() {
  const list = (S.music || []).map((m, i) => [m, i]).filter(([m]) => m && m.uri);
  if (!list.length) return `<button class="addmusic" id="sAddMusic">🎵 Ajouter ta musique Spotify</button>`;
  return list.map(([m, i]) => `<button class="mbtn ${i === musicIdx ? "on" : ""}" data-i="${i}">
      ${m.image ? `<img src="${esc(m.image)}" alt="">` : `<span class="ph">🎵</span>`}
      <span class="t">${esc(m.title)}</span><span class="pp">${i === musicIdx ? "⏸" : "▶"}</span></button>`).join("");
}
function refreshMusicButtons() {
  const el = $("#sMusic"); if (!el) return;
  el.innerHTML = musicButtons(); bindMusicButtons();
  document.querySelectorAll("#sSnds .chip").forEach(c => c.classList.toggle("on", musicIdx < 0 && c.dataset.k === S.sound));
}
function bindMusicButtons() {
  const add = $("#sAddMusic"); if (add) add.onclick = openMusicEditor;
  document.querySelectorAll("#sMusic .mbtn").forEach(b => b.onclick = () => {
    const i = +b.dataset.i;
    if (i === musicIdx) {                       // pause : on revient à l'ambiance choisie
      B.spotifyPause(); musicIdx = -1; B.setSound(S.sound, S.volume);
    } else {
      musicIdx = i; B.setSound("aucun", S.volume); B.spotifyPlay(S.music[i].uri);
      toast("🎵 " + S.music[i].title);
    }
    refreshMusicButtons();
  });
}
window.onSpotify = st => {
  if (st === "connected") { S.lastSpotifyError = ""; save(); toast("Spotify connecté ✅"); if (sheetOpen() && $("#mConnect")) openMusicEditor(); return; }
  if (st === "playing") { S.lastSpotifyError = ""; save(); return; }
  if (String(st).startsWith("error")) {
    musicIdx = -1; refreshMusicButtons();
    const low = String(st).toLowerCase();
    let why = "Ouvre Spotify une fois, puis réessaie.";
    if (low.includes("notinstalled") || low.includes("not installed")) why = "Spotify n'est pas installé.";
    else if (low.includes("premium")) why = "Il faut Spotify Premium.";
    else if (low.includes("auth") || low.includes("userNotAuthorized".toLowerCase())) why = "Autorise Cultive dans Réglages → Ma musique → Connecter Spotify.";
    const raw = String(st).replace(/^error:\s*/, "").slice(0, 140);
    S.lastSpotifyError = raw; save();
    toast("Spotify : " + why + (raw ? "\n(" + raw + ")" : ""), 9000);
  }
};

let musicSlot = -1;
function openMusicEditor() {
  const slots = [];
  for (let i = 0; i < MUSIC_SLOTS; i++) slots.push((S.music || [])[i] || null);
  openSheet(`<div class="inner stack"><h2>Ma musique 🎵</h2>
    <p class="small muted" style="margin:0">Dans Spotify, sur un morceau (ou une playlist) : <b>⋮ → Partager → Copier le lien</b>, puis touche <b>Coller</b> sur une place. Change-les quand tu veux.</p>
    ${slots.map((m, i) => `<div class="slot">
      ${m ? `${m.image ? `<img src="${esc(m.image)}" alt="">` : `<span class="ph">🎵</span>`}<div class="grow"><div class="t">${esc(m.title)}</div><div class="d">${m.type === "playlist" ? "Playlist" : m.type === "album" ? "Album" : "Morceau"}</div></div>
        <button class="act ghosty" data-clear="${i}">Retirer</button>`
      : `<span class="ph empty">${i + 1}</span><div class="grow"><div class="t muted">Place libre</div></div>`}
      <button class="act" data-paste="${i}">Coller</button></div>`).join("")}
    <div class="label">Ou colle le lien ici :</div>
    <div class="row"><input class="field grow" id="mLink" placeholder="https://open.spotify.com/…"><button class="act" id="mAdd">Ajouter</button></div>
    <button class="btn ghost" id="mConnect">Connecter Spotify (à faire une fois)</button>
    ${S.lastSpotifyError ? `<div class="help">Dernière erreur Spotify : <b>${esc(S.lastSpotifyError)}</b></div>` : ""}</div>`, () => {
    document.querySelectorAll("[data-paste]").forEach(b => b.onclick = () => {
      const t = B.clipboard();
      if (!t || !/spotify/i.test(t)) { toast("Copie d'abord un lien Spotify"); return; }
      musicSlot = +b.dataset.paste; toast("Recherche du morceau…"); B.spotifyResolve(t);
    });
    document.querySelectorAll("[data-clear]").forEach(b => b.onclick = () => {
      const i = +b.dataset.clear; S.music[i] = null; save(); if (musicIdx === i) musicIdx = -1; openMusicEditor(); refreshMusicButtons();
    });
    $("#mAdd").onclick = () => {
      const t = $("#mLink").value.trim();
      if (!/spotify/i.test(t)) { toast("Ce n'est pas un lien Spotify"); return; }
      let i = slots.findIndex(x => !x); if (i < 0) i = MUSIC_SLOTS - 1;
      musicSlot = i; toast("Recherche du morceau…"); B.spotifyResolve(t);
    };
    $("#mConnect").onclick = () => B.spotifyConnect();
  });
}
window.onSpotifyResolved = o => {
  if (!o || !o.uri) { toast("Lien Spotify non reconnu"); return; }
  if (musicSlot < 0) return;
  S.music = S.music || [];
  S.music[musicSlot] = { uri: o.uri, type: o.type || "track", title: o.title || "Ma musique", image: o.image || "" };
  musicSlot = -1; save();
  toast("Ajouté : " + S.music.filter(Boolean).slice(-1)[0].title);
  if (sheetOpen()) openMusicEditor();
  refreshMusicButtons();
  if (tab === "home" && !$(".session")) { const v = $(".musicsum"); if (v) render(); }
};

// ═════════════════════════ Jardin ═════════════════════════
function viewGarden() {
  const st = stats();
  const counts = {};
  S.garden.filter(g => !g.dead).forEach(g => counts[g.id] = (counts[g.id] || 0) + 1);
  let html = `<div class="page"><h1>Mon jardin</h1>
    <div class="gardenhead">
      <div class="card"><div class="stat"><div class="v">${st.species.size}<span class="muted" style="font-size:14px"> / ${PLANTS.length}</span></div><div class="k">espèces</div></div></div>
      <div class="card"><div class="stat"><div class="v">${st.plants}</div><div class="k">plantes</div></div></div>
      <div class="card"><div class="stat"><div class="v">${st.dead}</div><div class="k">fanées 🥀</div></div></div>
    </div>`;
  for (const t of [1, 2, 3, 4, 5]) {
    const list = PLANTS.filter(p => p.tier === t);
    const got = list.filter(p => counts[p.id]).length;
    html += `<div class="tier-head"><div class="t"><span class="dot" style="background:${TIERS[t].couleur}"></span>${TIERS[t].nom}s</div>
      <span class="small muted">${got} / ${list.length} · sessions de ${fmtMin(TIERS[t].min)} et +</span></div><div class="grid">`;
    for (const p of list) {
      const n = counts[p.id] || 0;
      html += `<button class="tile ${n ? "" : "locked"}" data-id="${p.id}">${n > 1 ? `<span class="x">×${n}</span>` : ""}
        ${n ? drawPlant(p, 1, 0) : mysterySvg()}<div class="n">${n ? esc(p.nom) : "Inconnue"}</div></button>`;
    }
    html += `</div>`;
  }
  return html + `</div>`;
}
function bindGarden() {
  document.querySelectorAll(".tile").forEach(b => b.onclick = () => openFiche(b.dataset.id));
}

/** Plante pas encore découverte : un pot de terre et un point d'interrogation, sans rien révéler. */
function mysterySvg() {
  return `<svg viewBox="0 0 200 240" class="plant-svg"><ellipse cx="100" cy="237" rx="44" ry="4.5" fill="#000" opacity=".06"/>
    <path d="M62 202 L70 234 Q71 237 75 237 L125 237 Q129 237 130 234 L138 202 Z" fill="#CFC8B6"/>
    <rect x="56" y="192" width="88" height="12" rx="4" fill="#D9D2C0"/><ellipse cx="100" cy="195" rx="40" ry="3.2" fill="#A89F8A"/>
    <text x="100" y="150" text-anchor="middle" font-family="Georgia, serif" font-size="96" font-weight="700" fill="#C9C1AC">?</text></svg>`;
}
const wikiCache = {};
function openFiche(id) {
  const p = PLANT_BY_ID[id];
  const mine = S.garden.filter(g => g.id === id && !g.dead);
  if (!mine.length) {
    openSheet(`<div class="fiche-hero">${mysterySvg()}</div>
      <div class="inner center stack"><h2>Plante encore inconnue</h2>${tierTag(p.tier)}
      <p class="muted">Pour découvrir les plantes ${TIERS[p.tier].nom.toLowerCase()}s, fais une session de <b>${fmtMin(TIERS[p.tier].min)}</b>${p.tier < 5 ? ` à <b>${fmtMin(TIERS[p.tier + 1].min - 1)}</b>` : " ou plus"}. Elles arrivent dans l'ordre, une nouvelle à chaque session réussie.</p></div>`);
    return;
  }
  const first = Math.min(...mine.map(g => g.t));
  openSheet(`<div class="fiche-hero">${drawPlant(p, 1, 0)}</div>
    <div class="inner">
      <div class="row between"><div class="grow"><div class="fiche-title">${esc(p.nom)}</div><div class="fiche-latin">${esc(p.latin)}</div></div>${tierTag(p.tier)}</div>
      <div class="meta"><span>🌿 ${esc(p.famille)}</span><span>🌍 ${esc(p.origine)}</span></div>
      <div class="photo" id="photo"><div class="wait">Chargement de la photo…</div></div>
      <p class="desc">${esc(p.desc)}</p>
      <div class="card flat" style="margin-top:14px"><h3 style="margin-bottom:6px">Le savais-tu ?</h3>
        <ul class="facts">${p.faits.map(f => `<li><b>✦</b><span>${esc(f)}</span></li>`).join("")}</ul></div>
      <div class="card flat"><h3 style="margin-bottom:12px">Au jardin</h3>
        <dl class="kv"><dt>☀️ Exposition</dt><dd>${esc(p.culture.expo)}</dd><dt>🪴 Sol</dt><dd>${esc(p.culture.sol)}</dd><dt>🌸 Floraison</dt><dd>${esc(p.culture.floraison)}</dd></dl></div>
      <p class="small muted center">Cultivée ${mine.length} fois · première fois le ${longDate(first)}</p>
    </div>`, () => loadPhoto(p));
}
function loadPhoto(p) {
  const show = data => {
    const el = $("#photo");
    if (!el) return;
    const src = data && (data.originalimage && data.originalimage.width < 1400 ? data.originalimage.source : data.thumbnail && data.thumbnail.source);
    if (!src) { el.innerHTML = `<div class="wait">Photo indisponible (pas de connexion ?)</div>`; return; }
    const big = src.replace(/\/(\d+)px-/, "/800px-");
    el.innerHTML = `<img src="${esc(big)}" alt="${esc(p.nom)}" onerror="this.onerror=null;this.src='${esc(src)}'"><div class="cap">Photo : Wikipédia</div>`;
  };
  if (wikiCache[p.wiki] !== undefined) { show(wikiCache[p.wiki]); return; }
  window.onWiki = (title, data) => { wikiCache[title] = data; if (title === p.wiki) show(data); };
  B.wiki(p.wiki);
}

// ═════════════════════════ Progrès ═════════════════════════
function chart7(byDay) {
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
  const vals = days.map(d => byDay[dayKey(d.getTime())] || 0);
  const max = Math.max(60, ...vals);
  const W = 320, H = 150, bw = 30, gap = (W - bw * 7) / 6;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}">`;
  vals.forEach((v, i) => {
    const h = Math.max(3, v / max * (H - 42)), x = i * (bw + gap), y = H - 22 - h;
    const today = i === 6;
    s += `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="8" fill="${today ? "#F2B24C" : "#2F6B4F"}" opacity="${v ? 1 : .2}"/>`;
    if (v) s += `<text x="${x + bw / 2}" y="${y - 5}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1F2A24">${v >= 60 ? (v / 60).toFixed(1).replace(".0", "") + "h" : v}</text>`;
    s += `<text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle" font-size="11" fill="#6B7A71">${DAYS[days[i].getDay()]}</text>`;
  });
  return s + `</svg>`;
}
function viewProgress() {
  const st = stats(), lv = st.lv;
  const rate = st.ok + st.ko ? Math.round(st.ok / (st.ok + st.ko) * 100) : 0;
  const recordPct = st.record ? Math.min(100, st.week / st.record * 100) : 0;
  return `<div class="page"><h1 style="margin-bottom:14px">Progrès</h1>
    <div class="card"><div class="level"><div class="num">${lv.L}</div><div class="grow">
      <div class="small muted">Niveau ${lv.L}</div><div style="font-family:var(--serif);font-size:21px;font-weight:600">${lv.title}</div>
      <div class="bar amber" style="margin-top:8px"><i style="width:${lv.into / lv.need * 100}%"></i></div>
      <div class="small muted" style="margin-top:5px">${fmtMin(lv.need - lv.into)} de travail réussi avant le niveau ${lv.L + 1}</div></div></div></div>
    <div class="card"><div class="row between"><h3>Record à battre</h3><span class="small muted">semaine en cours</span></div>
      <div class="row between" style="margin:12px 0 8px"><div><div style="font-size:26px;font-weight:800">${fmtMin(st.week)}</div><div class="small muted">cette semaine</div></div>
      <div style="text-align:right"><div style="font-size:20px;font-weight:800;color:#C98E0E">🏆 ${st.record ? fmtMin(st.record) : "—"}</div>
      <div class="small muted">${st.recordWeek ? "semaine du " + longDate(new Date(st.recordWeek + "T12:00").getTime()) : "pas encore de record"}</div></div></div>
      <div class="bar amber"><i style="width:${recordPct}%"></i></div></div>
    <div class="card"><h3 style="margin-bottom:10px">7 derniers jours</h3>${chart7(st.byDay)}</div>
    <div class="card" id="lostCard"><h3>Temps perdu aujourd'hui</h3><div id="lostBody" style="margin-top:10px"></div></div>
    <div class="card"><h3 style="margin-bottom:12px">En chiffres</h3>
      <div class="stats3">
        <div class="stat"><div class="v">${fmtMin(st.total)}</div><div class="k">au total</div></div>
        <div class="stat"><div class="v">${st.ok}</div><div class="k">sessions réussies</div></div>
        <div class="stat"><div class="v">${rate} %</div><div class="k">de réussite</div></div>
        <div class="stat"><div class="v">🔥 ${st.streak}</div><div class="k">jours de suite</div></div>
        <div class="stat"><div class="v">${st.bestStreak}</div><div class="k">meilleure série</div></div>
        <div class="stat"><div class="v">${fmtMin(st.longest)}</div><div class="k">plus longue session</div></div>
      </div></div>
    <h2 style="margin:22px 4px 12px">Trophées <span class="muted" style="font-size:15px">${Object.keys(S.badges).length} / ${BADGES.length}</span></h2>
    <div class="badges">${BADGES.map(([id, e, t, d]) => `<div class="badge ${S.badges[id] ? "" : "off"}"><div class="e">${e}</div><div class="t">${t}</div><div class="d">${d}</div></div>`).join("")}</div>
  </div>`;
}
function bindProgress() {
  const li = lostInfo(), st = stats(), el = $("#lostBody");
  if (!li.ok) {
    el.innerHTML = `<p class="small muted" style="margin:0 0 10px">Cultive peut mesurer le temps passé sur les applis qui ne servent pas à travailler (tout sauf Claude, Chrome, Messages, Téléphone, WhatsApp et Horloge).</p>
      <button class="btn ghost" id="u">Autoriser l'accès à l'utilisation</button>`;
    $("#u").onclick = () => B.openUsage();
    return;
  }
  const lost = Math.round(li.lostMs / 60000), earned = Math.floor(st.today / 2);
  el.innerHTML = `<div class="stats3" style="grid-template-columns:1fr 1fr">
      <div class="stat"><div class="v" style="color:var(--red)">${fmtMin(lost)}</div><div class="k">perdus sur d'autres applis</div></div>
      <div class="stat"><div class="v" style="color:var(--green)">${fmtMin(earned)}</div><div class="k">de loisirs mérités<br>(1 min pour 2 min de travail)</div></div></div>
    ${li.top.length ? `<div class="apps-lost" style="margin-top:12px">${li.top.map(a => `<div class="row between"><span>${esc(a.label)}</span><b>${fmtMin(a.ms / 60000)}</b></div>`).join("")}</div>` : ""}`;
}

// ═════════════════════════ Réglages ═════════════════════════
const ALLOWED_LABELS = ["Claude", "Chrome", "Messages", "Téléphone", "WhatsApp", "Horloge", "Appareil photo"];
function permRows() {
  const p = perms();
  const rows = [
    ["🔒", "Mode prison", "Bloque les autres applis pendant tes sessions (service d'accessibilité).", p.accessibility, "accessibility"],
    ["✉️", "SMS au témoin", "Pour prévenir ton témoin si tu abandonnes.", p.sms, "sms"],
    ["🔔", "Notifications", "Compte à rebours et fin de session.", p.notif, "notif"],
    ["📊", "Temps perdu", "Mesurer le temps passé sur les autres applis.", p.usage, "usage"],
    ["🔋", "Batterie sans restriction", "Évite que le téléphone coupe Cultive en arrière-plan.", p.battery, "battery"],
  ];
  return rows.map(([ic, t, d, ok, k]) => `<div class="perm"><div class="ic">${ic}</div><div class="grow"><div class="t">${t}</div><div class="d">${d}</div></div>
    ${ok ? `<span class="ok">✓</span>` : `<button class="act" data-perm="${k}">Activer</button>`}</div>`).join("");
}
function bindPermButtons(root = document) {
  root.querySelectorAll("[data-perm]").forEach(b => b.onclick = () => {
    const k = b.dataset.perm;
    if (k === "accessibility") showAccessHelp();
    else if (k === "sms") B.requestSms();
    else if (k === "notif") B.requestNotif();
    else if (k === "usage") B.openUsage();
    else if (k === "battery") B.openBattery();
  });
}
function showAccessHelp() {
  openSheet(`<div class="inner stack"><h2>Activer le mode prison</h2>
    <div class="help">Dans l'écran qui va s'ouvrir :<ol>
      <li>Touche <b>Applications installées</b> (ou « Services installés »).</li>
      <li>Choisis <b>Cultive – mode prison</b> et active-le.</li></ol></div>
    <div class="help">Si l'interrupteur est grisé (« paramètre restreint ») :<ol>
      <li>Ouvre les infos de l'appli Cultive (bouton ci-dessous).</li>
      <li>Touche les <b>⋮</b> en haut à droite → <b>Autoriser les paramètres restreints</b>.</li>
      <li>Reviens activer le mode prison.</li></ol></div>
    <button class="btn primary" id="ax">Ouvrir l'accessibilité</button>
    <button class="btn ghost" id="ai">Infos de l'appli Cultive</button></div>`, () => {
    $("#ax").onclick = () => { closeSheet(); B.openAccessibility(); };
    $("#ai").onclick = () => { closeSheet(); B.openAppSettings(); };
  });
}
function viewSettings() {
  const w = S.witness;
  return `<div class="page"><h1 style="margin-bottom:14px">Réglages</h1>
    <div class="card stack"><h3>Mon témoin</h3>
      <p class="small muted" style="margin:6px 0 0">Il reçoit un SMS automatique si tu abandonnes une session. Le témoin ne peut pas être désactivé : tu peux seulement changer de personne.</p>
      <input class="field" id="wName" placeholder="Nom (ex. Maman)" value="${esc(w.name)}">
      <input class="field" id="wPhone" type="tel" placeholder="Numéro de téléphone" value="${esc(w.phone)}">
      <button class="btn ghost" id="wPick">📇 Choisir dans mes contacts</button>
      <button class="btn ghost" id="wTest">✉️ Envoyer un SMS de test</button></div>
    <div class="card"><h3>Autorisations</h3><div id="perms">${permRows()}</div></div>
    <div class="card stack"><h3>Ma musique (Spotify)</h3>
      <div class="musicsum">${musicList().length ? musicList().map(m => `<span>🎵 ${esc(m.title)}</span>`).join("") : `<span class="empty">Aucun morceau choisi</span>`}</div>
      <button class="btn ghost" id="setMusic">🎵 Choisir mes morceaux</button></div>
    <div class="card stack"><h3>Ambiance sonore</h3>
      <div class="chips" id="setSnd">${SOUNDS.map(([k, e, n]) => `<button class="chip sm ${k === S.sound ? "on" : ""}" data-k="${k}">${e} ${n}</button>`).join("")}</div>
      <div class="label">Volume</div><input type="range" id="vol" min="0" max="1" step="0.05" value="${S.volume}"></div>
    <div class="card stack"><h3>Applis autorisées pendant une session</h3>
      <div class="applist">${ALLOWED_LABELS.map(a => `<span>${a}</span>`).join("")}</div>
      <p class="small muted" style="margin:0">Tout le reste est bloqué jusqu'à la fin de la session, y compris l'écran d'accueil du téléphone : tu reviens toujours sur la page de session. Les appels restent possibles.</p></div>
    <div class="card stack"><h3>Phrase d'abandon</h3><div class="phrase">${esc(ABANDON_PHRASE)}</div></div>
    <p class="small muted center">Cultive · version ${esc(B.version())}</p></div>`;
}
function bindSettings() {
  const saveW = () => { S.witness = { name: $("#wName").value.trim() || "Mon témoin", phone: $("#wPhone").value.trim() }; save(); };
  $("#wName").onchange = saveW; $("#wPhone").onchange = saveW;
  $("#wPick").onclick = () => B.pickContact();
  $("#wTest").onclick = () => {
    saveW();
    if (!S.witness.phone) { toast("Entre d'abord un numéro"); return; }
    if (!perms().sms) { B.requestSms(); return; }
    const r = B.sendSms(S.witness.phone, "Petit test de mon appli Cultive : si j'abandonne une session de travail, tu recevras un message comme celui-ci. 🌱");
    toast(r === "ok" ? `SMS de test envoyé à ${S.witness.name}` : "Échec de l'envoi : " + r);
  };
  bindPermButtons($("#perms"));
  $("#setMusic").onclick = openMusicEditor;
  document.querySelectorAll("#setSnd [data-k]").forEach(b => b.onclick = () => {
    S.sound = b.dataset.k; save();
    document.querySelectorAll("#setSnd .chip").forEach(c => c.classList.toggle("on", c === b));
    B.setSound(S.sound, S.volume);
    if (S.sound !== "aucun") { B.previewSound(S.sound, S.volume); stopPreviewSoon(6000); } else B.stopPreview();
  });
  $("#vol").oninput = e => { S.volume = +e.target.value; B.setSound(S.sound, S.volume); };
  $("#vol").onchange = () => { save(); if (S.sound !== "aucun") { B.previewSound(S.sound, S.volume); stopPreviewSoon(4000); } };
}
window.onContactPicked = (name, number) => {
  if (!number) return;
  S.witness = { name: name || S.witness.name, phone: number }; save();
  render(); toast(`Témoin : ${S.witness.name}`);
};

// ═════════════════════════ Premier lancement ═════════════════════════
let setupStep = 0;
function viewSetup() {
  document.body.classList.add("immersive");
  const w = S.witness;
  const steps = [
    `<div class="center" style="padding-top:20px">
       <div style="max-width:220px;margin:0 auto">${drawPlant(PLANTS[0], .17, 0, { glow: true })}</div>
       <h1 style="margin-top:6px">Cultive</h1>
       <p class="muted" style="font-size:16.5px;line-height:1.5">Chaque session de travail fait pousser une plante.<br>Pendant la session, les applis qui distraient sont bloquées.<br>Si tu abandonnes, ta plante fane… et ton témoin est prévenu.</p>
       <p class="muted small">40 espèces à collectionner, des plus communes aux plus légendaires.</p>
       <button class="btn primary" id="next">Commencer</button></div>`,
    `<div class="stack" style="padding-top:10px"><h1>Ton témoin 👀</h1>
       <p class="muted" style="line-height:1.5">Si tu abandonnes une session, il ou elle recevra automatiquement un SMS. Tu pourras changer de personne plus tard, mais pas désactiver l'envoi.</p>
       <input class="field" id="wName" placeholder="Nom" value="${esc(w.name)}">
       <input class="field" id="wPhone" type="tel" placeholder="Numéro de téléphone" value="${esc(w.phone)}">
       <button class="btn ghost" id="wPick">📇 Choisir dans mes contacts</button>
       <button class="btn primary" id="next">Continuer</button></div>`,
    `<div class="stack" style="padding-top:10px"><h1>Autorisations</h1>
       <p class="muted" style="line-height:1.5">Les deux premières sont indispensables pour lancer une session.</p>
       <div class="card" style="padding:4px 16px">${permRows()}</div>
       <button class="btn primary" id="next">C'est parti 🌱</button></div>`,
  ];
  return `<div class="page" style="padding:10px 4px">${steps[setupStep]}
    <div class="center small muted" style="margin-top:14px">${setupStep + 1} / 3</div></div>`;
}
function bindSetup() {
  const nx = $("#next");
  if (setupStep === 1) {
    $("#wPick").onclick = () => B.pickContact();
    nx.onclick = () => {
      const phone = $("#wPhone").value.trim();
      if (!phone) { toast("Indique le numéro de ton témoin"); return; }
      S.witness = { name: $("#wName").value.trim() || "Mon témoin", phone }; save();
      setupStep = 2; render();
    };
    return;
  }
  if (setupStep === 2) {
    bindPermButtons();
    nx.onclick = () => { S.onboarded = true; save(); setTab("home"); };
    return;
  }
  nx.onclick = () => { setupStep++; render(); };
}

// ═════════════════════════ Feuille (fenêtre du bas) ═════════════════════════
function openSheet(html, after) {
  const sh = $("#sheet");
  sh.innerHTML = `<div class="grab"></div>${html}`;
  sh.scrollTop = 0;
  $("#overlay").classList.add("on"); sh.classList.add("on");
  if (after) after();
}
function closeSheet() {
  $("#overlay").classList.remove("on"); $("#sheet").classList.remove("on");
}
$("#overlay").onclick = closeSheet;
const sheetOpen = () => $("#sheet").classList.contains("on");

// ═════════════════════════ Événements venus d'Android ═════════════════════════
window.goBack = () => {
  if (sheetOpen()) { closeSheet(); return true; }
  if (!S.onboarded && setupStep > 0) { setupStep--; render(); return true; }
  if (session().status === "running") return true;   // pendant une session, on reste sur la page de session
  if (tab !== "home") { setTab("home"); return true; }
  return false;
};
window.onResumeApp = () => {
  if (sheetOpen() && $("#sheet .act")) {           // rafraîchir la liste « Avant de commencer »
    const miss = missingForSession();
    if (!miss.length) { closeSheet(); toast("Tout est prêt ✅"); } else showMissing(miss);
  }
  const s = session();
  if (s.status === "running") { if (!$("#sTime")) showSession(); return; }
  if (!$(".result") && !$(".session")) render();
  else if (s.status === "done" || s.status === "abandoned") render();
};
window.onQuick = () => { };

// ═════════════════════════ Démarrage ═════════════════════════
if (!(S.duration >= 1)) S.duration = 30;
if (!SOUNDS.some(([k]) => k === S.sound)) S.sound = "video";
if (!Array.isArray(S.music)) S.music = [];
if (!S.volFix) { S.volume = 1; S.volFix = 1; }   // son plus fort par défaut (v5)
render();
B.takeQuick();
pushWidget();
