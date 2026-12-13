/* ME Gestion (SAS Médical Esthetic) — calculs (sans interface) : relevés, factures, catégories, analyses, fiscalité.
   Ce fichier peut être testé sur un ordinateur avec Node : node test.js */
(function (root) {
  'use strict';

  // ------------------------------------------------------------------ catégories
  // type : dep (dépense), rec (recette), neutre (mouvement de trésorerie). Le sens (sortie / entrée) vient
  // toujours du relevé bancaire, qui fait foi : la catégorie ne sert qu'à classer la nature de l'opération.
  const CATS = [
    { id: 'aclasser', label: 'À classer', type: 'auto', ico: '❔' },
    { id: 'rem_cb', label: 'Remises carte bancaire (patients)', type: 'rec', ico: '💳' },
    { id: 'rem_chq', label: 'Remises de chèques (patients)', type: 'rec', ico: '🧾' },
    { id: 'especes', label: "Versements d'espèces", type: 'rec', ico: '💶' },
    { id: 'vir_pat', label: 'Virements de patients', type: 'rec', ico: '👤' },
    { id: 'remb_rec', label: 'Remboursements reçus', type: 'rec', ico: '🔄' },
    { id: 'autre_rec', label: 'Autres recettes', type: 'rec', ico: '➕' },
    // Redevances versées aux médecins (pourcentage du chiffre d'affaires HT de leurs actes, TVA en plus)
    { id: 'redev_cmep', label: 'Redevances Groupe CMEP', type: 'dep', ico: '🤝' },
    { id: 'redev_rm', label: 'Redevances Dr Mebrouk', type: 'dep', ico: '🤝' },
    { id: 'loa', label: 'Loyers LOA des lasers', type: 'dep', ico: '🔆' },
    { id: 'maintenance', label: 'Maintenance des machines', type: 'dep', ico: '🔧' },
    { id: 'consommables', label: 'Consommables & produits (ampoules, kits…)', type: 'dep', ico: '🧴' },
    { id: 'loyer', label: 'Loyer du bureau & charges', type: 'dep', ico: '🏢' },
    { id: 'secretariat', label: 'Secrétariat téléphonique', type: 'dep', ico: '☎️' },
    { id: 'communication', label: 'Communication & site internet', type: 'dep', ico: '📣' },
    { id: 'info', label: 'Logiciels (AMESLA…) & informatique', type: 'dep', ico: '💻' },
    { id: 'telecom', label: 'Téléphone & internet', type: 'dep', ico: '📞' },
    { id: 'fourn', label: 'Fournitures & petit matériel', type: 'dep', ico: '📦' },
    { id: 'honor', label: 'Honoraires (comptable, avocat…)', type: 'dep', ico: '📑' },
    { id: 'banque', label: 'Frais bancaires & TPE', type: 'dep', ico: '🏦' },
    { id: 'rcp', label: 'Responsabilité civile professionnelle (RCP)', type: 'dep', ico: '⚖️' },
    { id: 'mrp', label: 'Multirisque professionnelle (MRP)', type: 'dep', ico: '🏢' },
    { id: 'assur', label: 'Autres assurances', type: 'dep', ico: '☂️' },
    { id: 'formation', label: 'Formation & congrès', type: 'dep', ico: '🎓' },
    { id: 'deplacements', label: 'Déplacements & repas', type: 'dep', ico: '🚗' },
    { id: 'taxes', label: 'Impôts & taxes (TVA, CFE…)', type: 'dep', ico: '🧾' },
    { id: 'is', label: 'Impôt sur les sociétés (IS)', type: 'dep', ico: '🏛️' },
    { id: 'emprunt', label: "Remboursement d'emprunt", type: 'dep', ico: '🏛️' },
    { id: 'dividendes', label: 'Dividendes versés', type: 'dep', ico: '💶' },
    // Dépense en comptabilité, mais pas déductible : réintégrée dans le bénéfice pour l'impôt
    { id: 'perso_dep', label: 'Dépenses personnelles', type: 'dep', ico: '🙋' },
    // Facture de la Selarl payée par erreur par la SAS : à refacturer, pas une charge de la SAS
    { id: 'selarl_reint', label: 'Dépenses à réintégrer sur la Selarl', type: 'dep', ico: '↩️' },
    { id: 'divers_dep', label: 'Autres dépenses', type: 'dep', ico: '•' },
    { id: 'virement', label: 'Virements entre comptes (trésorerie)', type: 'neutre', ico: '↔️' },
  ];
  const CAT = {};
  CATS.forEach(c => { CAT[c.id] = c; });

  // Mots repérés dans les libellés bancaires et les factures
  // Règles propres à la SAS Médical Esthetic : vérifiées avant toutes les autres
  const REGLES_SOCIETE_REC = [
    ['remb_rec', ['AMAZON', 'PAIEMENT CB']],
    ['rem_cb', ['REMISE CB', 'REM CB', 'REMISE CARTE', 'REMISE CARTES', 'REMISE TPE', 'TELECOLLECTE', 'TELECOLLECTE CB', 'SUMUP', 'STRIPE', 'PAYPLUG', 'LYRA', 'SYSTEMPAY']],
    ['rem_chq', ['REMISE CHEQUE', 'REMISE CHEQUES', 'REM CHEQUE', 'REM CHEQUES', 'REM CHQ', 'REM CHQS', 'REMISE CHQ', 'REMISE CHQS', 'REMISE DE CHEQUE', 'REMISE DE CHEQUES', 'DEPOT CHEQUE', 'DEPOT CHEQUES', 'VERSEMENT CHEQUE', 'VERSEMENT CHEQUES']],
    ['especes', ['VERSEMENT ESPECES', 'VERST ESPECES', 'DEPOT ESPECES', 'ESPECES', 'VRST']],
    ['virement', ['COMPTE MANDATAIRES', 'TRANSFERT DE COMPTE', 'VIR DE COMPTE']],
  ];
  const REGLES_SOCIETE_DEP = [
    // Dr Mebrouk : virements libellés « REDEVANCE ESTH … » (redevance esthétique, cf. compte mandataires R.M du comptable)
    ['redev_rm', ['MEBROUK', 'RAHMA', 'RHAMA', 'REDEVANCE ESTH', 'REDEVANCE ESTHETIQUE', 'REDEV ESTH', 'REDEVANC ESTH', 'REDEVANCE RM', 'REDEV RM', 'REDEVANCE R M', 'MANDATAIRES R M', 'MANDATAIRE RM']],
    ['redev_cmep', ['GROUPE CMEP', 'GR CMEP', 'GROUPE CM', 'CMEP', 'REDEVANCE SELARL', 'REDEVANCE SELAR', 'AVANCE REDEVANCE', 'SOLDE REDEVANCE', 'REDEVANCE', 'REDEVANC', 'REDEV']],
    ['virement', ['COMPTE MANDATAIRES', 'TRANSFERT DE COMPTE', 'VIR DE COMPTE']],
    ['perso_dep', ['YOUPRICE', 'YOU PRICE']],
    ['banque', ['FACT SGT', 'INTERETS FRAIS']],
    ['loa', ['CREDIT BAIL', 'CREDIT-BAIL', 'CREDITBAIL', 'LOA', 'LEASING', 'LEASE', 'LOCATION FINANCIERE', 'GRENKE', 'LOCAM', 'LEASECOM', 'FRANFINANCE', 'CM CIC LEASING', 'CIC LEASING', 'NATIXIS LEASE', 'SOGELEASE', 'DE LAGE LANDEN', 'DLL', 'BNP PARIBAS LEASE', 'CAPITAL EQUIPEMENT', 'LIXXBAIL', 'CREDIPAR', 'KILOUTOU']],
    ['consommables', ['SERIDERM', 'LUTRONIC', 'PHARMACIE', 'LA ROCHE POSAY', 'ROCHE POSAY', 'AVENE', 'BIODERMA', 'URIAGE', 'AMPOULE', 'AMPOULES', 'CONSOMMABLE', 'CONSOMMABLES', 'SKINCEUTICALS', 'DERMACEUTIC', 'FILORGA', 'TEOXANE', 'GALDERMA', 'ALLERGAN', 'BIOGENA', 'INNOAESTHETICS']],
    ['maintenance', ['MAINTENANCE', 'SAV', 'REPARATION', 'CONTRAT D ENTRETIEN']],
    ['communication', ['GOOGLE IRELAND', 'GOOGLE ADS', 'GENCONTACT', 'VISTAPRINT', 'GOOGLE ADS', 'META ADS', 'FACEBK', 'FACEBOOK', 'INSTAGRAM', 'PAGESJAUNES', 'SOLOCAL', 'CANVA', 'WIX', 'SQUARESPACE']],
    ['secretariat', ['TELODOC', 'SECRETARIAT', 'CALLIBRI', 'MEDIFIRST', 'ALLODOC', 'TELESECRETARIAT', 'TELE SECRETARIAT']],
    ['info', ['AMESLA', 'DASHLANE']],
  ];
  /** Virement entre les comptes de la SAS (« autre compte SAS ») : mouvement de trésorerie. */
  function virementSelarl(libelle) {
    const L = mots(libelle);
    if (/ (PRLV|PRELEVEMENT|CB|CARTE|DIVIDENDE|DIVIDENDES|SALAIRE|REDEVANCE|CMEP|MEBROUK) /.test(L)) return false;
    return / (VIR|VIREMENT|VIRT) /.test(L) && / (MEDICAL ESTHETIC|MEDICALE ESTHETIC|MEDICAL ESTHETIQUE|SAS MEDICAL|SAS MEDICALE) /.test(L);
  }
  /** (Selarl seulement) : jamais pour la SAS. */
  function tresorerieRecue() { return false; }

  /** Catégorie donnée par les règles de la société seulement (sert aussi à reclasser l'existant). */
  /** Prélèvement de la DGFIP « RCM » (imprimé 2777) : impôt et prélèvements sociaux retenus sur les dividendes versés aux associés.
   *  Ce n'est pas une charge de la société : c'est une partie du dividende, reversée au Trésor pour l'associé. */
  function estPrelevementDividendes(libelle, montant) {
    if (montant > 0) return false;
    const L = mots(libelle);
    return / (RCM\d*|2777|2777D|REVENUS DE CAPITAUX MOBILIERS|PFNL|PFU) /.test(L) && !/ (TVA|CA3|3310|CFE|ISAC|ISSO|2571|2572) /.test(L);
  }

  function categorieSociete(libelle, montant) {
    if (estPrelevementDividendes(libelle, montant)) return 'dividendes';
    if (virementSelarl(libelle)) return 'virement';
    // CIC : « CB00332 0002 7364355 » = remise carte du TPE, « COM0332 0002 7364355 » = sa commission
    const brut = sansAccents(String(libelle || '')).toUpperCase().trim();
    if (/^CB\d{4,}/.test(brut)) return montant > 0 ? 'rem_cb' : 'banque';
    if (/^COM\d{3,}/.test(brut)) return 'banque';
    if (/^FACT SGT/.test(brut)) return 'banque';   // facture de frais du CIC
    const L = mots(libelle);
    for (const [cat, liste] of (montant > 0 ? REGLES_SOCIETE_REC : REGLES_SOCIETE_DEP)) {
      for (const m of liste) if (L.includes(motsRegle(m))) return cat;
    }
    return null;
  }

  const REGLES = [
    ['dividendes', ['DIVIDENDE']],
    ['is', ['IMPOT SUR LES SOC', 'IMPOT SOCIETE', 'ACOMPTE IS', 'SOLDE IS', 'ACPT IS', 'ISAC', 'ISSO', 'IMPOT IS', 'ACOMPTE D IS', 'IS ACOMPTE', 'IS SOLDE']],
    ['rcp', ['RCP', 'RC PRO', 'RC PROFESSIONNELLE', 'RESPONSABILITE CIVILE', 'RESPONSABILITE CIVILE PROFESSIONNELLE']],
    ['mrp', ['MULTIRISQUE', 'MULTI RISQUE', 'MULTIRISQUES', 'MRP', 'MULTIRISQUE PROFESSIONNELLE']],
    ['emprunt', ['ECHEANCE PRET', 'ECH PRET', 'ECH.PRET', 'ECHEANCE CREDIT', 'REMBOURSEMENT PRET', 'REMB PRET', 'ECHEANCE EMPRUNT']],
    ['virement', ['VIREMENT INTERNE', 'VIR INTERNE', 'VIR CPTE A CPTE', 'VIREMENT DE COMPTE A COMPTE', 'COMPTE A COMPTE', 'LIVRET', 'COMPTE A TERME', 'EPARGNE', 'PLACEMENT']],
    ['taxes', ['DGFIP', 'SIE', 'SERVICE DES IMPOTS', 'SERV IMPOTS', 'CFE', 'TVA', 'CVAE', 'TAXE SUR LES SALAIRES', 'TAXE SALAIRES', 'COTISATION FONCIERE', 'TAXE FONCIERE', 'IMPOTS.GOUV', 'TRESOR PUBLIC', 'FINANCES PUBLIQUES']],
    ['loyer', ['LOYER', 'SCI ', 'FONCIA', 'NEXITY', 'CHARGES LOCATIVES', 'SYNDIC', 'CITYA', 'ORPI']],
    ['telecom', ['ORANGE', 'SFR', 'FREE MOBILE', 'FREE TELECOM', 'FREE PRO', 'FREEBOX', 'BOUYGUES', 'SOSH', 'RED BY SFR', 'B&YOU']],
    ['info', ['DOCTOLIB', 'MAIIA', 'APPLE.COM', 'MICROSOFT', 'GOOGLE', 'ADOBE', 'OVH', 'DROPBOX', 'ANTHROPIC', 'CLAUDE.AI', 'OPENAI', 'LDLC', 'INGENICO']],
    ['assur', ['MACSF', 'LA MEDICALE', 'AXA', 'ALLIANZ', 'HISCOX', 'GENERALI', 'SHAM', 'RELYENS', 'MAAF', 'MMA', 'GROUPAMA', 'SWISSLIFE', 'SWISS LIFE', 'ASSURANCE', 'APRIL']],
    ['banque', ['FRAIS', 'COMMISSION', 'COMMISSIONS', 'COTISATION CARTE', 'COTIS CARTE', 'AGIOS', 'INTERETS DEBITEURS', 'TENUE DE COMPTE', 'COTISATION OFFRE', 'ABONNEMENT BANQUE', 'COTIS. CARTE', 'COTISATION MENSUELLE', 'FORFAIT COMPTE', 'LOCATION TPE', 'TPE']],
    ['deplacements', ['PEAGE', 'SANEF', 'APRR', 'VINCI AUTOROUTES', 'PARKING', 'INDIGO', 'SNCF', 'UBER', 'TAXI', 'G7', 'AIR FRANCE', 'CARBURANT', 'RATP', 'NAVIGO', 'RESTAURANT', 'BRASSERIE', 'TRAITEUR']],
    ['formation', ['FORMATION', 'CONGRES', 'SEMINAIRE', 'IMCAS', 'AMWC']],
    ['honor', ['EXPERT COMPTABLE', 'EXPERTISE COMPTABLE', 'COMPTABLE', 'CABINET ASF', 'ASF', 'AVOCAT', 'NOTAIRE', 'COMMISSAIRE AUX COMPTES', 'HUISSIER', 'JURIDIQUE', 'LEGALSTART', 'INFOGREFFE']],
    ['fourn', ['AMAZON', 'CDISCOUNT', 'IKEA', 'LEROY MERLIN', 'CASTORAMA', 'ACTION ', 'FNAC', 'DARTY', 'BOULANGER', 'BUREAU VALLEE', 'LA POSTE', 'LAPOSTE']],
  ];
  const REGLES_RECETTES = [
    ['remb_rec', ['REMBOURSEMENT', 'REMB', 'AVOIR', 'RETOUR']],
    ['virement', ['VIREMENT INTERNE', 'VIR INTERNE', 'VIR CPTE A CPTE', 'COMPTE A COMPTE', 'LIVRET', 'EPARGNE', 'COMPTE A TERME', 'PLACEMENT']],
    ['vir_pat', ['VIR', 'VIREMENT', 'VIR INST', 'VIR SEPA']],
  ];

  function sansAccents(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  const BRUIT = new Set(['PRLV', 'PRELEVEMENT', 'PRELEV', 'SEPA', 'CB', 'CARTE', 'VIR', 'VIREMENT', 'PAIEMENT', 'PAR',
    'FACTURE', 'FACT', 'DE', 'DU', 'DES', 'LA', 'LE', 'LES', 'RECU', 'EMIS', 'INST', 'INSTANTANE', 'EUROPEEN', 'ACHAT',
    'RETRAIT', 'DAB', 'REF', 'MOTIF', 'ECH', 'MANDAT', 'ICS', 'RUM', 'NUM', 'NO', 'N', 'FR', 'EUR', 'TPE', 'A', 'AU', 'ET', 'SAS', 'SARL', 'SA']);

  /** Clé courte d'un libellé, qui ne change pas d'un mois sur l'autre (sert à apprendre et à regrouper). */
  function cle(libelle) {
    const mots = sansAccents(libelle).toUpperCase().replace(/[^A-Z0-9&. ]+/g, ' ').split(/\s+/)
      .map(m => m.replace(/^\.+|\.+$/g, ''))
      .filter(m => m.length > 1 && !/\d/.test(m) && !BRUIT.has(m));
    return mots.slice(0, 3).join(' ');
  }

  // les points deviennent des espaces des deux côtés (« REM.CHQ » = « REM CHQ », « C.P.A.M » = « C P A M »)
  function mots(s) { return ' ' + sansAccents(s).toUpperCase().replace(/[^A-Z0-9&]+/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }
  const MOTS_REGLES = {};
  function motsRegle(m) { return MOTS_REGLES[m] || (MOTS_REGLES[m] = mots(m)); }

  /** Catégorie proposée pour une opération (montant négatif = dépense). Les mots sont cherchés entiers. */
  function categoriser(libelle, montant, apprises) {
    const k = cle(libelle);
    const km = k && montant ? k + '|' + Math.abs(montant).toFixed(2) : null;
    if (apprises && km && apprises[km]) return apprises[km];
    if (apprises && k && apprises[k]) return apprises[k];
    const soc = categorieSociete(libelle, montant);
    if (soc) return soc;
    if (montant > 0 && toujoursRecette(libelle)) return / (CHEQUE|CHEQUES|CHQ|CHQS) /.test(mots(libelle)) ? 'rem_chq' : / ESPECES /.test(mots(libelle)) ? 'especes' : 'rem_cb';
    const L = mots(libelle);
    const regles = montant > 0 ? REGLES_RECETTES : REGLES;
    for (const [cat, liste] of regles) {
      for (const m of liste) if (L.includes(motsRegle(m))) return cat;
    }
    return montant > 0 ? 'autre_rec' : 'divers_dep';
  }

  // ------------------------------------------------------------------ relevés manquants
  /** Mois couverts par les relevés importés, compte par compte, et mois manquants.
   *  Un mois est couvert s'il contient une opération lue sur un relevé de ce compte, ou s'il est dans la période
   *  d'un relevé importé (periodes : [{compte, debut, fin}]). On attend les relevés jusqu'au mois dernier
   *  (le relevé d'un mois arrive au début du mois suivant). ok : { 'compte|AAAA-MM': true } = mois validés sans relevé. */
  function couvertureReleves(ops, periodes, aujourdhui, ok) {
    const auj = aujourdhui || new Date().toISOString().slice(0, 10);
    const moisDe = d => d.slice(0, 7);
    const suiv = ym => { const [a, m] = ym.split('-').map(Number); return m === 12 ? (a + 1) + '-01' : a + '-' + String(m + 1).padStart(2, '0'); };
    const [aa, mm] = auj.split('-').map(Number);
    const dernierAttendu = mm === 1 ? (aa - 1) + '-12' : aa + '-' + String(mm - 1).padStart(2, '0');
    const limite = (aa - 2) + '-' + String(mm).padStart(2, '0');   // pas plus de 2 ans en arrière
    const parCompte = {};
    const ajouter = (c, ym) => { (parCompte[c] = parCompte[c] || new Set()).add(ym); };
    (ops || []).forEach(o => { if (o.src === 'releve' && o.date) ajouter(o.compte || '', moisDe(o.date)); });
    (periodes || []).forEach(p => {
      if (!p || !p.debut || !p.fin) return;
      for (let ym = moisDe(p.debut); ym <= moisDe(p.fin); ym = suiv(ym)) ajouter(p.compte || '', ym);
    });
    const comptes = Object.keys(parCompte);
    // sans numéro de compte lu : rangé avec le seul compte connu s'il n'y en a qu'un
    if (parCompte[''] && comptes.length === 2) {
      const autre = comptes.find(c => c);
      parCompte[''].forEach(ym => parCompte[autre].add(ym));
      delete parCompte[''];
    }
    return Object.keys(parCompte).sort().map(c => {
      const presents = [...parCompte[c]].sort();
      let premier = presents[0] < limite ? limite : presents[0];
      const manquants = [];
      for (let ym = premier; ym <= dernierAttendu; ym = suiv(ym)) {
        if (!parCompte[c].has(ym) && !(ok && ok[c + '|' + ym])) manquants.push(ym);
      }
      return { compte: c, premier: presents[0], dernier: presents[presents.length - 1], presents, manquants };
    });
  }

  // ------------------------------------------------------------------ contrôles à l'entrée
  const NOMS_SOCIETE = ['MEDICAL ESTHETIC', 'MEDICALE ESTHETIC', 'MEDICAL ESTHETIQUE', '929447027', '929 447 027'];
  const NOMS_AUTRE = ['GROUPE CMEP', 'SELARL GROUPE', 'SELARL CMEP', '909992828', '909 992 828'];
  const NOM_AUTRE = 'Selarl Groupe CMEP';
  const contientUn = (t, liste) => liste.some(n => t.includes(n));
  /** À qui appartient ce relevé ou ce document ?
   *  'ok' (la société), 'autre' (l'autre société), 'perso' (compte d'un particulier), 'inconnu' (aucun nom reconnu).
   *  Pour un relevé on ne regarde que l'en-tête (le titulaire), car un virement de la société peut apparaître sur un compte personnel. */
  function appartenance(texte, type) {
    const tout = sansAccents(String(texte || '')).toUpperCase().replace(/\s+/g, ' ');
    const t = type === 'releve' ? tout.slice(0, 2500) : tout;
    const moi = contientUn(t, NOMS_SOCIETE), autre = contientUn(t, NOMS_AUTRE);
    if (moi) return { verdict: 'ok' };
    if (autre) return { verdict: 'autre', detail: NOM_AUTRE };
    if (type !== 'releve') return { verdict: 'ok' };   // facture au nom du médecin : normal
    if (/\b(M|MR|MME|MLLE|MONSIEUR|MADAME) (OU|ET) (M|MR|MME|MONSIEUR|MADAME)\b|\bLIVRET A\b|\bLDDS\b|\bCOMPTE DE DEPOT\b|\bPARTICULIERS?\b|\bCOMPTE CHEQUES\b/.test(t)) return { verdict: 'perso' };
    return { verdict: 'inconnu' };
  }

  /** Contrôle d'un relevé : soldes et totaux imprimés comparés aux opérations lues.
   *  ops : opérations lues dans ce relevé (montants signés). */
  function controleReleve(texte, ops) {
    const t = sansAccents(String(texte || '')).toUpperCase().replace(/\s+/g, ' ');
    const MT = '(-?\\d{1,3}(?:[ .]\\d{3})*,\\d{2}|-?\\d+,\\d{2})';
    const soldes = [];
    const reS = new RegExp('(ANCIEN |NOUVEAU )?SOLDE (CREDITEUR|DEBITEUR)\\s*(?:AU|EN DATE DU|AU :)?\\s*:?\\s*(\\d{1,2}[\\/.]\\d{1,2}[\\/.]\\d{2,4})\\s+' + MT, 'g');
    let m;
    while ((m = reS.exec(t))) { const v = montant(m[4]); if (!isNaN(v)) soldes.push({ type: (m[1] || '').trim(), v: m[2] === 'DEBITEUR' ? -Math.abs(v) : Math.abs(v) }); }
    const totaux = [];
    const reT = new RegExp('TOTAL DES (?:MOUVEMENTS|OPERATIONS)\\s+' + MT + '\\s+' + MT, 'g');
    while ((m = reT.exec(t))) { const d = montant(m[1]), c = montant(m[2]); if (!isNaN(d) && !isNaN(c)) totaux.push({ d: Math.abs(d), c: Math.abs(c) }); }
    const lusDeb = r2(-(ops || []).filter(o => o.amount < 0).reduce((x, o) => x + o.amount, 0));
    const lusCred = r2((ops || []).filter(o => o.amount > 0).reduce((x, o) => x + o.amount, 0));
    const res = { lusDeb, lusCred, n: (ops || []).length };
    if (totaux.length) { res.totDeb = r2(totaux.reduce((x, y) => x + y.d, 0)); res.totCred = r2(totaux.reduce((x, y) => x + y.c, 0)); }
    const anc = soldes.filter(x => x.type === 'ANCIEN'), nou = soldes.filter(x => x.type === 'NOUVEAU');
    if (anc.length && nou.length) { res.soldeDebut = r2(anc.reduce((x, y) => x + y.v, 0)); res.soldeFin = r2(nou.reduce((x, y) => x + y.v, 0)); }
    else if (soldes.length >= 2) { res.soldeDebut = soldes[0].v; res.soldeFin = soldes[soldes.length - 1].v; }
    if (res.totDeb != null) { res.ecartDeb = r2(res.totDeb - lusDeb); res.ecartCred = r2(res.totCred - lusCred); }
    if (res.soldeDebut != null) res.ecartSolde = r2(res.soldeFin - (res.soldeDebut + lusCred - lusDeb));
    const ecarts = [res.ecartDeb, res.ecartCred, res.ecartSolde].filter(x => x != null);
    res.verifiable = ecarts.length > 0;
    res.ok = res.verifiable && ecarts.every(x => Math.abs(x) < 0.02);
    return res;
  }

  // ------------------------------------------------------------------ nombres et dates
  function montant(txt) {
    if (txt == null) return NaN;
    let s = String(txt).replace(/[\s  €]|EUR/gi, '').replace(/^\+/, '');
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
    if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return NaN;
    const ip = s.lastIndexOf('.'), ic = s.lastIndexOf(',');
    const nbp = (s.match(/\./g) || []).length, nbc = (s.match(/,/g) || []).length;
    if (ip >= 0 && ic >= 0) {
      s = ip > ic ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
    } else if (ic >= 0) {
      s = nbc > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
    } else if (ip >= 0 && (nbp > 1 || /^-?[1-9]\d{0,2}\.\d{3}$/.test(s))) {
      s = s.replace(/\./g, '');   // 1.234 = mille deux cent trente-quatre
    }
    const v = parseFloat(s);
    if (isNaN(v)) return NaN;
    return Math.round((neg ? -v : v) * 100) / 100;
  }

  const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
  const MOIS_COURTS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(a, m, j) {
    if (a < 100) a += 2000;
    if (m < 1 || m > 12 || j < 1 || j > 31 || a < 2000 || a > 2100) return null;
    const d = new Date(Date.UTC(a, m - 1, j));
    if (d.getUTCMonth() !== m - 1) return null;
    return a + '-' + pad(m) + '-' + pad(j);
  }

  /** Date d'un relevé ou d'une facture → AAAA-MM-JJ (ou null). */
  function date(txt) {
    if (!txt) return null;
    const s = String(txt).trim();
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/))) return iso(+m[3], +m[2], +m[1]);
    if ((m = s.match(/^(\d{4})(\d{2})(\d{2})/))) return iso(+m[1], +m[2], +m[3]);
    return null;
  }

  // ------------------------------------------------------------------ relevés bancaires
  function decouper(ligne, sep) {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < ligne.length; i++) {
      const c = ligne[i];
      if (q) {
        if (c === '"') { if (ligne[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === sep) { out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    out.push(cur.trim());
    return out;
  }

  function separateur(lignes) {
    const ech = lignes.slice(0, 30).join('\n');
    const nb = { ';': 0, '\t': 0, ',': 0, '|': 0 };
    for (const k in nb) nb[k] = ech.split(k).length;
    // la virgule est aussi le séparateur décimal : on la pénalise
    nb[','] = nb[','] / 2;
    return Object.keys(nb).sort((a, b) => nb[b] - nb[a])[0];
  }

  function lireCSV(texte) {
    const lignes = texte.replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim());
    if (!lignes.length) return [];
    const sep = separateur(lignes);
    const rows = lignes.map(l => decouper(l, sep));
    const norm = h => sansAccents(h).toLowerCase();

    // ligne d'en-tête : contient « date » et (montant | débit | crédit)
    let h = -1;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const r = rows[i].map(norm).join('|');
      if (/date/.test(r) && /(montant|amount|debit|credit|somme)/.test(r)) { h = i; break; }
    }
    const ops = [];
    if (h >= 0) {
      const head = rows[h].map(norm);
      const idx = re => head.findIndex(x => re.test(x));
      let iDate = head.findIndex(x => /^date( d[e']?.?op| op|$)/.test(x.trim()) || /date.*op/.test(x));
      if (iDate < 0) iDate = idx(/date/);
      const iMontant = idx(/montant|amount|somme/);
      const iDebit = idx(/debit/);
      const iCredit = idx(/credit/);
      const iLib = [];
      head.forEach((x, i) => { if (/(libell|label|description|intitul|detail|nature|beneficiaire|tiers|memo)/.test(x)) iLib.push(i); });
      for (let i = h + 1; i < rows.length; i++) {
        const r = rows[i];
        const d = date(r[iDate]);
        if (!d) continue;
        let v;
        if (iMontant >= 0 && r[iMontant] !== undefined && r[iMontant] !== '') v = montant(r[iMontant]);
        else {
          const deb = iDebit >= 0 ? montant(r[iDebit]) : NaN;
          const cre = iCredit >= 0 ? montant(r[iCredit]) : NaN;
          v = (isNaN(cre) ? 0 : Math.abs(cre)) - (isNaN(deb) ? 0 : Math.abs(deb));
          if (isNaN(deb) && isNaN(cre)) v = NaN;
        }
        if (isNaN(v) || v === 0) continue;
        const morceaux = [];
        iLib.forEach(j => { const t = (r[j] || '').trim(); if (t && !morceaux.some(m => m.includes(t))) morceaux.push(t); });
        let lib = morceaux.join(' — ');
        if (!lib) lib = r.filter((c, j) => j !== iDate && isNaN(montant(c)) && /[a-z]/i.test(c)).sort((a, b) => b.length - a.length)[0] || 'Opération';
        ops.push({ date: d, label: propre(lib), amount: v });
      }
      return ops;
    }
    // Sans en-tête : on repère dans chaque ligne une date, un montant et le texte le plus long
    for (const r of rows) {
      const iD = r.findIndex(c => date(c));
      if (iD < 0) continue;
      let v = NaN;
      for (let j = 0; j < r.length; j++) {
        if (j === iD || date(r[j])) continue;
        if (/[.,]\d{1,2}$/.test(r[j].replace(/[\s€]/g, '')) || /^-?\d+$/.test(r[j])) { v = montant(r[j]); if (!isNaN(v)) break; }
      }
      if (isNaN(v) || v === 0) continue;
      const textes = r.filter(c => /[a-z]{2}/i.test(c) && !date(c) && isNaN(montant(c)));
      const lib = textes.filter((t, i) => textes.indexOf(t) === i).sort((a, b) => b.length - a.length).join(' — ') || 'Opération';
      ops.push({ date: date(r[iD]), label: propre(lib), amount: v });
    }
    return ops;
  }

  function lireOFX(texte) {
    const ops = [];
    const blocs = texte.split(/<STMTTRN>/i).slice(1);
    const tag = (b, t) => { const m = b.match(new RegExp('<' + t + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
    for (const b of blocs) {
      const d = date(tag(b, 'DTPOSTED'));
      const v = montant(tag(b, 'TRNAMT'));
      if (!d || isNaN(v) || v === 0) continue;
      const nom = tag(b, 'NAME'), memo = tag(b, 'MEMO');
      const lib = [nom, memo].filter((x, i, a) => x && a.indexOf(x) === i && !(i === 1 && nom.includes(memo))).join(' — ');
      ops.push({ date: d, label: propre(lib || 'Opération'), amount: v });
    }
    return ops;
  }

  function lireQIF(texte) {
    const ops = [];
    let cur = {};
    for (const l of texte.replace(/\r/g, '').split('\n')) {
      const c = l[0], v = l.slice(1).trim();
      if (c === 'D') cur.date = date(v.replace(/'/g, '/'));
      else if (c === 'T' || c === 'U') cur.amount = montant(v);
      else if (c === 'P') cur.label = v;
      else if (c === 'M' && !cur.label) cur.label = v;
      else if (c === '^') {
        if (cur.date && !isNaN(cur.amount) && cur.amount) ops.push({ date: cur.date, label: propre(cur.label || 'Opération'), amount: cur.amount });
        cur = {};
      }
    }
    return ops;
  }

  function propre(s) { return String(s).replace(/\s+/g, ' ').replace(/^"|"$/g, '').trim().slice(0, 200); }

  /** Lit un relevé (CSV, OFX ou QIF). */
  function lireReleve(nom, texte) {
    const n = String(nom || '').toLowerCase();
    if (/<OFX>|<STMTTRN>/i.test(texte) || n.endsWith('.ofx')) return lireOFX(texte);
    if (/^!Type:/m.test(texte) || n.endsWith('.qif')) return lireQIF(texte);
    return lireCSV(texte);
  }

  // ------------------------------------------------------------------ relevés en PDF
  // Le téléphone extrait les mots du PDF avec leur position : { p: page, x, x2: début et fin, y: hauteur, t: texte }.
  const RE_DATE_COURTE = /^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/;
  const RE_MONTANT_PDF = /^[+\-]?\d{1,3}(?:[ .]\d{3})*,\d{2}[+\-]?$|^[+\-]?\d+,\d{2}[+\-]?$/;
  const RE_FIN_TABLEAU = /^(TOTAL|SOUS[- ]?TOTAL|SOLDE|NOUVEAU SOLDE|ANCIEN SOLDE|REPORT|MONTANT TOTAL|TOTAUX)/;

  function lignesPDF(mots) {
    const tri = mots.filter(m => m && String(m.t).trim()).slice().sort((a, b) => a.p - b.p || a.y - b.y || a.x - b.x);
    const lignes = [];
    let cur = null;
    tri.forEach(m => {
      // tolérance : 2,5 points pour un PDF ; pour une image lue, un peu moins de la moitié de la hauteur des lettres
      const tol = Math.max(2.5, (m.h || 0) * 0.6);
      if (!cur || m.p !== cur.p || Math.abs(m.y - cur.y) > tol) {
        cur = { p: m.p, y: m.y, mots: [], somme: 0 };
        lignes.push(cur);
      }
      cur.mots.push(m);
      cur.somme += m.y; cur.y = cur.somme / cur.mots.length;   // hauteur moyenne de la ligne
    });
    // dans chaque ligne : ordre de gauche à droite, et « 1 » + « 250,00 » recollés en « 1 250,00 »
    lignes.forEach(l => {
      l.mots.sort((a, b) => a.x - b.x);
      const out = [];
      l.mots.forEach(m => {
        const prev = out[out.length - 1];
        const t = String(m.t).trim();
        if (prev && /^[+\-]?\d{1,3}(?: \d{3})*$/.test(prev.t) && /^\d{3}(,\d{2}[+\-]?)?$/.test(t) && m.x - prev.x2 < 8) {
          prev.t += ' ' + t; prev.x2 = m.x2;
        } else out.push({ t, x: m.x, x2: m.x2 });
      });
      l.mots = out;
      l.texte = out.map(m => m.t).join(' ');
    });
    return lignes;
  }

  /** Lit les opérations d'un relevé PDF (colonnes Débit / Crédit, ou montants signés). */
  function lireRelevePDF(mots, aujourdhui) {
    const lignes = lignesPDF(mots || []);
    if (!lignes.length) return [];
    const max = aujourdhui || new Date().toISOString().slice(0, 10);
    // Année : la plus grande date complète du relevé (fin de période)
    let fin = null;
    lignes.forEach(l => l.mots.forEach(m => {
      const r = m.t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})$/);
      if (r) { const d = iso(+r[3], +r[2], +r[1]); if (d && d <= max && (!fin || d > fin)) fin = d; }
    }));
    if (!fin) {
      const t = lignes.map(l => sansAccents(l.texte).toLowerCase()).join(' ');
      const r = t.match(/\b(\d{1,2})(?:er)?\s+(janv\w*|fevr\w*|mars|avr\w*|mai|juin|juil\w*|aout|sept\w*|oct\w*|nov\w*|dec\w*)\.?\s+(20\d{2})\b/g);
      (r || []).forEach(x => { const d = dateTexte(x); if (d && d <= max && (!fin || d > fin)) fin = d; });
    }
    const anneeFin = fin ? +fin.slice(0, 4) : +max.slice(0, 4);
    const dateOp = (j, m, a) => {
      if (a) return iso(+a, +m, +j);
      let d = iso(anneeFin, +m, +j);
      const limite = fin || max;
      if (d && Date.parse(d) > Date.parse(limite) + 6 * 864e5) d = iso(anneeFin - 1, +m, +j);
      return d;
    };

    // Colonnes (repérées sur les lignes d'en-tête, qui peuvent se répéter à chaque page)
    let colonnes = null;
    const colonnesDe = l => {
      const c = [];
      l.mots.forEach(m => {
        const t = sansAccents(m.t).toLowerCase().replace(/[^a-z]/g, '');
        const centre = (m.x + m.x2) / 2;
        if (/^debits?$/.test(t)) c.push({ type: 'debit', centre });
        else if (/^credits?$/.test(t)) c.push({ type: 'credit', centre });
        else if (/^soldes?$/.test(t)) c.push({ type: 'solde', centre });
        else if (/^montants?$/.test(t)) c.push({ type: 'montant', centre });
      });
      return c.some(x => x.type === 'debit' || x.type === 'credit' || x.type === 'montant') ? c : null;
    };
    const signeExplicite = lignes.some(l => l.mots.some(m => RE_MONTANT_PDF.test(m.t) && /^-|-$/.test(m.t)));

    const ops = [];
    let derniere = null;
    lignes.forEach((l, i) => {
      const c = colonnesDe(l);
      // en-tête : « Date … Débit Crédit » sur une ligne, ou « Date / valeur » au-dessus de « Libellé des opérations Débit Crédit »
      // (Crédit Agricole, pages suivantes : le tableau n'est pas au même endroit que sur la 1re page)
      const prec = lignes[i - 1];
      if (c && (/date|libelle|operations?/i.test(sansAccents(l.texte)) || (prec && prec.p === l.p && l.y - prec.y < 30 && /date|valeur/i.test(sansAccents(prec.texte))))) { colonnes = c; derniere = null; return; }
      const premier = l.mots[0];
      const rd = premier && premier.t.match(RE_DATE_COURTE);
      const montants = l.mots.filter(m => RE_MONTANT_PDF.test(m.t));
      const U = sansAccents(l.texte).toUpperCase();
      if (!rd || !montants.length) {
        // suite du libellé sur la ligne suivante
        if (derniere && !rd && !montants.length && !RE_FIN_TABLEAU.test(U) && l.p === derniere.p && l.y - derniere.y < 26 && derniere.suites < 2 && premier.x > derniere.x0 - 2) {
          derniere.op.label = propre(derniere.op.label + ' ' + l.texte);
          derniere.suites++; derniere.y = l.y;
        } else if (rd || montants.length || RE_FIN_TABLEAU.test(U)) derniere = null;
        return;
      }
      if (RE_FIN_TABLEAU.test(U.replace(/^[\d\/.\- ]+/, ''))) { derniere = null; return; }
      const d = dateOp(rd[1], rd[2], rd[3]);
      if (!d) return;
      // montant de l'opération : on écarte la colonne « solde »
      let choix = null, sens = 0;
      for (const m of montants.slice().reverse()) {
        const centre = (m.x + m.x2) / 2;
        let type = null;
        if (colonnes) {
          type = colonnes.slice().sort((a, b) => Math.abs(a.centre - centre) - Math.abs(b.centre - centre))[0].type;
        }
        if (type === 'solde') continue;
        choix = m;
        if (type === 'debit') sens = -1;
        else if (type === 'credit') sens = 1;
        break;
      }
      if (!choix) return;
      let v = montant(choix.t);
      if (isNaN(v) || v === 0) return;
      if (sens) v = Math.abs(v) * sens;
      else if (!/^-|-$/.test(choix.t) && !/^\+/.test(choix.t) && !signeExplicite) v = -Math.abs(v);
      // libellé : les mots entre les dates et les montants
      const lib = l.mots.filter(m => !RE_MONTANT_PDF.test(m.t) && !RE_DATE_COURTE.test(m.t) && m.t !== '€' && m.t !== 'EUR' && !/^[.,]+$/.test(m.t)).map(m => m.t).join(' ');
      const op = { date: d, label: propre(lib || 'Opération'), amount: r2(v) };
      ops.push(op);
      const x0 = (l.mots.find(m => !RE_DATE_COURTE.test(m.t)) || premier).x;
      derniere = { op, p: l.p, y: l.y, x0, suites: 0 };
    });
    return ops;
  }

  function signature(o, avecCompte) { return o.date + '|' + o.amount.toFixed(2) + '|' + cle(o.label) + (avecCompte ? '|' + (o.compte || '') : ''); }

  /**
   * Garde seulement les opérations nouvelles (un même relevé importé deux fois est ignoré).
   * Deux opérations identiques sur deux comptes différents restent bien deux opérations.
   */
  function nouvelles(existantes, lues) {
    const avec = {}, sans = {};
    existantes.forEach(o => {
      if (o.compte) { const s = signature(o, true); avec[s] = (avec[s] || 0) + 1; }
      else { const s = signature(o); sans[s] = (sans[s] || 0) + 1; }
    });
    const out = [];
    lues.forEach(o => {
      const s1 = signature(o, true), s2 = signature(o);
      if (o.compte && avec[s1] > 0) avec[s1]--;
      else if (sans[s2] > 0) sans[s2]--;
      else if (!o.compte && Object.keys(avec).some(k => k.startsWith(s2 + '|') && avec[k] > 0)) {
        const k = Object.keys(avec).find(k => k.startsWith(s2 + '|') && avec[k] > 0); avec[k]--;
      } else out.push(o);
    });
    return out;
  }

  /**
   * Compare un relevé à ce qui est déjà enregistré. Le relevé fait foi : si une opération existe déjà
   * avec le même libellé, la même date et le même montant mais le sens inverse, son sens est remis comme sur le relevé.
   */
  function rapprocher(existantes, lues) {
    const nv = nouvelles(existantes, lues);
    const corrigees = [];
    const restantes = [];
    nv.forEach(o => {
      const k = cle(o.label);
      const x = existantes.find(e => e.date === o.date && Math.abs(e.amount + o.amount) < 0.005 && cle(e.label) === k && !corrigees.includes(e));
      if (x && x.sensCorrige) return;   // sens déjà corrigé à la main : on garde la correction
      if (x) { x.amount = o.amount; corrigees.push(x); } else restantes.push(o);
    });
    return { nouvelles: restantes, corrigees };
  }

  /**
   * Opérations renommées à la main avant que l'appli garde le libellé du relevé (« nomAncien ») :
   * à la réimportation du relevé, on les retrouve par la date, le montant et le compte, et on leur rend
   * le libellé de la banque (le nom choisi est gardé). Elles ne sont donc pas ajoutées une 2e fois.
   */
  function rapprocherRenommees(existantes, lues) {
    const prises = new Set(), restantes = [], retrouvees = [];
    lues.forEach(o => {
      const x = existantes.find(e => e.nomAncien && !prises.has(e) && e.date === o.date && Math.abs(e.amount - o.amount) < 0.005
        && (!e.compte || !o.compte || e.compte === o.compte));
      if (x) { prises.add(x); x.label = o.label; if (o.compte && !x.compte) x.compte = o.compte; delete x.nomAncien; retrouvees.push(x); }
      else restantes.push(o);
    });
    return { restantes, retrouvees };
  }

  /**
   * Une remise de chèques ou de carte bancaire est toujours une entrée d'argent : si la lecture du relevé
   * l'a mise en sortie, c'est une erreur de lecture. (Les commissions, frais et impayés restent des sorties.)
   */
  function toujoursRecette(libelle) {
    const L = mots(libelle);
    if (/ (COMMISSION|COMMISSIONS|COM|FRAIS|IMPAYE|IMPAYES|REJET|RETOUR|ANNULATION|COTISATION|COTIS) /.test(L)) return false;
    // « REMISE CHEQUES », « REM.CHQ N° … », « REMISE N° 0012345 2 CHEQUES », « VERSEMENT CHEQUES »…
    return / (REMISE|REM|DEPOT|VERSEMENT|VERST) /.test(L) && / (CHEQUE|CHEQUES|CHQ|CHQS|CB|CARTE|CARTES|ESPECES) /.test(L);
  }

  /** Numéro de compte normalisé : les 11 chiffres du compte, que le relevé donne l'IBAN (FR76 + banque + guichet
   *  + compte + clé) ou seulement le « compte n° ». Ainsi un même compte n'apparaît jamais deux fois. */
  function normCompte(c) {
    const s = String(c || '').replace(/[\s.]/g, '').toUpperCase();
    if (!s) return '';
    if (/^FR\d{2}[0-9A-Z]{23}$/.test(s)) return s.slice(14, 25);
    const d = s.replace(/\D/g, '');
    return d.length > 11 ? d.slice(-11) : (d || s);
  }
  /** Numéro de compte d'un relevé (IBAN ou « compte n° »), pour reconnaître les virements entre comptes. */
  function compteDe(texte) {
    const t = sansAccents(String(texte || '')).toUpperCase();
    let m = t.match(/FR\s?\d{2}(?:\s?[0-9A-Z]{4}){5}\s?[0-9A-Z]{1,3}/);
    if (m) return normCompte(m[0]);
    m = t.match(/(?:COMPTE|CPTE|N° DE COMPTE|NUMERO DE COMPTE)[^0-9]{0,20}((?:\d[\s.]?){8,23})/);
    if (m) return normCompte(m[1]);
    return null;
  }

  /** Virements entre deux comptes de la société : même montant, sens inverse, à 4 jours d'écart au plus. */
  function virementsInternes(ops) {
    const candidats = ops.filter(o => o.compte && !o.manuel && o.cat !== 'virement');
    const sorties = candidats.filter(o => o.amount < 0), entrees = candidats.filter(o => o.amount > 0);
    const pris = new Set(), paires = [];
    sorties.forEach(s => {
      const e = entrees.find(x => !pris.has(x) && x.compte !== s.compte && Math.abs(x.amount + s.amount) < 0.005 &&
        Math.abs(Date.parse(x.date) - Date.parse(s.date)) <= 4 * 864e5);
      if (e) { pris.add(e); paires.push([s, e]); }
    });
    return paires;
  }

  // ------------------------------------------------------------------ factures (texte lu sur la photo)
  const RE_MONTANT = /(?:^|[^\d,.])(\d{1,3}(?:[  .,]\d{3})+|\d+)[,.](\d{2})(?![\d%]|[.,\/-]\d)/g;

  function montantsDe(ligne, zero) {
    const out = [];
    let m;
    RE_MONTANT.lastIndex = 0;
    while ((m = RE_MONTANT.exec(ligne))) {
      const v = parseFloat(m[1].replace(/[  .,]/g, '') + '.' + m[2]);
      if (!isNaN(v) && (v > 0 || zero && v === 0) && v < 1e6) out.push(v);
    }
    return out;
  }

  function dateTexte(t) {
    const s = sansAccents(t).toLowerCase();
    let m = s.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/);
    if (m) { const d = iso(+m[3], +m[2], +m[1]); if (d) return d; }
    m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) { const d = iso(+m[1], +m[2], +m[3]); if (d) return d; }
    m = s.match(/\b(\d{1,2})(?:er)?\s+(janv\w*|fevr\w*|mars|avr\w*|mai|juin|juil\w*|aout|sept\w*|oct\w*|nov\w*|dec\w*)\.?\s+(\d{4})\b/);
    if (m) {
      const mo = MOIS_COURTS.findIndex(c => m[2].startsWith(c)) + 1;
      const d = iso(+m[3], mo, +m[1]);
      if (d) return d;
    }
    return null;
  }

  /** À partir du texte d'une facture : montant TTC, date, fournisseur, TVA. */
  const MARQUES = [
    ['Free Mobile', /MOBILE\.FREE\.FR|FREE MOBILE/], ['Free', /FREE\.FR|FREEBOX|FREE TELECOM/], ['HelloDoc', /HELLODOC/],
    ['Orange', /\bORANGE\b/], ['SFR', /\bSFR\b/], ['Bouygues Telecom', /BOUYGUES TELECOM/], ['EDF', /\bEDF\b/], ['Engie', /\bENGIE\b/],
    ['Modjo Fit Club', /MODJO/], ['Doctolib', /DOCTOLIB/], ['Robé Médical', /ROBE[- ]?MEDICAL|ROBE-MATERIEL/], ['MACSF', /\bMACSF\b/],
    ['SCI Maison Médicale Santé Pasteur', /SANTE PASTEUR|SCI MMSP/], ['Cdiscount', /CDISCOUNT/], ['Amazon', /\bAMAZON\b/],
  ];
  /** Mots qui annoncent ce fournisseur dans un libellé bancaire. */
  const LIBELLES_MARQUE = { 'HelloDoc': /HELLODOC|IMAGINE|\bCGM\b/, 'Free Mobile': /FREE MOBILE|\bFM\b/, 'Free': /\bFREE\b/, 'SCI Maison Médicale Santé Pasteur': /PASTEUR|MAISON MEDICAL|MMSP/, 'Robé Médical': /ROBE/, 'Modjo Fit Club': /MODJO/ };

  function lireFacture(texte, aujourdhui) {
    const lignes = String(texte || '').split(/\n/).map(l => l.trim()).filter(Boolean);
    const res = { amount: null, date: null, vendor: '', tva: null };
    if (!lignes.length) return res;
    const U = lignes.map(l => sansAccents(l).toUpperCase());

    // Free et autres opérateurs : numéro de ligne, identifiant de compte, récapitulatif multilignes
    const tel = t => t.replace(/\D/g, '');
    for (const u of U) { const m = u.match(/LIGNE\s*:\s*(0\d(?:\s?\d\d){4})/); if (m) { res.ligne = tel(m[1]); break; } }
    for (const u of U) { const m = u.match(/IDENTIFIANT\s*:\s*(\d{6,})/); if (m) { res.compte = m[1]; break; } }
    if (U.some(u => /RECAPITULATIF\s+MULTILIGNES/.test(u))) {
      res.recap = true;
      res.lignes = [...new Set(U.flatMap(u => (u.match(/\b0[67](?:\s?\d\d){4}\b/g) || []).map(tel)))];
    }
    // Numéro de facture (souvent repris dans le libellé du prélèvement : « No.8231350479 »)
    for (const u of U) {
      const m = u.match(/FACTURE\s*(?::\s*)?(?:N\s*[°O]\.?|NO\.?|NUMERO|#)\s*:?\s*([A-Z0-9][A-Z0-9-]{4,})/);
      if (m && /\d{4}/.test(m[1])) { res.numero = m[1]; break; }
      const r = u.match(/RECAPITULATIF\s*N[O°]\.?\s*(\d{6,})/);
      if (r) { res.numero = r[1]; break; }
      // « Numéro F-2026-11285 » (Pennylane, Modjo…) ou « Facture F-2026-11285 »
      const n2 = u.match(/^(?:NUMERO(?:\s*DE\s*FACTURE)?|FACTURE)\s*:?\s*([A-Z]{1,4}-?\d[A-Z0-9-]{3,})\b/);
      if (n2) { res.numero = n2[1]; break; }
    }

    // Montant : on cherche d'abord les mots qui annoncent le total
    const prio = [/NET\s*A\s*PAYER/, /^TOTAL\s*\*?\s*(?:\d|$)/, /TOTAL\s*PAYE\b/, /CHARGES\s*COMPRISES/, /TOTAL\s*T\.?T\.?C/, /MONTANT\s*T\.?T\.?C/, /TOTAL\s*A\s*PAYER/, /RESTE\s*A\s*PAYER/, /MONTANT\s*(DU|A\s*REGLER|REGLE|PAYE)/, /\bTTC\b/, /\bTOTAL\b(?!\s*H\.?T)/, /\bA\s*PAYER\b/, /\bMONTANT\b/, /\bCB\b|CARTE BANCAIRE|PAIEMENT/];
    outer:
    for (const re of prio) {
      for (let i = 0; i < U.length; i++) {
        if (!re.test(U[i]) || /SOUS[- ]?TOTAL|\bHT\b|H\.T|TVA/.test(U[i]) && !/TTC/.test(U[i])) continue;
        let v = montantsDe(lignes[i], true);
        if (!v.length && i + 1 < lignes.length) v = montantsDe(lignes[i + 1], true);
        if (v.length) { res.amount = Math.max(...v); break outer; }
      }
    }
    if (res.amount == null) {
      const tous = lignes.flatMap(l => /%/.test(l) ? [] : montantsDe(l));
      if (tous.length) res.amount = Math.max(...tous);
    }

    // TVA : d'abord une ligne « Total TVA »
    for (let i = 0; i < U.length && res.tva == null; i++) {
      if (!/TOTAL\s*T\.?V\.?A/.test(U[i])) continue;
      const v = montantsDe(lignes[i].replace(/\d+[,.]\d+\s*%/g, ''));
      if (v.length && (!res.amount || v[v.length - 1] < res.amount)) res.tva = v[v.length - 1];
    }
    for (let i = 0; i < U.length && res.tva == null; i++) {
      if (/\bTVA\b|T\.V\.A/.test(U[i]) && !/N[°O]?\s*TVA|INTRACOM|EXONER/.test(U[i])) {
        const v = montantsDe(lignes[i].replace(/\d+[,.]\d+\s*%/g, ''));
        if (v.length && (!res.amount || v[v.length - 1] < res.amount)) { res.tva = v[v.length - 1]; break; }
      }
    }

    // Date : de préférence sur une ligne « date » ou « facture », et jamais dans le futur
    const max = aujourdhui || new Date().toISOString().slice(0, 10);
    const candidats = [];
    lignes.forEach((l, i) => { const d = dateTexte(l); if (d && d <= max) candidats.push({ d, bon: /DATE|FACTURE|EMIS|LE /.test(U[i]) && !/ECHEANCE|LIMITE|VALIDIT/.test(U[i]) }); });
    const bon = candidats.find(c => c.bon) || candidats[0];
    if (bon) res.date = bon.d;

    // Fournisseur : d'abord les fournisseurs connus, sinon la première ligne qui ressemble à un nom
    const tout = ' ' + U.join(' ') + ' ';
    const marque = MARQUES.find(([, re]) => re.test(tout));
    if (marque) { res.vendor = marque[0]; return res; }
    const exclus = /^(FACTURE|TICKET|RECU|DEVIS|DATE|N[°O]|CLIENT|PAGE|TEL|T[EÉ]L[EÉ]PHONE|SIRET|SIREN|TVA|ADRESSE|WWW|HTTP|BON|COMMANDE|DUPLICATA|ORIGINAL|BIENVENUE|MERCI)/;
    for (let i = 0; i < Math.min(8, U.length); i++) {
      const l = lignes[i];
      if (l.length < 3 || l.length > 45 || exclus.test(U[i]) || !/[A-Za-z]{3}/.test(l) || /\d{4,}/.test(l) || /@/.test(l)) continue;
      res.vendor = l.replace(/\s+/g, ' ');
      break;
    }
    return res;
  }

  /** Opérations bancaires qui correspondent à une facture (même montant, dates proches, sans justificatif). */
  function correspondances(ops, fac) {
    if (!fac || !fac.amount) return [];
    const ref = fac.date ? Date.parse(fac.date) : null;
    return ops.filter(o => o.amount < 0 && Math.abs(Math.abs(o.amount) - fac.amount) < 0.015 && !(o.docs && o.docs.length))
      .map(o => ({ o, ecart: ref ? Math.abs(Date.parse(o.date) - ref) / 864e5 : 0 }))
      .filter(x => x.ecart <= 45)
      .sort((a, b) => a.ecart - b.ecart)
      .map(x => x.o);
  }

  /** Le libellé bancaire évoque-t-il ce fournisseur ? */
  function libelleDe(o, vendeur) {
    const l = ' ' + sansAccents(o.label || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
    if (LIBELLES_MARQUE[vendeur]) return LIBELLES_MARQUE[vendeur].test(l);
    const m = sansAccents(vendeur || '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').split(/\s+/).find(x => x.length >= 3);
    return !!m && l.includes(' ' + m + ' ');
  }

  /**
   * Prélèvements qui regroupent plusieurs factures du même fournisseur (Free : 3 lignes par compte,
   * HelloDoc…) : la somme de 2 à 4 factures non rattachées tombe sur le montant prélevé.
   * docs : [{ id, fac }] ; renvoie [{ op, ids }].
   */
  /** Lignes de chaque compte multilignes, d'après les récapitulatifs : { '0782414682': '14065325', … }. */
  function comptesLignes(docs) {
    const out = {};
    docs.forEach(d => { const f = d.fac; if (f && f.recap && f.compte) (f.lignes || []).forEach(l => { out[l] = f.compte; }); });
    return out;
  }

  /** Factures dont le numéro figure dans un récapitulatif déjà rattaché : elles vont au même prélèvement. */
  function couvertes(rattaches, libres) {
    const out = [];
    const pris = new Set();
    rattaches.filter(x => x.d.fac && x.d.fac.recap && x.d.text).forEach(x => {
      const t = ' ' + x.d.text.replace(/[^0-9]+/g, ' ') + ' ';
      libres.forEach(d => {
        const n = d.fac && d.fac.numero && d.fac.numero.replace(/\D/g, '');
        if (!pris.has(d.id) && n && n.length >= 8 && t.includes(' ' + n + ' ')) { pris.add(d.id); out.push({ op: x.op, id: d.id }); }
      });
    });
    return out;
  }

  /**
   * Compte multilignes connu (« FM-14065325 » dans le libellé) mais une facture de ligne manque :
   * on rattache celles qui sont là et on dit combien il manque. Renvoie [{ op, ids, manque, lignes }].
   */
  function groupesPartiels(ops, docs, comptes) {
    const jour = s => Date.parse(s) / 864e5;
    const pris = new Set(), out = [];
    ops.filter(o => o.amount < 0 && !(o.docs && o.docs.length)).sort((a, b) => a.date < b.date ? -1 : 1).forEach(o => {
      const cpt = ((o.label || '').match(/FM-(\d{6,})/) || [])[1];
      if (!cpt) return;
      const lignes = Object.keys(comptes).filter(l => comptes[l] === cpt);
      if (lignes.length < 2) return;
      const ids = [], manquantes = [];
      let somme = 0;
      lignes.forEach(l => {
        const c = docs.filter(d => !pris.has(d.id) && d.fac && !d.fac.recap && d.fac.ligne === l && d.fac.amount > 0 && d.fac.date && !estFactureLigneFree(d))
          .map(d => ({ d, e: jour(o.date) - jour(d.fac.date) })).filter(x => x.e >= 0 && x.e <= 40).sort((a, b) => a.e - b.e)[0];
        if (c) { ids.push(c.d.id); somme += c.d.fac.amount; } else manquantes.push(l);
      });
      const manque = Math.round((Math.abs(o.amount) - somme) * 100) / 100;
      if (ids.length && manquantes.length && manque > 0.05) { ids.forEach(i => pris.add(i)); out.push({ op: o, ids, manque, lignes: manquantes }); }
    });
    return out;
  }

  // ------------------------------------------------------------------ Free Mobile : 3 factures par prélèvement
  /** Lignes Free Mobile prélevées ensemble (indiqué par l'utilisateur) : chaque prélèvement = ces 3 factures. */
  const GROUPES_FREE = [];   // (lignes Free Mobile prélevées ensemble : propre à la Selarl)
  const COMPTES_FREE = [];   // compte principal (« FM-… » dans le libellé du prélèvement)
  const estFactureLigneFree = d => d.fac && d.fac.vendor === 'Free Mobile' && !d.fac.recap && d.fac.ligne;
  /**
   * Groupe (compte) de chaque ligne Free Mobile : le trio connu forme un groupe, les autres lignes l'autre compte.
   * Le numéro de compte vient des récapitulatifs quand ils sont importés. Renvoie { ligne: cléDuGroupe }.
   */
  function groupesFree(docs, comptesRecap) {
    comptesRecap = comptesRecap || comptesLignes(docs);
    const out = {};
    const lignes = new Set(docs.filter(estFactureLigneFree).map(d => d.fac.ligne));
    Object.keys(comptesRecap).forEach(l => lignes.add(l));
    GROUPES_FREE.forEach((g, i) => {
      const cpt = g.map(l => comptesRecap[l]).find(Boolean) || COMPTES_FREE[i] || 'G' + (i + 1);
      g.filter(l => lignes.has(l)).forEach(l => { out[l] = cpt; });
    });
    lignes.forEach(l => { if (!out[l]) out[l] = comptesRecap[l] || 'AUTRE'; });
    return out;
  }
  const estPrelevementFree = o => o.amount < 0 && libelleDe(o, 'Free Mobile');
  /**
   * Prélèvements Free Mobile mal rapprochés : ils doivent contenir une facture par ligne d'un même compte
   * (3 factures), dont la somme fait le montant prélevé. Renvoie les opérations à défaire.
   */
  function freeMalRapproches(ops, docsParId, groupes) {
    return ops.filter(o => estPrelevementFree(o) && (o.docs || []).some(id => docsParId[id] && estFactureLigneFree(docsParId[id]))).filter(o => {
      const f = o.docs.map(id => docsParId[id]).filter(d => d && estFactureLigneFree(d));
      const g = new Set(f.map(d => groupes[d.fac.ligne]));
      if (g.size !== 1) return true;                                           // factures de deux comptes
      if (new Set(f.map(d => d.fac.ligne)).size !== f.length) return true;     // deux factures de la même ligne
      const somme = f.reduce((s, d) => s + d.fac.amount, 0);
      if (Math.abs(somme - Math.abs(o.amount)) < 0.05) return f.length < 2;     // une facture de ligne seule : jamais
      return !(o.manque > 0) || Math.abs(somme + o.manque - Math.abs(o.amount)) > 0.05;   // groupe partiel déclaré
    });
  }
  /** Document Free (facture de ligne, récapitulatif, facture mal lue de Free Mobile). */
  const estDocFree = d => !!(d && d.fac && (/^Free/.test(d.fac.vendor || '') || d.fac.recap && /FREE/.test(sansAccents(d.text || '').toUpperCase())
    || /MOBILE\.FREE\.FR|FREE MOBILE/.test(sansAccents(d.text || '').toUpperCase())));
  /** Récapitulatif multilignes Free (à ne pas garder : seules les factures de chaque ligne comptent). */
  function estRecapFree(d) {
    // seulement le récapitulatif multilignes reconnu à la lecture (en-tête « RÉCAPITULATIF MULTILIGNES » + identifiant) :
    // une facture de ligne cite aussi d'autres numéros (détail des appels), elle ne doit jamais être prise pour un récapitulatif
    return !!(d && d.fac && d.fac.recap && !d.fac.ligne && (/^Free/.test(d.fac.vendor || '') || /FREE/.test(sansAccents(d.text || '').toUpperCase())));
  }
  /**
   * Un prélèvement Free Mobile ne garde que ses factures de ligne (une par ligne d'un même compte, somme = montant) :
   * 3 justificatifs. Tout autre document Free en trop (4e facture, autre mois, autre compte, récapitulatif, doublon)
   * est retiré, et si les factures ne vont pas ensemble, elles sont toutes retirées pour être rapprochées de nouveau.
   * Renvoie [{ op, retires: [ids], garde: [ids] }].
   */
  function nettoyerFree(ops, docsParId, groupes) {
    const out = [];
    ops.filter(o => estPrelevementFree(o) && (o.docs || []).length).forEach(o => {
      const free = o.docs.filter(id => estDocFree(docsParId[id]));
      if (!free.length) return;
      const lignesF = free.filter(id => { const d = docsParId[id]; return d.fac.vendor === 'Free Mobile' && !d.fac.recap && d.fac.amount > 0; });
      const cible = Math.abs(o.amount);
      let garde = null;
      // meilleur sous-ensemble : un même compte, une facture par ligne, somme = montant prélevé
      const essai = (i, choix, somme) => {
        if (garde) return;
        if (choix.length >= 2 && Math.abs(somme - cible) < 0.05) { garde = choix.slice(); return; }
        for (let k = i; k < lignesF.length; k++) {
          const d = docsParId[lignesF[k]];
          if (d.fac.ligne && choix.some(id => docsParId[id].fac.ligne === d.fac.ligne)) continue;
          if (d.fac.ligne && choix.some(id => docsParId[id].fac.ligne && groupes[docsParId[id].fac.ligne] !== groupes[d.fac.ligne])) continue;
          if (somme + d.fac.amount > cible + 0.05) continue;
          choix.push(lignesF[k]); essai(k + 1, choix, somme + d.fac.amount); choix.pop();
        }
      };
      essai(0, [], 0);
      if (!garde && o.manque > 0) {   // groupe partiel déclaré (une facture de ligne manque)
        const g = new Set(lignesF.map(id => groupes[docsParId[id].fac.ligne]));
        const somme = lignesF.reduce((s, id) => s + docsParId[id].fac.amount, 0);
        if (g.size === 1 && new Set(lignesF.map(id => docsParId[id].fac.ligne)).size === lignesF.length && Math.abs(somme + o.manque - cible) < 0.05) garde = lignesF;
      }
      garde = garde || [];
      const retires = free.filter(id => !garde.includes(id));
      if (retires.length) out.push({ op: o, retires, garde });
    });
    return out;
  }

  /**
   * Rattache à chaque prélèvement Free Mobile les factures d'un même compte (une par ligne) émises dans les 40 jours
   * avant, dont la somme fait le montant. Sinon, si un seul compte a des factures qui ne suffisent pas, groupe partiel.
   * docs : factures libres. Renvoie [{ op, ids, manque?, lignes? }].
   */
  function rapprocherFree(ops, docs, groupes) {
    const jour = s => Date.parse(s) / 864e5;
    const libres = docs.filter(d => estFactureLigneFree(d) && d.fac.amount > 0 && d.fac.date);
    const parGroupe = {};
    Object.keys(groupes).forEach(l => { (parGroupe[groupes[l]] = parGroupe[groupes[l]] || []).push(l); });
    const pris = new Set(), out = [];
    ops.filter(o => estPrelevementFree(o) && !(o.docs && o.docs.length)).sort((a, b) => a.date < b.date ? -1 : 1).forEach(o => {
      const cible = Math.abs(o.amount), jo = jour(o.date);
      const cpt = ((o.label || '').match(/FM-?\s?(\d{6,})/) || [])[1];
      const essais = [];
      Object.entries(parGroupe).forEach(([g, lignes]) => {
        if (cpt && !/^(G\d+|AUTRE)$/.test(g) && g !== cpt) return;         // compte prélevé connu : pas l'autre
        if (cpt && /^(G\d+|AUTRE)$/.test(g) && Object.values(groupes).includes(cpt)) return;
        const choix = [], manquantes = [];
        lignes.forEach(l => {
          const c = libres.filter(d => !pris.has(d.id) && d.fac.ligne === l).map(d => ({ d, e: jo - jour(d.fac.date) }))
            .filter(x => x.e >= 0 && x.e <= 40).sort((a, b) => a.e - b.e)[0];
          if (c) choix.push(c); else manquantes.push(l);
        });
        if (!choix.length) return;
        // ligne qui n'existait pas à cette date (aucune facture à ± 70 jours) : pas « manquante »
        manquantes.splice(0, manquantes.length, ...manquantes.filter(l => libres.concat(docs).some(d => d.fac && d.fac.ligne === l && Math.abs(jo - jour(d.fac.date || '1970-01-01')) <= 70)));
        const somme = choix.reduce((s, x) => s + x.d.fac.amount, 0);
        essais.push({ g, choix, manquantes, somme, ec: choix.reduce((s, x) => s + Math.abs(x.e), 0) });
      });
      const exact = essais.filter(x => x.choix.length >= 2 && Math.abs(x.somme - cible) < 0.05).sort((a, b) => a.ec - b.ec)[0];
      if (exact) { exact.choix.forEach(x => pris.add(x.d.id)); out.push({ op: o, ids: exact.choix.map(x => x.d.id) }); return; }
      // factures dont le numéro de ligne n'a pas été lu : 3 factures Free Mobile (sinon 2 ou 4) dont la somme fait le montant
      const cand = docs.filter(d => d.fac && d.fac.vendor === 'Free Mobile' && !d.fac.recap && d.fac.amount > 0 && d.fac.date && !pris.has(d.id))
        .map(d => ({ d, e: jo - jour(d.fac.date) })).filter(x => x.e >= 0 && x.e <= 40).sort((a, b) => a.e - b.e).slice(0, 14);
      if (cand.some(x => !x.d.fac.ligne)) {
        let best = null;
        const essai = (i, choix, somme) => {
          if (choix.length >= 2 && Math.abs(somme - cible) < 0.05) {
            const ec = choix.reduce((t, x) => t + x.e, 0), rang = Math.abs(choix.length - 3);
            if (!best || rang < best.rang || rang === best.rang && ec < best.ec) best = { choix: choix.slice(), ec, rang };
          }
          if (choix.length === 4) return;
          for (let k = i; k < cand.length; k++) {
            const x = cand[k];
            if (somme + x.d.fac.amount > cible + 0.05) continue;
            if (x.d.fac.ligne && choix.some(y => y.d.fac.ligne === x.d.fac.ligne || y.d.fac.ligne && groupes[y.d.fac.ligne] !== groupes[x.d.fac.ligne])) continue;
            choix.push(x); essai(k + 1, choix, somme + x.d.fac.amount); choix.pop();
          }
        };
        essai(0, [], 0);
        if (best) { best.choix.forEach(x => pris.add(x.d.id)); out.push({ op: o, ids: best.choix.map(x => x.d.id) }); return; }
      }
      const partiels = essais.filter(x => x.manquantes.length && x.somme < cible - 0.05 && x.choix.length >= 2);
      if (partiels.length === 1) {
        const x = partiels[0];
        x.choix.forEach(y => pris.add(y.d.id));
        out.push({ op: o, ids: x.choix.map(y => y.d.id), manque: Math.round((cible - x.somme) * 100) / 100, lignes: x.manquantes });
      }
    });
    return out;
  }

  function correspondancesGroupe(ops, docs, comptes) {
    comptes = comptes || comptesLignes(docs);
    const libres = docs.filter(d => d.fac && d.fac.amount > 0 && d.fac.date && d.fac.vendor && !d.fac.recap && !estDocFree(d));
    const pris = new Set(), out = [];
    const jour = s => Date.parse(s) / 864e5;
    ops.filter(o => o.amount < 0 && !(o.docs && o.docs.length)).sort((a, b) => a.date < b.date ? -1 : 1).forEach(o => {
      const cible = Math.abs(o.amount), jo = jour(o.date);
      const parVendeur = {};
      const cpt = ((o.label || '').match(/FM-(\d{6,})/) || [])[1];
      libres.forEach(d => {
        if (pris.has(d.id) || !libelleDe(o, d.fac.vendor)) return;
        // ligne d'un autre compte multilignes que celui prélevé
        if (cpt && d.fac.ligne && comptes[d.fac.ligne] && comptes[d.fac.ligne] !== cpt) return;
        const e = jo - jour(d.fac.date);
        if (e < 0 || e > 40 || d.fac.amount > cible + 0.05) return;   // un regroupement ne prend que des factures émises avant le prélèvement
        (parVendeur[d.fac.vendor] = parVendeur[d.fac.vendor] || []).push({ d, e });
      });
      let meilleur = null;
      Object.values(parVendeur).forEach(c => {
        c = c.sort((a, b) => a.e - b.e).slice(0, 14);
        const essai = (debut, choix, somme) => {
          if (choix.length >= 2 && Math.abs(somme - cible) < 0.05) {
            const ec = choix.reduce((s, x) => s + (x.e >= 0 ? x.e : 100 - x.e), 0);   // une facture datée après le prélèvement est peu probable
            if (!meilleur || choix.length < meilleur.choix.length || choix.length === meilleur.choix.length && ec < meilleur.ec) meilleur = { choix: choix.slice(), ec };
          }
          if (choix.length === 4) return;
          for (let i = debut; i < c.length; i++) {
            if (somme + c[i].d.fac.amount > cible + 0.05) continue;
            if (c[i].d.fac.ligne && choix.some(x => x.d.fac.ligne === c[i].d.fac.ligne)) continue;   // une facture par ligne et par mois
            choix.push(c[i]); essai(i + 1, choix, somme + c[i].d.fac.amount); choix.pop();
          }
        };
        essai(0, [], 0);
      });
      if (meilleur) {
        meilleur.choix.forEach(x => pris.add(x.d.id));
        out.push({ op: o, ids: meilleur.choix.map(x => x.d.id) });
      }
    });
    return out;
  }

  /**
   * Une facture = un prélèvement, en une seule passe sur toutes les factures : le numéro de facture
   * repris dans le libellé l'emporte, sinon le même montant avec le prélèvement le plus proche APRÈS
   * la facture. Évite de bloquer quand le même montant revient tous les mois (HelloDoc 330 €).
   * docs : [{ id, fac }] ; renvoie [{ op, id }].
   */
  /** Factures importées deux fois (même fournisseur, même numéro) : { idDuDoublon: idGardé }. On garde celle déjà rattachée. */
  function doublons(docs, estRattache) {
    const vus = {}, out = {};
    docs.filter(d => d.fac && d.fac.numero).slice().sort((a, b) => (estRattache(b) ? 1 : 0) - (estRattache(a) ? 1 : 0)).forEach(d => {
      const k = (d.fac.vendor || '') + '|' + d.fac.numero;
      if (vus[k]) out[d.id] = vus[k]; else vus[k] = d.id;
    });
    return out;
  }

  function affecter(ops, docs) {
    const jour = s => Date.parse(s) / 864e5;
    const net = s => ' ' + sansAccents(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ') + ' ';
    const libres = ops.filter(o => o.amount < 0 && !(o.docs && o.docs.length)).map(o => ({ o, l: net(o.label), j: jour(o.date) }));
    const paires = [];
    docs.filter(d => d.fac && d.fac.amount > 0).forEach(d => {
      const docFree = estDocFree(d);   // les prélèvements Free Mobile sont rapprochés à part (3 factures de ligne)
      const num = d.fac.numero && d.fac.numero.replace(/[^A-Z0-9]/g, '');
      const jd = d.fac.date ? jour(d.fac.date) : null;
      libres.forEach(x => {
        if (docFree && estPrelevementFree(x.o)) return;
        const memeMontant = Math.abs(Math.abs(x.o.amount) - d.fac.amount) < 0.015;
        const parNumero = num && num.length >= 6 && x.l.includes(' ' + num + ' ');
        if (parNumero && Math.abs(Math.abs(x.o.amount) - d.fac.amount) < Math.max(1, d.fac.amount * 0.02)) { paires.push({ x, d, s: -1000 }); return; }
        if (!memeMontant) return;
        const g = jd == null ? 0 : x.j - jd;
        if (g < -5 || g > 45) return;
        paires.push({ x, d, s: g >= 0 ? g : 50 - g });
      });
    });
    paires.sort((a, b) => a.s - b.s);
    const opPris = new Set(), docPris = new Set(), out = [];
    paires.forEach(p => {
      if (opPris.has(p.x.o) || docPris.has(p.d.id)) return;
      opPris.add(p.x.o); docPris.add(p.d.id);
      out.push({ op: p.x.o, id: p.d.id });
    });
    return out;
  }

  // ------------------------------------------------------------------ exercices et totaux
  /** Exercice qui contient la date. debut = mois de début (1 = janvier). Renvoie l'année de clôture. */
  function exerciceDe(d, debut) {
    const a = +d.slice(0, 4), m = +d.slice(5, 7);
    if (debut === 1) return a;
    return m >= debut ? a + 1 : a;
  }
  function bornes(annee, debut) {
    if (debut === 1) return [annee + '-01-01', annee + '-12-31'];
    const fin = new Date(Date.UTC(annee, debut - 1, 0));
    return [(annee - 1) + '-' + pad(debut) + '-01', fin.toISOString().slice(0, 10)];
  }

  function typeOp(o) {
    if (o.cat === 'virement') return 'neutre';   // virement entre comptes : ni dépense ni recette
    return o.amount > 0 ? 'rec' : 'dep';
  }

  function totaux(ops) {
    let rec = 0, dep = 0;
    const parCat = {}, parMois = {};
    ops.forEach(o => {
      const t = typeOp(o);
      if (t === 'neutre') return;
      // Une dépense remboursée (montant positif dans une catégorie de dépense) diminue la dépense
      if (t === 'rec') rec += o.amount; else dep += -o.amount;
      parCat[o.cat] = (parCat[o.cat] || 0) + Math.abs(o.amount) * (t === 'rec' ? Math.sign(o.amount) : -Math.sign(o.amount));
      const m = o.date.slice(0, 7);
      parMois[m] = parMois[m] || { rec: 0, dep: 0 };
      if (t === 'rec') parMois[m].rec += o.amount; else parMois[m].dep += -o.amount;
    });
    return { rec: r2(rec), dep: r2(dep), resultat: r2(rec - dep), parCat, parMois };
  }

  function r2(v) { return Math.round(v * 100) / 100; }

  // Dépenses qui n'ont pas besoin d'une facture (avis d'organismes, banque, salaires, virements)
  const SANS_PIECE_OK = ['taxes', 'banque', 'is', 'dividendes', 'emprunt', 'virement', 'redev_rm'];

  // ------------------------------------------------------------------ pistes d'économies
  function mediane(a) { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; }

  /**
   * ops : toutes les opérations ; debut / fin : période étudiée (AAAA-MM-JJ).
   * Renvoie abonnements, hausses de prix, doublons possibles, postes en hausse, dépenses sans justificatif.
   */
  function analyser(ops, debut, fin) {
    const dep = ops.filter(o => o.amount < 0 && typeOp(o) === 'dep');
    const periode = dep.filter(o => o.date >= debut && o.date <= fin);

    // 1. Dépenses qui reviennent chaque mois (abonnements, prélèvements)
    const groupes = {};
    // (rémunération, cotisations, salaires, loyer, impôts, emprunts : réguliers mais pas des abonnements à revoir)
    const horsAbos = ['redev_cmep', 'redev_rm', 'loyer', 'taxes', 'emprunt', 'is', 'dividendes', 'virement'];
    dep.filter(o => !horsAbos.includes(o.cat)).forEach(o => { const k = cle(o.label) || o.label; (groupes[k] = groupes[k] || []).push(o); });
    const abonnements = [], hausses = [];
    const unAn = new Date(Date.parse(fin) - 365 * 864e5).toISOString().slice(0, 10);
    Object.entries(groupes).forEach(([k, liste]) => {
      liste.sort((a, b) => a.date < b.date ? -1 : 1);
      const mois = new Set(liste.map(o => o.date.slice(0, 7)));
      if (mois.size < 3) return;
      const montants = liste.map(o => -o.amount);
      const med = mediane(montants);
      const ecarts = montants.map(v => Math.abs(v - med) / Math.max(med, 1));
      const stable = mediane(ecarts) < 0.25;
      if (!stable) return;
      const surAn = liste.filter(o => o.date > unAn && o.date <= fin).reduce((s, o) => s - o.amount, 0);
      const dernier = liste[liste.length - 1];
      if (dernier.date < new Date(Date.parse(fin) - 75 * 864e5).toISOString().slice(0, 10)) return; // arrêté
      abonnements.push({ cle: k, label: dernier.label, cat: dernier.cat, mensuel: r2(med), annuel: r2(surAn), nb: liste.length });
      // 2. Hausse de prix : le dernier prélèvement dépasse nettement les précédents
      const avant = montants.slice(0, -1);
      const ref = mediane(avant.slice(-6));
      const der = -dernier.amount;
      if (avant.length >= 2 && der > ref * 1.05 && der - ref >= 1) {
        hausses.push({ label: dernier.label, avant: r2(ref), maintenant: r2(der), pct: Math.round((der / ref - 1) * 100), annuel: r2((der - ref) * 12) });
      }
    });
    abonnements.sort((a, b) => b.annuel - a.annuel);

    // 3. Doublons possibles : même montant, même libellé, à moins de 3 jours d'écart
    const doublons = [];
    const tri = [...periode].sort((a, b) => a.date < b.date ? -1 : 1);
    for (let i = 0; i < tri.length; i++) {
      for (let j = i + 1; j < tri.length; j++) {
        const a = tri[i], b = tri[j];
        if ((Date.parse(b.date) - Date.parse(a.date)) / 864e5 > 3) break;
        if (a.amount === b.amount && cle(a.label) === cle(b.label) && !a.okDoublon && !b.okDoublon) doublons.push([a, b]);
      }
    }

    // 4. Postes en hausse par rapport à la même période un an plus tôt
    const decale = d => (+d.slice(0, 4) - 1) + d.slice(4);
    const d1 = decale(debut), f1 = decale(fin);
    const somme = (liste) => { const s = {}; liste.forEach(o => { s[o.cat] = (s[o.cat] || 0) - o.amount; }); return s; };
    const maintenant = somme(periode);
    const avantAn = somme(dep.filter(o => o.date >= d1 && o.date <= f1));
    const postes = Object.keys(maintenant).filter(c => avantAn[c] > 50 && maintenant[c] > avantAn[c] * 1.2 && maintenant[c] - avantAn[c] > 200)
      .map(c => ({ cat: c, avant: r2(avantAn[c]), maintenant: r2(maintenant[c]), pct: Math.round((maintenant[c] / avantAn[c] - 1) * 100) }))
      .sort((a, b) => (b.maintenant - b.avant) - (a.maintenant - a.avant));

    // 5. Dépenses sans justificatif (hors prélèvements d'organismes, qui ont leurs propres avis)
    const sansPiece = periode.filter(o => !(o.docs && o.docs.length) && !SANS_PIECE_OK.includes(o.cat))
      .sort((a, b) => a.amount - b.amount);
    const montantSansPiece = r2(sansPiece.reduce((s, o) => s - o.amount, 0));

    // 6. Frais bancaires de la période
    const frais = r2(periode.filter(o => o.cat === 'banque').reduce((s, o) => s - o.amount, 0));
    const aClasser = 0;

    return { abonnements, hausses, doublons, postes, sansPiece, montantSansPiece, frais, aClasser };
  }

  // ------------------------------------------------------------------ fiscalité (SELARL à l'IS, gérant majoritaire)
  const PARAMS_DEFAUT = {
    tauxReduit: true,      // 15 % jusqu'à 42 500 € (PME éligible)
    seuilReduit: 42500,
    tauxNormal: 25,
    tauxReduitVal: 15,
    pfu: 31.4,             // flat tax 2026 : 12,8 % d'impôt + 18,6 % de prélèvements sociaux
    pfuIR: 12.8,
    tns: 45,               // cotisations sociales du gérant, en % de sa rémunération nette (ordre de grandeur)
    tmi: 30,               // tranche marginale d'impôt sur le revenu du foyer
    capital: 0, primes: 0, cca: 0,
    associes: 2,           // nombre d'associés gérants (rémunérés à parts égales)
    parts: 0,              // part du capital de l'associé (0 = parts égales)
    distribue: 100,        // part du bénéfice après impôt versée en dividendes
  };

  function impotSocietes(benef, p) {
    if (benef <= 0) return 0;
    if (!p.tauxReduit) return benef * p.tauxNormal / 100;
    const a = Math.min(benef, p.seuilReduit);
    return a * p.tauxReduitVal / 100 + Math.max(0, benef - p.seuilReduit) * p.tauxNormal / 100;
  }

  /** Un scénario : rémunération nette R du gérant. P = résultat avant rémunération du gérant et ses cotisations. */
  /**
   * Un scénario : chaque associé gérant reçoit la même rémunération nette R.
   * P = résultat de la société avant les rémunérations des gérants et leurs cotisations.
   * Les montants « pour vous » concernent un associé (parts = sa part du capital).
   */
  function scenario(P, R, p) {
    const n = Math.max(1, Math.round(p.associes || 1));
    const part = (p.parts > 0 ? p.parts : 100 / n) / 100;
    const t = p.tns / 100;
    const cot = R * t;
    const benef = P - n * (R + cot);
    const is = impotSocietes(benef, p);
    const apresIS = Math.max(0, benef - is);
    const distribue = apresIS * p.distribue / 100;
    const divGerant = distribue * part;
    // seuil des 10 % : sa part du capital et des primes + son propre compte courant
    const seuil = 0.10 * ((p.capital + p.primes) * part + p.cca);
    const divBas = Math.min(divGerant, seuil), divHaut = divGerant - divBas;
    const impDivBas = divBas * p.pfu / 100;
    // Au-delà des 10 % : cotisations sociales d'indépendant (au lieu des prélèvements sociaux) + 12,8 % d'impôt
    const cotDivHaut = divHaut * t / (1 + t);
    const irDivHaut = divHaut * p.pfuIR / 100;
    const irR = R * 0.9 * p.tmi / 100;   // abattement de 10 % pour frais
    const net = R - irR + divGerant - impDivBas - cotDivHaut - irDivHaut;
    return {
      R: r2(R), cot: r2(cot), benef: r2(benef), is: r2(is), divGerant: r2(divGerant), seuil: r2(seuil), associes: n,
      divBas: r2(divBas), divHaut: r2(divHaut), impDiv: r2(impDivBas + cotDivHaut + irDivHaut), irR: r2(irR),
      net: r2(net), garde: r2(apresIS - distribue),
    };
  }

  function simuler(P, pIn, Ractuel) {
    const p = Object.assign({}, PARAMS_DEFAUT, pIn || {});
    if (!(P > 0)) return null;
    const n = Math.max(1, Math.round(p.associes || 1));
    const t = p.tns / 100;
    const Rmax = P / n / (1 + t);
    let meilleur = null;
    const courbe = [];
    for (let i = 0; i <= 200; i++) {
      const s = scenario(P, Rmax * i / 200, p);
      courbe.push(s);
      if (!meilleur || s.net > meilleur.net + 0.5) meilleur = s;
    }
    const toutDividendes = scenario(P, 0, p), toutRemuneration = scenario(P, Rmax, p);
    // arrondi à 500 € près pour une rémunération « lisible », sans jamais faire moins bien que les extrêmes
    const arrondi = scenario(P, Math.min(Rmax, Math.round(meilleur.R / 500) * 500), p);
    if (arrondi.net >= meilleur.net - 50 && arrondi.net >= Math.max(toutDividendes.net, toutRemuneration.net)) meilleur = arrondi;
    return {
      P: r2(P), params: p,
      toutDividendes, toutRemuneration,
      actuel: Ractuel > 0 ? scenario(P, Math.min(Ractuel, Rmax), p) : null,
      meilleur, courbe,
    };
  }

  // ------------------------------------------------------------------ export pour l'expert-comptable
  function euros(v) { return (Math.round(v * 100) / 100).toFixed(2).replace('.', ','); }

  function nomFichierDoc(o, doc, n) {
    const ext = (doc.file.split('.').pop() || 'jpg').toLowerCase();
    const lib = sansAccents(o.label).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);
    return o.date + '_' + lib + '_' + euros(Math.abs(o.amount)) + (n ? '_' + (n + 1) : '') + '.' + ext;
  }

  function csvComptable(ops, docsParId) {
    const ech = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const lignes = [['Date', 'Libellé', 'Catégorie', 'Nature', 'Montant (€)', 'Justificatif(s)', 'Note'].map(ech).join(';')];
    const fichiers = [], dejaExporte = {};
    ops.slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(o => {
      const noms = [];
      (o.docs || []).forEach((id, n) => {
        const d = docsParId[id];
        if (!d) return;
        // un contrat justifie souvent plusieurs prélèvements : un seul exemplaire dans le ZIP
        if (dejaExporte[id]) { noms.push(dejaExporte[id]); return; }
        const nom = nomFichierDoc(o, d, n);
        dejaExporte[id] = nom;
        noms.push(nom);
        fichiers.push({ file: d.file, name: nom });
      });
      const t = typeOp(o);
      const nature = o.cat === 'selarl_reint' ? 'Dépense à refacturer à la Selarl Groupe CMEP (non déductible)' : o.cat === 'perso_dep' ? 'Dépense personnelle (non déductible)' : t === 'rec' ? 'Recette' : t === 'dep' ? 'Dépense' : 'Virement entre comptes';
      const dt = o.date.split('-').reverse().join('/');
      lignes.push([dt, o.nom && o.nom !== o.label ? o.nom + ' – ' + o.label : o.label, (CAT[o.cat] || CAT.aclasser).label, nature, euros(o.amount), noms.join(', '), o.note || ''].map(ech).join(';'));
    });
    return { csv: lignes.join('\r\n'), fichiers };
  }

  /** Catégorie de dépense d'après le texte d'un contrat d'assurance (null si on ne sait pas). */
  function categorieContrat(texte) {
    // le titre vient en premier : un contrat PE cite souvent la MRP plus bas (et inversement),
    // donc on garde le mot-clé qui apparaît le plus tôt
    const m = mots(texte || '');
    const CLES = [
      ['loa', ['CREDIT BAIL', 'CREDIT-BAIL', 'LOCATION AVEC OPTION D ACHAT', 'LOCATION FINANCIERE', 'LOA', 'LEASING']],
      ['maintenance', ['CONTRAT DE MAINTENANCE', 'MAINTENANCE']],
      ['loyer', ['BAIL PROFESSIONNEL', 'BAIL COMMERCIAL', 'CONTRAT DE LOCATION', 'LOYER']],
      ['secretariat', ['SECRETARIAT']],
      ['mrp', ['MULTIRISQUE PROFESSIONNELLE', 'MULTIRISQUES PROFESSIONNELLE', 'MRP']],
      ['rcp', ['RESPONSABILITE CIVILE PROFESSIONNELLE', 'RESPONSABILITE CIVILE', 'RCP']],
    ];
    let best = null, pos = Infinity;
    CLES.forEach(([cat, l]) => l.forEach(s => { const i = m.indexOf(' ' + s + ' '); if (i >= 0 && i < pos) { pos = i; best = cat; } }));
    return best;
  }

  /** Une opération fait-elle partie de la dépense liée à un contrat (« CLE » ou « CLE|123.45 ») ? */
  function lieeAuContrat(o, lien) {
    if (!lien || !(o.amount < 0)) return false;
    const [k, mt] = String(lien).split('|');
    if (cle(o.label) !== k) return false;
    return mt == null || Math.abs(Math.abs(o.amount) - (+mt)) < 0.005;
  }

  // ------------------------------------------------------------------ comptes annuels de l'expert-comptable
  /** Lignes du compte de résultat qu'on reprend, dans l'ordre où on les cherche. */
  const POSTES_COMPTES = [
    ['ca', /^(MONTANT NET DU )?CHIFFRE D AFFAIRES( NET)?\b/],
    ['produitsExpl', /^(TOTAL DES )?PRODUITS D EXPLOITATION\b/],
    ['achats', /^ACHATS DE MATIERES PREMIERES/],
    ['externes', /^AUTRES ACHATS ET CHARGES EXTERNES/],
    ['taxes', /^IMPOTS TAXES ET VERSEMENTS/],
    ['salaires', /^SALAIRES\b/],
    ['sociales', /^(CHARGES|COTISATIONS) SOCIALES\b/],
    ['amort', /^(DOTATIONS AUX )?AMORTISSEMENTS SUR IMMOBILISATIONS/],
    ['chargesExpl', /^(TOTAL DES )?CHARGES D EXPLOITATION\b/],
    ['resExpl', /^RESULTAT D EXPLOITATION\b/],
    ['interets', /^INTERETS ET CHARGES/],
    ['resExcep', /^RESULTAT EXCEPTIONNEL\b/],
    ['is', /^IMPOTS SUR LES BENEFICES\b/],
    ['produits', /^TOTAL DES PRODUITS\b(?! D EXPLOITATION| FINANCIERS| EXCEPTIONNELS)/],
    ['charges', /^TOTAL DES CHARGES\b(?! D EXPLOITATION| FINANCIERES| EXCEPTIONNELLES)/],
    ['resultat', /^BENEFICE OU PERTE\b/],
  ];

  /**
   * Compte de résultat d'une plaquette de comptes annuels, à partir des mots et de leur position
   * (les montants « 197 370 » sont coupés en deux mots ; seule la position sépare les colonnes N et N-1).
   * Renvoie { fin, debut, n: {ca, …}, n1: {…} } ou null.
   */
  function lireComptesAnnuels(mots) {
    if (!mots || !mots.length) return null;
    // liasse fiscale (formulaires 2065, 2050…, 2033…) : cases numérotées, on ne la lit pas comme une plaquette
    if (mots.some(m => /^N°\s?20(3[3-9]|5\d|6[5-9])\b/.test(m.t))) return null;
    // lignes : même page, même hauteur
    const tri = mots.slice().sort((a, b) => a.p - b.p || a.y - b.y || a.x - b.x);
    const lignes = [];
    tri.forEach(m => {
      const l = lignes[lignes.length - 1];
      if (l && l.p === m.p && Math.abs(l.y - m.y) <= 2.5) l.m.push(m); else lignes.push({ p: m.p, y: m.y, m: [m] });
    });
    let fin = null, debut = null, debutN1 = null, colN = null, colN1 = null;
    const res = { n: {}, n1: {} };
    for (const l of lignes) {
      l.m.sort((a, b) => a.x - b.x);
      const txt = l.m.map(m => m.t).join(' ');
      if (!fin) {
        const d = txt.match(/(?:Du|du)\s+(\d{2}\/\d{2}\/\d{4})\s+au\s+(\d{2}\/\d{2}\/\d{4})/);
        if (d) { debut = date(d[1]); fin = date(d[2]); }
      }
      // en-tête des deux colonnes « Du 01/01/2023   Du 01/03/2022 » : début de l'exercice N-1 (premier exercice plus court)
      if (!debutN1) {
        const ds = [...txt.matchAll(/Du\s+(\d{2}\/\d{2}\/\d{4})/g)].map(m => date(m[1])).filter(Boolean);
        if (ds.length >= 2 && debut) debutN1 = ds.find(x => x < debut) || null;
      }
      // montants : chiffres collés par petits écarts (« 197 370 »), un « - » devant pour les pertes
      const nombres = [];
      let cur = null;
      l.m.forEach(m => {
        const t = m.t.replace(/ /g, '');
        const groupe = /^-?\d{1,3}$/.test(t) || cur && /^\d{3}$/.test(t);
        if (groupe && cur && /^\d{3}$/.test(t) && m.x - cur.x2 < 6) { cur.v = cur.v * 1000 + (cur.neg ? -1 : 1) * 0 + +t * (cur.neg ? -1 : 1); cur.s += t; cur.x2 = m.x2; return; }
        if (/^-?\d{1,3}$/.test(t)) { cur = { v: +t, neg: t[0] === '-', s: t, x: m.x, x2: m.x2 }; nombres.push(cur); return; }
        cur = null;
      });
      nombres.forEach(n => { n.v = +n.s; });
      const libelle = sansAccents(l.m.filter(m => !/^[-\d]/.test(m.t)).map(m => m.t).join(' ')).toUpperCase()
        .replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim();
      // colonnes : une ligne de total avec deux montants donne la place de N et de N-1 (montants alignés à droite)
      if (!colN && nombres.length >= 2 && /CHARGES D EXPLOITATION|PRODUITS D EXPLOITATION/.test(libelle)) {
        colN = nombres[nombres.length - 2].x2; colN1 = nombres[nombres.length - 1].x2;
      }
      const poste = POSTES_COMPTES.find(([, re]) => re.test(libelle));
      if (!poste || !nombres.length) continue;
      const k = poste[0];
      const place = n => colN == null ? (n === nombres[nombres.length - 1] && nombres.length >= 2 ? 'n1' : 'n')
        : Math.abs(n.x2 - colN) <= Math.abs(n.x2 - colN1) ? 'n' : 'n1';
      // N = le montant le plus à droite de la colonne N (le CA a aussi France / Export avant le total)
      let vn = null, vn1 = null;
      nombres.forEach(n => { if (place(n) === 'n') vn = n.v; else vn1 = n.v; });
      if (vn != null && res.n[k] == null) res.n[k] = vn;
      if (vn1 != null && res.n1[k] == null) res.n1[k] = vn1;
      if (colN != null && res.n[k] == null && vn == null) res.n[k] = 0;   // poste vide en N, présent en N-1
    }
    if (!fin || res.n.ca == null) return null;
    return { fin, debut, debutN1, n: res.n, n1: res.n1 };
  }

  /**
   * Années connues d'après les comptes annuels importés : [{ annee, ca, …, source }] du plus ancien au plus récent.
   * Une année vient de préférence des comptes où elle est l'exercice N (sinon de la colonne N-1 de l'année d'après).
   */
  function historiqueComptes(liste) {
    const parAnnee = {};
    liste.filter(c => c && c.fin).forEach(c => {
      const a = +c.fin.slice(0, 4);
      parAnnee[a] = { ...(parAnnee[a] && parAnnee[a].principal ? {} : parAnnee[a]), ...c.n, annee: a, debut: c.debut, fin: c.fin, principal: true };
      if (c.n1 && Object.keys(c.n1).length && !(parAnnee[a - 1] && parAnnee[a - 1].principal)) parAnnee[a - 1] = { ...c.n1, annee: a - 1, debut: c.debutN1 || null, principal: false };
    });
    return Object.values(parAnnee).sort((x, y) => x.annee - y.annee).map(x => {
      const d = x.debut ? new Date(x.debut + 'T00:00:00Z') : null;
      x.mois = d ? (x.annee - d.getUTCFullYear()) * 12 + (12 - d.getUTCMonth()) : 12;
      return x;
    });
  }

  // ------------------------------------------------------------------ SAS : factures patients (export AMESLA)
  const COLONNES_AMESLA = {
    num: ['N°', 'NUMERO', 'N° FACTURE', 'FACTURE'],
    date: ['DATE FACTURES', 'DATE FACTURE', 'DATE'],
    nom: ['NOM PATIENT', 'NOM'],
    prenom: ['PRENOM PATIENT', 'PRENOM'],
    acte: ['ACTE', 'PRESTATION'],
    categorie: ['CATEGORIE'],
    praticien: ['PRATICIEN FACTURE', 'PRATICIEN'],
    ttc: ['MONTANT TTC', 'TTC'],
    ht: ['MONTANT HT', 'HT'],
    tva: ['TVA', 'MONTANT TVA'],
    encaisse: ['MONTANT ENCAISSE', 'ENCAISSE'],
    remise: ['REMISE TTC', 'REMISE'],
    modes: ['MODES DE PAIEMENT', 'MODE DE PAIEMENT', 'PAIEMENT'],
    du: ['MONTANT RESTANT DU', 'RESTANT DU'],
  };
  const normCol = t => sansAccents(String(t || '')).toUpperCase().replace(/\s+/g, ' ').trim();
  /** Date d'un tableau : « 13/06/2026 », « 2026-06-13 » ou numéro de jour Excel. */
  function dateTableau(v) {
    const t = String(v == null ? '' : v).trim();
    let m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
    if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
    m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[1] + '-' + m[2] + '-' + m[3];
    if (/^\d{5}(\.\d+)?$/.test(t)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 864e5); return d.toISOString().slice(0, 10); }
    return null;
  }
  /** « CB: 260.00€\nCHQ: 100,00€ » → { CB: 260, CHQ: 100 } */
  function modesPaiement(t) {
    const out = {};
    String(t || '').split(/[\n;]+/).forEach(x => {
      const m = x.match(/^\s*([A-Za-zÉé ]+?)\s*:\s*(.+)$/);
      if (!m) return;
      const v = montant(m[2]);
      if (!isNaN(v) && v) { const k = sansAccents(m[1]).toUpperCase().trim(); out[k] = r2((out[k] || 0) + v); }
    });
    return out;
  }
  /** Lignes d'un tableau (CSV séparé par ; ou ,) */
  function lignesCsv(texte) {
    const t = String(texte || '').replace(/^﻿/, '');
    const sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const rows = []; let cur = [], champ = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') q = false; else champ += c; }
      else if (c === '"') q = true;
      else if (c === sep) { cur.push(champ); champ = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; cur.push(champ); rows.push(cur); cur = []; champ = ''; }
      else champ += c;
    }
    if (champ || cur.length) { cur.push(champ); rows.push(cur); }
    return rows.filter(r => r.some(x => String(x).trim()));
  }
  /**
   * Factures patients d'après l'export « Facturations détaillées » d'AMESLA (lignes : la 1re est l'en-tête).
   * « FAnn/… » = facture annulée (gardée pour mémoire, jamais comptée). La ligne de total est ignorée.
   * Retourne { ventes: [...], colonnesManquantes: [...] }.
   */
  function lireAmesla(lignes) {
    const iEntete = lignes.findIndex(l => l.some(c => /^N°$|^NUMERO/.test(normCol(c))) && l.some(c => /MONTANT/.test(normCol(c))));
    if (iEntete < 0) return { ventes: [], colonnesManquantes: ['N°', 'Montant TTC'] };
    const ent = lignes[iEntete].map(normCol);
    const idx = {};
    Object.entries(COLONNES_AMESLA).forEach(([k, noms]) => {
      const i = ent.findIndex(c => noms.some(n => c === normCol(n)));
      idx[k] = i >= 0 ? i : ent.findIndex(c => noms.some(n => c.startsWith(normCol(n))));
    });
    const manquent = ['num', 'date', 'ht', 'praticien'].filter(k => idx[k] < 0);
    const v = (l, k) => idx[k] >= 0 ? String(l[idx[k]] == null ? '' : l[idx[k]]).trim() : '';
    const nb = (l, k) => { const x = montant(v(l, k)); return isNaN(x) ? 0 : x; };
    const ventes = [];
    lignes.slice(iEntete + 1).forEach(l => {
      const num = v(l, 'num');
      const date = dateTableau(v(l, 'date'));
      if (!num || !date) return;
      const annulee = /^FANN|^AV|AVOIR/i.test(num.replace(/\W/g, ''));
      ventes.push({
        num, date, annulee,
        patient: [v(l, 'nom'), v(l, 'prenom')].filter(Boolean).join(' '),
        acte: v(l, 'acte'), categorie: v(l, 'categorie'), praticien: v(l, 'praticien'),
        ttc: nb(l, 'ttc'), ht: nb(l, 'ht'), tva: nb(l, 'tva'), encaisse: nb(l, 'encaisse'), du: nb(l, 'du'),
        modes: modesPaiement(v(l, 'modes')),
      });
    });
    return { ventes, colonnesManquantes: manquent.map(k => COLONNES_AMESLA[k][0]) };
  }
  /** Ajoute les factures lues ; une facture déjà présente (même numéro) est mise à jour. */
  function fusionnerVentes(existantes, nouvelles) {
    const parNum = new Map(existantes.map(x => [x.num, x]));
    let ajoutees = 0, maj = 0;
    nouvelles.forEach(x => {
      const e = parNum.get(x.num);
      if (e) { if (JSON.stringify(e) !== JSON.stringify(Object.assign({}, e, x))) { Object.assign(e, x); maj++; } }
      else { existantes.push(x); parNum.set(x.num, x); ajoutees++; }
    });
    existantes.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.num < b.num ? -1 : 1);
    return { ajoutees, maj };
  }
  /** Chiffre d'affaires (factures non annulées) entre deux dates, par mois, praticien, catégorie d'acte et mode de paiement. */
  function chiffreAffaires(ventes, debut, fin) {
    const l = ventes.filter(x => !x.annulee && x.date >= debut && x.date <= fin);
    const t = { ht: 0, tva: 0, ttc: 0, nb: l.length, annulees: ventes.filter(x => x.annulee && x.date >= debut && x.date <= fin).length,
      mois: {}, praticiens: {}, categories: {}, modes: {}, du: 0 };
    l.forEach(x => {
      t.ht += x.ht; t.tva += x.tva; t.ttc += x.ttc; t.du += x.du || 0;
      const m = x.date.slice(0, 7);
      const tm = t.mois[m] = t.mois[m] || { ht: 0, ttc: 0, tva: 0, nb: 0, modes: {} };
      tm.ht += x.ht; tm.ttc += x.ttc; tm.tva += x.tva; tm.nb++;
      Object.entries(x.modes || {}).forEach(([k, v]) => { tm.modes[k] = (tm.modes[k] || 0) + v; t.modes[k] = (t.modes[k] || 0) + v; });
      const p = x.praticien || 'Non renseigné', c = x.categorie || 'Sans catégorie';
      t.praticiens[p] = (t.praticiens[p] || 0) + x.ht;
      t.categories[c] = (t.categories[c] || 0) + x.ht;
    });
    ['ht', 'tva', 'ttc', 'du'].forEach(k => { t[k] = r2(t[k]); });
    return t;
  }

  // ------------------------------------------------------------------ SAS : redevances des médecins
  /** Bénéficiaires par défaut (contrats de prestations : Groupe CMEP 50 %, Dr Mebrouk 40 % du CA HT, TVA 20 % en plus). */
  function beneficiairesDefaut() {
    return [
      { id: 'cmep', nom: 'Groupe CMEP', praticiens: ['Stéphanie Beaujouan', 'Xavier Beaujouan'], taux: 50, tva: 20, cat: 'redev_cmep', soldeInitial: 0, depuis: '' },
      { id: 'rm', nom: 'Dr Rahma Mebrouk', praticiens: ['Rahma Mebrouk'], taux: 40, tva: 20, cat: 'redev_rm', soldeInitial: 0, depuis: '' },
    ];
  }
  const nomPersonne = s => sansAccents(String(s || '')).toUpperCase().replace(/^(DR|DOCTEUR|MME|MADAME|M|MR|MONSIEUR)\.?\s+/, '').replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  /** Le praticien d'une facture est-il l'un de ceux du bénéficiaire ? (« Beaujouan Stéphanie » = « Stéphanie Beaujouan ») */
  function praticienDe(b, praticien) {
    const p = nomPersonne(praticien).split(' ').filter(Boolean).sort().join(' ');
    if (!p) return false;
    return (b.praticiens || []).some(x => nomPersonne(x).split(' ').filter(Boolean).sort().join(' ') === p);
  }
  /** Praticiens des factures qui ne sont rattachés à aucun bénéficiaire. */
  function praticiensSansBeneficiaire(ventes, benefs) {
    return [...new Set(ventes.filter(x => !x.annulee && x.praticien && !benefs.some(b => praticienDe(b, x.praticien))).map(x => x.praticien))];
  }
  /**
   * Redevances d'un bénéficiaire mois par mois : base HT (factures de ses praticiens, moins les consommables
   * à exclure saisis pour le mois), redevance HT au taux, TVA, TTC dû ; versements = opérations de sa catégorie ;
   * solde cumulé (positif = reste à verser au médecin). parMois : { 'AAAA-MM': { conso: { id: HT } } }.
   */
  function redevances(b, ventes, ops, parMois, debut, fin) {
    parMois = parMois || {};
    const mois = new Set();
    const base = {}, verse = {};
    ventes.forEach(x => {
      if (x.annulee || x.date < debut || x.date > fin || !praticienDe(b, x.praticien)) return;
      const m = x.date.slice(0, 7); mois.add(m); base[m] = (base[m] || 0) + x.ht;
    });
    ops.forEach(o => {
      if (o.cat !== b.cat || o.date < debut || o.date > fin) return;
      const m = o.date.slice(0, 7); mois.add(m); verse[m] = (verse[m] || 0) - o.amount;
    });
    Object.keys(parMois).forEach(m => { if (m >= debut.slice(0, 7) && m <= fin.slice(0, 7) && parMois[m] && parMois[m].conso && parMois[m].conso[b.id]) mois.add(m); });
    let solde = b.depuis && b.depuis <= debut.slice(0, 7) ? (+b.soldeInitial || 0) : 0;
    const soldeDepart = solde;
    const lignes = [...mois].sort().map(m => {
      const conso = +(((parMois[m] || {}).conso || {})[b.id]) || 0;
      const bHT = r2(Math.max(0, (base[m] || 0) - conso));
      const ht = r2(bHT * (+b.taux || 0) / 100);
      const tva = r2(ht * (+b.tva || 0) / 100);
      const ttc = r2(ht + tva);
      const v = r2(verse[m] || 0);
      solde = r2(solde + ttc - v);
      return { mois: m, baseHT: r2(base[m] || 0), conso, bHT, ht, tva, ttc, verse: v, solde };
    });
    const tot = k => r2(lignes.reduce((s, x) => s + x[k], 0));
    return { lignes, soldeDepart, solde, total: { baseHT: tot('baseHT'), conso: tot('conso'), bHT: tot('bHT'), ht: tot('ht'), tva: tot('tva'), ttc: tot('ttc'), verse: tot('verse') } };
  }

  // ------------------------------------------------------------------ SAS : lasers en LOA
  const moisAjout = (m, n) => { let y = +m.slice(0, 4), k = +m.slice(5, 7) - 1 + n; y += Math.floor(k / 12); k = ((k % 12) + 12) % 12; return y + '-' + String(k + 1).padStart(2, '0'); };
  /** Les loyers d'une machine : opérations rattachées à la main, sinon prélèvements LOA dont le libellé contient le mot choisi et du bon montant (± 5 %). */
  function loyersMachine(mac, ops) {
    const mot = mac.mot ? mots(mac.mot) : null;
    const loyer = +mac.loyer || 0;
    return ops.filter(o => {
      if (!(o.amount < 0)) return false;
      if (o.machine) return o.machine === mac.id;
      if (o.cat !== 'loa') return false;
      if (mot && !mots(o.label + ' ' + (o.nom || '')).includes(mot)) return false;
      if (loyer && Math.abs(Math.abs(o.amount) - loyer) > loyer * 0.05 + 0.01) return false;
      return !!(mot || loyer);
    }).sort((a, b) => a.date < b.date ? -1 : 1);
  }
  /**
   * Échéancier d'une machine : loyers payés et restants, date du dernier loyer, mois sans loyer depuis le début
   * (seulement les mois dont un relevé est importé : moisCouverts).
   */
  function echeancier(mac, ops, moisCouverts) {
    const payes = loyersMachine(mac, ops);
    const nb = Math.max(0, Math.round(+mac.nb || 0));
    const debut = mac.debut || (payes[0] ? payes[0].date.slice(0, 7) : null);
    const fin = debut && nb ? moisAjout(debut, nb - 1) : null;
    const moisPayes = new Set(payes.map(o => o.date.slice(0, 7)));
    const manquants = [];
    if (debut && moisCouverts) {
      const dernier = [...moisCouverts].sort().pop();
      for (let m = debut; dernier && m <= dernier && (!fin || m <= fin); m = moisAjout(m, 1)) if (moisCouverts.has(m) && !moisPayes.has(m)) manquants.push(m);
    }
    const total = r2(payes.reduce((s, o) => s - o.amount, 0));
    // loyers restants : du mois qui suit le dernier loyer payé jusqu'à la fin du contrat
    const ecart = (x, y) => (+y.slice(0, 4) - +x.slice(0, 4)) * 12 + (+y.slice(5, 7) - +x.slice(5, 7));
    const depart = payes.length ? moisAjout(payes[payes.length - 1].date.slice(0, 7), 1) : debut;
    const restants = nb && fin && depart ? Math.max(0, Math.min(nb, ecart(depart, fin) + 1)) : null;
    return { payes, nbPayes: payes.length, total, debut, fin, restants, resteAPayer: restants != null ? r2(restants * (+mac.loyer || 0)) : null, manquants,
      dernier: payes.length ? payes[payes.length - 1] : null, hausse: payes.length >= 2 && Math.abs(payes[payes.length - 1].amount) > Math.abs(payes[payes.length - 2].amount) * 1.01 };
  }
  /**
   * Ce que rapporte une machine sur une période : CA HT des actes de ses catégories AMESLA, part des médecins
   * (redevances au taux de chaque praticien), loyers HT payés (TVA récupérable si cochée) ; marge = CA − part médecins − loyers.
   */
  function rentabilite(mac, ventes, ops, benefs, debut, fin) {
    const cats = (mac.categories || []).map(normCol);
    const v = ventes.filter(x => !x.annulee && x.date >= debut && x.date <= fin && cats.includes(normCol(x.categorie)));
    const ca = r2(v.reduce((s, x) => s + x.ht, 0));
    const partMedecins = r2(v.reduce((s, x) => { const b = benefs.find(y => praticienDe(y, x.praticien)); return s + (b ? x.ht * (+b.taux || 0) / 100 : 0); }, 0));
    const loyersTTC = r2(loyersMachine(mac, ops).filter(o => o.date >= debut && o.date <= fin).reduce((s, o) => s - o.amount, 0));
    const loyersHT = mac.tvaRecup === false ? loyersTTC : r2(loyersTTC / 1.2);
    return { nbActes: v.length, ca, partMedecins, loyersTTC, loyersHT, marge: r2(ca - partMedecins - loyersHT) };
  }
  /** Impôt sur les sociétés : 15 % jusqu'à 42 500 € (si taux réduit), 25 % au-delà. */
  function impotSocietes(benefice, tauxReduit) {
    if (!(benefice > 0)) return 0;
    if (tauxReduit === false) return r2(benefice * 0.25);
    return r2(Math.min(benefice, 42500) * 0.15 + Math.max(0, benefice - 42500) * 0.25);
  }

  // ------------------------------------------------------------------ suivi des prélèvements mensuels
  const moisPlus = (m, n) => { let y = +m.slice(0, 4), k = +m.slice(5, 7) - 1 + n; y += Math.floor(k / 12); k = ((k % 12) + 12) % 12; return y + '-' + String(k + 1).padStart(2, '0'); };
  const ecartMois = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  /**
   * Vérifie chaque prélèvement mensuel (regroupé par nom, sinon par libellé, et par montant quand plusieurs
   * contrats passent le même mois) : mois manquants, montant qui augmente.
   * Un mois dont le relevé du compte n'est pas importé n'est pas compté comme manquant.
   * Retourne [{ type: 'absence' | 'hausse' | 'change', serie, nom, cle, montant, mois, avant, apres, depuis }].
   */
  function suiviPrelevements(ops) {
    const horsSuivi = ['virement', 'perso_dep', 'selarl_reint', 'dividendes', 'is', 'deplacements', 'divers_dep', 'aclasser', 'redev_cmep'];
    const banque = ops.filter(o => o.src !== 'manuel' && o.src !== 'facture');
    if (!banque.length) return [];
    // mois couverts par les relevés importés, compte par compte (jour le plus tardif vu dans le mois)
    const couvert = { '': {} };
    banque.forEach(o => {
      const m = o.date.slice(0, 7), j = +o.date.slice(8, 10);
      [o.compte || '', ''].forEach(c => { couvert[c] = couvert[c] || {}; couvert[c][m] = Math.max(couvert[c][m] || 0, j); });
    });
    const fin = banque.map(o => o.date).sort().pop(), moisFin = fin.slice(0, 7);
    const debutFenetre = moisPlus(moisFin, -11);
    const dep = banque.filter(o => o.amount < 0 && typeOp(o) === 'dep' && !horsSuivi.includes(o.cat) && o.date.slice(0, 7) >= moisPlus(moisFin, -23));
    const nomSerie = o => o.nom || cle(o.label) || o.label;
    const groupes = {};
    dep.forEach(o => { const k = nomSerie(o); (groupes[k] = groupes[k] || []).push(o); });
    const series = [];
    Object.entries(groupes).forEach(([k, l]) => {
      const parMois = {};
      l.forEach(o => { const m = o.date.slice(0, 7); parMois[m] = (parMois[m] || 0) + 1; });
      const nbM = Object.keys(parMois).length;
      const multi = Object.values(parMois).filter(n => n > 1).length > nbM * 0.3;
      if (!multi) { series.push({ serie: k, ops: l }); return; }
      const parMt = {};
      l.forEach(o => { const x = (-o.amount).toFixed(2); (parMt[x] = parMt[x] || []).push(o); });
      Object.entries(parMt).forEach(([x, ll]) => series.push({ serie: k + ' (' + euros(+x) + ' €)', ops: ll }));
    });
    // séries mensuelles régulières
    const regulieres = series.filter(({ ops: l }) => {
      l.sort((a, b) => a.date < b.date ? -1 : 1);
      const mois = [...new Set(l.map(o => o.date.slice(0, 7)))];
      if (mois.length < 3) return false;
      if (mediane(mois.slice(1).map((m, i) => ecartMois(mois[i], m))) !== 1) return false;   // pas mensuel
      const montants = l.map(o => -o.amount), med = mediane(montants);
      return mediane(montants.map(v => Math.abs(v - med) / Math.max(med, 1))) <= 0.25;      // montants assez stables
    });
    const debutSerie = new Map();
    regulieres.forEach(({ ops: l }) => l.forEach(o => debutSerie.set(o, l[0].date.slice(0, 7))));
    const alertes = [];
    regulieres.forEach(({ serie, ops: l }) => {
      const mois = [...new Set(l.map(o => o.date.slice(0, 7)))];
      const dernier = l[l.length - 1];
      const montants = l.map(o => -o.amount), med = mediane(montants);
      const jour = mediane(l.map(o => +o.date.slice(8, 10)));
      const comptes = {}; l.forEach(o => { comptes[o.compte || ''] = (comptes[o.compte || ''] || 0) + 1; });
      const compte = Object.entries(comptes).sort((a, b) => b[1] - a[1])[0][0];
      const cov = couvert[compte] || couvert[''];
      const base = { serie, nom: dernier.nom || null, cle: cle(dernier.label) || dernier.label, montant: r2(med) };
      // mois manquants (12 derniers mois, relevé importé, date habituelle passée)
      const manquants = [], changes = [];
      for (let m = mois[0]; m <= moisFin; m = moisPlus(m, 1)) {
        if (m < debutFenetre || mois.includes(m)) continue;
        if (!cov[m]) continue;                                // relevé de ce mois non importé
        if (m === moisFin && cov[m] < Math.min(jour + 3, 28)) continue;   // pas encore passé
        // un prélèvement du même organisme avec un autre montant ce mois-là : le montant a changé
        const autre = dep.find(o => o.date.slice(0, 7) === m && !l.includes(o) && cle(o.label) === cle(dernier.label)
          && Math.abs(-o.amount - med) / Math.max(med, 1) < 0.5 && !(o.nom && o.nom !== base.nom && !o.nomAuto)
          && (!debutSerie.has(o) || debutSerie.get(o) > dernier.date.slice(0, 7)));   // pas un autre contrat déjà régulier
        if (autre) changes.push(autre); else manquants.push(m);
      }
      // un prélèvement arrêté depuis plus de 6 mois : contrat résilié, on ne le signale plus
      const arret = ecartMois(dernier.date.slice(0, 7), moisFin);
      if (manquants.length && !(arret > 6 && manquants.every(m => m > dernier.date.slice(0, 7)))) {
        alertes.push({ ...base, type: 'absence', mois: manquants, arrete: manquants.length >= 2 && manquants.every(m => m > dernier.date.slice(0, 7)) });
      }
      if (changes.length) {
        const c = changes[changes.length - 1], v = -c.amount;
        alertes.push({ ...base, type: v > med ? 'hausse' : 'change', avant: r2(med), apres: r2(v), depuis: changes[0].date, pct: Math.round((v / med - 1) * 100), libelle: c.nom || c.label });
      }
      // hausse dans la série : le dernier prélèvement dépasse les précédents
      const avant = montants.slice(0, -1), ref = mediane(avant.slice(-6)), der = -dernier.amount;
      if (avant.length >= 2 && der > ref * 1.02 && der - ref >= 1 && dernier.date.slice(0, 7) >= debutFenetre) {
        let i = l.length - 1; while (i > 0 && -l[i - 1].amount > ref * 1.02) i--;
        alertes.push({ ...base, type: 'hausse', avant: r2(ref), apres: r2(der), depuis: l[i].date, pct: Math.round((der / ref - 1) * 100) });
      }
    });
    const ordre = { absence: 0, hausse: 1, change: 2 };
    return alertes.sort((a, b) => ordre[a.type] - ordre[b.type] || b.montant - a.montant);
  }

  // ------------------------------------------------------------------ impôts : sous-classes
  /** Nature d'un impôt d'après le libellé (DGFIP : « IMPOT TVA », « IMPOT ISAC », « IMPOT CFE »…), null si inconnue. */
  function nomTaxe(libelle) {
    const m = mots(libelle);
    if (/ (RCM\d*|2777|2777D|REVENUS DE CAPITAUX MOBILIERS) /.test(m)) return 'Prélèvement sur dividendes (2777)';
    if (/ (IMPOT SUR LES SOC|IMPOT SOCIETE|ACOMPTE IS|SOLDE IS|ACPT IS|ISAC|ISSO|IMPOT IS|ACOMPTE D IS|IS ACOMPTE|IS SOLDE|2571|2572) /.test(m) || m.trim() === 'IS') return 'IS';
    if (/ (TVA\d*|T V A|CA3|CA12|3310|3310CA3|3517|3517CA12) /.test(m)) return 'TVA';
    if (/ (CFE|C F E|COTISATION FONCIERE) /.test(m)) return 'CFE';
    if (/ (CVAE) /.test(m)) return 'CVAE';
    if (/ (TAXE SUR LES SALAIRES|TAXE SALAIRES|2502) /.test(m) || / IMPOT TS /.test(m)) return 'Taxe sur les salaires';
    if (/ TAXE FONCIERE /.test(m)) return 'Taxe foncière';
    if (/ (TAXE D APPRENTISSAGE|CFP|CONTRIBUTION FORMATION) /.test(m)) return 'Taxe formation / apprentissage';
    return null;
  }

  // ------------------------------------------------------------------ nom de l'origine (assureur…)
  /** Assureurs connus : mots cherchés entiers dans le libellé du relevé → nom affiché. */
  const ASSUREURS = [
    [['LA MEDICALE', 'MEDICALE DE FRANCE'], 'La Médicale'],
    [['MACSF'], 'MACSF'],
    [['SWISSLIFE', 'SWISS LIFE'], 'Swiss Life'],
    [['AXA'], 'AXA'],
    [['ALLIANZ'], 'Allianz'],
    [['HISCOX'], 'Hiscox'],
    [['GENERALI'], 'Generali'],
    [['RELYENS', 'SHAM'], 'Relyens'],
    [['MAAF'], 'MAAF'], [['MMA'], 'MMA'], [['MAIF'], 'MAIF'], [['MACIF'], 'MACIF'], [['MATMUT'], 'Matmut'],
    [['GMF'], 'GMF'], [['GAN'], 'Gan'], [['GROUPAMA'], 'Groupama'], [['THELEM'], 'Thélem'], [['AREAS'], 'Areas'],
    [['AG2R'], 'AG2R La Mondiale'], [['MALAKOFF'], 'Malakoff Humanis'], [['APRIL'], 'April'],
    [['HARMONIE'], 'Harmonie Mutuelle'], [['MUTUELLE GENERALE'], 'La Mutuelle Générale'], [['MGEN'], 'MGEN'],
    [['ASSURANCES DU CREDIT MUTUEL', 'ACM IARD', 'ACM VIE', 'ACM'], 'Assurances du Crédit Mutuel'],
    [['PACIFICA'], 'Pacifica (Crédit Agricole)'], [['PREDICA'], 'Predica (Crédit Agricole)'],
    [['CARDIF'], 'BNP Paribas Cardif'], [['CNP'], 'CNP Assurances'], [['ABEILLE', 'AVIVA'], 'Abeille Assurances'],
    [['HENNER'], 'Henner'], [['ALPTIS'], 'Alptis'], [['APIVIA'], 'Apivia'], [['STELLO'], 'Stello'],
    [['CHUBB'], 'Chubb'], [['ZURICH'], 'Zurich'], [['AIG'], 'AIG'], [['QBE'], 'QBE'], [['WAKAM'], 'Wakam'],
    [['LEOCARE'], 'Leocare'], [['ALAN'], 'Alan'], [['SOGESSUR'], 'Sogessur'], [['PREVOIR'], 'Prévoir'],
    [['PRO BTP'], 'PRO BTP'], [['SMACL'], 'SMACL'], [['VERLINGUE'], 'Verlingue'], [['MNT'], 'MNT'],
  ];
  /** Nom de l'assureur cité dans un libellé (null si aucun connu). */
  function nomAssureur(libelle) {
    const m = mots(libelle);
    for (const [l, nom] of ASSUREURS) if (l.some(x => m.includes(' ' + x + ' '))) return nom;
    return null;
  }
  // mots de début de libellé bancaire, et mots qui ne disent rien de l'origine
  const DEBUT_BANQUE = /^(PRLV|PRELEV|PRELEVEMENT|PRELEVEMENTS|VIR|VIREMENT|CB|CARTE|PAIEMENT|PAIE|ECH|ECHEANCE|F|FRAIS|COTIS|COTISATION|REMB|REMBOURSEMENT|RETRAIT|CHEQUE|CHQ|REM|REMISE|AVOIR|COMMISSION|COM|INTERETS|SEPA|DEBIT|ACHAT|TIP|TELEREGLEMENT|DOMICILIATION|IMPAYE|REJET)$/;
  /** Le libellé ressemble-t-il à une ligne de relevé bancaire (et pas à un nom choisi à la main) ? */
  function libelleBanque(libelle) {
    const premier = sansAccents(libelle || '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').trim().split(/\s+/)[0] || '';
    return DEBUT_BANQUE.test(premier) || /\d{4,}/.test(libelle || '');
  }
  const FORMES = new Set(['SA', 'SAS', 'SARL', 'SE', 'SCI', 'IARD', 'EURL', 'SASU', 'SNC', 'CIE', 'STE']);
  /** Nom de l'origine d'un prélèvement : l'assureur s'il est connu, sinon le nom du créancier tiré du libellé. */
  function nomOrigine(libelle) {
    const a = nomAssureur(libelle);
    if (a) return a;
    const ms = sansAccents(libelle || '').toUpperCase().replace(/[^A-Z0-9&' ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    let i = 0;
    while (i < ms.length && (DEBUT_BANQUE.test(ms[i]) || ['EUROPEEN', 'EUROPEENNE', 'DE', 'DU', 'SEPA'].includes(ms[i]))) i++;
    const garde = [];
    for (; i < ms.length && garde.length < 4; i++) {
      const m = ms[i];
      if (/\d/.test(m) || /^(REF|MOTIF|MANDAT|ICS|RUM|LIB|ECH|NUM|NO|N|CONTRAT|CTR|POLICE|ADHERENT)$/.test(m)) break;
      if (FORMES.has(m)) continue;
      garde.push(m);
    }
    if (!garde.length) return null;
    const petits = ['DE', 'DU', 'LA', 'LE', 'ET', 'DES', 'D', 'L', 'EN', 'AU', 'AUX'];
    return garde.map((m, n) => petits.includes(m) && n ? m.toLowerCase() : m.length <= 3 ? m : m.charAt(0) + m.slice(1).toLowerCase()).join(' ');
  }

  /** Grands postes de dépenses (page d'accueil) : chaque catégorie appartient à un groupe. */
  const GROUPES_DEP = [
    { id: 'redevances', label: 'Redevances des médecins', ico: '🤝', cats: ['redev_cmep', 'redev_rm'] },
    { id: 'lasers', label: 'Lasers (LOA, maintenance)', ico: '🔆', cats: ['loa', 'maintenance'] },
    { id: 'produits', label: 'Consommables & produits', ico: '🧴', cats: ['consommables'] },
    { id: 'locaux', label: 'Bureau', ico: '🏢', cats: ['loyer'] },
    { id: 'fonctionnement', label: 'Fonctionnement', ico: '🗂️', cats: ['secretariat', 'communication', 'info', 'telecom', 'fourn', 'formation', 'deplacements'] },
    { id: 'assurances', label: 'Assurances', ico: '☂️', cats: ['rcp', 'mrp', 'assur'] },
    { id: 'services', label: 'Honoraires & banque', ico: '📑', cats: ['honor', 'banque'] },
    { id: 'impots', label: 'Impôts & taxes (TVA, CFE, IS)', ico: '🏛️', cats: ['taxes', 'is'] },
    { id: 'emprunt', label: 'Emprunt', ico: '🏦', cats: ['emprunt'] },
    { id: 'dividendes', label: 'Dividendes', ico: '💶', cats: ['dividendes'] },
    { id: 'hors', label: 'Hors activité (à réintégrer)', ico: '↩️', cats: ['perso_dep', 'selarl_reint'] },
    { id: 'divers', label: 'Divers', ico: '•', cats: ['divers_dep', 'aclasser'] },
  ];
  const GROUPE_DE = {};
  GROUPES_DEP.forEach(g => g.cats.forEach(c => { GROUPE_DE[c] = g.id; }));
  /** Dépenses regroupées : [{ id, label, ico, total, postes: [[cat, montant]…] }] triés du plus gros au plus petit. */
  function parGroupes(parPoste) {
    const out = GROUPES_DEP.map(g => ({ ...g, total: 0, postes: [] }));
    const idx = {}; out.forEach(g => { idx[g.id] = g; });
    Object.entries(parPoste).forEach(([c, v]) => {
      if (!(v > 0)) return;
      const g = idx[GROUPE_DE[c] || 'divers'];
      g.total += v; g.postes.push([c, v]);
    });
    out.forEach(g => g.postes.sort((a, b) => b[1] - a[1]));
    return out.filter(g => g.total > 0).sort((a, b) => b.total - a.total);
  }

  const API = {
    GROUPES_DEP, parGroupes, suiviPrelevements, lireAmesla, lignesCsv, dateTableau, modesPaiement, fusionnerVentes, chiffreAffaires,
    beneficiairesDefaut, praticienDe, praticiensSansBeneficiaire, redevances, loyersMachine, echeancier, rentabilite, impotSocietes, moisAjout, nomTaxe, nomAssureur, nomOrigine, libelleBanque, rapprocherRenommees, lireComptesAnnuels, historiqueComptes,
    categorieContrat, lieeAuContrat, GROUPES_FREE, groupesFree, freeMalRapproches, nettoyerFree, estDocFree, estRecapFree, rapprocherFree, correspondancesGroupe, affecter, doublons, comptesLignes, couvertes, groupesPartiels, libelleDe,
    CATS, CAT, cle, categoriser, categorieSociete, estPrelevementDividendes, couvertureReleves, normCompte, appartenance, controleReleve, NOM_AUTRE, virementSelarl, tresorerieRecue, toujoursRecette, rapprocher, compteDe, virementsInternes, montant, date, lireReleve, lireRelevePDF, lireCSV, lireOFX, lireQIF, nouvelles, signature,
    lireFacture, correspondances, exerciceDe, bornes, typeOp, totaux, analyser, simuler, scenario,
    impotSocietes, PARAMS_DEFAUT, csvComptable, euros, sansAccents, r2, SANS_PIECE_OK,
  };
  if (typeof module !== 'undefined') module.exports = API; else root.L = API;
})(this);
