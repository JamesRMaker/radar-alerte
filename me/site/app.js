/* ME Gestion (SAS Médical Esthetic) — interface */
(function () {
  'use strict';
  const A = window.Android || null;          // pont avec le téléphone (absent dans un navigateur)
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const fmt0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur = v => fmt.format(v || 0);
  const eur0 = v => fmt0.format(v || 0);
  const dfr = d => d ? d.split('-').reverse().join('/') : '';
  const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const COURTS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const auj = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ------------------------------------------------------------------ données
  let D = null;
  function vierge() {
    // version 50 : aucune des corrections faites pour les anciennes données de CMEP Gestion ne s'applique ici
    return { version: 50, ops: [], docs: [], regles: {}, ventes: [], redevances: { mois: {} }, machines: [],
      reglages: { societe: 'SAS Médical Esthetic', debutExercice: 1, fisc: {}, dext: 'stephanie.beaujouan.meical.esthetic@dext.cc', beneficiaires: BENEF_DEFAUT() } };
  }
  function charger() {
    let t = '';
    try { t = A ? A.charger() : (localStorage.getItem('me') || ''); } catch (e) { }
    try { D = t ? JSON.parse(t) : vierge(); } catch (e) { D = vierge(); }
    const v = vierge();
    D.ops = D.ops || []; D.docs = D.docs || []; D.regles = D.regles || {}; D.noms = D.noms || {};
    D.reglages = Object.assign(v.reglages, D.reglages || {});
    D.reglages.fisc = D.reglages.fisc || {};
    if (D.reglages.dext === undefined) D.reglages.dext = '';
    // plus d'opérations « à classer » : une sortie est une dépense, une entrée une recette
    D.ops.forEach(o => { if (!o.cat || o.cat === 'aclasser') o.cat = o.amount > 0 ? 'autre_rec' : 'divers_dep'; });
    D.ventes = D.ventes || []; D.machines = D.machines || [];
    D.redevances = D.redevances || { mois: {} }; D.redevances.mois = D.redevances.mois || {};
    if (!D.reglages.beneficiaires || !D.reglages.beneficiaires.length) D.reglages.beneficiaires = BENEF_DEFAUT();
    alignerTout();
    const nr = supprimerRecapsFree();
    const vf = verifierFree();
    if (nr && !vf.defaits) enregistrer();
    if (vf.defaits) enregistrer();
    const nn = nommerAssurances();
    if (nn) enregistrer();
    normaliserComptes();
    reperageDocsAutre();
    rangerRCM();
    rangerRedevances();
    // soldes dus au 31/12/2025 selon le comptable (cabinet ASF, 12/03/2026), si pas déjà saisis
    if (!D.soldes2025 && Array.isArray(D.reglages.beneficiaires)) {
      const S = { redev_cmep: 3462.93, redev_rm: 1060.86 };
      D.reglages.beneficiaires.forEach(b => { if (S[b.cat] && !(+b.soldeInitial) && !b.depuis) { b.soldeInitial = S[b.cat]; b.depuis = '2026-01'; } });
      D.soldes2025 = true; enregistrer();
    }
  }
  /** Redevances : les virements « REDEVANCE ESTH » vont au Dr Mebrouk, pas au Groupe CMEP (vérifié à chaque ouverture). */
  function rangerRedevances() {
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel || o.cat !== 'redev_cmep') return;
      if (L.categoriser(o.label, o.amount, {}) === 'redev_rm') { o.cat = 'redev_rm'; n++; }
    });
    if (n) { enregistrer(); setTimeout(() => bulle(n + ' versement' + (n > 1 ? 's' : '') + ' « Redevance esth » rangé' + (n > 1 ? 's' : '') + ' dans Redevances Dr Mebrouk', 5000), 3500); }
  }
  /** Un même compte lu tantôt avec l'IBAN, tantôt avec le seul numéro : ramené à un seul numéro (à chaque ouverture). */
  function normaliserComptes() {
    let n = 0;
    D.ops.forEach(o => { if (o.compte) { const c = L.normCompte(o.compte); if (c !== o.compte) { o.compte = c; n++; } } });
    (D.releves || []).forEach(p => { if (p.compte) { const c = L.normCompte(p.compte); if (c !== p.compte) { p.compte = c; n++; } } });
    if (D.relevesOk) Object.keys(D.relevesOk).forEach(k => { const i = k.lastIndexOf('|'); const c = L.normCompte(k.slice(0, i)) ; const nk = c + k.slice(i); if (nk !== k) { D.relevesOk[nk] = D.relevesOk[k]; delete D.relevesOk[k]; n++; } });
    if (n) enregistrer();
  }
  /** Prélèvements DGFIP « RCM » (2777) : impôt retenu sur les dividendes → rangés dans Dividendes (vérifié à chaque ouverture). */
  function rangerRCM() {
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel || o.cat === 'dividendes' || !L.estPrelevementDividendes(o.label, o.amount)) return;
      o.cat = 'dividendes';
      if (!o.nom) { o.nom = 'Prélèvement sur dividendes (2777)'; o.nomAuto = true; }
      n++;
    });
    if (n) { enregistrer(); setTimeout(() => bulle(n + ' prélèvement' + (n > 1 ? 's' : '') + ' DGFIP « RCM » rangé' + (n > 1 ? 's' : '') + ' dans Dividendes (impôt retenu sur les dividendes versés)', 5000), 3000); }
  }
  /** Nouvelles catégories (Médicale Esthetic, formations, Hellodoc, mutuelles…) appliquées aux lignes déjà là. */
  function reclasserSociete() {
    if ((D.version || 1) >= 4) return;
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel) return;
      const c = L.categorieSociete(o.label, o.amount);
      if (c && c !== o.cat) { o.cat = c; n++; }
    });
    D.version = 4;
  }
  function corrigerRemises() {
    if ((D.version || 1) >= 8) return;
    let n = 0;
    D.ops.forEach(o => {
      if (o.amount > 0 && !o.manuel && o.cat === 'autre_rec' && L.toujoursRecette(o.label)) o.cat = 'hon_pat';
      if (o.amount < 0 && !o.sensCorrige && L.toujoursRecette(o.label)) {
        o.amount = -o.amount; o.sensCorrige = true;
        if (!o.manuel || L.CAT[o.cat] && L.CAT[o.cat].type === 'dep') o.cat = L.categoriser(o.label, o.amount, D.regles);
        n++;
      }
    });
    D.version = 8;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' opération' + (n > 1 ? 's' : '') + ' mal lue' + (n > 1 ? 's' : '') + ' remise' + (n > 1 ? 's' : '') + ' en recettes (remises, Dr Mebrouk)', 4500), 1800);
  }
  /** Rangée dans une catégorie de recettes, une ligne lue en sortie est en fait une entrée (relevé mal lu). */
  function alignerSurCategorie(o) {
    const c = L.CAT[o.cat];
    if (c && c.type === 'rec' && o.amount < 0) { o.amount = -o.amount; o.sensCorrige = !o.sensCorrige; return true; }
    return false;
  }
  function reclasserTresorerie() {
    if ((D.version || 1) >= 10) return;
    let n = 0;
    D.ops.forEach(o => { if (!o.manuel && o.cat !== 'treso_rec' && L.tresorerieRecue(o.label, o.amount)) { o.cat = 'treso_rec'; n++; } });
    D.version = 10;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' virement' + (n > 1 ? 's' : '') + ' de Groupe CMEP rangé' + (n > 1 ? 's' : '') + ' en mouvements de trésorerie reçus', 4500), 3000);
  }
  function reclasserModjo() {
    if ((D.version || 1) >= 11) return;
    let n = 0;
    D.ops.forEach(o => { if (!o.manuel && o.amount < 0 && o.cat !== 'postures' && /MODJO/.test(L.sansAccents(o.label).toUpperCase())) { o.cat = 'postures'; n++; } });
    D.version = 11;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' dépense' + (n > 1 ? 's' : '') + ' Modjo rangée' + (n > 1 ? 's' : '') + ' dans « Gestes & postures »', 4500), 3600);
  }
  function reclasserPoste() {
    if ((D.version || 1) >= 12) return;
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel || o.amount >= 0 || !['fourn', 'divers_dep'].includes(o.cat)) return;
      if (L.categorieSociete(o.label, o.amount) === 'poste') { o.cat = 'poste'; n++; }
    });
    D.version = 12;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' dépense' + (n > 1 ? 's' : '') + ' rangée' + (n > 1 ? 's' : '') + ' dans « Poste & fournitures de bureau »', 4500), 4200);
  }
  /** Nouvelle catégorie « Remboursements d'indus » appliquée aux lignes déjà là. */
  function reclasserIndus() {
    if ((D.version || 1) >= 15) return;
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel || o.amount >= 0 || o.cat === 'indus') return;
      if (L.categoriser(o.label, o.amount, {}) === 'indus') { o.cat = 'indus'; n++; }
    });
    D.version = 15;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' remboursement' + (n > 1 ? 's' : '') + " d'indus repéré" + (n > 1 ? 's' : ''), 4500), 5200);
  }
  // ------------------------------------------------------------------ noms (origine des prélèvements)
  const CATS_ASSUR = L.GROUPES_DEP.find(g => g.id === 'assurances').cats;
  /** Catégories découpées en sous-classes (le nom de la ligne) et sous-classes toujours proposées. */
  const SOUS_CLASSES = { assur: [], taxes: ['TVA', 'CFE', 'IS'] };
  const CATS_NOMMEES = CATS_ASSUR.concat(['taxes', 'is']);
  const IMPOTS_FLOUS = / (DGFIP|FINANCES PUBLIQUES|TRESOR PUBLIC|IMPOTS GOUV|IMPOT|IMPOTS|SIE) /;
  /** Nom affiché d'une opération : le nom choisi (origine) ou, à défaut, le libellé du relevé. */
  function nomOp(o) { return o.nom || o.label; }
  /** v16 : les libellés d'assurances déjà renommés à la main deviennent le nom de l'opération. */
  function nommerAnciens() {
    if ((D.version || 1) >= 16) return;
    D.ops.forEach(o => {
      if (o.src !== 'releve' || o.nom || !CATS_ASSUR.includes(o.cat)) return;
      if (!L.libelleBanque(o.label)) { o.nom = o.label; o.nomAncien = true; }
    });
    D.version = 16;
    enregistrer();
  }
  /**
   * Donne un nom (l'assureur) aux prélèvements « Autres assurances » : nom mémorisé pour ce libellé,
   * sinon celui d'un prélèvement de même montant déjà renommé, sinon l'assureur lu dans le libellé.
   * Les noms tapés à la main ne sont jamais changés.
   */
  const memeMontant = (a, b) => Math.abs(Math.abs(a.amount) - Math.abs(b.amount)) < 0.005;
  const assureurDe = o => L.nomAssureur(o.label) || (o.nom ? L.nomAssureur(o.nom) : null);
  /** Même prélèvement récurrent : même montant (mensuel ou annuel) et pas un autre assureur. */
  function memePrelevement(a, b) {
    if (!memeMontant(a, b)) return false;
    if (a.cat === 'assur' && b.cat === 'assur') { const x = assureurDe(a), y = assureurDe(b); return !x || !y || x === y; }
    return L.cle(a.label) === L.cle(b.label);
  }
  /** Clé d'une règle de nom : le montant (et l'assureur s'il est connu). */
  const cleNomMt = (o, assureur) => 'MT|' + Math.abs(o.amount).toFixed(2) + '|' + (assureur || '');
  /**
   * Donne un nom (l'assureur) aux prélèvements « Autres assurances », d'après le MONTANT :
   * nom mémorisé pour ce montant, sinon le nom donné à la main au prélèvement le plus récent du même montant,
   * sinon l'assureur lu dans le libellé. Les noms tapés à la main ne sont jamais changés.
   */
  function nommerAssurances() {
    // libellé déjà remplacé à la main par un nom (quelle que soit la version) : c'est le nom, jamais écrasé
    D.ops.forEach(o => {
      if (o.nom || o.src === 'manuel' || o.src === 'facture' || !CATS_NOMMEES.includes(o.cat)) return;
      if (!L.libelleBanque(o.label)) { o.nom = o.label; o.nomAncien = true; }
    });
    D.ops.forEach(o => { if (o.cat === 'taxes' && o.amount < 0 && L.nomTaxe(o.nom || o.label) === 'IS') { o.cat = 'is'; o.manuel = true; } });
    const references = D.ops.filter(o => o.cat === 'assur' && o.nom && !o.nomAuto).sort((a, b) => a.date < b.date ? 1 : -1);
    let n = 0;
    D.ops.forEach(o => {
      if (o.nom && !o.nomAuto) return;
      let nom = null;
      if (o.cat === 'assur' && o.amount < 0) {
        const a = L.nomAssureur(o.label);
        nom = D.noms[cleNomMt(o, a)] || D.noms[cleNomMt(o, '')] || null;
        if (!nom) { const r = references.find(x => memePrelevement(x, o)); if (r) nom = r.nom; }
        if (!nom) nom = L.nomOrigine(o.label);
      } else if ((o.cat === 'taxes' || o.cat === 'is') && o.amount < 0) {
        const k = L.cle(o.label);
        nom = (k && D.noms[k + '|' + Math.abs(o.amount).toFixed(2)]) || L.nomTaxe(o.label) || (o.cat === 'is' ? 'IS' : null);
        if (!nom) nom = IMPOTS_FLOUS.test(' ' + L.sansAccents(o.label).toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ') ? 'Impôt à préciser (DGFIP)' : L.nomOrigine(o.label);
      } else {
        const k = L.cle(o.label);
        nom = (k && D.noms[k + '|' + Math.abs(o.amount).toFixed(2)]) || null;
      }
      if (nom) { if (o.nom !== nom) n++; o.nom = nom; o.nomAuto = true; }
      else if (o.nomAuto) { delete o.nom; delete o.nomAuto; }
    });
    return n;
  }
  /**
   * v17 : un nom donné à une ligne avait été étendu à toutes les lignes du même assureur.
   * On efface ces extensions, on reprend les noms donnés aux lignes de novembre 2026 pour leur montant,
   * puis chaque ligne est renommée d'après son montant.
   */
  function corrigerNomsParMontant() {
    if ((D.version || 1) >= 17) return;
    Object.keys(D.noms).forEach(k => { if (!k.includes('|')) delete D.noms[k]; });
    D.ops.forEach(o => { if (o.nomAuto) { delete o.nom; delete o.nomAuto; } });
    D.ops.filter(o => o.cat === 'assur' && o.nom && o.date.startsWith('2026-11')).sort((a, b) => a.date < b.date ? -1 : 1)
      .forEach(o => { D.noms[cleNomMt(o, L.nomAssureur(o.label))] = o.nom; });
    // les autres mois : même montant (et même assureur) qu'une ligne de novembre → même nom, même s'il avait été changé
    D.ops.forEach(o => {
      if (o.cat !== 'assur' || !(o.amount < 0) || o.date.startsWith('2026-11')) return;
      const nom = D.noms[cleNomMt(o, L.nomAssureur(o.label))];
      if (nom) { o.nom = nom; o.nomAuto = true; }
    });
    D.version = 17;
    const n = nommerAssurances();
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' prélèvement' + (n > 1 ? 's' : '') + " d'assurance renommé" + (n > 1 ? 's' : '') + ' d\'après le montant', 4500), 1500);
  }
  /** v18 : lignes d'impôts nommées (TVA, IS, CFE…) ; l'IS rangé dans sa catégorie. */
  function rangerImpots() {
    if ((D.version || 1) >= 18) return;
    const avant = D.ops.filter(o => o.cat === 'is').length;
    nommerAssurances();
    // noms donnés à la main (« TVA juillet », « Acompte IS septembre ») : la sous-classe devient TVA / IS…, le détail va dans la note
    D.ops.forEach(o => {
      if ((o.cat !== 'taxes' && o.cat !== 'is') || !o.nom || o.nomAuto) return;
      const t = L.nomTaxe(o.nom);
      if (!t || t === o.nom) return;
      if (!(o.note || '').includes(o.nom)) o.note = (o.note ? o.note + ' · ' : '') + o.nom;
      o.nom = t;
    });
    const n = D.ops.filter(o => o.cat === 'is').length - avant;
    D.version = 18;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' ligne' + (n > 1 ? 's' : '') + " d'IS rangée" + (n > 1 ? 's' : '') + ' dans « Impôt sur les sociétés »', 4500), 2000);
  }
  /** v19 : prélèvements Free Mobile refaits (3 factures du même compte, lignes 07 66 45 77 88, 06 77 70 79 84, 07 49 32 32 78 ensemble). */
  function refaireFree() {
    if ((D.version || 1) >= 20) return;
    D.version = 20;
    const r = rapprocherTout();
    if (r.freeDefaits || r.groupes) setTimeout(() => bulle('Free Mobile : ' + resumeRappro(r), 6000), 2500);
  }
  function repartirAssurances() {
    if ((D.version || 1) >= 14) return;
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel || o.cat !== 'assur' || o.amount >= 0) return;
      const c = L.categoriser(o.label, o.amount, D.regles);
      if (c !== 'assur' && L.CAT[c] && ['prevoyance', 'retraite_ass', 'mrp', 'pe', 'fraisgen', 'rcp'].includes(c)) { o.cat = c; n++; }
    });
    D.version = 14;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' assurance' + (n > 1 ? 's' : '') + ' répartie' + (n > 1 ? 's' : '') + ' (prévoyance, retraite, MRP, PE, frais généraux, RCP)', 4500), 4800);
  }
  function alignerTout() {
    if ((D.version || 1) >= 9) return;
    let n = 0;
    D.ops.forEach(o => { if (alignerSurCategorie(o)) n++; });
    D.version = 9;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' opération' + (n > 1 ? 's' : '') + ' rangée' + (n > 1 ? 's' : '') + ' en recettes mais lue' + (n > 1 ? 's' : '') + ' en sortie : remise' + (n > 1 ? 's' : '') + ' en recettes', 5000), 2400);
  }
  function reclasserMebrouk() {
    if ((D.version || 1) >= 5) return;
    let n = 0;
    D.ops.forEach(o => {
      if (o.manuel || o.amount <= 0) return;
      if (/MEBROUK|HELLODOC/i.test(L.sansAccents(o.label)) && o.cat !== 'hellodoc_rec') { o.cat = 'hellodoc_rec'; n++; }
    });
    D.version = 5;
    enregistrer();
    if (n) setTimeout(() => bulle(n + ' virement' + (n > 1 ? 's' : '') + ' du Dr Mebrouk classé' + (n > 1 ? 's' : '') + ' en remboursements Hellodoc', 4500), 1200);
    if (n) { enregistrer(); setTimeout(() => bulle(n + ' opération' + (n > 1 ? 's' : '') + ' reclassée' + (n > 1 ? 's' : ''), 4500), 600); }
  }
  let minuteur = null;
  function enregistrer() {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => {
      const t = JSON.stringify(D);
      try { if (A) { if (!A.enregistrer(t)) bulle('⚠️ Enregistrement impossible'); } else localStorage.setItem('me', t); } catch (e) { bulle('⚠️ ' + e.message); }
    }, 250);
  }
  const docParId = id => D.docs.find(d => d.id === id);
  const opParId = id => D.ops.find(o => o.id === id);
  const opDuDoc = id => D.ops.find(o => (o.docs || []).includes(id));

  // ------------------------------------------------------------------ exercice
  let exercice = null;
  function exercices() {
    const deb = +D.reglages.debutExercice || 1;
    const s = new Set([L.exerciceDe(auj(), deb)]);
    D.ops.forEach(o => s.add(L.exerciceDe(o.date, deb)));
    return [...s].sort((a, b) => b - a);
  }
  function libExercice(a) {
    const deb = +D.reglages.debutExercice || 1;
    return deb === 1 ? 'Exercice ' + a : 'Exercice ' + (a - 1) + '-' + a;
  }
  function majExercices() {
    const liste = exercices();
    if (!liste.includes(exercice)) exercice = liste[0];
    $('#choixExercice').innerHTML = liste.map(a => `<option value="${a}" ${a === exercice ? 'selected' : ''}>${libExercice(a)}</option>`).join('');
    $('#nomSociete').textContent = D.reglages.societe || 'Ma société';
  }
  function periode() { return L.bornes(exercice, +D.reglages.debutExercice || 1); }
  function opsExercice() { const [a, b] = periode(); return D.ops.filter(o => o.date >= a && o.date <= b); }
  /** Part de l'exercice déjà écoulée (pour projeter sur 12 mois). */
  /** Bénéfice de l'exercice qui approche ou dépasse le plafond du taux réduit d'IS (15 % → 25 %). */
  function alerteSeuilIS() {
    const ops = opsExercice(), t = L.totaux(ops);
    const somme = c => -ops.filter(o => o.cat === c).reduce((x, o) => x + o.amount, 0);
    const base = t.resultat + somme('is') + somme('dividendes') + somme('perso_dep') + somme('selarl_reint');
    const fp = D.reglages.fisc || {}, seuil12 = 42500, reduit = fp.tauxReduit !== false;
    if (!reduit || !ops.length) return null;
    const [a, b] = periode();
    const mois = Math.max(1, Math.round((Date.parse(b) - Date.parse(a) + 864e5) / 864e5 / 30.44));
    const seuil = Math.round(seuil12 * mois / 12);   // plafond proratisé si l'exercice ne fait pas 12 mois
    const part = partEcoulee();
    const projete = part > 0.05 && part < 0.97 ? base / part : base;
    if (base < seuil * 0.85 && projete < seuil * 0.85) return null;
    return { base, projete, seuil, depasse: base > seuil, mois };
  }
  function partEcoulee() {
    const [a, b] = periode();
    const t = auj();
    if (t > b) return 1;
    if (t < a) return 0;
    return (Date.parse(t) - Date.parse(a) + 864e5) / (Date.parse(b) - Date.parse(a) + 864e5);
  }

  // ------------------------------------------------------------------ petites aides d'affichage
  function bulle(t, ms) {
    const b = $('#bulle');
    b.textContent = t; b.hidden = false;
    clearTimeout(bulle.t); bulle.t = setTimeout(() => { b.hidden = true; }, ms || 2800);
  }
  const pile = [];   // fenêtres ouvertes (pour le bouton retour)
  function ouvrir(html, apres) {
    const f = $('#feuille');
    f.innerHTML = '<div class="poignee"></div>' + html;
    f.hidden = false; $('#voile').hidden = false;
    f.scrollTop = 0;
    f.querySelectorAll('[data-fermer]').forEach(b => b.onclick = fermer);
    if (apres) apres(f);
  }
  function fermer() {
    $('#feuille').hidden = true; $('#voile').hidden = true; $('#feuille').innerHTML = '';
    if (pile.length) { const p = pile.pop(); p(); }
  }
  function entete(titre) { return `<div class="entete-f"><h2>${esc(titre)}</h2><button class="fermer" data-fermer>✕</button></div>`; }
  function confirmer(question, oui, libOui, danger) {
    ouvrir(entete('Confirmer') + `<p>${question}</p><div class="rangee"><button class="btn clair" data-fermer>Annuler</button><button class="btn ${danger ? 'danger' : ''}" id="cOui">${esc(libOui || 'Oui')}</button></div>`,
      f => { f.querySelector('#cOui').onclick = () => { pile.length = 0; fermer(); oui(); }; });
  }
  /**
   * Liste des catégories : seulement celles utilisées (plus la catégorie choisie et les catégories de base).
   * « Afficher les autres catégories… » déplie la liste complète.
   */
  const CATS_TOUJOURS = ['divers_dep', 'autre_rec', 'perso_dep', 'selarl_reint'];
  function optionsCategories(sel, toutes) {
    const utilisees = new Set(D.ops.map(o => o.cat));
    const garder = c => toutes || c.id === sel || utilisees.has(c.id) || CATS_TOUJOURS.includes(c.id);
    const groupes = [['Recettes', 'rec'], ['Dépenses', 'dep'], ['Trésorerie (ni dépense ni recette)', 'neutre']];
    let cachees = 0;
    const html = groupes.map(([g, t]) => {
      const liste = L.CATS.filter(c => c.type === t && c.id !== 'aclasser');
      cachees += liste.filter(c => !garder(c)).length;
      const opts = liste.filter(garder).map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.ico} ${esc(c.label)}</option>`
        + (SOUS_CLASSES[c.id] ? nomsDe(c.id).map(n => `<option value="${c.id}::${esc(n)}" ${sel === c.id + '::' + n ? 'selected' : ''}>&nbsp;&nbsp;&nbsp;&nbsp;↳ ${esc(n === 'IS' && c.id === 'taxes' ? 'IS (impôt sur les sociétés)' : n)}</option>`).join('') : '')).join('');
      return opts ? `<optgroup label="${g}">${opts}</optgroup>` : '';
    }).join('');
    return html + (cachees ? `<option value="__toutes">📂 Afficher les autres catégories (${cachees})…</option>` : '');
  }
  /** Sous-classes de « Autres assurances » : les noms d'assureurs déjà donnés. */
  function nomsAssur() { return nomsDe('assur'); }
  function nomsDe(c) { return [...new Set(D.ops.filter(o => o.cat === c).map(nomOp).concat(SOUS_CLASSES[c] || []))].sort((a, b) => a.localeCompare(b, 'fr')); }
  const avecSousClasse = (c, nom) => SOUS_CLASSES[c] && nom ? c + '::' + nom : c;
  const baseCat = v => String(v || '').split('::')[0];
  const nomDeCat = v => String(v || '').includes('::') ? String(v).split('::').slice(1).join('::') : '';
  /** Choisit une catégorie dans la liste, en dépliant la liste si elle n'y est pas. */
  function choisirCat(select, id) {
    if (![...select.options].some(op => op.value === id)) select.innerHTML = optionsCategories(id, true);
    select.value = id;
  }
  /** Quand on choisit « Afficher les autres catégories », la liste complète remplace la courte. */
  function deplier(select, avant, avecVide) {
    if (select.value !== '__toutes') return false;
    select.innerHTML = (avecVide ? '<option value="">Toutes les catégories</option>' : '') + optionsCategories(avant, true);
    select.value = avant;
    return true;
  }
  const cat = id => L.CAT[id] || L.CAT.aclasser;

  // ------------------------------------------------------------------ navigation
  let vue = 'accueil';
  let filtreOps = { q: '', f: 'toutes', cle: '', cat: '', nom: '' };
  function aller(v, opts) {
    vue = v;
    document.querySelectorAll('#onglets button').forEach(b => b.classList.toggle('actif', b.dataset.v === v));
    if (opts) Object.assign(filtreOps, { nom: '' }, opts);
    dessiner();
    window.scrollTo(0, 0);
  }
  function dessiner() {
    majExercices();
    const m = $('#vue');
    ({ accueil: vAccueil, operations: vOperations, documents: vDocuments, ventes: vVentes, redevances: vRedevances, lasers: vLasers, optimiser: vOptimiser, fiscalite: vFiscalite, reglages: vReglages }[vue] || vAccueil)(m);
  }

  // ------------------------------------------------------------------ ACCUEIL
  function vAccueil(m) {
    const ops = opsExercice();
    const t = L.totaux(ops);
    const part = partEcoulee();
    const [deb] = periode();
    const an = L.analyser(D.ops, ...periode());
    let h = `<div class="actions">
      <button class="gros" id="aPhoto"><span>📷</span>Photographier une facture</button>
      <button class="gros clair" id="aReleve"><span>🏦</span>Importer un relevé</button></div>`;
    h += `<div class="carte"><h2>${libExercice(exercice)}</h2><div class="chiffres">
      <div class="chiffre"><div class="lib">Recettes</div><div class="val vert">${eur0(t.rec)}</div></div>
      <div class="chiffre"><div class="lib">Dépenses</div><div class="val rouge">${eur0(t.dep)}</div></div>
      <div class="chiffre large"><div class="lib">Résultat (recettes − dépenses, hors virements entre comptes)</div><div class="val">${eur0(t.resultat)}</div></div></div>`;
    if (part > 0.05 && part < 0.97 && ops.length) h += `<p class="petit">Au rythme actuel, l'exercice finirait autour de <b>${eur0(t.resultat / part)}</b> de résultat.</p>`;
    h += `</div>`;
    h += carteSAS();
    if (!D.ops.length) {
      h += `<div class="carte"><h2>Pour commencer</h2><p class="petit">1. Téléchargez les relevés du compte pro depuis l'appli ou le site de votre banque (PDF, CSV, ou images JPG / captures d'écran), puis touchez « Importer un relevé ». Vous pouvez en choisir plusieurs d'un coup.<br><br>2. Photographiez vos factures au fil de l'eau : l'appli lit le montant et la date, et les rattache toute seule à la bonne ligne du relevé.<br><br>Tout reste sur ce téléphone : l'appli n'a pas accès à internet.</p></div>`;
      m.innerHTML = h; liaisonsActions(); return;
    }
    // alertes
    const al = [];
    if (an.aClasser) al.push(`<button class="alerte" data-go="aclasser"><span class="ico">❔</span><span><b>${an.aClasser} opération${an.aClasser > 1 ? 's' : ''} à classer</b><br><span class="petit">Choisissez une catégorie : l'appli s'en souviendra.</span></span></button>`);
    if (an.sansPiece.length) al.push(`<button class="alerte" data-go="sanspiece"><span class="ico">📎</span><span><b>${an.sansPiece.length} dépense${an.sansPiece.length > 1 ? 's' : ''} sans justificatif</b> (${eur0(an.montantSansPiece)})<br><span class="petit">Une dépense sans facture peut être refusée en cas de contrôle.</span></span></button>`);
    const manq = couverture().filter(x => x.manquants.length);
    if (manq.length) {
      const nM = manq.reduce((x, c) => x + c.manquants.length, 0);
      al.push(`<button class="alerte" id="aReleves"><span class="ico">🏦</span><span><b>${nM} relevé${nM > 1 ? 's' : ''} manquant${nM > 1 ? 's' : ''}</b><br><span class="petit">${manq.map(c => esc(nomCompte(c.compte)) + ' : ' + c.manquants.slice(0, 4).map(nomMois).join(', ') + (c.manquants.length > 4 ? '…' : '')).join(' · ')}</span></span></button>`);
    }
    const docsAutre = D.docs.filter(d => d.autre && !d.verifie);
    if (docsAutre.length) al.push(`<button class="alerte" id="aDocsAutre"><span class="ico">🚫</span><span><b>${docsAutre.length} document${docsAutre.length > 1 ? 's' : ''} de la ${esc(L.NOM_AUTRE)} ?</b><br><span class="petit">Le nom de l'autre société y figure, pas celui de ${esc(D.reglages.societe)}. Touchez pour garder ou supprimer.</span></span></button>`);
    const ecartsRel = (D.releves || []).filter(p => p.controle && p.controle.verifiable && !p.controle.ok && !p.ecartVu);
    if (ecartsRel.length) al.push(`<button class="alerte" id="aEcarts"><span class="ico">🧮</span><span><b>${ecartsRel.length} relevé${ecartsRel.length > 1 ? 's' : ''} avec un écart</b><br><span class="petit">Les opérations lues ne correspondent pas aux totaux imprimés sur le relevé.</span></span></button>`);
    const sIS = alerteSeuilIS();
    if (sIS) al.push(`<button class="alerte${sIS.depasse ? '' : ''}" id="aSeuilIS"><span class="ico">${sIS.depasse ? '🔴' : '⚠️'}</span><span><b>Résultat ${sIS.depasse ? 'au-dessus' : 'proche'} du plafond de l'IS à 15 % (${eur0(sIS.seuil)})</b><br><span class="petit">Résultat fiscal estimé de l'exercice ${eur0(sIS.base)}${Math.abs(sIS.projete - sIS.base) > 1 ? `, environ ${eur0(sIS.projete)} en fin d'exercice au rythme actuel` : ''}. ${sIS.depasse ? `${eur0(sIS.base - sIS.seuil)} dépassent déjà le seuil : ils sont taxés à 25 % au lieu de 15 %.` : `Il reste ${eur0(sIS.seuil - sIS.base)} avant le seuil : au-delà, chaque euro de résultat est taxé à 25 % au lieu de 15 %.`} À voir avec le comptable avant la clôture.</span></span></button>`);
    const suivi = alertesPrelevements();
    if (suivi.length) {
      const nA = suivi.filter(x => x.type === 'absence').length, nH = suivi.length - nA;
      al.push(`<button class="alerte" id="aSuivi"><span class="ico">🔁</span><span><b>${suivi.length} prélèvement${suivi.length > 1 ? 's' : ''} mensuel${suivi.length > 1 ? 's' : ''} à vérifier</b><br><span class="petit">${[nA ? nA + ' absent' + (nA > 1 ? 's' : '') : '', nH ? nH + ' en hausse ou modifié' + (nH > 1 ? 's' : '') : ''].filter(Boolean).join(', ')}.</span></span></button>`);
    }
    const aRecuperer = -ops.filter(o => o.cat === 'selarl_reint').reduce((x, o) => x + o.amount, 0);
    if (aRecuperer > 0) al.push(`<button class="alerte bleue" data-cat="selarl_reint"><span class="ico">↩️</span><span><b>${eur0(aRecuperer)} à réintégrer sur la Selarl Groupe CMEP</b><br><span class="petit">Factures de la Selarl réglées par erreur par la SAS.</span></span></button>`);
    echeances().forEach(e => al.push(`<button class="alerte" data-doc="${e.d.id}"><span class="ico">${dossierDe(e.d) === 'contrat' ? '📝' : '⏰'}</span><span><b>${esc(titreDoc(e.d))}</b><br><span class="petit">${e.txt}</span></span></button>`));
    if (al.length) h += al.join('');
    // barres mensuelles
    const debM = +deb.slice(5, 7), debA = +deb.slice(0, 4);
    let max = 1; const mois = [];
    for (let i = 0; i < 12; i++) {
      const mm = (debM - 1 + i) % 12, aa = debA + Math.floor((debM - 1 + i) / 12);
      const k = aa + '-' + String(mm + 1).padStart(2, '0');
      const v = t.parMois[k] || { rec: 0, dep: 0 };
      max = Math.max(max, v.rec, v.dep);
      mois.push({ l: COURTS[mm], ...v });
    }
    h += carteEvolution(t);
    h += `<div class="carte"><h2>Mois par mois</h2><div class="mois">${mois.map(x => `<div class="m"><div class="duo"><div class="b r" style="height:${x.rec / max * 100}%"></div><div class="b d" style="height:${x.dep / max * 100}%"></div></div><div class="l">${x.l}</div></div>`).join('')}</div>
      <div class="legende"><span><i style="background:#4ADE80"></i>Recettes</span><span><i style="background:#F87171"></i>Dépenses</span></div></div>`;
    // postes de dépenses
    const parPoste = {};
    ops.forEach(o => { if (L.typeOp(o) === 'dep') parPoste[o.cat] = (parPoste[o.cat] || 0) - o.amount; });
    const postes = Object.entries(parPoste).filter(([c, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const parSource = {};
    ops.forEach(o => { if (L.typeOp(o) === 'rec') parSource[o.cat] = (parSource[o.cat] || 0) + o.amount; });
    const sources = Object.entries(parSource).sort((a, b) => b[1] - a[1]);
    if (sources.length) {
      h += `<div class="carte"><h2>D'où vient l'argent</h2>${sources.map(([c, v]) => `<button class="cat-ligne" data-cat="${c}" style="display:block;width:100%;border:0;background:none;padding:0;text-align:left"><div class="h"><span>${cat(c).ico} ${esc(cat(c).label)}</span><b class="vert">${eur0(v)}</b></div><div class="jauge"><div style="width:${Math.max(2, v / t.rec * 100)}%;background:#22C55E"></div></div></button>`).join('')}</div>`;
    }
    if (postes.length) {
      // grands postes repliables, avec le détail par catégorie
      const groupes = L.parGroupes(parPoste);
      // sous-classes de « Autres assurances » : une ligne par assureur
      const parNom = {};
      ops.forEach(o => { if (SOUS_CLASSES[o.cat] && L.typeOp(o) === 'dep') { const p = parNom[o.cat] = parNom[o.cat] || {}; const k = nomOp(o); p[k] = (p[k] || 0) - o.amount; } });
      // Impôts & taxes : TVA, CFE… et IS directement au même niveau
      const postesAffiches = g => g.id !== 'impots' ? g.postes : g.postes.flatMap(([c, v]) => {
        if (c === 'is') return [['is', v]];
        const sous = Object.entries(parNom[c] || {}).filter(([, x]) => x > 0);
        return sous.length ? sous.map(([n, x]) => [c, x, n]) : [[c, v]];
      }).sort((a, b) => b[1] - a[1]);
      const lignesNoms = (c, v) => { const sous = Object.entries(parNom[c] || {}).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]); return !sous.length ? '' : `<div class="sous-noms">${sous.map(([n, x]) => `<button class="nom-ligne" data-cat="${c}" data-nom="${esc(n)}"><div class="h"><span>${esc(n)}</span><b>${eur0(x)}</b></div><div class="jauge fine"><div style="width:${Math.max(2, x / v * 100)}%"></div></div></button>`).join('')}</div>`; };
      h += `<div class="carte"><h2>Où part l'argent</h2><p class="tres-petit" style="margin-top:-4px">Touchez un poste pour voir le détail.</p>${groupes.map(g => `<details class="groupe">
        <summary><div class="h"><span>${g.ico} <b>${esc(g.label)}</b></span><b>${eur0(g.total)}</b></div>
          <div class="jauge"><div style="width:${Math.max(2, g.total / t.dep * 100)}%"></div></div>
          <div class="tres-petit">${Math.round(g.total / t.dep * 100)} % des dépenses${g.postes.length > 1 ? ' · ' + g.postes.length + ' postes' : ''}</div></summary>
        <div class="sous">${postesAffiches(g).map(([c, v, nom]) => `<button class="cat-ligne" data-cat="${c}"${nom ? ` data-nom="${esc(nom)}"` : ''} style="display:block;width:100%;border:0;background:none;padding:0;text-align:left"><div class="h"><span>${cat(c).ico} ${esc(nom || cat(c).label)}</span><b>${eur0(v)}</b></div><div class="jauge fine"><div style="width:${Math.max(2, v / g.total * 100)}%"></div></div></button>${nom ? '' : lignesNoms(c, v)}`).join('')}</div>
      </details>`).join('')}</div>`;
    }
    m.innerHTML = h;
    liaisonsActions();
    m.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => feuilleDoc(b.dataset.doc));
    m.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => aller('operations', { f: 'toutes', q: '', cle: '', cat: b.dataset.cat, nom: b.dataset.nom || '' }));
    const bs = $('#aSuivi'); if (bs) bs.onclick = feuilleSuivi;
    const bsi = $('#aSeuilIS'); if (bsi) bsi.onclick = () => aller('fiscalite');
    const bda = $('#aDocsAutre'); if (bda) bda.onclick = feuilleDocsAutre;
    const bec = $('#aEcarts'); if (bec) bec.onclick = feuilleReleves;
    const brl = $('#aReleves'); if (brl) brl.onclick = feuilleReleves;
    m.querySelectorAll('[data-go2]').forEach(b => b.onclick = () => aller(b.dataset.go2));
    m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
      const g = b.dataset.go;
      if (g === 'optimiser') aller('optimiser');
      else aller('operations', { f: g, q: '', cle: '', cat: '' });
    });
  }
  /** Accueil : patients du mois, redevances à verser, lasers, raccourcis Fiscalité / Optimiser. */
  function carteSAS() {
    const [deb, fin] = periode();
    const ca = L.chiffreAffaires(D.ventes, deb, fin);
    const lignes = [];
    if (D.ventes.length) lignes.push(`<button class="cat-ligne" data-go2="ventes" style="display:block;width:100%;border:0;background:none;padding:0;text-align:left"><div class="h"><span>🧾 Factures patients (CA HT)</span><b>${eur0(ca.ht)}</b></div></button>`);
    benefs().forEach(b => {
      const r = L.redevances(b, D.ventes, D.ops, D.redevances.mois, deb, fin);
      if (r.lignes.length || r.soldeDepart) lignes.push(`<button class="cat-ligne" data-go2="redevances" style="display:block;width:100%;border:0;background:none;padding:0;text-align:left"><div class="h"><span>🤝 ${esc(b.nom)} : ${r.solde >= 0 ? 'reste à verser' : 'avance'}</span><b class="${r.solde > 0.5 ? 'rouge' : ''}">${eur0(Math.abs(r.solde))}</b></div></button>`);
    });
    const couv = moisCouverts();
    D.machines.forEach(mc => {
      const e = L.echeancier(mc, D.ops, couv);
      lignes.push(`<button class="cat-ligne" data-go2="lasers" style="display:block;width:100%;border:0;background:none;padding:0;text-align:left"><div class="h"><span>🔆 ${esc(mc.nom)}${e.manquants.length ? ' ⚠️' : ''}</span><b>${e.restants != null ? e.restants + ' loyers restants' : e.nbPayes + ' payés'}</b></div></button>`);
    });
    return `<div class="carte"><h2>Médical Esthetic</h2>${lignes.join('') || '<p class="petit">Importez l\'export AMESLA (onglet Ventes) et ajoutez vos lasers (onglet Lasers).</p>'}
      <div class="rangee" style="margin-top:8px"><button class="btn clair" data-go2="fiscalite">🏛️ IS & TVA</button><button class="btn clair" data-go2="optimiser">💡 Économies</button></div></div>`;
  }
  /** Évolution d'une année sur l'autre, d'après les comptes annuels importés + l'année en cours. */
  function carteEvolution(t) {
    const hist = L.historiqueComptes(D.docs.filter(d => d.comptes).map(d => d.comptes)).slice(-4);
    if (!hist.length) return `<div class="carte"><h2>📈 Évolution sur plusieurs années</h2><p class="petit">Importez les comptes annuels envoyés par votre expert-comptable (PDF « comptes annuels » ou « plaquette ») : l'appli reprend le chiffre d'affaires, les charges et le résultat de chaque année.</p></div>`;
    const max = Math.max(...hist.map(x => Math.max(x.ca || 0, x.charges || 0)), 1);
    const an = x => x.annee + (x.mois && x.mois < 12 ? '*' : '');
    const k = v => v == null ? '—' : (Math.abs(v) >= 1000 ? Math.round(v / 1000) + ' k' : Math.round(v) + '');
    const evo = (a, b, charge) => a == null || !b ? '' : (() => { const p = Math.round((a - b) / Math.abs(b) * 100); return `<span class="${(p >= 0) !== !!charge ? 'vert' : 'rouge'}"> ${p >= 0 ? '+' : ''}${p} %</span>`; })();
    const der = hist[hist.length - 1], prec = hist[hist.length - 2];
    const lignes = [['Chiffre d\'affaires', 'ca'], ['Achats', 'achats'], ['Charges externes', 'externes'], ['Impôts & taxes', 'taxes'], ['Salaires', 'salaires'], ['Charges sociales', 'sociales'], ['Amortissements', 'amort'], ['Impôt sur les sociétés', 'is'], ['Total des charges', 'charges'], ['Résultat', 'resultat']];
    let h = `<div class="carte"><h2>📈 Évolution sur plusieurs années</h2>
      <div class="mois evol">${hist.map(x => `<div class="m"><div class="duo"><div class="b r" style="height:${(x.ca || 0) / max * 100}%"></div><div class="b d" style="height:${(x.charges || 0) / max * 100}%"></div></div><div class="l">${an(x)}</div><div class="tres-petit ${x.resultat >= 0 ? 'vert' : 'rouge'}">${k(x.resultat)}</div></div>`).join('')}</div>
      <div class="legende"><span><i style="background:#4ADE80"></i>Chiffre d'affaires</span><span><i style="background:#F87171"></i>Charges</span><span>sous l'année : résultat</span></div>
      <table class="evol-table"><tr><th></th>${hist.map(x => `<th>${an(x)}</th>`).join('')}</tr>
      ${lignes.map(([l, c]) => `<tr${c === 'resultat' || c === 'ca' ? ' class="fort"' : ''}><td>${l}</td>${hist.map(x => `<td>${k(x[c])}</td>`).join('')}</tr>`).join('')}</table>`;
    if (prec) h += `<p class="petit">${der.annee} par rapport à ${prec.annee} : chiffre d'affaires${evo(der.ca, prec.ca)}, charges${evo(der.charges, prec.charges, true)}, résultat ${eur0(der.resultat || 0)} (${eur0(prec.resultat || 0)} en ${prec.annee}).</p>`;
    if (hist.some(x => x.mois && x.mois < 12)) h += `<p class="tres-petit">* exercice de ${hist.find(x => x.mois < 12).mois} mois (premier exercice).</p>`;
    const enCours = exercice > der.annee ? exercice : null;
    if (enCours && t) h += `<p class="tres-petit">${enCours} (en cours, d'après les relevés importés) : recettes ${eur0(t.rec)}, dépenses ${eur0(t.dep)}. Ces montants suivent la banque (encaissements, décaissements) : ils ne se comparent pas exactement aux comptes annuels.</p>`;
    h += `<p class="tres-petit">Montants en milliers d'euros (k), repris des comptes annuels de l'expert-comptable.</p></div>`;
    return h;
  }

  // ------------------------------------------------------------------ suivi des prélèvements mensuels
  const moisFr = m => NOMS_MOIS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  const cleAlerte = x => [x.type, x.serie, x.type === 'absence' ? x.mois.join(',') : x.apres].join('|');
  /** Prélèvements mensuels absents ou en hausse (sans ceux marqués « c'est normal »). */
  function alertesPrelevements() {
    D.alertesVues = D.alertesVues || {};
    return L.suiviPrelevements(D.ops).filter(x => !D.alertesVues[cleAlerte(x)]);
  }
  function texteAlerte(x) {
    const nom = esc(x.serie);
    if (x.type === 'absence') {
      const liste = x.mois.map(moisFr);
      return `<b>❌ ${nom}</b> <span class="petit">(${eur(x.montant)} par mois)</span><br><span class="petit">${x.arrete
        ? `Plus prélevé depuis ${liste[0]} (${liste.length} mois). Contrat résilié, ou prélèvement passé sur un autre compte ?`
        : `Absent en ${liste.join(', ')}. Vérifiez sur le relevé : prélèvement rejeté, oublié, ou mal lu.`}</span>`;
    }
    const ecart = x.apres - x.avant;
    return `<b>${x.type === 'hausse' ? '📈' : '🔄'} ${nom}</b> <b class="${x.type === 'hausse' ? 'rouge' : ''}">${x.pct > 0 ? '+' : ''}${x.pct} %</b><br><span class="petit">${eur(x.avant)} → ${eur(x.apres)} par mois depuis le ${dfr(x.depuis)}${x.type === 'hausse' ? `, soit environ ${eur0(ecart * 12)} de plus par an` : ''}.${x.libelle && x.libelle !== x.serie ? ` Le nouveau montant est nommé « ${esc(x.libelle)} » : c'est sans doute le même contrat, renommez-le « ${nom} ».` : ''}</span>`;
  }
  // ------------------------------------------------------------------ relevés manquants
  function couverture() { D.relevesOk = D.relevesOk || {}; return L.couvertureReleves(D.ops, D.releves, auj(), D.relevesOk); }
  const nomCompte = c => c ? 'Compte …' + c.replace(/\D/g, '').slice(-5) : 'Compte (numéro non lu)';
  /** Résultat du contrôle de cohérence d'un relevé (totaux et soldes imprimés ↔ opérations lues). */
  function texteControle(p) {
    const c = p.controle; if (!c) return '';
    const qui = (p.nom ? '« ' + esc(p.nom) + ' » ' : '') + (p.compte ? '(…' + esc(p.compte.slice(-5)) + ')' : '');
    if (!c.verifiable) return `<p class="petit">❔ ${qui} : totaux du relevé non trouvés, contrôle impossible. Lu : ${eur(c.lusDeb)} de débits, ${eur(c.lusCred)} de crédits.</p>`;
    if (c.ok) return `<p class="petit vert">✅ ${qui} : conforme au relevé — débits ${eur(c.lusDeb)}, crédits ${eur(c.lusCred)}${c.soldeFin != null ? `, solde final ${eur(c.soldeFin)}` : ''}.</p>`;
    const l = [];
    if (c.ecartDeb != null && Math.abs(c.ecartDeb) >= 0.02) l.push(`débits lus ${eur(c.lusDeb)} au lieu de ${eur(c.totDeb)} (écart ${eur(c.ecartDeb)})`);
    if (c.ecartCred != null && Math.abs(c.ecartCred) >= 0.02) l.push(`crédits lus ${eur(c.lusCred)} au lieu de ${eur(c.totCred)} (écart ${eur(c.ecartCred)})`);
    if (c.ecartSolde != null && Math.abs(c.ecartSolde) >= 0.02) l.push(`solde de départ + crédits − débits ≠ solde final (écart ${eur(c.ecartSolde)})`);
    return `<p class="petit rouge">⚠️ ${qui} : ${l.join(' ; ')}. Une ligne a pu être mal lue ou oubliée : comparez avec le relevé.</p>`;
  }
  function feuilleReleves() {
    const cv = couverture();
    const blocs = cv.map(x => {
      const debut = x.premier;
      const tous = [];
      for (let ym = debut; ym <= (x.manquants.length ? [x.dernier, ...x.manquants].sort().pop() : x.dernier); ym = moisSuivant(ym + '-01')) tous.push(ym);
      return `<div class="carte" style="margin:8px 0"><b>🏦 ${esc(nomCompte(x.compte))}</b>
        <p class="petit">Relevés de ${nomMois(x.premier)} à ${nomMois(x.dernier)} · ${x.manquants.length ? `<b class="rouge">${x.manquants.length} manquant${x.manquants.length > 1 ? 's' : ''}</b>` : '<b>aucun manquant</b>'}</p>
        <div style="display:flex;flex-wrap:wrap;gap:4px">${tous.map(ym => `<span class="puce" style="padding:3px 8px;font-size:12px;${x.manquants.includes(ym) ? 'border-color:#c0392b;color:#c0392b' : ''}">${x.manquants.includes(ym) ? '✗' : '✓'} ${['janv','févr','mars','avr','mai','juin','juil','août','sept','oct','nov','déc'][+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}</span>`).join('')}</div>
        ${x.manquants.length ? `<p class="tres-petit" style="margin-top:8px">Un mois sans aucune opération sur ce compte peut apparaître manquant : touchez-le s'il n'y a pas eu de relevé.</p>
        <div style="display:flex;flex-wrap:wrap;gap:4px">${x.manquants.map(ym => `<button class="btn clair mini" data-ok="${esc(x.compte)}|${ym}">Pas de relevé en ${nomMois(ym)}</button>`).join('')}</div>` : ''}
        ${(D.releves || []).map((p, i) => ({ p, i })).filter(({ p }) => (p.compte || '') === x.compte && p.controle).sort((a, b) => a.p.debut < b.p.debut ? -1 : 1).map(({ p, i }) => texteControle(p) + (p.controle.verifiable && !p.controle.ok && !p.ecartVu ? `<button class="btn clair mini" data-ecvu="${i}">Écart vérifié, ne plus signaler</button>` : '')).join('')}
        <details style="margin-top:8px"><summary class="petit">🗑️ Supprimer un relevé importé par erreur</summary>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">${x.presents.map(ym => `<button class="btn clair mini" data-sup="${esc(x.compte)}|${ym}">${nomMois(ym)}</button>`).join('')}
          <button class="btn clair mini rouge" data-sup="${esc(x.compte)}|*">Tout ce compte</button></div></details></div>`;
    }).join('');
    ouvrir(entete('Relevés importés') + `<p class="tres-petit">Mois par mois, les relevés de chaque compte déjà dans l'appli. Le relevé d'un mois est attendu au début du mois suivant.</p>` +
      (cv.length ? blocs : '<p>Aucun relevé importé pour l\'instant.</p>') +
      `<button class="btn plein" id="rImp">Importer des relevés</button>`, f => {
      f.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => { D.relevesOk[b.dataset.ok] = true; enregistrer(); dessiner(); feuilleReleves(); });
      f.querySelectorAll('[data-sup]').forEach(b => b.onclick = () => supprimerReleve(b.dataset.sup));
      f.querySelectorAll('[data-ecvu]').forEach(b => b.onclick = () => { D.releves[+b.dataset.ecvu].ecartVu = true; enregistrer(); dessiner(); feuilleReleves(); });
      f.querySelector('#rImp').onclick = () => { fermer(); importerReleve(); };
    });
  }
  /** Supprime les opérations d'un relevé importé par erreur (un mois d'un compte, ou tout le compte), et le relevé s'il a été rangé dans Documents. */
  function supprimerReleve(cle) {
    const i = cle.lastIndexOf('|'), compte = cle.slice(0, i), mois = cle.slice(i + 1);
    const seul = new Set(D.ops.filter(o => o.src === 'releve' && o.compte).map(o => o.compte)).size <= 1;
    const vise = o => o.src === 'releve' && ((o.compte || '') === compte || (!o.compte && seul)) && (mois === '*' || o.date.slice(0, 7) === mois);
    const ops = D.ops.filter(vise);
    const docsReleve = D.docs.filter(d => d.text && L.compteDe(d.text) === compte && (mois === '*' || /RELEVE|EXTRAIT/i.test(L.sansAccents(d.text).slice(0, 3000))));
    const quoi = (mois === '*' ? 'tous les relevés du ' : 'le relevé de ' + nomMois(mois) + ' du ') + nomCompte(compte);
    confirmer(`Supprimer ${quoi} ? ${ops.length} opération${ops.length > 1 ? 's' : ''} ser${ops.length > 1 ? 'ont' : 'a'} effacée${ops.length > 1 ? 's' : ''}${docsReleve.length && mois === '*' ? `, ainsi que ${docsReleve.length} relevé${docsReleve.length > 1 ? 's' : ''} rangé${docsReleve.length > 1 ? 's' : ''} dans Documents` : ''}. Les factures rattachées restent dans Documents.`, () => {
      const ids = new Set(ops.map(o => o.id));
      D.ops = D.ops.filter(o => !ids.has(o.id));
      D.releves = (D.releves || []).filter(p => !((p.compte || '') === compte && (mois === '*' || (p.debut.slice(0, 7) <= mois && p.fin.slice(0, 7) >= mois))));
      if (mois === '*') {
        Object.keys(D.relevesOk || {}).forEach(k => { if (k.startsWith(compte + '|')) delete D.relevesOk[k]; });
        const dIds = new Set(docsReleve.map(d => d.id));
        docsReleve.forEach(d => { if (A && d.file) A.supprimerDocument(d.file); });
        D.docs = D.docs.filter(d => !dIds.has(d.id));
        D.ops.forEach(o => { if (o.docs) o.docs = o.docs.filter(id => !dIds.has(id)); });
      }
      enregistrer(); dessiner();
      bulle(ops.length + ' opération' + (ops.length > 1 ? 's' : '') + ' supprimée' + (ops.length > 1 ? 's' : ''));
    }, 'Supprimer', true);
  }
  /** Documents où figure le nom de l'autre société (et pas celui de celle-ci) : garder ou supprimer. */
  function feuilleDocsAutre() {
    const liste = D.docs.filter(d => d.autre && !d.verifie);
    ouvrir(entete('Documents à vérifier') + `<p class="petit">Le nom de la ${esc(L.NOM_AUTRE)} figure sur ces documents, et pas celui de ${esc(D.reglages.societe)}.</p>` +
      (liste.length ? liste.map(d => `<div class="carte" style="margin:6px 0"><b>${esc(titreDoc(d))}</b><br><span class="petit">${d.fac && d.fac.date ? dfr(d.fac.date) + ' · ' : ''}${d.fac && d.fac.amount ? eur(d.fac.amount) : ''}</span>
        <div class="rangee" style="margin-top:6px"><button class="btn clair mini" data-voir="${d.id}">Voir</button><button class="btn clair mini" data-garder="${d.id}">C'est bien ${esc(D.reglages.societe)}</button><button class="btn clair mini rouge" data-suppr="${d.id}">Supprimer</button></div></div>`).join('') : '<p>✅ Plus rien à vérifier.</p>'), f => {
      f.querySelectorAll('[data-voir]').forEach(b => b.onclick = () => { pile.push(feuilleDocsAutre); feuilleDoc(b.dataset.voir); });
      f.querySelectorAll('[data-garder]').forEach(b => b.onclick = () => { const d = D.docs.find(x => x.id === b.dataset.garder); if (d) d.verifie = true; enregistrer(); dessiner(); feuilleDocsAutre(); });
      f.querySelectorAll('[data-suppr]').forEach(b => b.onclick = () => {
        const id = b.dataset.suppr, d = D.docs.find(x => x.id === id);
        D.ops.forEach(x => { if (x.docs) x.docs = x.docs.filter(i => i !== id); });
        D.docs = D.docs.filter(x => x.id !== id);
        if (A && d && d.file) A.supprimerDocument(d.file);
        enregistrer(); dessiner(); feuilleDocsAutre();
      });
    });
  }
  /** Documents déjà importés : repérés une fois (ceux de l'autre société). */
  function reperageDocsAutre() {
    if (D.docsAutreVus) return;
    D.docs.forEach(d => { if (d.text && L.appartenance(d.text, 'doc').verdict === 'autre') d.autre = true; });
    D.docsAutreVus = true; enregistrer();
  }
  function feuilleSuivi() {
    const liste = alertesPrelevements();
    ouvrir(entete('Prélèvements mensuels') + `<p class="tres-petit">Chaque prélèvement qui revient tous les mois est comparé d'un mois sur l'autre, sur les 12 derniers mois. Un mois dont le relevé n'est pas importé n'est pas compté comme absent.</p>` +
      (liste.length ? liste.map((x, i) => `<div class="carte" style="margin:8px 0">${texteAlerte(x)}
        <div class="rangee" style="margin-top:8px"><button class="btn clair mini" data-voir="${i}">Voir les prélèvements</button><button class="btn clair mini" data-ok="${i}">C'est normal</button></div></div>`).join('')
        : '<p>✅ Tous les prélèvements mensuels sont bien passés.</p>'), f => {
      f.querySelectorAll('[data-voir]').forEach(b => b.onclick = () => {
        const x = liste[+b.dataset.voir];
        fermer();
        aller('operations', x.nom ? { f: 'toutes', q: '', cat: '', cle: '', nom: x.nom } : { f: 'toutes', q: '', cat: '', cle: x.cle });
      });
      f.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => {
        D.alertesVues[cleAlerte(liste[+b.dataset.ok])] = true;
        enregistrer(); dessiner(); feuilleSuivi();
      });
    });
  }
  function liaisonsActions() {
    const p = $('#aPhoto'), r = $('#aReleve');
    if (p) p.onclick = () => photo(null);
    if (r) r.onclick = importerReleve;
  }

  // ------------------------------------------------------------------ OPÉRATIONS
  let limite = 150;
  function vOperations(m) {
    const [a, b] = periode();
    const q = L.sansAccents(filtreOps.q).toLowerCase();
    let liste = D.ops.filter(o => o.date >= a && o.date <= b);
    const f = filtreOps.f;
    if (f === 'depenses') liste = liste.filter(o => L.typeOp(o) === 'dep');
    if (f === 'recettes') liste = liste.filter(o => L.typeOp(o) === 'rec');
    if (f === 'aclasser') liste = liste.filter(o => o.cat === 'aclasser');
    if (f === 'sanspiece') liste = liste.filter(o => o.amount < 0 && L.typeOp(o) === 'dep' && !(o.docs && o.docs.length) && !L.SANS_PIECE_OK.includes(o.cat));
    if (filtreOps.cle) liste = liste.filter(o => (L.cle(o.label) || o.label) === filtreOps.cle);
    if (filtreOps.cat) liste = liste.filter(o => o.cat === filtreOps.cat);
    // sous-classes (noms d'origine) de la catégorie choisie
    const totNoms = {};
    if (filtreOps.cat) liste.forEach(o => { if (o.nom) totNoms[o.nom] = (totNoms[o.nom] || 0) + o.amount; });
    const sousClasses = Object.entries(totNoms).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    if (filtreOps.nom) liste = liste.filter(o => nomOp(o) === filtreOps.nom);
    if (q) liste = liste.filter(o => L.sansAccents(o.label + ' ' + (o.nom || '') + ' ' + cat(o.cat).label + ' ' + (o.note || '') + ' ' + Math.abs(o.amount).toFixed(2).replace('.', ',')).toLowerCase().includes(q));
    liste.sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : 0);
    const puces = [['toutes', 'Toutes'], ['depenses', 'Dépenses'], ['recettes', 'Recettes'], ['sanspiece', 'Sans justificatif']];
    let h = `<input class="recherche" id="q" type="search" placeholder="🔍 Rechercher (libellé, montant…)" value="${esc(filtreOps.q)}">
      <div class="puces">${filtreOps.nom && !filtreOps.cat ? `<button class="puce actif" data-nom="">✕ ${esc(filtreOps.nom)}</button>` : ''}${puces.map(([k, l]) => `<button class="puce ${f === k ? 'actif' : ''}" data-f="${k}">${l}</button>`).join('')}
      ${filtreOps.cle ? `<button class="puce actif" data-f="__cle">✕ ${esc(filtreOps.cle)}</button>` : ''}</div>
      <div class="rangee" style="margin:6px 0"><select id="oCat" class="recherche" style="flex:1;padding:8px 10px"><option value="">Toutes les catégories</option>${optionsCategories(avecSousClasse(filtreOps.cat || '', filtreOps.nom))}</select>
      <button class="btn clair mini" id="oReleve">🏦 Relevé</button></div>
      ${sousClasses.length ? `<div class="puces" style="padding-top:2px"><button class="puce ${filtreOps.nom ? '' : 'actif'}" data-nom="">Tous</button>${sousClasses.map(([n, v]) => `<button class="puce ${filtreOps.nom === n ? 'actif' : ''}" data-nom="${esc(n)}">${esc(n)} · ${eur0(Math.abs(v))}</button>`).join('')}</div>` : ''}
      ${filtreOps.cat ? `<div class="petit" style="margin:4px">Total : <b>${eur(liste.reduce((s, o) => s + o.amount, 0))}</b> (${liste.length} opérations)</div>` : ''}`;
    if (!liste.length) h += `<div class="vide">Aucune opération${D.ops.length ? ' pour ce filtre' : ''}.</div>`;
    let moisCourant = '', total = 0;
    const blocs = [];
    liste.slice(0, limite).forEach(o => {
      const mo = o.date.slice(0, 7);
      if (mo !== moisCourant) {
        moisCourant = mo;
        const tot = liste.filter(x => x.date.slice(0, 7) === mo && L.typeOp(x) !== 'neutre').reduce((s, x) => s + x.amount, 0);
        blocs.push(`<div class="groupe-mois"><span>${NOMS_MOIS[+mo.slice(5) - 1]} ${mo.slice(0, 4)}</span><span>${eur0(tot)}</span></div>`);
      }
      total += o.amount;
      blocs.push(ligneOp(o));
    });
    h += blocs.join('');
    if (liste.length > limite) h += `<button class="btn clair plein" id="plus">Afficher plus (${liste.length - limite} restantes)</button>`;
    h += `<button class="fab" id="ajout" aria-label="Ajouter une opération">+</button>`;
    m.innerHTML = h;
    const champ = $('#q');
    champ.oninput = () => { filtreOps.q = champ.value; const pos = champ.selectionStart; vOperations(m); const c = $('#q'); c.focus(); c.setSelectionRange(pos, pos); };
    m.querySelectorAll('[data-f]').forEach(bt => bt.onclick = () => { if (bt.dataset.f === '__cle') filtreOps.cle = ''; else filtreOps.f = bt.dataset.f; limite = 150; vOperations(m); });
    m.querySelectorAll('[data-op]').forEach(bt => bt.onclick = () => feuilleOp(bt.dataset.op));
    m.querySelectorAll('[data-nom]').forEach(bt => bt.onclick = () => { filtreOps.nom = bt.dataset.nom; limite = 150; vOperations(m); });
    $('#oReleve').onclick = importerReleve;
    $('#oCat').onchange = e => { if (deplier(e.target, filtreOps.cat || '', true)) return; filtreOps.cat = baseCat(e.target.value); filtreOps.nom = nomDeCat(e.target.value); limite = 150; vOperations(m); };
    $('#ajout').onclick = () => feuilleOp(null);
    const p = $('#plus'); if (p) p.onclick = () => { limite += 300; vOperations(m); };
  }
  function plusieursComptes() { return new Set(D.ops.map(o => o.compte).filter(Boolean)).size > 1; }
  function ligneOp(o) {
    const c = cat(o.cat), t = L.typeOp(o);
    const piece = (o.docs && o.docs.length) ? '📎 ' : '';
    const couleur = t === 'neutre' ? 'petit' : (o.amount > 0 ? 'vert' : '');
    return `<button class="op" data-op="${o.id}"><div class="ic">${c.ico}</div><div class="mil"><div class="lib">${esc(nomOp(o))}</div>
      <div class="sous">${piece}${dfr(o.date)}${o.compte && plusieursComptes() ? ' · …' + esc(o.compte.slice(-4)) : ''} · ${esc(c.label)}</div></div><div class="mt ${couleur}">${o.amount > 0 ? '+' : ''}${eur(o.amount)}</div></button>`;
  }

  function feuilleOp(id, opts) {
    const nouveau = !id;
    const o = nouveau ? { id: uid(), date: auj(), label: '', amount: 0, cat: 'divers_dep', docs: [], note: '', src: 'manuel' } : JSON.parse(JSON.stringify(opParId(id)));
    if (opts) Object.assign(o, opts);
    let sens = o.amount > 0 ? 'rec' : 'dep';
    const sensAvant = sens;
    const catAvant = o.cat;
    const docs = (o.docs || []).map(docParId).filter(Boolean);
    const h = entete(nouveau ? 'Nouvelle opération' : 'Opération') + `
      ${o.src === 'releve' ? `<p class="petit">🏦 ${o.amount > 0 ? 'Entrée' : 'Sortie'} d'argent lue sur le relevé${o.compte ? ' (compte …' + esc(o.compte.slice(-4)) + ')' : ''}${o.sensCorrige ? ' — sens corrigé' : ''}.</p>
        <button class="btn clair mini" id="fInverser" style="margin-bottom:10px">↕️ Mal lu ? Passer en ${o.amount > 0 ? 'dépense' : 'recette'}</button>` :
      `<div class="bascule"><button data-s="dep" class="${sens === 'dep' ? 'actif' : ''}">Dépense</button><button data-s="rec" class="${sens === 'rec' ? 'actif' : ''}">Recette</button></div>`}
      <div class="deux"><label class="champ">Date<input type="date" id="fDate" value="${o.date}" ${o.src === 'releve' ? 'disabled' : ''}></label>
      <label class="champ">Montant (€)<input id="fMt" inputmode="decimal" value="${o.amount ? Math.abs(o.amount).toFixed(2).replace('.', ',') : ''}" placeholder="0,00" ${o.src === 'releve' ? 'disabled' : ''}></label></div>
      ${o.src === 'releve' ? `<label class="champ">Nom (origine)<input id="fNom" value="${esc(o.nom || '')}" placeholder="${esc(L.nomOrigine(o.label) || 'Ex. : AXA – local du cabinet')}"></label>
        ${o.nomAncien ? '' : `<p class="tres-petit" style="margin:-4px 0 10px">Libellé du relevé : ${esc(o.label)}</p>`}<div id="nomSim"></div>` :
      `<label class="champ">Libellé<input id="fLib" value="${esc(o.label)}" placeholder="Ex. : Pharmacie du centre – gants"></label>`}
      <label class="champ">Catégorie<select id="fCat">${optionsCategories(avecSousClasse(o.cat, o.nom))}</select></label>
      ${D.machines.length && (o.cat === 'loa' || o.machine) ? `<label class="champ">Machine (loyer LOA)<select id="fMac"><option value="">Selon le libellé et le montant</option>${D.machines.map(mc => `<option value="${mc.id}" ${o.machine === mc.id ? 'selected' : ''}>${esc(mc.nom)}</option>`).join('')}</select></label>` : ''}
      <div id="similaires"></div>
      <label class="champ">Note<textarea id="fNote" rows="2" placeholder="Facultatif">${esc(o.note || '')}</textarea></label>
      <h3>Justificatifs</h3>
      ${o.manque && (o.docs || []).length ? `<p class="petit orange">⚠️ Il manque une facture de ${eur(o.manque)}${o.manqueLignes && o.manqueLignes.length ? ' (ligne ' + o.manqueLignes.map(l => l.replace(/(\d\d)(?=\d)/g, '$1 ')).join(', ') + ')' : ''} pour justifier tout le prélèvement.</p>` : ''}
      <div class="vignettes">${docs.map(d => vignette(d)).join('') || '<span class="petit">Aucun justificatif.</span>'}</div>
      <div class="rangee"><button class="btn clair mini" id="jPhoto">📷 Photo</button><button class="btn clair mini" id="jFichier">📄 Fichier</button><button class="btn clair mini" id="jListe">🔗 Existant</button></div>
      <button class="btn or plein" id="fOk">Enregistrer</button>
      ${nouveau ? '' : '<button class="btn danger plein" id="fSuppr">Supprimer l\'opération</button>'}`;
    ouvrir(h, f => {
      f.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
        sens = b.dataset.s; f.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('actif', x === b));
        // la catégorie suit le sens (dépense / recette)
        const sel = f.querySelector('#fCat'), c = L.CAT[baseCat(sel.value)];
        if (c && c.type !== 'auto' && c.type !== sens) choisirCat(sel, L.categoriser(libActuel(), sens === 'rec' ? 1 : -1, D.regles));
      });
      const champLib = f.querySelector('#fLib'), champNom = f.querySelector('#fNom');
      const libActuel = () => champLib ? champLib.value : o.label;
      const nomAvant = o.nom || '';
      const majNom = () => {
        const v = champNom.value.trim();
        const ref = Object.assign({}, o, { cat: baseCat(f.querySelector('#fCat').value) || o.cat });
        const autres = v && v !== nomAvant ? D.ops.filter(x => x.id !== o.id && x.amount < 0 && (!x.nom || x.nomAuto) && memePrelevement(x, ref)) : [];
        f.querySelector('#nomSim').innerHTML = autres.length ? `<label class="case"><input type="checkbox" id="fNomTous" checked><span>Donner ce nom ${autres.length > 1 ? 'aux ' + autres.length + ' autres prélèvements' : "à l'autre prélèvement"} de ${eur(Math.abs(o.amount))} (et aux prochains du même montant)</span></label>` : '';
      };
      if (champNom) champNom.oninput = majNom;
      const majSim = () => {
        const c = baseCat(f.querySelector('#fCat').value);
        const k = L.cle(libActuel());
        const n = k ? D.ops.filter(x => x.id !== o.id && L.cle(x.label) === k && x.cat !== c).length : 0;
        const mt = Math.abs(L.montant(f.querySelector('#fMt').value) || o.amount || 0);
        const nm = k && mt ? D.ops.filter(x => x.id !== o.id && L.cle(x.label) === k && Math.abs(Math.abs(x.amount) - mt) < 0.005 && x.cat !== c).length : 0;
        const autresMontants = k && mt ? D.ops.some(x => L.cle(x.label) === k && Math.abs(Math.abs(x.amount) - mt) >= 0.005) : false;
        f.querySelector('#similaires').innerHTML = (c !== catAvant && k) ? `<label class="case"><input type="checkbox" id="fApprendre" checked><span>Se souvenir : classer « ${esc(k)} » dans cette catégorie${n ? (n > 1 ? ` (et corriger les ${n} autres opérations semblables)` : ` (et corriger l'autre opération semblable)`) : ''}</span></label>
          ${autresMontants ? `<label class="case"><input type="checkbox" id="fMontant"><span>Seulement pour les montants de ${eur(mt)}${nm ? ` (${nm} autre${nm > 1 ? 's' : ''})` : ''} — utile quand un même assureur a plusieurs contrats</span></label>` : ''}` : '';
      };
      let catChoisie = f.querySelector('#fCat').value;
      f.querySelector('#fCat').onchange = e => {
        if (deplier(e.target, catChoisie)) return;
        catChoisie = e.target.value;
        const n = nomDeCat(catChoisie);
        if (n && champNom) { champNom.value = n; majNom(); }
        majSim();
      };
      if (champLib) champLib.oninput = () => {
        if (nouveau) choisirCat(f.querySelector('#fCat'), L.categoriser(champLib.value, sens === 'rec' ? 1 : -1, D.regles));
      };
      const lire = () => {
        const v = Math.abs(L.montant(f.querySelector('#fMt').value));
        o.date = f.querySelector('#fDate').value || auj();
        if (champLib) o.label = champLib.value.trim() || 'Opération';
        if (champNom) {
          const v = champNom.value.trim();
          if (v !== nomAvant) { if (v) { o.nom = v; delete o.nomAuto; } else { delete o.nom; delete o.nomAuto; } }
        }
        o.amount = isNaN(v) ? 0 : (sens === 'rec' ? v : -v);
        const vc = baseCat(f.querySelector('#fCat').value), vn = nomDeCat(f.querySelector('#fCat').value);
        if (vn && !champNom) { o.nom = vn; delete o.nomAuto; }
        if (vc && vc !== '__toutes') o.cat = vc;
        const fm = f.querySelector('#fMac'); if (fm) { if (fm.value) o.machine = fm.value; else delete o.machine; }
        o.note = f.querySelector('#fNote').value.trim();
      };
      const sauver = () => {
        lire();
        if (!o.amount) { bulle('Indiquez un montant'); return false; }
        if (o.cat !== catAvant) o.manuel = true;   // choix de l'utilisateur : jamais reclassé automatiquement
        let alignees = alignerSurCategorie(o) ? 1 : 0;
        const i = D.ops.findIndex(x => x.id === o.id);
        if (i >= 0) D.ops[i] = o; else D.ops.push(o);
        const ap = f.querySelector('#fApprendre');
        if (ap && ap.checked) {
          const k = L.cle(o.label);
          const fm = f.querySelector('#fMontant');
          const parMontant = fm && fm.checked;
          const mt = Math.abs(o.amount);
          if (parMontant) D.regles[k + '|' + mt.toFixed(2)] = o.cat; else D.regles[k] = o.cat;
          D.ops.forEach(x => {
            if (L.cle(x.label) !== k) return;
            if (parMontant && Math.abs(Math.abs(x.amount) - mt) >= 0.005) return;
            x.cat = o.cat; x.manuel = true; if (x !== o && alignerSurCategorie(x)) alignees++;
          });
        }
        const nt = f.querySelector('#fNomTous');
        if (nt && nt.checked && o.nom) {
          if (o.cat === 'assur') D.noms[cleNomMt(o, L.nomAssureur(o.label))] = o.nom;
          else D.noms[L.cle(o.label) + '|' + Math.abs(o.amount).toFixed(2)] = o.nom;
          D.ops.forEach(x => { if (x !== o && x.amount < 0 && (!x.nom || x.nomAuto) && memePrelevement(x, o)) { x.nom = o.nom; x.nomAuto = true; } });
        }
        nommerAssurances();
        if (alignees) setTimeout(() => bulle(alignees + ' ligne' + (alignees > 1 ? 's' : '') + ' passée' + (alignees > 1 ? 's' : '') + ' en recettes (catégorie de recettes)', 4000), 300);
        enregistrer();
        return true;
      };
      f.querySelector('#fOk').onclick = () => { if (sauver()) { pile.length = 0; fermer(); dessiner(); bulle('Enregistré'); } };
      const inv = f.querySelector('#fInverser');
      if (inv) inv.onclick = () => {
        pile.push(() => feuilleOp(o.id));
        confirmer(`Le relevé a été mal lu et cette opération est en réalité une <b>${o.amount > 0 ? 'dépense' : 'recette'}</b> ?`, () => {
          const x = opParId(o.id);
          if (!x) return;
          x.amount = -x.amount;
          x.sensCorrige = !x.sensCorrige;
          const c = L.CAT[x.cat];
          if (!c || c.type !== (x.amount > 0 ? 'rec' : 'dep')) x.cat = L.categoriser(x.label, x.amount, D.regles);
          enregistrer(); dessiner(); feuilleOp(x.id);
          bulle('Corrigé : ' + (x.amount > 0 ? 'recette' : 'dépense'));
        }, 'Oui, corriger');
      };
      const sup = f.querySelector('#fSuppr');
      if (sup) sup.onclick = () => { pile.push(() => feuilleOp(o.id)); confirmer('Supprimer cette opération ? Les justificatifs restent dans Documents.', () => { D.ops = D.ops.filter(x => x.id !== o.id); enregistrer(); dessiner(); }, 'Supprimer', true); };
      const garderEtOuvrir = action => { if (!sauver()) return; action(); };
      f.querySelector('#jPhoto').onclick = () => garderEtOuvrir(() => photo(o.id));
      f.querySelector('#jFichier').onclick = () => garderEtOuvrir(() => fichier(o.id));
      f.querySelector('#jListe').onclick = () => garderEtOuvrir(() => choisirDocPour(o.id));
      f.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => { if (!sauver()) return; pile.push(() => feuilleOp(o.id)); feuilleDoc(b.dataset.doc); });
    });
  }
  function vignette(d) {
    const img = /^image\//.test(d.mime || '') ? `style="background-image:url('doc/${encodeURIComponent(d.file)}')"` : '';
    return `<button data-doc="${d.id}" ${img}>${img ? '' : '📄'}</button>`;
  }
  function choisirDocPour(opId) {
    const libres = D.docs.filter(d => !opDuDoc(d.id) && !d.doublonDe).sort((a, b) => (b.added || '') < (a.added || '') ? -1 : 1);
    const o = opParId(opId);
    // les documents dont le montant correspond passent en premier
    libres.sort((a, b) => {
      const ma = a.fac && a.fac.amount && Math.abs(a.fac.amount - Math.abs(o.amount)) < 0.015 ? 0 : 1;
      const mb = b.fac && b.fac.amount && Math.abs(b.fac.amount - Math.abs(o.amount)) < 0.015 ? 0 : 1;
      return ma - mb;
    });
    pile.push(() => feuilleOp(opId));
    ouvrir(entete('Choisir un document') + (libres.length ? `<div class="liste-choix">${libres.map(d => `<button data-d="${d.id}">${esc(d.fac && d.fac.vendor || d.name)}<br><span class="petit">${d.fac && d.fac.amount ? eur(d.fac.amount) : ''} ${d.fac && d.fac.date ? '· ' + dfr(d.fac.date) : ''}</span></button>`).join('')}</div>` : '<p class="vide">Tous les documents sont déjà rattachés.</p>'),
      f => f.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { rattacher(b.dataset.d, opId); fermer(); bulle('Justificatif rattaché'); }));
  }
  function rattacher(docId, opId) {
    D.ops.forEach(x => { if (x.docs) x.docs = x.docs.filter(i => i !== docId); });
    const o = opParId(opId);
    if (!o) return;
    o.docs = o.docs || [];
    if (!o.docs.includes(docId)) o.docs.push(docId);
    enregistrer();
  }

  // ------------------------------------------------------------------ DOCUMENTS
  const DOSSIERS = [
    { id: 'facture', label: 'Factures', ico: '🧾', ajout: 'une facture' },
    { id: 'contrat', label: 'Contrats', ico: '📝', ajout: 'un contrat' },
    { id: 'statuts', label: 'Statuts & juridique', ico: '🏛️', ajout: 'un document juridique' },
    { id: 'admin', label: 'Administratif', ico: '🗂️', ajout: 'un document administratif' },
  ];
  const DOSSIER = {}; DOSSIERS.forEach(x => { DOSSIER[x.id] = x; });
  const dossierDe = d => d.dossier || 'facture';
  /** Dernier jour couvert par les relevés importés. */
  const finReleves = () => D.ops.reduce((m, o) => o.src === 'releve' && o.date > m ? o.date : m, '');
  /** Facture sans rien à rapprocher : 0 €, ou émise trop récemment pour être déjà sur un relevé. */
  function attenteFacture(d) {
    if (!d.fac) return '';
    if (d.fac.amount === 0) return 'zero';
    const fin = finReleves();
    if (fin && d.fac.date && Date.parse(d.fac.date) > Date.parse(fin) - 3 * 864e5) return 'attente';
    // ni le mois de la facture ni le suivant ne sont dans un relevé importé : impossible de la rattacher
    if (d.fac.date && moisAvecReleve().size && !moisAvecReleve().has(d.fac.date.slice(0, 7)) && !moisAvecReleve().has(moisSuivant(d.fac.date))) return 'sansreleve';
    return '';
  }
  let cacheMois = null, cacheMoisN = -1;
  function moisAvecReleve() {
    if (cacheMois && cacheMoisN === D.ops.length) return cacheMois;
    cacheMois = new Set(D.ops.filter(o => o.src === 'releve').map(o => o.date.slice(0, 7))); cacheMoisN = D.ops.length;
    return cacheMois;
  }
  const moisSuivant = iso => { const [a, m] = iso.split('-').map(Number); return m === 12 ? (a + 1) + '-01' : a + '-' + String(m + 1).padStart(2, '0'); };
  const nomMois = ym => NOMS_MOIS[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4);
  const titreDoc = d => d.titre || (dossierDe(d) === 'facture' && d.fac && d.fac.vendor) || d.name || 'Document';
  const joursAvant = date => date ? Math.round((Date.parse(date) - Date.parse(auj())) / 864e5) : null;
  /** Date limite pour résilier un contrat (échéance moins le préavis). */
  function limiteResiliation(d) {
    const c = d.contrat || {};
    if (!c.echeance) return null;
    const e = new Date(c.echeance + 'T00:00:00Z');
    e.setUTCMonth(e.getUTCMonth() - (+c.preavis || 0));
    return e.toISOString().slice(0, 10);
  }
  /** Contrats à résilier bientôt et documents qui expirent (pour l'accueil). */
  function echeances() {
    const out = [];
    D.docs.forEach(d => {
      if (dossierDe(d) === 'contrat') {
        const l = limiteResiliation(d), j = joursAvant(l);
        if (j != null && j >= -15 && j <= 60) out.push({ d, j, txt: j >= 0 ? `résiliation possible jusqu'au ${dfr(l)}` : `échéance du préavis passée (${dfr(l)})` });
      } else if (d.expire) {
        const j = joursAvant(d.expire);
        if (j != null && j <= 30) out.push({ d, j, txt: j >= 0 ? `expire le ${dfr(d.expire)}` : `expiré depuis le ${dfr(d.expire)}` });
      }
    });
    return out.sort((a, b) => a.j - b.j);
  }

  let filtreDocs = 'tous', rechercheDocs = '';
  function vDocuments(m) {
    const libres = D.docs.filter(d => dossierDe(d) === 'facture' && !opDuDoc(d.id) && !d.doublonDe && !attenteFacture(d));
    let liste = D.docs.slice().sort((a, b) => (a.added || '') < (b.added || '') ? 1 : -1);
    if (filtreDocs === 'libres') liste = liste.filter(d => dossierDe(d) === 'facture' && !opDuDoc(d.id) && !d.doublonDe && !attenteFacture(d));
    else if (filtreDocs === 'dext') liste = aEnvoyerDext().slice().reverse();
    else if (DOSSIER[filtreDocs]) liste = liste.filter(d => dossierDe(d) === filtreDocs);
    const q = L.sansAccents(rechercheDocs).toLowerCase();
    if (q) liste = liste.filter(d => L.sansAccents([titreDoc(d), d.name, d.note, d.text, d.contrat && d.contrat.fournisseur].join(' ')).toLowerCase().includes(q));
    const dos = DOSSIER[filtreDocs];
    const nb = id => D.docs.filter(d => dossierDe(d) === id).length;
    let h = `<div class="actions"><button class="gros" id="dPhoto"><span>📷</span>Photographier${dos && dos.id !== 'facture' ? ' ' + dos.ajout : ''}</button><button class="gros clair" id="dFichier"><span>📄</span>Importer PDF / image / ZIP</button></div>
      <input class="recherche" id="qd" type="search" placeholder="🔍 Rechercher dans les documents" value="${esc(rechercheDocs)}">
      <div class="puces"><button class="puce ${filtreDocs === 'tous' ? 'actif' : ''}" data-fd="tous">Tous (${D.docs.length})</button>
      ${DOSSIERS.map(x => `<button class="puce ${filtreDocs === x.id ? 'actif' : ''}" data-fd="${x.id}">${x.ico} ${x.label} (${nb(x.id)})</button>`).join('')}
      <button class="puce ${filtreDocs === 'libres' ? 'actif' : ''}" data-fd="libres">⚠️ Factures non rattachées (${libres.length})</button>
      <button class="puce ${filtreDocs === 'dext' ? 'actif' : ''}" data-fd="dext">📤 À envoyer à Dext (${aEnvoyerDext().length})</button></div>
      ${filtreDocs === 'dext' && aEnvoyerDext().length ? `<button class="btn or plein" id="dDext" style="margin-bottom:10px">📤 Envoyer les ${aEnvoyerDext().length} factures à Dext</button>` : ''}
      ${filtreDocs === 'libres' && libres.length ? `<div class="rangee" style="margin-bottom:10px"><button class="btn or" id="dRappro">🔗 Rapprocher avec les relevés</button><button class="btn clair" id="dRelire">🔄 Relire les PDF</button></div>
        <p class="tres-petit">« Rapprocher » cherche aussi les prélèvements qui regroupent plusieurs factures. « Relire » relit toutes les pages des factures PDF (montant mal lu, sous-total au lieu du total).</p>` : ''}`;
    if (filtreDocs === 'tous' && !q) h += `<p class="tres-petit">Les documents ajoutés depuis « Tous » vont dans Factures : choisissez d'abord un dossier pour un contrat, les statuts ou un document administratif.</p>`;
    if (!liste.length) h += `<div class="vide">Aucun document${q ? ' trouvé' : ''}.<br><span class="petit">Astuce : depuis vos mails ou la galerie, « Partager » → ME Gestion.</span></div>`;
    h += `<div class="grille">${liste.map(d => {
      const img = /^image\//.test(d.mime || '') ? `style="background-image:url('doc/${encodeURIComponent(d.file)}')"` : '';
      const ds = dossierDe(d);
      let etat = '', sous = '';
      if (ds === 'facture') {
        const o = opDuDoc(d.id);
        sous = `${d.fac && d.fac.amount ? eur(d.fac.amount) : '—'} ${d.fac && d.fac.date ? '· ' + dfr(d.fac.date) : ''}`;
        const at = o ? '' : attenteFacture(d);
        etat = `<div class="etat ${o || d.doublonDe || at ? 'vert' : 'orange'}">${o ? '✅ Rattachée' : d.doublonDe ? '♊ Doublon' : at === 'zero' ? '0 € · rien à payer' : at === 'attente' ? '⏳ Prochain relevé' : at === 'sansreleve' ? '📅 Relevé non importé' : '⚠️ Non rattachée'}${d.dext ? ' · 📤 Dext' : ''}</div>`;
      } else if (ds === 'contrat') {
        const c = d.contrat || {};
        sous = c.echeance ? 'Échéance ' + dfr(c.echeance) : (c.fournisseur ? esc(c.fournisseur) : 'Contrat');
        const j = joursAvant(limiteResiliation(d));
        if (j != null && j >= 0 && j <= 60) etat = `<div class="etat orange">⏰ À résilier avant ${j} j</div>`;
      } else {
        sous = d.dateDoc ? dfr(d.dateDoc) : DOSSIER[ds].label;
        const j = joursAvant(d.expire);
        if (j != null && j <= 30) etat = `<div class="etat ${j < 0 ? 'rouge' : 'orange'}">${j < 0 ? '⛔ Expiré' : '⏰ Expire dans ' + j + ' j'}</div>`;
      }
      return `<button class="doc" data-doc="${d.id}"><div class="vign" ${img}>${img ? '' : DOSSIER[ds].ico}</div><div class="info"><div class="n">${esc(titreDoc(d))}</div>
        <div class="petit">${sous}</div>${etat}</div></button>`;
    }).join('')}</div>`;
    m.innerHTML = h;
    const dossierAjout = () => DOSSIER[filtreDocs] ? filtreDocs : 'facture';
    $('#dPhoto').onclick = () => photo(null, dossierAjout());
    $('#dFichier').onclick = () => fichier(null, dossierAjout());
    const qd = $('#qd');
    qd.oninput = () => { rechercheDocs = qd.value; const pos = qd.selectionStart; vDocuments(m); const c = $('#qd'); c.focus(); c.setSelectionRange(pos, pos); };
    m.querySelectorAll('[data-fd]').forEach(b => b.onclick = () => { filtreDocs = b.dataset.fd; vDocuments(m); });
    const bd = $('#dDext'); if (bd) bd.onclick = () => lancerDext();
    const br = $('#dRappro'); if (br) br.onclick = () => { const r = rapprocherTout(); dessiner(); bulle(resumeRappro(r), 4000); };
    const bl = $('#dRelire'); if (bl) bl.onclick = () => {
      const f = libres.filter(d => /pdf/i.test(d.mime || '') || /\.pdf$/i.test(d.file || '')).map(d => d.file);
      if (!f.length) { bulle('Aucune facture PDF à relire'); return; }
      if (!A) { bulle('Disponible sur le téléphone'); return; }
      App.lecture(true, 'Lecture des factures…'); A.relireTout(JSON.stringify(f));
    };
    m.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => feuilleDoc(b.dataset.doc));
  }

  // ------------------------------------------------------------------ envoi des factures à Dext (une par e-mail)
  const aEnvoyerDext = () => D.docs.filter(d => dossierDe(d) === 'facture' && !d.dext && !d.doublonDe)
    .sort((a, b) => ((a.fac && a.fac.date) || a.added || '') < ((b.fac && b.fac.date) || b.added || '') ? -1 : 1);
  function nomPourEnvoi(d) {
    const o = opDuDoc(d.id), f = d.fac || {};
    const date = (o && o.date) || f.date || (d.added || '').slice(0, 10);
    const lib = L.sansAccents((o && nomOp(o)) || f.vendor || d.name || 'facture').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
    const mt = (o && o.amount) ? Math.abs(o.amount) : f.amount;
    return date + '_' + lib + (mt ? '_' + L.euros(mt) : '');
  }
  let dext = null;   // { ids, i, derniere }
  function lancerDext(ids) {
    ids = ids || aEnvoyerDext().map(d => d.id);
    if (!ids.length) { bulle('Toutes les factures ont déjà été envoyées à Dext 👍'); return; }
    if (!A) { bulle('Disponible sur le téléphone'); return; }
    // l'adresse Dext du cabinet n'est demandée qu'une fois, et reste seulement sur le téléphone
    if (!/@/.test(D.reglages.dext || '')) {
      ouvrir(entete('Adresse Dext') + `<p class="petit">Collez l'adresse Dext que vous a donnée votre expert-comptable (elle se termine par @dext.cc).</p>
        <label class="champ">Adresse Dext<input id="xAdr" type="email" placeholder="…@dext.cc"></label><button class="btn or plein" id="xAdrOk">Continuer</button>`, f => {
        f.querySelector('#xAdrOk').onclick = () => {
          const v = f.querySelector('#xAdr').value.trim();
          if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) { bulle('Adresse e-mail incorrecte'); return; }
          D.reglages.dext = v; enregistrer(); fermer(); lancerDext(ids);
        };
      });
      return;
    }
    dext = { ids, i: 0, derniere: null };
    etapeDext();
  }
  function etapeDext() {
    if (!dext) return;
    if (dext.i >= dext.ids.length) {
      const n = dext.ids.filter(id => (docParId(id) || {}).dext).length;
      dext = null;
      ouvrir(entete('Envoi à Dext terminé') + `<p>📤 <b>${n}</b> facture${n > 1 ? 's' : ''} envoyée${n > 1 ? 's' : ''} à Dext.</p><button class="btn plein" data-fermer>OK</button>`);
      dessiner();
      return;
    }
    const d = docParId(dext.ids[dext.i]);
    if (!d) { dext.i++; return etapeDext(); }
    const f = d.fac || {}, o = opDuDoc(d.id);
    const img = /^image\//.test(d.mime || '') ? `<img class="apercu" style="max-height:30vh" src="doc/${encodeURIComponent(d.file)}">` : `<div class="pdf">📄</div>`;
    const prec = dext.derniere && docParId(dext.derniere);
    ouvrir(entete(`Dext : facture ${dext.i + 1} / ${dext.ids.length}`) +
      (prec ? `<p class="petit">✅ « ${esc(titreDoc(prec))} » marquée envoyée. <button class="btn clair mini" id="xPasPartie">Elle n'est pas partie</button></p>` : '') +
      img + `<p><b>${esc(titreDoc(d))}</b><br><span class="petit">${(o && eur(Math.abs(o.amount))) || (f.amount ? eur(f.amount) : '')} ${f.date ? '· ' + dfr(f.date) : (o ? '· ' + dfr(o.date) : '')}</span></p>
      <p class="tres-petit">Votre messagerie va s'ouvrir avec la facture en pièce jointe, adressée à ${esc(D.reglages.dext)}. Appuyez sur Envoyer, puis revenez ici.</p>
      <button class="btn or plein" id="xEnvoyer">📤 Envoyer cette facture</button>
      <div class="rangee" style="margin-top:8px"><button class="btn clair" id="xPasser">Passer</button><button class="btn clair" id="xDeja">Déjà envoyée</button><button class="btn danger" id="xStop">Arrêter</button></div>`, fl => {
      const pp = fl.querySelector('#xPasPartie');
      if (pp) pp.onclick = () => { delete prec.dext; enregistrer(); dext.i--; dext.derniere = null; etapeDext(); };
      fl.querySelector('#xEnvoyer').onclick = () => {
        const nom = nomPourEnvoi(d);
        const montant = (o && Math.abs(o.amount)) || f.amount;
        A.envoyerMail(D.reglages.dext, 'Facture ' + (f.vendor || (o && nomOp(o)) || '') + (f.date ? ' du ' + dfr(f.date) : ''),
          (D.reglages.societe || '') + ' – ' + (f.vendor || (o && nomOp(o)) || 'facture') + (montant ? ' – ' + eur(montant) : '') + (f.date ? ' – ' + dfr(f.date) : ''), d.file, nom);
      };
      fl.querySelector('#xPasser').onclick = () => { dext.derniere = null; dext.i++; etapeDext(); };
      fl.querySelector('#xDeja').onclick = () => { d.dext = auj(); enregistrer(); dext.derniere = null; dext.i++; etapeDext(); };
      fl.querySelector('#xStop').onclick = () => { dext = null; fermer(); dessiner(); };
    });
  }
  function retourMail(echec) {
    if (!dext) return;
    if (echec) return etapeDext();
    const d = docParId(dext.ids[dext.i]);
    if (d) { d.dext = auj(); enregistrer(); dext.derniere = d.id; }
    dext.i++;
    etapeDext();
  }

  function choixDossier(d) {
    return `<label class="champ">Dossier<select id="dDossier">${DOSSIERS.map(x => `<option value="${x.id}" ${dossierDe(d) === x.id ? 'selected' : ''}>${x.ico} ${x.label}</option>`).join('')}</select></label>`;
  }

  function feuilleDoc(id) {
    const d = docParId(id);
    if (!d) return;
    const ds = dossierDe(d);
    if (ds !== 'facture') return feuilleDocAutre(d);
    const o = opDuDoc(id);
    const fac = d.fac || {};
    const cands = o ? [] : L.correspondances(D.ops, fac).slice(0, 5);
    const img = /^image\//.test(d.mime || '');
    let h = entete(fac.vendor || 'Facture') +
      (img ? `<img class="apercu" src="doc/${encodeURIComponent(d.file)}" id="dOuvrir">` : `<div class="pdf" id="dOuvrir">📄<div class="petit">Toucher pour ouvrir</div></div>`) +
      `<div class="carte"><h2>Lu sur la facture</h2>
      <label class="champ">Fournisseur<input id="dVendeur" value="${esc(fac.vendor || '')}"></label>
      <div class="deux"><label class="champ">Montant TTC (€)<input id="dMt" inputmode="decimal" value="${fac.amount ? fac.amount.toFixed(2).replace('.', ',') : ''}"></label>
      <label class="champ">Date<input type="date" id="dDate" value="${fac.date || ''}"></label></div>
      ${fac.tva ? `<p class="petit">TVA indiquée : ${eur(fac.tva)}</p>` : ''}
      ${choixDossier(d)}
      <button class="btn clair mini" id="dMaj">Mettre à jour</button></div>`;
    if (o) {
      h += `<div class="carte"><h2>Rattachée à</h2>${ligneOp(o)}<button class="btn clair mini" id="dDetacher">Détacher</button></div>`;
    } else {
      h += `<div class="carte"><h2>Rattacher à une opération</h2>`;
      if (cands.length) h += `<p class="petit">Opérations du relevé avec le même montant :</p>` + cands.map(c => `<div style="display:flex;gap:6px;align-items:center">${ligneOp(c).replace('class="op"', 'class="op" style="flex:1;min-width:0"')}<button class="btn mini" data-lier="${c.id}">Lier</button></div>`).join('');
      else h += `<p class="petit">Aucune ligne du relevé ne correspond${fac.amount ? ' à ' + eur(fac.amount) : ''} pour l'instant. Elle sera rattachée automatiquement à l'import du prochain relevé.</p>`;
      const jd = fac.date ? Date.parse(fac.date) : null;
      const memes = !fac.vendor || jd == null ? [] : D.ops.filter(x => x.amount < 0 && !cands.includes(x) && L.libelleDe(x, fac.vendor) && Math.abs(Date.parse(x.date) - jd) <= 60 * 864e5)
        .sort((a, b) => Math.abs(Date.parse(a.date) - jd) - Math.abs(Date.parse(b.date) - jd)).slice(0, 4);
      if (memes.length) h += `<p class="petit" style="margin-top:10px">Prélèvements ${esc(fac.vendor)} proches de cette date :</p>` + memes.map(c => {
        const ecart = Math.abs(c.amount) - (fac.amount || 0);
        const pourquoi = (c.docs || []).length ? `déjà ${(c.docs || []).length} justificatif${(c.docs || []).length > 1 ? 's' : ''}` : Math.abs(ecart) >= 0.015 ? `montant différent (${ecart > 0 ? '+' : ''}${eur(ecart)})` : 'même montant';
        return `<div style="display:flex;gap:6px;align-items:center">${ligneOp(c).replace('class="op"', 'class="op" style="flex:1;min-width:0"')}<button class="btn mini" data-lier="${c.id}">Lier</button></div><p class="tres-petit" style="margin:-4px 0 6px">${pourquoi}</p>`;
      }).join('');
      const at = attenteFacture(d);
      if (at === 'zero') h += `<p class="petit vert">Facture à 0 € : rien n'a été prélevé, pas besoin de la rattacher.</p>`;
      else if (at === 'attente') h += `<p class="petit">⏳ Émise après le ${dfr(finReleves())} (fin du dernier relevé importé) : elle sera rattachée avec le prochain relevé.</p>`;
      else if (at === 'sansreleve') h += `<p class="petit">📅 Aucun relevé importé pour ${nomMois(fac.date.slice(0, 7))} ni ${nomMois(moisSuivant(fac.date))} : importez le relevé de ${nomMois(moisSuivant(fac.date))} pour la rattacher.</p>`;
      h += `<button class="btn plein" id="dCreer">➕ Créer une dépense avec cette facture</button>
        <p class="tres-petit">Par exemple si elle a été payée en espèces ou avec une autre carte.</p></div>`;
    }
    h += d.dext ? `<p class="petit">📤 Envoyée à Dext le ${dfr(d.dext)}. <button class="btn clair mini" id="dDextRe">Renvoyer</button></p>`
      : `<button class="btn plein" id="dDextUn" style="margin-bottom:10px">📤 Envoyer à Dext</button>`;
    h += `<div class="rangee"><button class="btn clair" id="dPartager">Partager</button><button class="btn clair" id="dRelire">Relire</button><button class="btn danger" id="dSuppr">Supprimer</button></div>`;
    ouvrir(h, f => {
      const du = f.querySelector('#dDextUn') || f.querySelector('#dDextRe');
      if (du) du.onclick = () => lancerDext([id]);
      f.querySelector('#dOuvrir').onclick = () => A && A.ouvrirDocument(d.file);
      const lireChamps = () => {
        const v = L.montant(f.querySelector('#dMt').value);
        d.fac = { amount: isNaN(v) ? null : Math.abs(v), date: f.querySelector('#dDate').value || null, vendor: f.querySelector('#dVendeur').value.trim(), tva: fac.tva || null };
        enregistrer();
      };
      f.querySelector('#dMaj').onclick = () => { lireChamps(); fermer(); feuilleDoc(id); };
      f.querySelector('#dDossier').onchange = e => { changerDossier(d, e.target.value); };
      const det = f.querySelector('#dDetacher');
      if (det) det.onclick = () => { o.docs = o.docs.filter(x => x !== id); enregistrer(); fermer(); feuilleDoc(id); dessiner(); };
      f.querySelectorAll('[data-lier]').forEach(b => b.onclick = () => { rattacher(id, b.dataset.lier); pile.length = 0; fermer(); dessiner(); bulle('Justificatif rattaché'); });
      f.querySelectorAll('.op').forEach(b => b.onclick = () => { pile.push(() => feuilleDoc(id)); feuilleOp(b.dataset.op); });
      const cr = f.querySelector('#dCreer');
      if (cr) cr.onclick = () => {
        lireChamps();
        const fc = d.fac;
        const lib = fc.vendor || d.name;
        pile.length = 0;
        feuilleOp(null, { date: fc.date || auj(), label: lib, amount: -(fc.amount || 0), cat: L.categoriser(lib + ' ' + (d.text || '').slice(0, 300), -1, D.regles), docs: [id], src: 'facture' });
      };
      boutonsCommuns(f, d);
    });
  }

  function changerDossier(d, nv) {
    d.dossier = nv;
    if (nv !== 'facture') D.ops.forEach(x => { if (x.docs) x.docs = x.docs.filter(i => i !== d.id); });
    enregistrer();
    fermer(); dessiner(); feuilleDoc(d.id);
    bulle('Rangé dans ' + DOSSIER[nv].label);
  }

  function boutonsCommuns(f, d) {
    f.querySelector('#dPartager').onclick = () => A && A.partagerDocument(d.file);
    const rl = f.querySelector('#dRelire');
    if (rl) rl.onclick = () => { if (A) { App.lecture(true); A.relireDocument(d.file); } };
    f.querySelector('#dSuppr').onclick = () => { pile.push(() => feuilleDoc(d.id)); confirmer('Supprimer définitivement ce document du téléphone ?', () => {
      D.ops.forEach(x => { if (x.docs) x.docs = x.docs.filter(i => i !== d.id); });
      D.docs = D.docs.filter(x => x.id !== d.id);
      if (A) A.supprimerDocument(d.file);
      enregistrer(); dessiner();
    }, 'Supprimer', true); };
  }

  /** Le contrat justifie tous ses prélèvements (et les classe dans sa catégorie). Renvoie leur nombre. */
  function appliquerContrat(d) {
    const c = d.contrat || {};
    let n = 0;
    D.ops.forEach(o => {
      const lie = L.lieeAuContrat(o, c.cle);
      const a = (o.docs || []).includes(d.id);
      if (!lie) { if (a) o.docs = o.docs.filter(i => i !== d.id); return; }
      o.docs = o.docs || [];
      if (!a) o.docs.push(d.id);
      if (c.cat && o.cat !== c.cat) { o.cat = c.cat; o.manuel = true; }
      n++;
    });
    if (c.cle && c.cat) D.regles[c.cle] = c.cat;   // les prochains relevés seront classés pareil
    enregistrer();
    return n;
  }

  /** Contrats, statuts, documents administratifs. */
  function feuilleDocAutre(d) {
    const ds = dossierDe(d);
    const img = /^image\//.test(d.mime || '');
    const c = d.contrat || {};
    // dépenses régulières que le contrat peut concerner
    // un même fournisseur (MACSF…) peut prélever plusieurs contrats : on propose aussi « libellé + montant »
    const cles = {}, montants = {};
    D.ops.filter(o => o.amount < 0).forEach(o => {
      const k = L.cle(o.label); if (!k) return;
      cles[k] = (cles[k] || 0) + 1;
      const mt = Math.abs(o.amount).toFixed(2);
      (montants[k] = montants[k] || {})[mt] = ((montants[k] || {})[mt] || 0) + 1;
    });
    const listeCles = [];
    Object.keys(cles).filter(k => cles[k] >= 2 || (c.cle || '').split('|')[0] === k).sort().forEach(k => {
      listeCles.push({ v: k, t: `${k} (tous les montants, ${cles[k]} fois)` });
      const mts = Object.keys(montants[k]);
      if (mts.length > 1 && mts.length <= 15) mts.sort((a, b) => b - a).forEach(mt => listeCles.push({ v: k + '|' + mt, t: `${k} — ${eur(+mt)} (${montants[k][mt]} fois)` }));
    });
    const catsDep = L.CATS.filter(x => x.type === 'dep' && x.id !== 'aclasser');
    const catContrat = c.cat || L.categorieContrat((d.titre || '') + ' ' + (d.name || '') + ' ' + (d.text || '')) || '';
    let h = entete(titreDoc(d)) +
      (img ? `<img class="apercu" src="doc/${encodeURIComponent(d.file)}" id="dOuvrir">` : `<div class="pdf" id="dOuvrir">📄<div class="petit">Toucher pour ouvrir</div></div>`) +
      `<div class="carte"><label class="champ">Titre<input id="aTitre" value="${esc(d.titre || '')}" placeholder="${ds === 'statuts' ? 'Ex. : Statuts mis à jour 2024' : ds === 'contrat' ? 'Ex. : Contrat Doctolib' : 'Ex. : Extrait Kbis, attestation URSSAF…'}"></label>
      ${choixDossier(d)}`;
    if (ds === 'contrat') {
      const lie = c.cle ? D.ops.filter(o => L.lieeAuContrat(o, c.cle)) : [];
      const unAn = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
      const coutAn = -lie.filter(o => o.date > unAn).reduce((s, o) => s + o.amount, 0);
      h += `<label class="champ">Fournisseur<input id="aFourn" value="${esc(c.fournisseur || '')}"></label>
        <label class="champ">Dépense liée dans les relevés<select id="aCle"><option value="">— Aucune —</option>${listeCles.map(x => `<option value="${esc(x.v)}" ${c.cle === x.v ? 'selected' : ''}>${esc(x.t)}</option>`).join('')}</select></label>
        <label class="champ">Classer ces prélèvements en<select id="aCat"><option value="">— Ne pas changer —</option>${catsDep.map(x => `<option value="${x.id}" ${catContrat === x.id ? 'selected' : ''}>${x.ico} ${esc(x.label)}</option>`).join('')}</select></label>
        ${c.cle ? `<p class="petit">Coût sur les 12 derniers mois : <b>${eur0(coutAn)}</b> (${lie.filter(o => o.date > unAn).length} prélèvements). À l'enregistrement, ce contrat sert de justificatif à ces ${lie.length} prélèvement${lie.length > 1 ? 's' : ''}.</p>` : '<p class="tres-petit">Choisissez le prélèvement de ce contrat : s\'il y en a plusieurs du même assureur, prenez la ligne avec le bon montant.</p>'}
        <div class="deux"><label class="champ">Début<input type="date" id="aDebut" value="${c.debut || ''}"></label>
        <label class="champ">Échéance / fin<input type="date" id="aEch" value="${c.echeance || ''}"></label></div>
        <label class="champ">Préavis de résiliation (mois)<input id="aPreavis" inputmode="numeric" value="${c.preavis || ''}" placeholder="Ex. : 1, 2 ou 3"></label>
        ${limiteResiliation(d) ? `<p class="petit">📅 Pour résilier à l'échéance, envoyer la résiliation avant le <b>${dfr(limiteResiliation(d))}</b>.</p>` : ''}`;
    } else {
      h += `<div class="deux"><label class="champ">Date du document<input type="date" id="aDate" value="${d.dateDoc || ''}"></label>
        <label class="champ">Expire le (facultatif)<input type="date" id="aExpire" value="${d.expire || ''}"></label></div>`;
    }
    h += `<label class="champ">Note<textarea id="aNote" rows="2">${esc(d.note || '')}</textarea></label>
      <button class="btn or plein" id="aOk">Enregistrer</button></div>
      <div class="rangee"><button class="btn clair" id="dPartager">Partager</button><button class="btn danger" id="dSuppr">Supprimer</button></div>`;
    ouvrir(h, f => {
      f.querySelector('#dOuvrir').onclick = () => A && A.ouvrirDocument(d.file);
      const lire = () => {
        d.titre = f.querySelector('#aTitre').value.trim();
        d.note = f.querySelector('#aNote').value.trim();
        if (ds === 'contrat') {
          d.contrat = { fournisseur: f.querySelector('#aFourn').value.trim(), cle: f.querySelector('#aCle').value, cat: f.querySelector('#aCat').value || null,
            debut: f.querySelector('#aDebut').value || null,
            echeance: f.querySelector('#aEch').value || null, preavis: Math.max(0, parseInt(f.querySelector('#aPreavis').value, 10) || 0) };
        } else {
          d.dateDoc = f.querySelector('#aDate').value || null;
          d.expire = f.querySelector('#aExpire').value || null;
        }
        enregistrer();
      };
      f.querySelector('#aOk').onclick = () => {
        lire();
        const n = ds === 'contrat' ? appliquerContrat(d) : 0;
        pile.length = 0; fermer(); dessiner();
        bulle(n ? `Enregistré · ${n} prélèvement${n > 1 ? 's' : ''} justifié${n > 1 ? 's' : ''} par ce contrat` : 'Enregistré', 3500);
      };
      if (ds === 'contrat') f.querySelector('#aCle').onchange = () => { lire(); fermer(); feuilleDoc(d.id); };
      f.querySelector('#dDossier').onchange = e => { lire(); changerDossier(d, e.target.value); };
      boutonsCommuns(f, d);
    });
  }

  // ------------------------------------------------------------------ photo, fichiers, relevés (retours du téléphone)
  let opPourDoc = null, dossierPourDoc = 'facture';
  function photo(opId, dossier) { opPourDoc = opId; dossierPourDoc = dossier || 'facture'; if (A) A.photo(); else bulle('Disponible sur le téléphone'); }
  function fichier(opId, dossier) { opPourDoc = opId; dossierPourDoc = dossier || 'facture'; if (A) A.choisirDocument(); else bulle('Disponible sur le téléphone'); }
  function importerReleve() { if (A) A.choisirReleve(); else bulle('Disponible sur le téléphone'); }

  let lot = null;   // import d'un ZIP de factures (Dext)
  function onDocumentLot(info) {
    // le ZIP va dans le dossier d'où il a été importé (Contrats, Statuts…), Factures sinon
    lot = lot || { ids: [], lies: 0, doublons: 0, dossier: opPourDoc ? 'facture' : (dossierPourDoc || 'facture') };
    const texte = info.text || '';
    // même facture déjà présente (ZIP importé deux fois) : on ne la garde pas en double
    if (texte.length > 30 && D.docs.some(x => x.text && x.text.slice(0, 600) === texte.slice(0, 600))) {
      if (A) A.supprimerDocument(info.file);
      lot.doublons++;
      return;
    }
    const fac = L.lireFacture(texte, auj());
    if (L.estRecapFree({ fac, text: texte })) { if (A) A.supprimerDocument(info.file); lot.recaps = (lot.recaps || 0) + 1; return; }
    const d = { id: uid(), file: info.file, name: info.name, mime: info.mime, added: new Date().toISOString(), text: texte.slice(0, 20000), fac, dossier: lot.dossier, lot: info.zip || '' };
    D.docs.push(d);
    if (L.appartenance(texte, 'doc').verdict === 'autre') d.autre = true;
    if (comptesAnnuels(d, info)) { if (d.comptes) lot.comptes = (lot.comptes || 0) + 1; enregistrer(); return; }
    if (lot.dossier === 'facture') {
      const c = L.correspondances(D.ops, fac);
      if (c.length === 1 && fac.date) { rattacher(d.id, c[0].id); lot.lies++; }
    } else {
      d.titre = String(info.name || '').replace(/\.[a-z0-9]{2,4}$/i, '');
      if (lot.dossier === 'contrat') d.contrat = { fournisseur: fac.vendor || '', cat: L.categorieContrat(d.titre + ' ' + texte) };
      else if (fac.date) d.dateDoc = fac.date;
    }
    lot.ids.push(d.id);
    enregistrer();
  }
  function finLot(n, nom) {
    $('#lecture').hidden = true;
    const r = lot || { ids: [], lies: 0, doublons: 0 };
    lot = null;
    if (!r.dossier || r.dossier === 'facture') {
      // prélèvements qui regroupent plusieurs factures du ZIP (Free : 3 lignes par compte…)
      const rp = rapprocherTout(); r.lies += rp.seuls + rp.factures;
    }
    dessiner();
    if (!n) { bulle('Aucun document (PDF ou image) trouvé dans ce ZIP'); return; }
    const ids = r.ids;
    if (r.dossier && r.dossier !== 'facture') {
      const lib = DOSSIER[r.dossier].label;
      ouvrir(entete('Documents importés') + `<div class="carte">
        <p>${DOSSIER[r.dossier].ico} <b>${ids.length}</b> document${ids.length > 1 ? 's' : ''} ajouté${ids.length > 1 ? 's' : ''} dans Documents → ${esc(lib)}.</p>
        ${r.doublons ? `<p>${r.doublons} déjà présent${r.doublons > 1 ? 's' : ''}, ignoré${r.doublons > 1 ? 's' : ''}.</p>` : ''}</div>
        <button class="btn plein" id="lOk">OK</button>`, f => {
        f.querySelector('#lOk').onclick = () => { fermer(); filtreDocs = r.dossier; aller('documents'); };
      });
      return;
    }
    ouvrir(entete('Factures importées') + `<div class="carte">
      <p>🧾 <b>${ids.length}</b> facture${ids.length > 1 ? 's' : ''} ajoutée${ids.length > 1 ? 's' : ''} dans Documents → Factures.</p>
      ${r.lies ? `<p>📎 ${r.lies} rattachée${r.lies > 1 ? 's' : ''} automatiquement à ${r.lies > 1 ? 'leur' : 'sa'} ligne de relevé.</p>` : ''}
      ${r.doublons ? `<p>${r.doublons} déjà présente${r.doublons > 1 ? 's' : ''}, ignorée${r.doublons > 1 ? 's' : ''}.</p>` : ''}
      ${r.recaps ? `<p>${r.recaps} récapitulatif${r.recaps > 1 ? 's' : ''} Free non gardé${r.recaps > 1 ? 's' : ''} (seules les factures de chaque ligne comptent).</p>` : ''}
      ${r.comptes ? `<p>📈 ${r.comptes} comptes annuels repris : voir « Évolution sur plusieurs années » sur l'accueil.</p>` : ''}</div>
      ${ids.length ? `<p><b>Ces factures viennent-elles de Dext ?</b> Si oui, elles ne seront pas renvoyées au cabinet.</p>
      <div class="rangee"><button class="btn or" id="lDext">Oui, déjà sur Dext</button><button class="btn clair" id="lPas">Non</button></div>` : '<button class="btn plein" data-fermer>OK</button>'}`, f => {
      const o = f.querySelector('#lDext');
      if (o) o.onclick = () => { ids.forEach(id => { const d = docParId(id); if (d) d.dext = auj(); }); enregistrer(); fermer(); filtreDocs = 'facture'; aller('documents'); bulle('Marquées comme déjà sur Dext'); };
      const p = f.querySelector('#lPas');
      if (p) p.onclick = () => { fermer(); filtreDocs = 'facture'; aller('documents'); };
    });
  }

  /** Plaquette / comptes annuels de l'expert-comptable : rangés dans Administratif, chiffres repris pour l'évolution. */
  function comptesAnnuels(d, info) {
    const c = info && info.mots ? L.lireComptesAnnuels(info.mots) : null;
    if (!c) {
      // liasse fiscale : rangée dans Administratif, sans reprise des chiffres (la plaquette suffit)
      const m = /N°\s?20(65|33|35)\b/.test(info && info.text || '') && (info.text.match(/clos le \d{2}\/\d{2}\/(\d{4})/) || []);
      if (!m) return false;
      d.dossier = 'admin'; d.titre = 'Liasse fiscale' + (m[1] ? ' ' + m[1] : ''); delete d.fac;
      return true;
    }
    d.comptes = c; d.dossier = 'admin'; d.dateDoc = c.fin;
    d.titre = 'Comptes annuels ' + c.fin.slice(0, 4);
    delete d.fac;
    return true;
  }

  function onDocument(info) {
    if (info.lot) return onDocumentLot(info);
    $('#lecture').hidden = true;
    const fac = L.lireFacture(info.text, auj());
    if (L.estRecapFree({ fac, text: info.text || '' })) {
      if (A) A.supprimerDocument(info.file);
      opPourDoc = null; pile.length = 0; fermer();
      bulle('Récapitulatif Free non gardé : importez les factures de chaque ligne', 4500);
      return;
    }
    const d = { id: uid(), file: info.file, name: info.name, mime: info.mime, added: new Date().toISOString(), text: (info.text || '').slice(0, 20000), fac, dossier: opPourDoc ? 'facture' : dossierPourDoc };
    D.docs.push(d);
    if (L.appartenance(info.text || '', 'doc').verdict === 'autre') { d.autre = true; setTimeout(() => bulle('⚠️ Ce document semble concerner la ' + L.NOM_AUTRE + ' : vérifiez-le (alerte sur l\'accueil)', 6000), 800); }
    if (comptesAnnuels(d, info)) {
      enregistrer(); pile.length = 0; fermer();
      if (!d.comptes) { filtreDocs = 'admin'; aller('documents'); bulle(d.titre + ' rangée dans Administratif'); return; }
      aller('accueil');
      bulle(`📈 ${d.titre} repris : chiffre d'affaires ${eur0(d.comptes.n.ca)}, résultat ${eur0(d.comptes.n.resultat || 0)}`, 5000);
      return;
    }
    enregistrer();
    if (d.dossier !== 'facture') {
      // contrat, statuts, administratif : pas de rattachement à une opération
      if (d.dossier === 'contrat') d.contrat = { fournisseur: fac.vendor || '', cat: L.categorieContrat((info.name || '') + ' ' + (info.text || '')) };
      if (d.dossier !== 'contrat' && fac.date) d.dateDoc = fac.date;
      enregistrer();
      pile.length = 0; fermer(); dessiner();
      bulle('Document ajouté dans ' + DOSSIER[d.dossier].label);
      feuilleDoc(d.id);
      return;
    }
    if (opPourDoc && opParId(opPourDoc)) {
      const id = opPourDoc; opPourDoc = null;
      rattacher(d.id, id);
      pile.length = 0; fermer();
      bulle('Justificatif ajouté');
      feuilleOp(id);
      return;
    }
    opPourDoc = null;
    // rattachement automatique s'il n'y a qu'une seule ligne de relevé possible
    const c = L.correspondances(D.ops, fac);
    if (c.length === 1 && fac.date) {
      rattacher(d.id, c[0].id);
      bulle('✅ Facture de ' + eur(fac.amount) + ' rattachée à « ' + c[0].label.slice(0, 30) + ' »', 4000);
    } else if (fac.amount) {
      bulle('Facture lue : ' + eur(fac.amount) + (fac.date ? ' du ' + dfr(fac.date) : ''));
    } else {
      bulle('Montant non trouvé : complétez-le à la main');
    }
    pile.length = 0; fermer();
    dessiner();
    feuilleDoc(d.id);
  }
  /**
   * Rattache les factures libres aux prélèvements : une facture = un prélèvement quand il n'y a qu'un candidat,
   * puis plusieurs factures du même fournisseur = un prélèvement (Free, HelloDoc…).
   */
  /**
   * Free Mobile : chaque prélèvement garde une facture par ligne d'un même compte (3 factures, somme = montant).
   * Les documents Free en trop ou mal assortis sont retirés, puis les prélèvements libres sont rapprochés de nouveau.
   */
  /** Récapitulatifs Free supprimés (justificatifs et fichiers) : seules les factures de chaque ligne restent. */
  function supprimerRecapsFree() {
    const recaps = D.docs.filter(d => L.estRecapFree(d));
    if (!recaps.length) return 0;
    const ids = new Set(recaps.map(d => d.id));
    D.ops.forEach(o => { if (o.docs && o.docs.some(i => ids.has(i))) { o.docs = o.docs.filter(i => !ids.has(i)); delete o.manque; delete o.manqueLignes; } });
    D.docs = D.docs.filter(d => !ids.has(d.id));
    recaps.forEach(d => { if (A && d.file) A.supprimerDocument(d.file); });
    return recaps.length;
  }
  function verifierFree(factures) {
    factures = factures || D.docs.filter(d => dossierDe(d) === 'facture');
    const grFree = L.groupesFree(factures);
    const parId = {}; factures.forEach(d => { parId[d.id] = d; });
    let defaits = 0, groupes = 0, nf = 0;
    L.nettoyerFree(D.ops, parId, grFree).forEach(x => {
      x.op.docs = x.op.docs.filter(id => !x.retires.includes(id));
      if (!x.garde.length) { delete x.op.manque; delete x.op.manqueLignes; }
      defaits++;
    });
    // une facture de ligne Free rattachée à un prélèvement qui n'est pas Free (même montant par hasard)
    D.ops.forEach(o => {
      if (!o.docs || !o.docs.length || /FREE|\bFM\b/.test(L.sansAccents(o.label).toUpperCase().replace(/[^A-Z0-9]+/g, ' '))) return;
      const avant = o.docs.length;
      o.docs = o.docs.filter(id => !(parId[id] && parId[id].fac && parId[id].fac.vendor === 'Free Mobile' && !parId[id].fac.recap && parId[id].fac.ligne));
      if (o.docs.length !== avant) defaits++;
    });
    const libres = factures.filter(d => !opDuDoc(d.id) && !d.doublonDe && d.fac && d.fac.amount);
    L.rapprocherFree(D.ops, libres, grFree).forEach(g => {
      g.op.docs = (g.op.docs || []).concat(g.ids); groupes++; nf += g.ids.length;
      if (g.manque) { g.op.manque = g.manque; g.op.manqueLignes = g.lignes; } else { delete g.op.manque; delete g.op.manqueLignes; }
    });
    return { defaits, groupes, factures: nf };
  }
  function rapprocherTout() {
    supprimerRecapsFree();
    const factures = D.docs.filter(d => dossierDe(d) === 'facture');
    // fournisseur et numéro relus dans le texte déjà stocké (factures importées avant la version 27)
    factures.forEach(d => {
      if (!d.text || !d.fac) return;
      const f2 = L.lireFacture(d.text, auj());
      if (f2.vendor && f2.vendor !== d.fac.vendor && /^(Free|HelloDoc|Orange|SFR|Bouygues|EDF|Engie|Modjo|Doctolib|Robé|MACSF|SCI Maison|Cdiscount|Amazon)/.test(f2.vendor)) d.fac.vendor = f2.vendor;
      if (f2.numero && !d.fac.numero) d.fac.numero = f2.numero;
      ['ligne', 'compte', 'recap', 'lignes'].forEach(k => { if (f2[k] != null) d.fac[k] = f2[k]; });
    });
    // même facture importée deux fois : on n'en garde qu'une à rattacher
    const dbl = L.doublons(factures, d => !!opDuDoc(d.id));
    factures.forEach(d => { if (dbl[d.id]) d.doublonDe = dbl[d.id]; else delete d.doublonDe; });
    const free = verifierFree(factures);
    const libresF = () => factures.filter(d => !opDuDoc(d.id) && !d.doublonDe && d.fac && d.fac.amount);
    let seuls = 0, groupes = 0, factures2 = 0;
    L.affecter(D.ops, libresF()).forEach(p => { p.op.docs = (p.op.docs || []).concat(p.id); seuls++; });
    // factures listées dans un récapitulatif (Free multilignes) déjà rattaché : même prélèvement
    const rattaches = factures.filter(d => d.fac && d.fac.recap).map(d => ({ d, op: opDuDoc(d.id) })).filter(x => x.op);
    L.couvertes(rattaches, libresF()).forEach(p => { p.op.docs.push(p.id); seuls++; });
    L.correspondancesGroupe(D.ops, libresF(), L.comptesLignes(factures)).forEach(g => {
      g.op.docs = (g.op.docs || []).concat(g.ids); groupes++; factures2 += g.ids.length;
    });
    // une facture de ligne manque (Free) : on rattache les autres et on note ce qui manque
    L.groupesPartiels(D.ops, libresF(), L.comptesLignes(factures)).forEach(g => {
      g.op.docs = (g.op.docs || []).concat(g.ids); g.op.manque = g.manque; g.op.manqueLignes = g.lignes;
      groupes++; factures2 += g.ids.length;
    });
    enregistrer();
    return { seuls, groupes: groupes + free.groupes, factures: factures2 + free.factures, doublons: Object.keys(dbl).length, freeDefaits: free.defaits };
  }
  const resumeRappro = r => (!r.seuls && !r.groupes ? 'Aucune nouvelle correspondance trouvée' : [r.seuls ? `${r.seuls} facture${r.seuls > 1 ? 's' : ''} rattachée${r.seuls > 1 ? 's' : ''}` : '', r.groupes ? `${r.groupes} prélèvement${r.groupes > 1 ? 's' : ''} regroupant ${r.factures} factures` : ''].filter(Boolean).join(' · ')) + (r.doublons ? ` · ${r.doublons} doublon${r.doublons > 1 ? 's' : ''} mis de côté` : '') + (r.freeDefaits ? ` · ${r.freeDefaits} prélèvement${r.freeDefaits > 1 ? 's' : ''} Free refait${r.freeDefaits > 1 ? 's' : ''} (3 factures du même compte)` : '');

  function onReluTous(liste) {
    $('#lecture').hidden = true;
    let changes = 0;
    (liste || []).forEach(x => {
      const d = D.docs.find(y => y.file === x.file);
      if (!d || !x.text) return;
      const avant = d.fac && d.fac.amount;
      d.text = x.text.slice(0, 20000);
      if (comptesAnnuels(d, x)) return;
      d.fac = L.lireFacture(x.text, auj());
      if (d.fac.amount !== avant) changes++;
    });
    enregistrer();
    const r = rapprocherTout();
    dessiner();
    bulle(`${(liste || []).length} factures relues, ${changes} montant${changes > 1 ? 's' : ''} corrigé${changes > 1 ? 's' : ''} · ` + resumeRappro(r), 5000);
  }

  function onRelu(fichierNom, texte) {
    $('#lecture').hidden = true;
    const d = D.docs.find(x => x.file === fichierNom);
    if (!d) return;
    d.text = (texte || '').slice(0, 20000);
    d.fac = L.lireFacture(texte, auj());
    enregistrer();
    fermer(); feuilleDoc(d.id);
    bulle(d.fac.amount ? 'Montant trouvé : ' + eur(d.fac.amount) : 'Montant toujours introuvable');
  }

  function onReleve(nom, texte) { onReleves([{ nom, texte }]); }
  const texteFichier = f => { try { return f.pdf ? JSON.parse(f.pdf).map(m => m.t).join(' ') : (f.texte || ''); } catch (e) { return f.texte || ''; } };
  /** Avant d'importer : chaque relevé doit être au nom de la société (ou d'un compte déjà connu). */
  function verifierReleves(liste) {
    const connus = new Set(D.ops.map(o => o.compte).filter(Boolean));
    const doutes = [];
    (liste || []).forEach(f => {
      const tx = texteFichier(f);
      const c = L.compteDe(tx);
      if (c && connus.has(c)) return;
      const a = L.appartenance(tx, 'releve');
      if (a.verdict !== 'ok') doutes.push({ f, a });
    });
    return doutes;
  }
  function onReleves(liste, force) {
    $('#lecture').hidden = true;
    if (!force) {
      const doutes = verifierReleves(liste);
      if (doutes.length) {
        const pourquoi = a => a.verdict === 'autre' ? `au nom de la <b>${esc(a.detail)}</b>` : a.verdict === 'perso' ? `<b>compte d'un particulier</b> (compte personnel ?)` : `le nom de la société <b>n'apparaît pas</b> dans l'en-tête`;
        const bons = liste.filter(f => !doutes.some(x => x.f === f));
        ouvrir(entete('Relevé à vérifier') + `<p>${doutes.length > 1 ? 'Ces relevés ne semblent pas' : 'Ce relevé ne semble pas'} appartenir à <b>${esc(D.reglages.societe)}</b> :</p>
          ${doutes.map(x => `<div class="carte" style="margin:6px 0">⚠️ « ${esc(x.f.nom || 'relevé')} » : ${pourquoi(x.a)}.</div>`).join('')}
          <p class="petit">Un relevé d'une autre société ou d'un compte personnel fausserait les recettes, les dépenses et l'impôt.</p>
          <button class="btn plein" id="rvNon">${bons.length ? `Ne pas les importer (importer les ${bons.length} autres)` : 'Ne pas importer'}</button>
          <button class="btn clair plein" id="rvOui" style="margin-top:8px">Importer quand même</button>`, fs => {
          fs.querySelector('#rvNon').onclick = () => { fermer(); if (bons.length) onReleves(bons, true); else bulle('Relevé non importé'); };
          fs.querySelector('#rvOui').onclick = () => { fermer(); onReleves(liste, true); };
        });
        return;
      }
    }
    let lues = [];
    const ratés = [];
    const periodesLues = [];
    (liste || []).forEach(f => {
      let ops = [];
      try {
        let texte = f.texte || '';
        if (f.pdf) { const mots = JSON.parse(f.pdf); ops = L.lireRelevePDF(mots, auj()); texte = mots.map(m => m.t).join(' '); }
        else if (f.texte) ops = L.lireReleve(f.nom, f.texte);
        const compte = L.compteDe(texte);
        if (compte) ops.forEach(o => { o.compte = compte; });
        if (ops.length) { const ds = ops.map(o => o.date).sort(); periodesLues.push({ compte: compte || '', debut: ds[0], fin: ds[ds.length - 1], nom: f.nom || '', _ops: ops, _texte: texte }); }
      } catch (e) { ops = []; }
      if (ops.length) lues = lues.concat(ops);
      else ratés.push(f);
    });
    if (!lues.length) {
      const pdfVide = ratés.some(f => f.pdf && f.pdf.length < 50 && !f.image);
      const image = ratés.some(f => f.image);
      ouvrir(entete('Relevé non reconnu') + `<p>Aucune opération trouvée dans ${ratés.map(f => '« ' + esc(f.nom) + ' »').join(', ')}.</p>
        <p class="petit">${image ? 'Image difficile à lire : utilisez de préférence une capture d\'écran du relevé, ou une photo bien à plat, droite, nette et bien éclairée, avec les colonnes Date, Libellé, Débit et Crédit visibles. Choisissez ensemble toutes les pages d\'un même relevé.' : pdfVide ? 'Ce PDF ne contient pas de texte (c\'est une image scannée) : faites une capture d\'écran de chaque page et importez les images.' : 'Vérifiez qu\'il s\'agit bien d\'un relevé de compte (PDF, CSV, OFX ou QIF). Si le problème continue, envoyez-moi une capture d\'écran d\'une page du relevé, en masquant les informations personnelles.'}</p><button class="btn plein" data-fermer>OK</button>`);
      return;
    }
    lues.forEach(o => { if (o.amount < 0 && L.toujoursRecette(o.label)) { o.amount = -o.amount; o.sensCorrige = true; } });
    // contrôle de cohérence : totaux et soldes imprimés sur chaque relevé
    periodesLues.forEach(p => { p.controle = L.controleReleve(p._texte, p._ops); delete p._ops; delete p._texte; });
    const rap = L.rapprocher(D.ops, lues);
    // opérations renommées avant la version 40 : retrouvées par date, montant et compte (pas de doublon)
    const ren = L.rapprocherRenommees(D.ops, rap.nouvelles);
    ren.retrouvees.forEach(x => { const k = L.cle(x.label); if (k && x.nom) D.noms[k + '|' + Math.abs(x.amount).toFixed(2)] = D.noms[k + '|' + Math.abs(x.amount).toFixed(2)] || x.nom; });
    const nv = ren.restantes;
    // opérations remises dans le sens du relevé : leur catégorie est revue (sauf choix fait à la main)
    rap.corrigees.forEach(o => { if (!o.manuel) { o.cat = L.categoriser(o.label, o.amount, D.regles); alignerSurCategorie(o); } });
    let auto = 0;
    nv.forEach(o => {
      o.id = uid(); o.docs = []; o.note = ''; o.src = 'releve';
      o.cat = L.categoriser(o.label, o.amount, D.regles);
      alignerSurCategorie(o);
      if (o.cat !== 'divers_dep' && o.cat !== 'autre_rec') auto++;
      D.ops.push(o);
    });
    D.releves = D.releves || [];
    periodesLues.forEach(p => { const x = D.releves.find(x => x.compte === p.compte && x.debut === p.debut && x.fin === p.fin); if (x) Object.assign(x, p); else D.releves.push(p); });
    // virements entre deux comptes de la société (relevés de plusieurs comptes)
    const paires = L.virementsInternes(D.ops);
    paires.forEach(([x, y]) => { x.cat = 'virement'; y.cat = 'virement'; });
    nommerAssurances();
    // factures déjà photographiées qui correspondent à une nouvelle ligne
    let lies = 0;
    { const r = rapprocherTout(); lies = r.seuls + r.factures; }
    const dates = lues.map(o => o.date).sort();
    const deb = +D.reglages.debutExercice || 1;
    if (nv.length) exercice = L.exerciceDe(nv.map(o => o.date).sort().pop(), deb);
    ouvrir(entete('Relevé importé') + `<div class="carte">
      <p><b>${lues.length}</b> opérations lues (du ${dfr(dates[0])} au ${dfr(dates[dates.length - 1])})${liste.length > 1 ? ` dans ${liste.length - ratés.length} relevé${liste.length - ratés.length > 1 ? 's' : ''}` : ''}.</p>
      ${ratés.length ? `<p class="orange">⚠️ Non lu${ratés.length > 1 ? 's' : ''} : ${ratés.map(f => esc(f.nom)).join(', ')}</p>` : ''}
      ${periodesLues.map(texteControle).join('')}
      <p class="tres-petit">Vérifiez quelques montants par rapport au relevé : la lecture des PDF${liste.some(f => f.image) ? ' et surtout des images' : ''} dépend de la mise en page de chaque banque.</p>
      <p>✅ <b>${nv.length}</b> nouvelles ajoutées${lues.length - nv.length ? `, ${lues.length - nv.length} déjà présentes ignorées` : ''}.</p>
      ${nv.length ? `<p>🏷️ ${nv.filter(o => o.amount < 0).length} dépenses et ${nv.filter(o => o.amount > 0).length} recettes. ${auto} rangées dans une catégorie précise, les autres dans « Autres dépenses » ou « Autres recettes ».</p>` : ''}
      ${rap.corrigees.length ? `<p>↩️ ${rap.corrigees.length} opération${rap.corrigees.length > 1 ? 's' : ''} remise${rap.corrigees.length > 1 ? 's' : ''} dans le sens du relevé (dépense / recette).</p>` : ''}
      ${paires.length ? `<p>↔️ ${paires.length} virement${paires.length > 1 ? 's' : ''} entre vos comptes repéré${paires.length > 1 ? 's' : ''} (ni dépense ni recette).</p>` : ''}
      ${lies ? `<p>📎 ${lies} facture${lies > 1 ? 's' : ''} déjà photographiée${lies > 1 ? 's' : ''} rattachée${lies > 1 ? 's' : ''}.</p>` : ''}</div>

      <button class="btn clair plein" data-fermer>Fermer</button>`, f => {
      const b = f.querySelector('#rClasser');
      if (b) b.onclick = () => { fermer(); aller('operations', { f: 'aclasser', q: '', cle: '' }); };
    });
    dessiner();
  }

  // ------------------------------------------------------------------ OPTIMISER
  function vOptimiser(m) {
    const [a, b] = periode();
    const an = L.analyser(D.ops, a, b);
    let h = '';
    if (!D.ops.length) { m.innerHTML = '<div class="vide">Importez d\'abord un relevé bancaire : les pistes d\'économies apparaîtront ici.</div>'; return; }
    const totalAbos = an.abonnements.reduce((s, x) => s + x.annuel, 0);
    const suivi = alertesPrelevements();
    h += `<div class="carte"><h2>🔁 Prélèvements mensuels</h2>${suivi.length ? suivi.map(x => `<div class="cat-ligne">${texteAlerte(x)}</div>`).join('') + `<button class="btn clair plein" id="oSuivi">Détail et « c'est normal »</button>` : '<p class="petit">✅ Aucun prélèvement mensuel absent ni en hausse sur les 12 derniers mois.</p>'}</div>`;
    h += `<div class="carte"><h2>🔁 Abonnements et prélèvements réguliers</h2>`;
    if (an.abonnements.length) {
      h += `<p class="petit">${an.abonnements.length} dépenses reviennent chaque mois, pour environ <b>${eur0(totalAbos)}</b> sur 12 mois. Vérifiez que chacune sert encore. Ajoutez les contrats dans Documents → Contrats pour être prévenu avant leurs échéances.</p>` +
        an.abonnements.slice(0, 25).map(x => `<button class="op" data-cle="${esc(x.cle)}"><div class="ic">${cat(x.cat).ico}</div><div class="mil"><div class="lib">${esc(x.cle || x.label)}</div><div class="sous">${(() => { const ct = D.docs.find(d => dossierDe(d) === 'contrat' && d.contrat && (d.contrat.cle || '').split('|')[0] === x.cle); return ct ? '📝 Contrat' + (ct.contrat.echeance ? ' · échéance ' + dfr(ct.contrat.echeance) : '') + ' · ' : ''; })()}${esc(cat(x.cat).label)} · ${x.nb} fois</div></div><div class="mt">${eur(x.mensuel)}<small>${eur0(x.annuel)}/an</small></div></button>`).join('');
    } else h += `<p class="petit">Il faut au moins 3 mois de relevés pour repérer les abonnements.</p>`;
    h += `</div>`;
    if (an.postes.length) {
      h += `<div class="carte"><h2>📊 Postes en hausse sur un an</h2><p class="tres-petit">Même période, un an plus tôt.</p>${an.postes.map(x => `<div class="cat-ligne"><div class="h"><span>${cat(x.cat).ico} ${esc(cat(x.cat).label)}</span><b class="rouge">+${x.pct} %</b></div><div class="petit">${eur0(x.avant)} → ${eur0(x.maintenant)}</div></div>`).join('')}</div>`;
    }
    h += `<div class="carte"><h2>📎 Dépenses sans justificatif</h2>`;
    if (an.sansPiece.length) {
      h += `<p class="petit"><b>${an.sansPiece.length}</b> dépenses pour <b>${eur0(an.montantSansPiece)}</b>. Sans facture, une dépense peut être refusée en cas de contrôle fiscal : c'est de l'impôt en plus.</p>` +
        an.sansPiece.slice(0, 8).map(ligneOp).join('') + `<button class="btn clair plein" id="toutesSP">Voir les ${an.sansPiece.length}</button>`;
    } else h += `<p class="petit vert">Toutes les dépenses ont leur justificatif. 👍</p>`;
    h += `</div>`;
    h += `<div class="carte"><h2>🏦 Frais bancaires</h2><p class="petit">${eur(an.frais)} sur la période. ${an.frais > 0 ? 'Comparez avec les offres « pro » d\'autres banques si ce montant vous paraît élevé.' : ''}</p></div>`;
    if (an.aClasser) h += `<button class="alerte" id="voirAC"><span class="ico">❔</span><span><b>${an.aClasser} opération${an.aClasser > 1 ? 's' : ''} à classer</b><br><span class="petit">Les analyses seront plus justes une fois tout classé.</span></span></button>`;
    m.innerHTML = h;
    const bsu = $('#oSuivi'); if (bsu) bsu.onclick = feuilleSuivi;
    m.querySelectorAll('[data-op]').forEach(bt => bt.onclick = () => feuilleOp(bt.dataset.op));
    m.querySelectorAll('[data-cle]').forEach(bt => bt.onclick = () => aller('operations', { cle: bt.dataset.cle, f: 'toutes', q: '' }));
    m.querySelectorAll('[data-pasdoublon]').forEach(bt => bt.onclick = () => { const [x, y] = an.doublons[+bt.dataset.pasdoublon]; opParId(x.id).okDoublon = true; opParId(y.id).okDoublon = true; enregistrer(); vOptimiser(m); });
    const ts = $('#toutesSP'); if (ts) ts.onclick = () => aller('operations', { f: 'sanspiece', q: '', cle: '' });
    const ac = $('#voirAC'); if (ac) ac.onclick = () => aller('operations', { f: 'aclasser', q: '', cle: '' });
  }

  // ------------------------------------------------------------------ FISCALITÉ
  let projeter = true;
  function vFiscalite(m) {
    const fp = D.reglages.fisc;
    const ops = opsExercice();
    const t = L.totaux(ops);
    const [deb, fin] = periode();
    const somme = c => -ops.filter(o => o.cat === c).reduce((s, o) => s + o.amount, 0);
    // l'IS et les dividendes sortent du compte mais ne sont pas des charges ; dépenses perso et de la Selarl : non déductibles
    const isPaye = somme('is'), div = somme('dividendes'), perso = somme('perso_dep'), selarl = somme('selarl_reint');
    const part = partEcoulee();
    const base = t.resultat + isPaye + div + perso + selarl;
    const peutProjeter = part > 0.05 && part < 0.97;
    const B = fp.baseManuelle > 0 ? fp.baseManuelle : (peutProjeter && projeter ? base / part : base);
    const tauxReduit = fp.tauxReduit !== false;
    const is = L.impotSocietes(B, tauxReduit);
    const distribuable = Math.max(0, B - is);
    const flat = 0.314;
    // TVA : collectée sur les factures patients ; déductible sur les redevances et les loyers LOA
    const ca = L.chiffreAffaires(D.ventes, deb, fin);
    const tvaRedev = benefs().reduce((s, b) => s + L.redevances(b, D.ventes, D.ops, D.redevances.mois, deb, fin).total.tva, 0);
    const tvaLoa = somme('loa') / 6;   // loyer TTC à 20 % : TVA = TTC ÷ 6
    const tvaPayee = -ops.filter(o => o.cat === 'taxes' && /TVA/.test(L.sansAccents((o.nom || '') + ' ' + o.label).toUpperCase())).reduce((s, o) => s + o.amount, 0);
    let h = `<div class="carte"><h2>Bénéfice estimé</h2>
      <div class="chiffre large" style="margin:8px 0"><div class="lib">${fp.baseManuelle > 0 ? 'Montant saisi' : (peutProjeter && projeter ? 'Projection sur l\'exercice complet' : libExercice(exercice))}</div><div class="val">${eur0(B)}</div></div>
      <div class="petit">Recettes − dépenses ${eur0(t.resultat)}${isPaye ? ` + IS payé ${eur0(isPaye)}` : ''}${div ? ` + dividendes ${eur0(div)}` : ''}${perso ? ` + dépenses personnelles ${eur0(perso)}` : ''}${selarl ? ` + dépenses de la Selarl ${eur0(selarl)}` : ''}</div>
      <p class="tres-petit">Calcul sur les encaissements et paiements du relevé : les redevances dues mais pas encore versées, les amortissements et les factures non payées n'y sont pas.</p>
      ${peutProjeter && !(fp.baseManuelle > 0) ? `<label class="case"><input type="checkbox" id="proj" ${projeter ? 'checked' : ''}><span>Projeter sur 12 mois (${Math.round(part * 100)} % de l'exercice écoulé)</span></label>` : ''}
      <label class="champ">Ou saisir un autre montant (€)<input id="baseM" inputmode="decimal" placeholder="Laisser vide = calcul automatique" value="${fp.baseManuelle > 0 ? fp.baseManuelle : ''}"></label></div>`;
    h += `<div class="carte"><h2>Impôt sur les sociétés</h2><table class="evol-table">
      <tr><td>Bénéfice</td><td>${eur0(B)}</td></tr>
      <tr><td>IS ${tauxReduit ? '(15 % jusqu\'à 42 500 €, puis 25 %)' : '(25 %)'}</td><td class="rouge">${is ? "−" : ""}${eur0(is)}</td></tr>
      ${isPaye ? `<tr><td>Acomptes d'IS déjà payés sur l'exercice</td><td>${eur0(isPaye)}</td></tr>` : ''}
      <tr class="fort"><td>Bénéfice distribuable</td><td>${eur0(distribuable)}</td></tr>
      <tr><td>Si tout est distribué : flat tax 31,4 %</td><td class="rouge">${distribuable ? "−" : ""}${eur0(distribuable * flat)}</td></tr>
      <tr class="fort"><td>Net pour les associés</td><td class="vert">${eur0(distribuable * (1 - flat))}</td></tr></table>
      <label class="case"><input type="checkbox" id="tReduit" ${tauxReduit ? 'checked' : ''}><span>Taux réduit de 15 % (CA &lt; 10 M€, capital libéré et détenu à 75 % au moins par des personnes physiques)</span></label></div>`;
    h += `<div class="carte"><h2>TVA de l'exercice (estimation)</h2><table class="evol-table">
      <tr><td>TVA collectée sur les factures patients (AMESLA)</td><td>${eur0(ca.tva)}</td></tr>
      <tr><td>TVA déductible sur les redevances des médecins</td><td>−${eur0(tvaRedev)}</td></tr>
      <tr><td>TVA déductible sur les loyers LOA</td><td>−${eur0(tvaLoa)}</td></tr>
      <tr class="fort"><td>TVA nette due (hors autres achats)</td><td>${eur0(ca.tva - tvaRedev - tvaLoa)}</td></tr>
      <tr><td>TVA déjà versée (relevé)</td><td>${eur0(tvaPayee)}</td></tr></table>
      <p class="tres-petit">La TVA sur les autres achats (consommables, logiciels…) réduit encore la TVA due ; l'expert-comptable établit les déclarations.</p></div>`;
    h += `<p class="avert">⚠️ Estimation simplifiée, à titre indicatif : elle ne remplace pas l'avis de votre expert-comptable.</p>`;
    m.innerHTML = h;
    const pr = $('#proj'); if (pr) pr.onchange = () => { projeter = pr.checked; vFiscalite(m); };
    const bm = $('#baseM'); bm.onchange = () => { const v = L.montant(bm.value); fp.baseManuelle = isNaN(v) ? 0 : Math.abs(v); enregistrer(); vFiscalite(m); };
    $('#tReduit').onchange = e => { fp.tauxReduit = e.target.checked; enregistrer(); vFiscalite(m); };
  }

  // ------------------------------------------------------------------ SAS : bénéficiaires, mois, impression
  function BENEF_DEFAUT() { return L.beneficiairesDefaut(); }
  const benefs = () => D.reglages.beneficiaires;
  const moisLong = m => NOMS_MOIS[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  const moisCourt = m => NOMS_MOIS[+m.slice(5, 7) - 1].slice(0, 4).replace(/\.$/, '') + (NOMS_MOIS[+m.slice(5, 7) - 1].length > 4 ? '.' : '') + ' ' + m.slice(2, 4);
  /** Mois dont au moins un relevé bancaire est importé. */
  function moisCouverts() { return new Set(D.ops.filter(o => o.src === 'releve').map(o => o.date.slice(0, 7))); }
  function importerVentes() { if (A && A.choisirTableur) A.choisirTableur(); else bulle('Disponible sur le téléphone'); }
  /** Retour de l'import d'un export AMESLA (.xlsx ou .csv). */
  function onTableur(info) {
    $('#lecture').hidden = true;
    const lignes = info.lignes || L.lignesCsv(info.texte || '');
    const r = L.lireAmesla(lignes);
    if (!r.ventes.length) { bulle(`Aucune facture trouvée dans « ${info.nom} ». Il faut l'export « Facturations détaillées » d'AMESLA.`, 6000); return; }
    const f = L.fusionnerVentes(D.ventes, r.ventes);
    enregistrer();
    const deb = r.ventes[0].date, fin = r.ventes[r.ventes.length - 1].date;
    const sans = L.praticiensSansBeneficiaire(r.ventes, benefs());
    aller('ventes');
    bulle(`🧾 ${r.ventes.length} factures lues (${dfr(r.ventes.reduce((m, x) => x.date < m ? x.date : m, deb))} → ${dfr(r.ventes.reduce((m, x) => x.date > m ? x.date : m, fin))}) : ${f.ajoutees} nouvelle${f.ajoutees > 1 ? 's' : ''}${f.maj ? `, ${f.maj} mise${f.maj > 1 ? 's' : ''} à jour` : ''}${sans.length ? ` · praticien sans redevance : ${sans.join(', ')}` : ''}`, 6500);
  }
  /** Page HTML imprimable (relevé de redevances) : impression ou PDF via Android. */
  function imprimer(html, titre) {
    if (A && A.imprimer) { A.imprimer(html, titre); return; }
    const w = window.open('', '_blank'); if (!w) { bulle('Impression impossible'); return; }
    w.document.write(html); w.document.close(); w.focus(); w.print();
  }

  // ------------------------------------------------------------------ VENTES (factures patients AMESLA)
  let filtreVentes = { q: '', praticien: '', categorie: '' };
  function vVentes(m) {
    const [deb, fin] = periode();
    const ca = L.chiffreAffaires(D.ventes, deb, fin);
    let h = `<div class="actions"><button class="gros" id="vImport"><span>📥</span>Importer l'export AMESLA</button></div>`;
    if (!D.ventes.length) {
      h += `<div class="carte"><h2>Factures patients</h2><p class="petit">Dans AMESLA, exportez « Facturations détaillées » sur la période voulue (fichier Excel), puis touchez « Importer l'export AMESLA ». Vous pouvez aussi le partager depuis vos mails vers ME Gestion.<br><br>Les factures annulées (« FAnn ») sont gardées pour mémoire mais jamais comptées. Réimporter une période déjà importée met les factures à jour, sans doublon.</p></div>`;
      m.innerHTML = h; $('#vImport').onclick = importerVentes; return;
    }
    h += `<div class="carte"><h2>${libExercice(exercice)} — patients</h2><div class="chiffres">
      <div class="chiffre"><div class="lib">Chiffre d'affaires HT</div><div class="val">${eur0(ca.ht)}</div></div>
      <div class="chiffre"><div class="lib">TVA collectée</div><div class="val">${eur0(ca.tva)}</div></div>
      <div class="chiffre"><div class="lib">Total TTC</div><div class="val vert">${eur0(ca.ttc)}</div></div>
      <div class="chiffre"><div class="lib">Factures</div><div class="val">${ca.nb}</div></div></div>
      ${ca.annulees ? `<p class="tres-petit">${ca.annulees} facture${ca.annulees > 1 ? 's' : ''} annulée${ca.annulees > 1 ? 's' : ''} non comptée${ca.annulees > 1 ? 's' : ''}.</p>` : ''}
      ${ca.du > 0.5 ? `<p class="petit rouge">⚠️ ${eur(ca.du)} restent dus par des patients.</p>` : ''}</div>`;
    // encaissements du logiciel / remises en banque, mois par mois
    const mois = Object.keys(ca.mois).sort();
    const banque = {};
    opsExercice().forEach(o => { if (['rem_cb', 'rem_chq', 'especes'].includes(o.cat)) { const k = o.date.slice(0, 7); const b = banque[k] = banque[k] || { CB: 0, CHQ: 0, ESP: 0 }; b[o.cat === 'rem_cb' ? 'CB' : o.cat === 'rem_chq' ? 'CHQ' : 'ESP'] += o.amount; } });
    h += `<div class="carte"><h2>Mois par mois</h2><table class="evol-table"><tr><th></th><th>HT</th><th>TTC</th><th>CB logiciel</th><th>CB banque</th><th>Chèques logiciel</th><th>Chèques banque</th></tr>
      ${mois.map(k => { const x = ca.mois[k], b = banque[k] || { CB: 0, CHQ: 0 }; const ecCB = Math.abs((x.modes.CB || 0) - b.CB) > 1, ecCHQ = Math.abs((x.modes.CHQ || 0) - b.CHQ) > 1;
        return `<tr><td>${moisCourt(k)}</td><td>${eur0(x.ht)}</td><td>${eur0(x.ttc)}</td><td>${eur0(x.modes.CB || 0)}</td><td class="${ecCB ? 'rouge' : ''}">${eur0(b.CB)}</td><td>${eur0(x.modes.CHQ || 0)}</td><td class="${ecCHQ ? 'rouge' : ''}">${eur0(b.CHQ)}</td></tr>`; }).join('')}
      <tr class="fort"><td>Total</td><td>${eur0(ca.ht)}</td><td>${eur0(ca.ttc)}</td><td>${eur0(ca.modes.CB || 0)}</td><td></td><td>${eur0(ca.modes.CHQ || 0)}</td><td></td></tr></table>
      <p class="tres-petit">En rouge : la remise en banque du mois ne correspond pas aux encaissements du logiciel. Une remise CB arrive souvent 1 à 2 jours après, parfois le mois suivant ; une remise de chèques peut regrouper plusieurs jours.${ca.modes.ESP ? ` Espèces encaissées : ${eur0(ca.modes.ESP)}.` : ''}</p></div>`;
    const barres = (obj, tot) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="cat-ligne"><div class="h"><span>${esc(k)}</span><b>${eur0(v)}</b></div><div class="jauge fine"><div style="width:${Math.max(2, v / Math.max(1, tot) * 100)}%"></div></div></div>`).join('');
    h += `<div class="carte"><h2>Par praticien (HT)</h2>${barres(ca.praticiens, ca.ht)}</div>`;
    h += `<div class="carte"><h2>Par type d'acte (HT)</h2>${barres(ca.categories, ca.ht)}</div>`;
    // liste des factures
    const q = L.sansAccents(filtreVentes.q).toUpperCase();
    let liste = D.ventes.filter(x => x.date >= deb && x.date <= fin);
    if (q) liste = liste.filter(x => L.sansAccents([x.num, x.patient, x.acte, x.praticien, x.categorie].join(' ')).toUpperCase().includes(q));
    liste = liste.slice().reverse();
    h += `<div class="carte"><h2>Factures</h2><label class="champ"><input id="vQ" placeholder="Chercher un patient, un acte, un n°…" value="${esc(filtreVentes.q)}"></label>
      ${liste.slice(0, 200).map(x => `<div class="op ${x.annulee ? 'annulee' : ''}" style="background:#FAF7F9"><div class="mil"><div class="lib">${esc(x.patient || x.num)}${x.annulee ? ' · <span class="rouge">annulée</span>' : ''}</div><div class="sous">${dfr(x.date)} · ${esc(x.num)} · ${esc(x.acte)}${x.praticien ? ' · ' + esc(x.praticien) : ''}</div></div><div class="mt ${x.annulee ? '' : 'vert'}">${eur(x.ttc)}</div></div>`).join('') || '<div class="vide">Aucune facture.</div>'}
      ${liste.length > 200 ? `<p class="tres-petit">${liste.length - 200} autres : affinez la recherche.</p>` : ''}</div>`;
    m.innerHTML = h;
    $('#vImport').onclick = importerVentes;
    const vq = $('#vQ'); vq.onchange = () => { filtreVentes.q = vq.value; vVentes(m); };
  }

  // ------------------------------------------------------------------ REDEVANCES
  function vRedevances(m) {
    const [deb, fin] = periode();
    let h = '';
    if (!D.ventes.length) h += `<div class="alerte bleue"><span class="ico">📥</span><span><b>Importez d'abord l'export AMESLA</b><br><span class="petit">Les redevances se calculent sur le chiffre d'affaires HT des factures de chaque praticien (onglet Ventes).</span></span></div>`;
    const sans = L.praticiensSansBeneficiaire(D.ventes.filter(x => x.date >= deb && x.date <= fin), benefs());
    if (sans.length) h += `<div class="alerte"><span class="ico">❔</span><span><b>Praticien sans redevance : ${esc(sans.join(', '))}</b><br><span class="petit">Ses actes ne comptent dans aucune redevance. Rattachez-le à un bénéficiaire (bouton « Réglages » d'une carte) si c'est une erreur.</span></span></div>`;
    benefs().forEach((b, i) => {
      const r = L.redevances(b, D.ventes, D.ops, D.redevances.mois, deb, fin);
      const reste = r.solde;
      h += `<div class="carte"><h2>🤝 ${esc(b.nom)}</h2>
        <p class="tres-petit" style="margin-top:-6px">${b.taux} % du CA HT de ${esc((b.praticiens || []).join(', ') || '—')}${b.tva ? `, TVA ${b.tva} % en plus` : ''}</p>
        <div class="chiffres">
          <div class="chiffre"><div class="lib">Dû (TTC)</div><div class="val">${eur0(r.total.ttc)}</div></div>
          <div class="chiffre"><div class="lib">Versé</div><div class="val">${eur0(r.total.verse)}</div></div>
          <div class="chiffre large"><div class="lib">${reste >= 0 ? 'Reste à verser' : 'Versé en trop (avance)'}${r.soldeDepart ? ` · dont ${eur0(r.soldeDepart)} de solde au départ` : ''}</div><div class="val">${eur0(Math.abs(reste))}</div></div></div>
        ${r.lignes.length ? `<table class="evol-table"><tr><th></th><th>CA HT</th>${r.total.conso ? '<th>Conso.</th>' : ''}<th>Dû TTC</th><th>Versé</th><th>Solde</th></tr>
          ${r.lignes.map(x => `<tr data-conso="${b.id}|${x.mois}"><td>${moisCourt(x.mois)}</td><td>${eur0(x.baseHT)}</td>${r.total.conso ? `<td>${x.conso ? '−' + eur0(x.conso) : ''}</td>` : ''}<td>${eur0(x.ttc)}</td><td>${eur0(x.verse)}</td><td class="${x.solde > 0.5 ? 'rouge' : x.solde < -0.5 ? 'vert' : ''}">${eur0(x.solde)}</td></tr>`).join('')}
          <tr class="fort"><td>Total</td><td>${eur0(r.total.baseHT)}</td>${r.total.conso ? `<td>−${eur0(r.total.conso)}</td>` : ''}<td>${eur0(r.total.ttc)}</td><td>${eur0(r.total.verse)}</td><td>${eur0(r.solde)}</td></tr></table>
          <p class="tres-petit">Touchez un mois pour retirer des consommables du chiffre d'affaires (par exemple les consommables Thulium). Versements : opérations rangées dans « ${esc(L.CAT[b.cat] ? L.CAT[b.cat].label : b.cat)} ».</p>` : '<p class="petit">Aucune facture ni versement sur l\'exercice.</p>'}
        <div class="rangee" style="margin-top:8px"><button class="btn" data-releve="${i}">📄 Relevé PDF</button><button class="btn clair" data-benef="${i}">⚙️ Réglages</button></div></div>`;
    });
    h += `<button class="btn clair plein" id="rAjout">➕ Ajouter un bénéficiaire</button>
      <p class="avert" style="margin-top:12px">Calcul indicatif d'après les factures du logiciel et vos relevés : le solde arrêté par l'expert-comptable fait foi.</p>`;
    m.innerHTML = h;
    m.querySelectorAll('[data-benef]').forEach(bt => bt.onclick = () => feuilleBenef(+bt.dataset.benef));
    m.querySelectorAll('[data-releve]').forEach(bt => bt.onclick = () => releveRedevances(+bt.dataset.releve));
    m.querySelectorAll('[data-conso]').forEach(tr => tr.onclick = () => { const [id, mo] = tr.dataset.conso.split('|'); feuilleConso(id, mo); });
    $('#rAjout').onclick = () => { benefs().push({ id: uid(), nom: 'Nouveau bénéficiaire', praticiens: [], taux: 40, tva: 20, cat: 'redev_rm', soldeInitial: 0, depuis: '' }); enregistrer(); feuilleBenef(benefs().length - 1); };
  }
  function feuilleConso(id, mo) {
    const b = benefs().find(x => x.id === id);
    const pm = D.redevances.mois[mo] = D.redevances.mois[mo] || {};
    pm.conso = pm.conso || {};
    ouvrir(entete('Consommables · ' + moisLong(mo)) + `<p class="petit">Montant HT à retirer du chiffre d'affaires de ${esc(b.nom)} pour ce mois avant de calculer la redevance (consommables refacturés aux patients, par exemple les ampoules Thulium).</p>
      <label class="champ">Consommables à exclure (HT)<input id="cMt" inputmode="decimal" value="${pm.conso[id] || ''}" placeholder="0"></label>
      <button class="btn plein" id="cOk">Enregistrer</button>`, f => {
      f.querySelector('#cOk').onclick = () => { const v = L.montant(f.querySelector('#cMt').value); if (isNaN(v) || !v) delete pm.conso[id]; else pm.conso[id] = Math.abs(v); enregistrer(); fermer(); dessiner(); };
    });
  }
  function feuilleBenef(i) {
    const b = benefs()[i];
    const pratConnus = [...new Set(D.ventes.map(x => x.praticien).filter(Boolean))].sort();
    const autresPrat = pratConnus.filter(p => !(b.praticiens || []).some(x => L.praticienDe({ praticiens: [x] }, p)));
    const catsDep = L.CATS.filter(c => c.type === 'dep');
    ouvrir(entete('Redevance · ' + b.nom) + `
      <label class="champ">Bénéficiaire<input id="bNom" value="${esc(b.nom)}"></label>
      <label class="champ">Praticiens dont les actes comptent (un par ligne, comme dans AMESLA)<textarea id="bPrat" rows="3">${esc((b.praticiens || []).join('\n'))}</textarea></label>
      ${autresPrat.length ? `<p class="tres-petit">Praticiens vus dans AMESLA : ${autresPrat.map(p => `<button class="puce" data-ajp="${esc(p)}">+ ${esc(p)}</button>`).join(' ')}</p>` : ''}
      <div class="deux"><label class="champ">Taux (% du CA HT)<input id="bTaux" inputmode="decimal" value="${b.taux}"></label>
      <label class="champ">TVA sur la redevance (%)<input id="bTva" inputmode="decimal" value="${b.tva}"></label></div>
      <label class="champ">Catégorie des versements sur le relevé<select id="bCat">${catsDep.map(c => `<option value="${c.id}" ${c.id === b.cat ? 'selected' : ''}>${c.ico} ${esc(c.label)}</option>`).join('')}</select></label>
      <div class="deux"><label class="champ">Solde reporté (€, + = dû au médecin)<input id="bSolde" inputmode="decimal" value="${b.soldeInitial || ''}" placeholder="0"></label>
      <label class="champ">Au début du mois<input id="bDepuis" type="month" value="${esc(b.depuis || '')}"></label></div>
      <p class="tres-petit">Le solde reporté est celui arrêté par l'expert-comptable (par exemple au 31/12 de l'année précédente) ; il compte pour l'exercice qui commence à cette date.</p>
      <button class="btn plein" id="bOk">Enregistrer</button>
      ${benefs().length > 1 ? `<button class="btn clair plein" id="bSuppr" style="margin-top:8px;color:#B91C1C">Supprimer ce bénéficiaire</button>` : ''}`, f => {
      f.querySelectorAll('[data-ajp]').forEach(bt => bt.onclick = () => { const t = f.querySelector('#bPrat'); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + bt.dataset.ajp; bt.remove(); });
      f.querySelector('#bOk').onclick = () => {
        b.nom = f.querySelector('#bNom').value.trim() || b.nom;
        b.praticiens = f.querySelector('#bPrat').value.split('\n').map(x => x.trim()).filter(Boolean);
        const n = k => { const v = L.montant(f.querySelector(k).value); return isNaN(v) ? 0 : v; };
        b.taux = Math.abs(n('#bTaux')); b.tva = Math.abs(n('#bTva')); b.cat = f.querySelector('#bCat').value;
        b.soldeInitial = n('#bSolde'); b.depuis = f.querySelector('#bDepuis').value || '';
        enregistrer(); fermer(); dessiner();
      };
      const sp = f.querySelector('#bSuppr');
      if (sp) sp.onclick = () => confirmer(`Supprimer « ${b.nom} » ?`, () => { benefs().splice(i, 1); enregistrer(); dessiner(); }, 'Supprimer', true);
    });
  }
  /** Relevé de redevances d'un bénéficiaire sur l'exercice (à imprimer ou enregistrer en PDF). */
  function releveRedevances(i) {
    const b = benefs()[i];
    const [deb, fin] = periode();
    const r = L.redevances(b, D.ventes, D.ops, D.redevances.mois, deb, fin);
    const factures = D.ventes.filter(x => !x.annulee && x.date >= deb && x.date <= fin && L.praticienDe(b, x.praticien));
    const versements = D.ops.filter(o => o.cat === b.cat && o.date >= deb && o.date <= fin).sort((a, c) => a.date < c.date ? -1 : 1);
    const e = v => eur(v).replace(/ | /g, ' ');
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Relevé de redevances ${esc(b.nom)}</title><style>
      body{font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#222;margin:24px} h1{font-size:18px;color:#5B2C4F;margin:0 0 4px}
      h2{font-size:13px;color:#5B2C4F;margin:18px 0 6px} table{width:100%;border-collapse:collapse} th,td{padding:4px 6px;border-bottom:1px solid #ddd;text-align:right}
      th:first-child,td:first-child,td.g{text-align:left} th{background:#F3E8F0} tr.t td{font-weight:bold;border-top:2px solid #5B2C4F}
      .bloc{display:flex;gap:16px;margin:12px 0} .bloc div{flex:1;border:1px solid #ddd;border-radius:6px;padding:8px} .bloc b{display:block;font-size:15px;margin-top:4px}
      .petit{color:#666;font-size:10px}</style></head><body>
      <h1>Relevé de redevances — ${esc(b.nom)}</h1>
      <div>${esc(D.reglages.societe)} · ${esc(libExercice(exercice))} (du ${dfr(deb)} au ${dfr(fin)}) · édité le ${dfr(auj())}</div>
      <div class="petit">Redevance : ${b.taux} % du chiffre d'affaires HT des actes de ${esc((b.praticiens || []).join(', '))}${b.tva ? `, TVA ${b.tva} % en sus` : ''}.</div>
      <div class="bloc"><div>Redevance due TTC<b>${e(r.total.ttc)}</b></div><div>Déjà versé<b>${e(r.total.verse)}</b></div><div>${r.solde >= 0 ? 'Reste à verser' : 'Versé en trop'}<b>${e(Math.abs(r.solde))}</b></div></div>
      <h2>Mois par mois</h2><table><tr><th>Mois</th><th>CA HT</th><th>Consommables exclus</th><th>Base HT</th><th>Redevance HT</th><th>TVA</th><th>TTC</th><th>Versé</th><th>Solde cumulé</th></tr>
      ${r.soldeDepart ? `<tr><td>Solde reporté</td><td colspan="7"></td><td>${e(r.soldeDepart)}</td></tr>` : ''}
      ${r.lignes.map(x => `<tr><td>${moisLong(x.mois)}</td><td>${e(x.baseHT)}</td><td>${x.conso ? e(x.conso) : ''}</td><td>${e(x.bHT)}</td><td>${e(x.ht)}</td><td>${e(x.tva)}</td><td>${e(x.ttc)}</td><td>${e(x.verse)}</td><td>${e(x.solde)}</td></tr>`).join('')}
      <tr class="t"><td>Total</td><td>${e(r.total.baseHT)}</td><td>${r.total.conso ? e(r.total.conso) : ''}</td><td>${e(r.total.bHT)}</td><td>${e(r.total.ht)}</td><td>${e(r.total.tva)}</td><td>${e(r.total.ttc)}</td><td>${e(r.total.verse)}</td><td>${e(r.solde)}</td></tr></table>
      ${versements.length ? `<h2>Versements</h2><table><tr><th>Date</th><th>Libellé</th><th>Montant</th></tr>${versements.map(o => `<tr><td>${dfr(o.date)}</td><td class="g">${esc(o.label)}</td><td>${e(-o.amount)}</td></tr>`).join('')}</table>` : ''}
      <h2>Détail des factures (${factures.length})</h2><table><tr><th>Date</th><th>N°</th><th>Acte</th><th>Praticien</th><th>HT</th><th>TTC</th></tr>
      ${factures.map(x => `<tr><td>${dfr(x.date)}</td><td class="g">${esc(x.num)}</td><td class="g">${esc(x.acte)}</td><td class="g">${esc(x.praticien)}</td><td>${e(x.ht)}</td><td>${e(x.ttc)}</td></tr>`).join('')}</table>
      <p class="petit">Calcul établi d'après les factures du logiciel AMESLA (factures annulées exclues) et les versements du relevé bancaire. Document indicatif : le solde arrêté par l'expert-comptable fait foi.</p>
      </body></html>`;
    imprimer(html, 'Redevances ' + b.nom + ' ' + libExercice(exercice));
  }

  // ------------------------------------------------------------------ LASERS (LOA)
  function vLasers(m) {
    const [deb, fin] = periode();
    const couverts = moisCouverts();
    let h = '';
    const loaSansMachine = opsExercice().filter(o => o.cat === 'loa' && o.amount < 0 && !D.machines.some(mc => L.loyersMachine(mc, [o]).length));
    if (!D.machines.length) h += `<div class="carte"><h2>Lasers en LOA</h2><p class="petit">Ajoutez chaque machine avec son contrat : loueur, loyer mensuel, mois du 1er loyer et nombre de loyers. L'appli retrouve les loyers sur vos relevés, compte ceux qui restent, signale un loyer manquant ou qui augmente, et compare ce que rapporte la machine (actes AMESLA) à ce qu'elle coûte.</p></div>`;
    D.machines.forEach((mc, i) => {
      const ech = L.echeancier(mc, D.ops, couverts);
      const ren = L.rentabilite(mc, D.ventes, D.ops, benefs(), deb, fin);
      const pct = mc.nb ? Math.min(100, (ech.nbPayes / mc.nb) * 100) : 0;
      h += `<div class="carte"><h2>🔆 ${esc(mc.nom)}</h2>
        <p class="tres-petit" style="margin-top:-6px">${esc([mc.loueur, mc.contrat ? 'contrat ' + mc.contrat : ''].filter(Boolean).join(' · ') || 'Loueur non renseigné')}</p>
        <div class="chiffres">
          <div class="chiffre"><div class="lib">Loyer mensuel</div><div class="val">${mc.loyer ? eur(mc.loyer) : '—'}</div></div>
          <div class="chiffre"><div class="lib">Loyers payés</div><div class="val">${ech.nbPayes}${mc.nb ? ' / ' + mc.nb : ''}</div></div>
          <div class="chiffre"><div class="lib">Restants</div><div class="val">${ech.restants != null ? ech.restants : '—'}</div></div>
          <div class="chiffre"><div class="lib">Fin du contrat</div><div class="val">${ech.fin ? moisLong(ech.fin) : '—'}</div></div></div>
        ${mc.nb ? `<div class="jauge" style="margin:4px 0 8px"><div style="width:${pct}%"></div></div>` : ''}
        ${ech.resteAPayer ? `<p class="petit">Reste à payer : <b>${eur0(ech.resteAPayer)}</b>${mc.option ? ` + option d'achat ${eur0(mc.option)}` : ''}.</p>` : ''}
        ${ech.manquants.length ? `<p class="petit rouge">⚠️ Loyer non trouvé en ${ech.manquants.map(moisLong).join(', ')} (relevé importé).</p>` : ''}
        ${ech.hausse ? `<p class="petit rouge">📈 Le dernier loyer (${eur(-ech.dernier.amount)}) est plus élevé que le précédent.</p>` : ''}
        <h3>${libExercice(exercice)} : ce qu'elle rapporte</h3>
        ${(mc.categories || []).length ? `<table class="evol-table"><tr><td>Actes (${ren.nbActes}) — CA HT</td><td>${eur0(ren.ca)}</td></tr>
          <tr><td>Part des médecins (redevances)</td><td>−${eur0(ren.partMedecins)}</td></tr>
          <tr><td>Loyers HT payés</td><td>−${eur0(ren.loyersHT)}</td></tr>
          <tr class="fort"><td>Reste pour la SAS</td><td class="${ren.marge >= 0 ? 'vert' : 'rouge'}">${eur0(ren.marge)}</td></tr></table>
          <p class="tres-petit">Actes AMESLA comptés : ${esc(mc.categories.join(', '))}. Hors consommables, maintenance et autres frais.</p>`
          : `<p class="petit">Choisissez dans « Modifier » les types d'actes AMESLA faits avec cette machine pour voir ce qu'elle rapporte.</p>`}
        <div class="rangee" style="margin-top:8px"><button class="btn clair" data-mac="${i}">✏️ Modifier</button><button class="btn clair" data-loyers="${i}">📋 Loyers (${ech.nbPayes})</button></div></div>`;
    });
    if (loaSansMachine.length) h += `<div class="alerte"><span class="ico">🔆</span><span><b>${loaSansMachine.length} loyer${loaSansMachine.length > 1 ? 's' : ''} LOA sans machine</b><br><span class="petit">${esc([...new Set(loaSansMachine.map(o => nomOp(o) + ' ' + eur(-o.amount)))].slice(0, 4).join(' · '))}. Indiquez le mot du libellé et le loyer dans la fiche de la machine.</span></span></div>`;
    h += `<button class="btn plein" id="lAjout">➕ Ajouter une machine</button>`;
    m.innerHTML = h;
    m.querySelectorAll('[data-mac]').forEach(b => b.onclick = () => feuilleMachine(+b.dataset.mac));
    m.querySelectorAll('[data-loyers]').forEach(b => b.onclick = () => {
      const mc = D.machines[+b.dataset.loyers];
      const ech = L.echeancier(mc, D.ops, moisCouverts());
      ouvrir(entete('Loyers · ' + mc.nom) + (ech.payes.length ? ech.payes.slice().reverse().map(ligneOp).join('') : '<div class="vide">Aucun loyer trouvé.<br><span class="petit">Vérifiez le mot du libellé et le montant du loyer dans la fiche.</span></div>'), f => {
        f.querySelectorAll('[data-op]').forEach(x => x.onclick = () => feuilleOp(x.dataset.op));
      });
    });
    $('#lAjout').onclick = () => feuilleMachine(-1);
  }
  function feuilleMachine(i) {
    const mc = i >= 0 ? D.machines[i] : { id: uid(), nom: '', loueur: '', contrat: '', mot: '', loyer: 0, debut: '', nb: 0, option: 0, categories: [], tvaRecup: true };
    const cats = [...new Set(D.ventes.map(x => x.categorie).filter(Boolean))].sort();
    // libellés des prélèvements LOA pour aider à choisir le mot
    const libs = [...new Set(D.ops.filter(o => o.cat === 'loa').map(o => L.cle(o.label)).filter(Boolean))];
    ouvrir(entete(i >= 0 ? mc.nom : 'Nouvelle machine') + `
      <label class="champ">Machine<input id="mNom" value="${esc(mc.nom)}" placeholder="Ex. : LaseMD Ultra, Clarity II"></label>
      <div class="deux"><label class="champ">Loueur / organisme<input id="mLoueur" value="${esc(mc.loueur || '')}" placeholder="Ex. : Grenke, CM-CIC Leasing"></label>
      <label class="champ">N° de contrat<input id="mContrat" value="${esc(mc.contrat || '')}"></label></div>
      <label class="champ">Mot du libellé bancaire du loyer<input id="mMot" value="${esc(mc.mot || '')}" placeholder="Ex. : GRENKE"></label>
      ${libs.length ? `<p class="tres-petit">Libellés LOA vus : ${libs.map(l => `<button class="puce" data-mot="${esc(l)}">${esc(l)}</button>`).join(' ')}</p>` : ''}
      <div class="deux"><label class="champ">Loyer mensuel TTC (€)<input id="mLoyer" inputmode="decimal" value="${mc.loyer || ''}"></label>
      <label class="champ">Nombre de loyers<input id="mNb" inputmode="numeric" value="${mc.nb || ''}" placeholder="Ex. : 60"></label></div>
      <div class="deux"><label class="champ">Mois du 1er loyer<input id="mDebut" type="month" value="${esc(mc.debut || '')}"></label>
      <label class="champ">Option d'achat (€)<input id="mOption" inputmode="decimal" value="${mc.option || ''}"></label></div>
      <label class="case"><input type="checkbox" id="mTva" ${mc.tvaRecup !== false ? 'checked' : ''}><span>TVA du loyer récupérable (loyer HT = TTC ÷ 1,2)</span></label>
      <p class="petit" style="margin:10px 0 4px"><b>Actes AMESLA faits avec cette machine</b></p>
      ${cats.length ? cats.map(c => `<label class="case"><input type="checkbox" data-catm="${esc(c)}" ${(mc.categories || []).includes(c) ? 'checked' : ''}><span>${esc(c)}</span></label>`).join('') : '<p class="tres-petit">Importez l\'export AMESLA pour choisir les types d\'actes.</p>'}
      <button class="btn plein" id="mOk" style="margin-top:8px">Enregistrer</button>
      ${i >= 0 ? `<button class="btn clair plein" id="mSuppr" style="margin-top:8px;color:#B91C1C">Supprimer la machine</button>` : ''}`, f => {
      f.querySelectorAll('[data-mot]').forEach(b => b.onclick = () => { f.querySelector('#mMot').value = b.dataset.mot; });
      f.querySelector('#mOk').onclick = () => {
        const n = k => { const v = L.montant(f.querySelector(k).value); return isNaN(v) ? 0 : Math.abs(v); };
        mc.nom = f.querySelector('#mNom').value.trim() || 'Machine';
        mc.loueur = f.querySelector('#mLoueur').value.trim(); mc.contrat = f.querySelector('#mContrat').value.trim();
        mc.mot = f.querySelector('#mMot').value.trim(); mc.loyer = n('#mLoyer'); mc.nb = Math.round(n('#mNb'));
        mc.debut = f.querySelector('#mDebut').value || ''; mc.option = n('#mOption'); mc.tvaRecup = f.querySelector('#mTva').checked;
        mc.categories = [...f.querySelectorAll('[data-catm]')].filter(x => x.checked).map(x => x.dataset.catm);
        if (i < 0) D.machines.push(mc);
        enregistrer(); fermer(); dessiner();
      };
      const sp = f.querySelector('#mSuppr');
      if (sp) sp.onclick = () => confirmer(`Supprimer « ${mc.nom} » ?`, () => { D.machines.splice(i, 1); enregistrer(); dessiner(); }, 'Supprimer', true);
    });
  }

  // ------------------------------------------------------------------ RÉGLAGES
  function vReglages(m) {
    const r = D.reglages;
    const verrouPossible = A ? A.verrouPossible() : false;
    const liste = exercices();
    let h = `<div class="carte"><h2>Société</h2>
      <label class="champ">Nom<input id="rNom" value="${esc(r.societe)}"></label>
      <label class="champ">Premier mois de l'exercice<select id="rDeb">${NOMS_MOIS.map((n, i) => `<option value="${i + 1}" ${+r.debutExercice === i + 1 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      <div class="carte"><h2>🏦 Relevés importés</h2><p class="petit">Mois par mois et compte par compte : relevés présents, manquants, et suppression d'un relevé importé par erreur.</p><button class="btn clair plein" id="rReleves">Voir les relevés</button></div>
      <div class="carte"><h2>Pour l'expert-comptable</h2><p class="petit">Un fichier zip avec le tableau de toutes les opérations (lisible dans Excel) et les factures renommées « date_libellé_montant ».</p>
      <label class="champ">Exercice<select id="rEx">${liste.map(a => `<option value="${a}" ${a === exercice ? 'selected' : ''}>${libExercice(a)}</option>`).join('')}</select></label>
      <button class="btn or plein" id="rExport">📤 Envoyer le dossier comptable</button></div>
      <div class="carte"><h2>Dext (expert-comptable)</h2><p class="petit">Les factures sont envoyées une par e-mail à l'adresse Dext du cabinet. ${aEnvoyerDext().length} facture${aEnvoyerDext().length > 1 ? 's' : ''} pas encore envoyée${aEnvoyerDext().length > 1 ? 's' : ''}.</p>
      <label class="champ">Adresse Dext<input id="rDext" type="email" placeholder="…@dext.cc" value="${esc(r.dext || '')}"></label>
      <button class="btn or plein" id="rDextGo">📤 Envoyer les factures à Dext</button>
      ${aEnvoyerDext().length ? '<button class="btn clair mini" id="rDextDeja" style="margin-top:8px">Marquer toutes comme déjà envoyées</button>' : ''}</div>
      <div class="carte"><h2>Sauvegarde</h2><p class="petit">Les données ne sont que sur ce téléphone. Faites une sauvegarde régulièrement (sur Google Drive par exemple) pour ne rien perdre si le téléphone est perdu ou changé.</p>
      <div class="rangee"><button class="btn" id="rSauver">💾 Sauvegarder</button><button class="btn clair" id="rRestaurer">Restaurer</button></div></div>
      <div class="carte"><h2>Sécurité</h2>
      <label class="case"><input type="checkbox" id="rVerrou" ${verrouPossible ? '' : 'disabled'} ${(r.verrou !== false && verrouPossible) ? 'checked' : ''}><span>Demander l'empreinte ou le code du téléphone à l'ouverture${verrouPossible ? '' : ' (aucun verrouillage d\'écran n\'est réglé sur ce téléphone)'}</span></label>
      <p class="tres-petit">L'appli n'a pas accès à internet : rien n'est envoyé nulle part. La lecture des factures se fait sur le téléphone.</p></div>
      <div class="carte"><h2>Catégories apprises</h2><p class="petit">${Object.keys(D.regles).length} libellés mémorisés.</p>
      ${Object.keys(D.regles).length ? '<button class="btn clair mini" id="rOublier">Tout oublier</button>' : ''}</div>
      <div class="carte"><h2>Tout effacer</h2><button class="btn danger plein" id="rEffacer">Effacer toutes les données</button></div>
      <p class="tres-petit" style="text-align:center">ME Gestion · ${D.ops.length} opérations · ${D.ventes.length} factures patients · ${D.docs.length} documents</p>`;
    m.innerHTML = h;
    { const br = $('#rReleves'); if (br) br.onclick = feuilleReleves; }
    $('#rNom').onchange = e => { r.societe = e.target.value.trim() || 'Ma société'; enregistrer(); majExercices(); };
    $('#rDeb').onchange = e => { r.debutExercice = +e.target.value; enregistrer(); exercice = null; vReglages(m); majExercices(); };
    $('#rExport').onclick = () => {
      const a = +$('#rEx').value;
      const [d1, d2] = L.bornes(a, +r.debutExercice || 1);
      const ops = D.ops.filter(o => o.date >= d1 && o.date <= d2);
      if (!ops.length) { bulle('Aucune opération sur cet exercice'); return; }
      const parId = {}; D.docs.forEach(d => { parId[d.id] = d; });
      const ex = L.csvComptable(ops, parId);
      const nom = (r.societe || 'societe').replace(/[^A-Za-z0-9]+/g, '-') + '_' + libExercice(a).replace(/[^0-9-]/g, '') + '.zip';
      if (A) A.exporterComptable(nom, ex.csv, JSON.stringify(ex.fichiers)); else bulle('Disponible sur le téléphone');
    };
    $('#rDext').onchange = e => { r.dext = e.target.value.trim(); enregistrer(); };
    $('#rDextGo').onclick = () => { if (!/@/.test(r.dext || '')) { bulle('Indiquez l\'adresse Dext'); return; } lancerDext(); };
    const dd = $('#rDextDeja'); if (dd) dd.onclick = () => confirmer('Marquer les ' + aEnvoyerDext().length + ' factures comme déjà envoyées à Dext ?', () => { aEnvoyerDext().forEach(d => { d.dext = auj(); }); enregistrer(); vReglages(m); });
    $('#rSauver').onclick = () => { if (A) A.sauvegarder('ME-sauvegarde-' + auj() + '.zip', JSON.stringify(D)); };
    $('#rRestaurer').onclick = () => confirmer('Remplacer les données actuelles par celles d\'une sauvegarde ?', () => { if (A) A.restaurer(); }, 'Choisir la sauvegarde');
    $('#rVerrou').onchange = e => { r.verrou = e.target.checked; if (A) A.verrou(e.target.checked); enregistrer(); };
    const ou = $('#rOublier'); if (ou) ou.onclick = () => confirmer('Oublier les catégories mémorisées ?', () => { D.regles = {}; enregistrer(); vReglages(m); });
    $('#rEffacer').onclick = () => confirmer('Effacer <b>toutes</b> les opérations et tous les documents de ce téléphone ? C\'est définitif.', () => {
      confirmer('Vraiment tout effacer ?', () => {
        D.docs.forEach(d => { if (A) A.supprimerDocument(d.file); });
        const soc = r.societe; D = vierge(); D.reglages.societe = soc; enregistrer(); aller('accueil');
      }, 'Tout effacer', true);
    }, 'Continuer', true);
  }

  // ------------------------------------------------------------------ démarrage
  window.App = {
    pret() { try { if (A) A.partageEntrant(); } catch (e) { } },
    retour() {
      if (!$('#feuille').hidden) { fermer(); return true; }
      if (vue !== 'accueil') { aller('accueil'); return true; }
      return false;
    },
    annule() { $('#lecture').hidden = true; opPourDoc = null; },
    lecture(v, texte) { $('#lectureTexte').textContent = texte || 'Lecture de la facture…'; $('#lecture').hidden = !v; },
    onDocument, onRelu, onReluTous, onReleve, onReleves, onTableur,
    retourMail,
    finLot,
    onRestaure(json) {
      try { const x = JSON.parse(json); if (!x.ops) throw 0; D = x; charger.apres(); enregistrer(); aller('accueil'); bulle('Sauvegarde restaurée'); }
      catch (e) { bulle('Fichier de sauvegarde illisible'); }
    },
  };
  // sauvegarde restaurée : mêmes compléments qu'au chargement (ventes, redevances, machines…)
  charger.apres = () => { const t = JSON.stringify(D); try { localStorage.setItem('me', t); } catch (e) { } if (A) { try { A.enregistrer(t); } catch (e) { } } charger(); };

  charger();
  document.querySelectorAll('#onglets button').forEach(b => b.onclick = () => aller(b.dataset.v));
  $('#btnReglages').onclick = () => aller('reglages');
  $('#voile').onclick = fermer;
  $('#choixExercice').onchange = e => { exercice = +e.target.value; dessiner(); };
  dessiner();
  App.pret();
})();
