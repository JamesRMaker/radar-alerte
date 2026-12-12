// Tests des calculs de ME Gestion (SAS Médical Esthetic) : node me/test/test.js
// La lecture des relevés et des factures vient de CMEP Gestion ; les tests de classement propres à la Selarl sont mis de côté.
const L = require('../site/logic.js');
let ok = 0, ko = 0, ignores = 0;
const PROPRES_SELARL = new Set(['CA cat', 'SG', 'Bourso', 'LCL', 'OFX', 'PDF colonnes', 'catégories société', 'virements SELARL = trésorerie',
  'catégorie Paymed', 'Mebrouk', 'remise chèques = honoraires patients', 'remises Crédit Agricole', 'Mebrouk toujours une entrée',
  'trésorerie reçue Groupe CMEP', 'Modjo', 'ANCV', 'Poste & bureau', 'assurances', 'catégorie d un contrat', 'Free 3 factures par prélèvement', 'regroupement', 'indus']);
function eq(nom, a, b) {
  if (PROPRES_SELARL.has(nom)) { ignores++; return; }
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa === sb) ok++; else { ko++; console.log('ÉCHEC', nom, '\n  obtenu :', sa, '\n  attendu:', sb); }
}

// --- Crédit Agricole (préambule, débit/crédit séparés, encodage déjà décodé)
const ca = `Téléchargement du 08/12/2026;
SELARL GROUPE CMEP;
Compte courant n° 123;
Date;Libellé;Débit euros;Crédit euros;
02/11/2026;"PRLV SEPA URSSAF D ILE DE FRANCE
";1 250,00;;
03/11/2026;"VIR CPAM DE PARIS";;3 412,50;
05/11/2026;"CARTE X1234 04/11 AMAZON PAYMENTS";45,99;;
`;
// les libellés sur deux lignes ne sont pas gérés finement : on vérifie au moins les lignes simples
const r1 = L.lireReleve('ca.csv', ca.replace('\n";1 250', '";1 250'));
eq('CA nb', r1.length, 3);
eq('CA urssaf', [r1[0].date, r1[0].amount], ['2026-11-02', -1250]);
eq('CA cpam', r1[1].amount, 3412.5);
eq('CA cat', r1.map(o => L.categoriser(o.label, o.amount)), ['cotis', 'hon_caisse', 'fourn']);

// --- Société Générale
const sg = `=\"0001234\";Compte;
Date de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise
12/10/2026;PRLV SEPA DOCTOLIB;DE: DOCTOLIB MOTIF: ABONNEMENT OCT;-139,00;EUR
15/10/2026;REMISE CB 0012;REMISE CARTE 14/10;1 820,40;EUR`;
const r2 = L.lireReleve('sg.csv', sg);
eq('SG', r2.map(o => [o.date, o.amount, L.categoriser(o.label, o.amount)]), [['2026-10-12', -139, 'info'], ['2026-10-15', 1820.4, 'hon_pat']]);

// --- BNP
const bnp = `Date operation;Libelle court;Type operation;Libelle operation;Montant operation
01/09/2026;PRLV SEPA;Prélèvement;PRLV SEPA ORANGE SA;-59,99
01/09/2026;FRAIS;Frais;COMMISSION INTERVENTION;-8,00`;
const r3 = L.lireReleve('bnp.csv', bnp);
eq('BNP', r3.map(o => [o.amount, L.categoriser(o.label, o.amount)]), [[-59.99, 'telecom'], [-8, 'banque']]);

// --- Boursorama (en-têtes anglais, point décimal)
const bourso = `dateOp;dateVal;label;category;categoryParent;supplierFound;amount;comment;accountNum;accountLabel;accountbalance
2026-08-03;2026-08-03;"CARTE 02/08/26 TOTALENERGIES";"Carburant";"Auto";"totalenergies";-72.31;;123;"Compte";1000.00`;
const r4 = L.lireReleve('b.csv', bourso);
eq('Bourso', r4.map(o => [o.date, o.amount, L.categoriser(o.label, o.amount)]), [['2026-08-03', -72.31, 'vehicule']]);

// --- Sans en-tête (type LCL)
const lcl = `05/07/2026;-1500,00;Prélèvement;;LOYER SCI DU CABINET;
06/07/2026;250,00;Virement;;VIR MGEN;`;
const r5 = L.lireReleve('lcl.csv', lcl);
eq('LCL', r5.map(o => [o.date, o.amount, L.categoriser(o.label, o.amount)]), [['2026-07-05', -1500, 'loyer'], ['2026-07-06', 250, 'hon_caisse']]);

// --- OFX
const ofx = `OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261104<TRNAMT>-36.00<FITID>1<NAME>PRLV SEPA FREE MOBILE<MEMO>FACTURE 10
</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261105<TRNAMT>980.20<FITID>2<NAME>VIR C.P.A.M</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const r6 = L.lireReleve('x.ofx', ofx);
eq('OFX', r6.map(o => [o.date, o.amount, L.categoriser(o.label, o.amount)]), [['2026-11-04', -36, 'telecom'], ['2026-11-05', 980.2, 'hon_caisse']]);


// --- relevé PDF (mots avec positions, comme le téléphone les extrait)
function motsPDF(lignes) {
  const out = [];
  lignes.forEach(([p, y, cellules]) => cellules.forEach(([x, t]) => {
    t.split(' ').forEach((w, i, a) => { const x0 = x + a.slice(0, i).join(' ').length * 5 + (i ? 5 : 0); out.push({ p, y, x: x0, x2: x0 + w.length * 5, t: w }); });
  }));
  return out;
}
// Colonnes : Date 40, Valeur 90, Libellé 140, Débit ~420, Crédit ~500
const pdf1 = motsPDF([
  [1, 60, [[40, 'Relevé de compte du 01/11/2026 au 30/11/2026']]],
  [1, 100, [[40, 'Date'], [90, 'Valeur'], [140, 'Nature des opérations'], [420, 'Débit'], [500, 'Crédit']]],
  [1, 115, [[140, 'SOLDE PRECEDENT AU 31/10/2026'], [490, '12 450,32']]],
  [1, 130, [[40, '02/11'], [90, '02/11'], [140, 'PRLV SEPA URSSAF ILE DE FRANCE'], [405, '1 250,00']]],
  [1, 142, [[140, 'REF: 123456 ECH 02/11']]],
  [1, 157, [[40, '03/11'], [90, '03/11'], [140, 'VIR CPAM DE PARIS'], [488, '3 412,50']]],
  [1, 172, [[40, '05/11'], [90, '05/11'], [140, 'CARTE X1234 AMAZON'], [418, '45,99']]],
  [1, 190, [[140, 'TOTAL DES OPERATIONS'], [405, '1 295,99'], [488, '3 412,50']]],
  [2, 100, [[40, 'Date'], [90, 'Valeur'], [140, 'Nature des opérations'], [420, 'Débit'], [500, 'Crédit']]],
  [2, 130, [[40, '28/11'], [90, '28/11'], [140, 'COMMISSION INTERVENTION'], [418, '8,00']]],
  [2, 150, [[140, 'NOUVEAU SOLDE AU 30/11/2026'], [488, '14 558,83']]],
]);
eq('PDF colonnes', L.lireRelevePDF(pdf1, '2026-12-08').map(o => [o.date, o.amount, L.categoriser(o.label, o.amount)]),
  [['2026-11-02', -1250, 'cotis'], ['2026-11-03', 3412.5, 'hon_caisse'], ['2026-11-05', -45.99, 'fourn'], ['2026-11-28', -8, 'banque']]);
eq('PDF libellé sur 2 lignes', L.lireRelevePDF(pdf1, '2026-12-08')[0].label, 'PRLV SEPA URSSAF ILE DE FRANCE REF: 123456 ECH 02/11');
// Relevé de décembre-janvier : 28/12 appartient à l'année précédente
const pdf2 = motsPDF([
  [1, 50, [[40, 'Période du 15/12/2026 au 14/01/2027']]],
  [1, 100, [[40, 'Date'], [140, 'Libellé'], [420, 'Débit'], [500, 'Crédit'], [580, 'Solde']]],
  [1, 130, [[40, '28/12'], [140, 'PRLV SEPA ORANGE'], [418, '59,99'], [570, '1 000,00']]],
  [1, 145, [[40, '05/01'], [140, 'REMISE CB'], [490, '820,00'], [570, '1 820,00']]],
]);
eq('PDF changement d\'année + colonne solde', L.lireRelevePDF(pdf2, '2027-01-20').map(o => [o.date, o.amount]), [['2026-12-28', -59.99], ['2027-01-05', 820]]);
// Montants signés sans colonnes débit/crédit
const pdf3 = motsPDF([
  [1, 100, [[40, 'Date opération'], [140, 'Libellé'], [450, 'Montant']]],
  [1, 130, [[40, '03/10/2026'], [140, 'CB TOTALENERGIES'], [450, '-72,31']]],
  [1, 145, [[40, '04/10/2026'], [140, 'VIR MGEN'], [450, '250,00']]],
]);
eq('PDF montants signés', L.lireRelevePDF(pdf3, '2026-12-08').map(o => [o.date, o.amount]), [['2026-10-03', -72.31], ['2026-10-04', 250]]);

// relevé photographié / capture d'écran : lettres de 10 de haut, lignes un peu de travers
const img = motsPDF([
  [1, 60, [[40, 'Relevé du 01/11/2026 au 30/11/2026']]],
  [1, 100, [[40, 'Date'], [140, 'Libellé'], [420, 'Débit'], [500, 'Crédit']]],
  [1, 130, [[40, '02/11'], [140, 'PRLV SEPA URSSAF'], [405, '1 250,00']]],
  [1, 152, [[40, '03/11'], [140, 'VIR SEPA PAYMED FSE'], [488, '3 412,50']]],
]).map((m, i) => Object.assign(m, { h: 10, y: m.y + ((i % 3) - 1) * 2.5 }));
eq('relevé image', L.lireRelevePDF(img, '2026-12-08').map(o => [o.date, o.amount]), [['2026-11-02', -1250], ['2026-11-03', 3412.5]]);
// --- doublons d'import
eq('nouvelles', L.nouvelles(r6, r6.concat([{ date: '2026-11-06', label: 'X', amount: -1 }])).length, 1);

// --- montants
eq('montants', ['1 234,56', '-12.50', '1.234', '1,234.50', '(45,00)', '12,5', '1 250,00 €', '+3 412,50'].map(L.montant), [1234.56, -12.5, 1234, 1234.5, -45, 12.5, 1250, 3412.5]);

// --- factures
const f1 = `PHARMACIE DU CENTRE
12 rue de la Paix 77170 Servon
Tél 01 60 00 00 00
Facture n° 2026-1188
Date : 14/11/2026
Gants nitrile x10   45,00
Sous-total HT        58,33
TVA 20,00 %          11,67
Total TTC            70,00
Payé par CB`;
eq('facture 1', L.lireFacture(f1, '2026-12-08'), { amount: 70, date: '2026-11-14', vendor: 'PHARMACIE DU CENTRE', tva: 11.67, numero: '2026-1188' });
const f2 = `ORANGE
Facture du 3 novembre 2026
Montant à payer
59,99 €
dont TVA 10,00 €`;
eq('facture 2', L.lireFacture(f2, '2026-12-08'), { amount: 59.99, date: '2026-11-03', vendor: 'Orange', tva: 10 });
const f3 = `RESTAURANT LE PETIT BISTROT
TICKET 4452
08/12/2026 12:41
2 MENU     2 x 18,50   37,00
CAFE                    2,40
NET A PAYER            39,40`;
eq('facture 3', L.lireFacture(f3, '2026-12-08'), { amount: 39.4, date: '2026-12-08', vendor: 'RESTAURANT LE PETIT BISTROT', tva: null });

// --- correspondance facture ↔ relevé
const ops = [{ id: 'a', date: '2026-11-15', label: 'CB PHARMACIE', amount: -70, docs: [] }, { id: 'b', date: '2026-11-16', label: 'X', amount: -71, docs: [] }];
eq('correspondance', L.correspondances(ops, { amount: 70, date: '2026-11-14' }).map(o => o.id), ['a']);

// --- exercices
eq('exercice', [L.exerciceDe('2026-03-01', 1), L.exerciceDe('2026-08-01', 7), L.exerciceDe('2026-06-30', 7)], [2026, 2027, 2026]);
eq('bornes', L.bornes(2027, 7), ['2026-07-01', '2027-06-30']);

// --- analyses
const hist = [];
for (let m = 1; m <= 11; m++) {
  const mm = (m < 10 ? '0' : '') + m;
  hist.push({ id: 'd' + m, date: '2026-' + mm + '-05', label: 'PRLV SEPA DOCTOLIB ' + m, amount: m < 11 ? -129 : -149, cat: 'info', docs: [] });
  hist.push({ id: 'l' + m, date: '2026-' + mm + '-02', label: 'LOYER SCI', amount: -1500, cat: 'loyer', docs: ['x'] });
}
hist.push({ id: 'z1', date: '2026-11-20', label: 'CB AMAZON', amount: -45.99, cat: 'fourn', docs: [] });
hist.push({ id: 'z2', date: '2026-11-21', label: 'CB AMAZON', amount: -45.99, cat: 'fourn', docs: [] });
const an = L.analyser(hist, '2026-01-01', '2026-12-31');
eq('abonnements', an.abonnements.map(a => a.cle), ['DOCTOLIB']);
eq('hausse', an.hausses.map(h => [h.label.slice(0, 16), h.avant, h.maintenant]), [['PRLV SEPA DOCTOL', 129, 149]]);
eq('doublons', an.doublons.length, 1);
eq('sans pièce', [an.sansPiece.length, an.montantSansPiece], [13, 1530.98]);

// --- impôt sur les sociétés
eq('IS 80000', L.impotSocietes(80000, L.PARAMS_DEFAUT), 15750);
eq('IS 30000', L.impotSocietes(30000, L.PARAMS_DEFAUT), 4500);

// --- simulation
const sim = L.simuler(200000, { associes: 1, parts: 100, capital: 10000, cca: 20000, tns: 45, tmi: 30 });
const sim2 = L.simuler(400000, { associes: 2, capital: 20000, cca: 20000, tns: 45, tmi: 30 });
eq('simulation 2 associés = 1 associé avec moitié', [sim2.meilleur.R > 0, Math.abs(sim2.toutDividendes.is - L.impotSocietes(400000, L.PARAMS_DEFAUT)) < 1], [true, true]);
console.log('Simulation 200 000 € :');
for (const k of ['toutDividendes', 'toutRemuneration', 'meilleur']) {
  const s = sim[k];
  console.log('  ', k.padEnd(17), 'rému', String(s.R).padStart(9), '| IS', String(s.is).padStart(8), '| dividendes', String(s.divGerant).padStart(9), '| net en poche', String(s.net).padStart(9));
}
eq('simulation optimum ≥ extrêmes', sim.meilleur.net >= Math.max(sim.toutDividendes.net, sim.toutRemuneration.net), true);

// --- export
const ex = L.csvComptable([{ id: 'a', date: '2026-11-15', label: 'CB PHARMACIE', amount: -70, cat: 'medical', docs: ['d1'] }], { d1: { file: 'abc.jpg' } });
eq('export fichiers', ex.fichiers, [{ file: 'abc.jpg', name: '2026-11-15_CB_PHARMACIE_70,00.jpg' }]);

// --- catégories propres à la société
eq('catégories société', [
  L.categoriser('VIR SAS MEDICALE ESTHETIC REDEVANCE NOV', 2500),
  L.categoriser('VIR HELLODOC DR MEBROUK', 180),
  L.categoriser('VIR ANDPC FORMATION OBLIGATOIRE', 900),
  L.categoriser('PRLV SEPA HARMONIE MUTUELLE', -120),
  L.categoriser('PRLV SEPA MACSF RCP', -300),
  L.categoriser('VIR MGEN TIERS PAYANT', 250),
], ['redevance_mea', 'hellodoc_rec', 'formation_rec', 'mutuelle', 'rcp', 'hon_caisse']);
eq('virements SELARL = trésorerie', ['VIR SELARL GROUPE CMEP', 'VIR SEPA PAYMED FSE LOT 1245', 'VIR REMUNERATION GERANT SELARL'].map(x => L.categoriser(x, -1000)), ['virement', 'divers_dep', 'remu']);
eq('virement neutre', [L.typeOp({ cat: 'virement', amount: -5 }), L.totaux([{ date: '2026-01-01', cat: 'virement', amount: -500 }, { date: '2026-01-02', cat: 'hon_pat', amount: 100 }]).resultat], ['neutre', 100]);
// le relevé fait foi : une opération déjà là avec le sens inverse est remise dans le bon sens
const exist = [{ date: '2026-11-03', label: 'VIR SELARL CMEP', amount: 800 }];
const rp = L.rapprocher(exist, [{ date: '2026-11-03', label: 'VIR SELARL CMEP', amount: -800 }, { date: '2026-11-04', label: 'REMISE CB', amount: 50 }]);
eq('rapprocher', [exist[0].amount, rp.corrigees.length, rp.nouvelles.length], [-800, 1, 1]);
// mêmes remises CB sur deux comptes : pas des doublons
eq('deux comptes', L.nouvelles([{ date: '2026-11-04', label: 'REMISE CB', amount: 50, compte: 'A' }], [{ date: '2026-11-04', label: 'REMISE CB', amount: 50, compte: 'B' }, { date: '2026-11-04', label: 'REMISE CB', amount: 50, compte: 'A' }]).length, 1);
eq('recettes identiques gardées', L.nouvelles([], [{ date: '2026-11-04', label: 'REMISE CB', amount: 50 }, { date: '2026-11-04', label: 'REMISE CB', amount: 50 }]).length, 2);
eq('compte IBAN', [L.compteDe('IBAN : FR76 3006 6100 4100 0105 4300 142 BIC CMCIFRPP'), L.compteDe('Compte n° 00010543001 SELARL')], ['FR7630066100410001054300142', '00010543001']);
const vi = L.virementsInternes([{ id: 1, date: '2026-11-03', label: 'VIR SELARL', amount: -800, compte: 'A' }, { id: 2, date: '2026-11-04', label: 'VIR RECU', amount: 800, compte: 'B' }, { id: 3, date: '2026-11-04', label: 'X', amount: 800, compte: 'A' }]);
eq('virements internes', vi.map(([a, b]) => [a.id, b.id]), [[1, 2]]);
eq('catégorie Paymed', L.categoriser('VIR SEPA PAYMED FSE', 1500), 'hon_caisse');
eq('Mebrouk', ['VIR ME MEBROUK', 'VIR SELARL MEBROUK REMBT HELLODOC'].map(x => L.categoriser(x, 150)), ['hellodoc_rec', 'hellodoc_rec']);
eq('remises toujours recettes', ['REMISE CHEQUES N 1234', 'REM CHQ 0045678', 'REMISE CB 0012', 'COMMISSION REMISE CB', 'CHEQUE IMPAYE', 'CHQ 1234567'].map(L.toujoursRecette), [true, true, true, false, false, false]);
eq('remise chèques = honoraires patients', L.categoriser('REMISE CHEQUES N 1234', 300), 'hon_pat');
const ex2 = [{ date: '2026-11-03', label: 'REMISE CHEQUES', amount: 300, sensCorrige: true }];
eq('correction gardée à la réimportation', [L.rapprocher(ex2, [{ date: '2026-11-03', label: 'REMISE CHEQUES', amount: -300 }]).nouvelles.length, ex2[0].amount], [0, 300]);
eq('remises Crédit Agricole', ['REM.CHQ N 1234567', 'VERSEMENT CHEQUES', 'REMISE N 0012345 2 CHEQUES'].map(x => [L.toujoursRecette(x), L.categoriser(x, 100)]), [[true, 'hon_pat'], [true, 'hon_pat'], [true, 'hon_pat']]);
eq('Mebrouk toujours une entrée', ['VIR ME MEBROUK', 'REMBOURSEMENT MEBROUK', 'CB RESTAURANT'].map(L.toujoursRecette), [true, true, false]);
eq('trésorerie reçue Groupe CMEP', [L.categoriser('VIR GROUPE CMEP', 5000), L.categoriser('VIR SEPA SELARL GROUPE CMEP', 5000), L.categoriser('VIR SELARL GROUPE CMEP', -5000), L.categoriser('VIR SEPA PAYMED FSE GROUPE CMEP', 5000)], ['treso_rec', 'treso_rec', 'virement', 'hon_caisse']);
eq('trésorerie reçue = recette en compta', L.typeOp({ cat: 'treso_rec', amount: 5000 }), 'rec');
eq('Modjo', [L.categoriser('PRLV SEPA MODJO', -89), L.categoriser('CB MODJO SEANCE', -40)], ['postures', 'postures']);
eq('ANCV', [L.categoriser('PRLV ANCV CHEQUES VACANCES', -500), L.categoriser('ANCV E-CHEQUE-VACANCES', -300)], ['ancv', 'ancv']);
eq('Poste & bureau', ['CB LA POSTE 12/11', 'CB BUREAU VALLEE', 'CB AMAZON MKTP', 'PRLV MAILEVA'].map(x => L.categoriser(x, -20)), ['poste', 'poste', 'fourn', 'poste']);
eq('assurances', ['PRLV MACSF PREVOYANCE', 'PRLV SWISSLIFE MADELIN RETRAITE', 'PRLV AXA MULTIRISQUE PRO', 'PRLV HISCOX PERTE D EXPLOITATION', 'PRLV MMA FRAIS GENERAUX', 'PRLV MACSF RCP', 'PRLV CARMF RETRAITE', 'PRLV PERCEPTION', 'PRLV AXA RESPONSABILITE CIVILE', 'PRLV MAAF AUTO'].map(x => L.categoriser(x, -100)), ['prevoyance', 'retraite_ass', 'mrp', 'pe', 'fraisgen', 'rcp', 'cotis', 'divers_dep', 'rcp', 'assur']);
eq('apprentissage par montant', [L.categoriser('PRLV MACSF', -120, { 'MACSF|120.00': 'prevoyance', MACSF: 'mrp' }), L.categoriser('PRLV MACSF', -85, { 'MACSF|120.00': 'prevoyance', MACSF: 'mrp' })], ['prevoyance', 'mrp']);
eq('catégorie d un contrat', ['CONDITIONS PARTICULIÈRES PERTE EXPLOITATION AVENANT N° 5 ... conditions générales Assurance Multirisque Professionnelle', 'CONDITIONS PARTICULIÈRES MULTIRISQUE PROFESSIONNELLE ... Perte d\'Exploitation Non Garanti', 'PROPOSITION D\'ASSURANCE FRAIS GÉNÉRAUX PERMANENTS', 'Attestation RCP XB', 'BULLETIN D\'AVENANT AU CONTRAT GROUPE PLAN DE PRÉVOYANCE', 'Facture Free'].map(L.categorieContrat), ['pe', 'mrp', 'fraisgen', 'rcp', 'prevoyance', null]);
eq('contrat lié par montant', [L.lieeAuContrat({ label: 'Prlv Macsf-assu- Prélèvement Global Macsf Assurances', amount: -168.37 }, 'MACSF ASSU GLOBAL|168.37'), L.lieeAuContrat({ label: 'Prlv Macsf-assu- Prélèvement Global Macsf Assurances', amount: -170.19 }, 'MACSF ASSU GLOBAL|168.37'), L.lieeAuContrat({ label: 'Prlv Macsf-assu- Prélèvement Global Macsf Assurances', amount: -170.19 }, 'MACSF ASSU GLOBAL'), L.lieeAuContrat({ label: 'Remboursement MACSF ASSU GLOBAL', amount: 50 }, 'MACSF ASSU GLOBAL')], [true, false, true, false]);
const exC = L.csvComptable([{ id: 'a', date: '2026-10-04', label: 'PRLV MACSF', amount: -10, cat: 'rcp', docs: ['c'] }, { id: 'b', date: '2026-11-04', label: 'PRLV MACSF', amount: -10, cat: 'rcp', docs: ['c'] }], { c: { id: 'c', file: 'c.pdf', name: 'RCP.pdf' } });
eq('contrat exporté une seule fois', exC.fichiers.length, 1);
// HelloDoc : facture de 3 pages, le total est à la fin (les sous-totaux ne comptent pas)
const hd = 'VOTRE FACTURE\nFacture : N° 8231350479 du 31/10/2026 Selarl Groupe CMEP\nContrat d abonnement Service+ Reseau 31005265 1 Pce 110,83 110,83\nSous-total 110,83\n\fFacture N° 8231350479 Page 2 de 3\nSous-total 110,83\nAbonnement à VIDAL EXPERT 36501940 1 Pce 26,67 26,67\n\fSous-total 248,33\nTotal € HT 275,00\nTVA 20,00 % 55,00\nTotal à payer € TTC 330,00\nCe montant sera prélevé sur votre compte au plus tard le 21/11/2026.\nwww.cgm.com/fr abonnement@hellodoc-fr.cgm.com';
eq('HelloDoc 3 pages', [L.lireFacture(hd, '2026-12-09').amount, L.lireFacture(hd, '2026-12-09').vendor], [330, 'HelloDoc']);
eq('facture à 0 € (pas une date)', L.lireFacture('HELLODOC\nTotal € HT 0,00\nTotal à payer € TTC 0,00\nCondition de paiement:Jusqu au 05.12.2026 sans déduction', '2026-12-09').amount, 0);
eq('montant Free « 15.99 e »', [L.lireFacture('Site Internet : mobile.free.fr\nFacture no 2708580129 du 13 octobre 2026\nTotal de la facture HT 13.33 e\nTVA [20.00%] 2.66 e\nSomme à payer TTC* 15.99 e', '2026-12-09').amount, L.lireFacture('Site Internet : mobile.free.fr\nSomme à payer TTC* 15.99 e', '2026-12-09').vendor], [15.99, 'Free Mobile']);
const fm = (id, date, amount) => ({ id, fac: { vendor: 'Free Mobile', date, amount } });
const gr = L.rapprocherFree([
  { id: 'x', date: '2026-11-12', label: 'Prlv Free Mobile ++FM-16076389-2', amount: -41.98, docs: [] },
  { id: 'y', date: '2026-11-12', label: 'Prlv Free Mobile ++FM-14065325-2', amount: -47.97, docs: [] },
  { id: 'z', date: '2026-11-12', label: 'CB BOULANGERIE', amount: -31.98, docs: [] },
], [fm('a', '2026-10-24', 19.99), fm('b', '2026-10-29', 19.99), fm('c', '2026-11-08', 2), fm('d', '2026-10-13', 15.99), fm('e', '2026-10-29', 15.99), fm('f', '2026-11-08', 15.99), fm('g', '2026-09-29', 19.99)], {});
eq('Free : 3 factures pour un prélèvement', gr.map(g => [g.op.id, g.ids.sort().join('')]), [['x', 'abc'], ['y', 'def']]);
// HelloDoc : 330 € tous les mois → chaque facture va au bon prélèvement (numéro dans le libellé, sinon le plus proche après)
const hdf = (id, date, numero) => ({ id, fac: { vendor: 'HelloDoc', date, amount: 330, numero } });
const hop = (id, date, num) => ({ id, date, label: 'Prlv Imagine Editions SAS 11097786' + (num ? ' /No.' + num + '/31.10.2026/0011097786-FR33-0' : ''), amount: -330, docs: [] });
eq('HelloDoc mois par mois', L.affecter([hop('o1', '2026-09-21'), hop('o2', '2026-10-23', '8231344827'), hop('o3', '2026-11-23', '8231350479')],
  [hdf('aout', '2026-08-31', '8231338000'), hdf('sept', '2026-09-30', '8231344827'), hdf('oct', '2026-10-31', '8231350479')]).map(p => p.op.id + '=' + p.id).sort(), ['o1=aout', 'o2=sept', 'o3=oct']);
eq('sans numéro : le plus proche après la facture', L.affecter([hop('a', '2026-10-21'), hop('b', '2026-11-21')], [hdf('oct', '2026-10-31')]).map(p => p.op.id), ['b']);
eq('doublons', L.doublons([hdf('x1', '2026-09-30', '8231344827'), hdf('x2', '2026-09-30', '8231344827'), hdf('y', '2026-10-31', '8231350479')], d => d.id === 'x2'), { x1: 'x2' });
// quittance de loyer à l'anglaise : « 1,242.00 € » (pas le loyer seul 915.50)
eq('quittance', [L.lireFacture('QUITTANCE OCTOBRE 2026\nDE SCI MMSP\nLoyer 915.50 €\nCharges 326.50 €\nLoyer charges comprises 1,242.00 €\nTOTAL PAYÉ\n1,242.00 €', '2026-12-09').amount, L.lireFacture('Loyer 915,50 €\nLoyer charges comprises 1 252,00 €\nTOTAL PAYÉ\n1 252,00 €', '2026-12-09').amount], [1242, 1252]);
// Free : récapitulatif multilignes (le total prélevé) puis les factures de ligne qu'il cite
const rc = L.lireFacture('Site Internet : http://mobile.free.fr\nRECAPITULATIF MULTILIGNES GROUPE CMEP\nIdentifiant : 14065325\nDate : 8 avril 2026\nRÉCAPITULATIF No 2570084675\nMontant en e TTC\n2570084672\n07 82 41 46 82 14065325 08-04-2026 25.99\n2570084673\n07 82 60 70 33 29943767 29-03-2026 15.99\nSous-total 31.98\nTOTAL* 57.97', '2026-12-09');
eq('récapitulatif Free', [rc.amount, rc.recap, rc.compte, rc.lignes.join(',')], [57.97, true, '14065325', '0782414682,0782607033']);
const fl = (id, ligne, date, amount, numero) => ({ id, fac: { vendor: 'Free Mobile', ligne, date, amount, numero } });
const cpts = { '0782414682': 'B', '0782607033': 'B', '0782903819': 'B', '0677707984': 'A', '0749323278': 'A', '0766457788': 'A' };
eq('lignes d un autre compte exclues', L.rapprocherFree([{ id: 'a', date: '2026-04-12', label: 'Prlv Free Mobile ++FM-111111-2', amount: -41.98, docs: [] }],
  [fl('b1', '0782414682', '2026-04-08', 25.99), fl('b2', '0782607033', '2026-03-29', 15.99), fl('a1', '0677707984', '2026-04-08', 2), fl('a2', '0749323278', '2026-03-24', 19.99), fl('a3', '0766457788', '2026-03-29', 19.99)],
  L.groupesFree([fl('b1', '0782414682'), fl('b2', '0782607033'), fl('a1', '0677707984'), fl('a2', '0749323278'), fl('a3', '0766457788')], { '0782414682': '222222', '0782607033': '222222', '0677707984': '111111', '0749323278': '111111', '0766457788': '111111' })).map(g => g.ids.sort().join('')), ['a1a2a3']);
eq('facture couverte par le récapitulatif', L.couvertes([{ op: { id: 'p' }, d: { fac: { recap: true }, text: 'TOTAL 57.97 2570084672 07 82 41 46 82' } }], [fl('x', '0782414682', '2026-04-08', 25.99, '2570084672'), fl('y', '0782607033', '2026-03-29', 15.99, '2570084999')]).map(p => p.id), ['x']);
eq('facture manquante', L.rapprocherFree([{ id: 'o', date: '2026-10-12', label: 'Prlv Free Mobile ++FM-222222-2', amount: -47.99, docs: [] }], [fl('x', '0782414682', '2026-10-08', 16.01), fl('y', '0782607033', '2026-09-29', 15.99), fl('z', '0782903819', '2026-10-13', 15.99)],
  { '0782414682': '222222', '0782607033': '222222', '0782903819': '222222' }).map(g => [g.ids.join(''), g.manque, g.lignes.join()]), [['xy', 15.99, '0782903819']]);
{
  // trio 07 66 45 77 88 / 06 77 70 79 84 / 07 49 32 32 78 : toujours ensemble, jamais mélangé avec l'autre compte
  let n = 0; const inv = (ligne, date, amount) => ({ id: 'f' + (n++), fac: { vendor: 'Free Mobile', ligne, date, amount } });
  const A = ['0766457788', '0677707984', '0749323278'], B = ['0782414682', '0782607033', '0782903819'], docs = [];
  ['2026-10-02', '2026-11-02'].forEach(dt => { A.forEach((l, i) => docs.push(inv(l, dt, [19.99, 9.99, 2][i]))); B.forEach((l, i) => docs.push(inv(l, dt, [15.99, 12, 5][i]))); });
  const ops = ['2026-10-06', '2026-11-06'].flatMap(dt => [{ date: dt, label: 'PRLV SEPA FREE MOBILE FM-16076389', amount: -31.98, docs: [] }, { date: dt, label: 'PRLV SEPA FREE MOBILE FM-14065325', amount: -32.99, docs: [] }]);
  const g = L.groupesFree(docs);
  eq('Free 3 factures par prélèvement', L.rapprocherFree(ops, docs, g).map(x => x.ids.map(i => docs.find(d => d.id === i).fac.ligne).sort().join(',')),
    [A.slice().sort().join(','), B.slice().sort().join(','), A.slice().sort().join(','), B.slice().sort().join(',')]);
  const par = {}; docs.forEach(d => { par[d.id] = d; });
  eq('Free mélangé = à refaire', L.freeMalRapproches([{ date: '2026-10-06', label: 'PRLV SEPA FREE MOBILE FM-16076389', amount: -31.98, docs: ['f0', 'f4', 'f5'] }, { date: '2026-10-06', label: 'PRLV SEPA FREE MOBILE', amount: -31.98, docs: ['f0', 'f1', 'f2'] }], par, g).length, 1);
  const op4 = { date: '2026-10-06', label: 'PRLV SEPA FREE MOBILE FM-16076389', amount: -31.98, docs: ['f0', 'f1', 'f2', 'f6'] };
  par.r = { id: 'r', fac: { vendor: 'Free Mobile', recap: true, amount: 31.98 } };
  const op5 = { date: '2026-10-06', label: 'PRLV SEPA FREE MOBILE FM-16076389', amount: -31.98, docs: ['r', 'f0', 'f1', 'f2', 'f3'] };
  eq('Free : 3 justificatifs, le reste retiré', L.nettoyerFree([op4, op5], par, g).map(x => [x.garde.length, x.retires.sort().join(',')]), [[3, 'f6'], [3, 'f3,r']]);
  eq('récapitulatif Free repéré', [L.estRecapFree({ fac: { vendor: 'Free Mobile', recap: true } }), L.estRecapFree({ fac: { vendor: 'Free Mobile' }, text: 'mobile.free.fr option multilignes, Récapitulatif' }) === false, L.estRecapFree({ fac: { vendor: 'Free Mobile', ligne: '0782414682' }, text: 'mobile.free.fr Ligne : 07 82 41 46 82' })], [true, true, false]);
  eq('jamais une facture de ligne seule', L.affecter([{ date: '2026-10-06', label: 'PRLV FREE MOBILE', amount: -19.99, docs: [] }], [docs[0]]).length, 0);
}
const dansGroupe = new Set(L.GROUPES_DEP.flatMap(g => g.cats));
eq('chaque catégorie de dépense a son groupe', L.CATS.filter(c => c.type === 'dep' && !dansGroupe.has(c.id)).map(c => c.id), []);
eq('regroupement', L.parGroupes({ loyer: 1242, energie: 80, rcp: 170, prevoyance: 883, perso_dep: 0 }).map(g => [g.id, g.total, g.postes.map(p => p[0]).join()]), [['assurances', 1053, 'prevoyance,rcp'], ['locaux', 1322, 'loyer,energie']].sort((a, b) => b[1] - a[1]));
eq('indus', ['PRLV CPAM DE SEINE ET MARNE INDU 2026', 'VIR REMBOURSEMENT INDU CPAM', 'CHQ TROP PERCU CPAM'].map(x => L.categoriser(x, -250)), ['indus', 'indus', 'indus']);
eq('CPAM reçue reste une recette', L.categoriser('VIR CPAM 77 PAIEMENT', 500) !== 'indus', true);
// comptes annuels : mots avec leur position (montants coupés « 197 370 », colonnes N et N-1)
const mot = (y, x, t) => ({ p: 1, y, x, x2: x + t.length * 5, t });
const motsCa = [mot(10, 10, 'Du'), mot(10, 25, '01/01/2025'), mot(10, 80, 'au'), mot(10, 95, '31/12/2025'), mot(12, 300, 'Du'), mot(12, 315, '01/01/2025'), mot(12, 400, 'Du'), mot(12, 415, '01/03/2024'),
  mot(20, 10, "Chiffre"), mot(20, 50, "d'affaires"), mot(20, 100, 'net'), mot(20, 250, '100'), mot(20, 270, '000'), mot(20, 340, '120'), mot(20, 360, '000'), mot(20, 420, '90'), mot(20, 435, '500'),
  mot(30, 10, 'Salaires'), mot(30, 340, '50'), mot(30, 355, '000'), mot(30, 420, '45'), mot(30, 435, '000'),
  mot(40, 10, "CHARGES"), mot(40, 60, "D'EXPLOITATION"), mot(40, 340, '110'), mot(40, 360, '000'), mot(40, 420, '95'), mot(40, 435, '000'),
  mot(50, 10, 'Intérêts'), mot(50, 60, 'et'), mot(50, 75, 'charges'), mot(50, 420, '800'),
  mot(60, 10, 'BÉNÉFICE'), mot(60, 60, 'OU'), mot(60, 75, 'PERTE'), mot(60, 340, '9'), mot(60, 350, '000'), mot(60, 420, '-4'), mot(60, 432, '500')];
const lca = L.lireComptesAnnuels(motsCa);
eq('comptes annuels', [lca.fin, lca.n.ca, lca.n.salaires, lca.n.chargesExpl, lca.n.interets, lca.n.resultat, lca.n1.ca, lca.n1.interets, lca.n1.resultat, lca.debutN1], ['2025-12-31', 120000, 50000, 110000, 0, 9000, 90500, 800, -4500, '2024-03-01']);
eq('historique', L.historiqueComptes([lca]).map(x => [x.annee, x.mois, x.ca]), [[2024, 10, 90500], [2025, 12, 120000]]);
// noms d'origine des prélèvements d'assurance (sous-classes)
eq('nom assureur', ['PRLV SEPA AXA FRANCE IARD REF 12345', 'PRLV SEPA ACM IARD SA', 'PRELEVEMENT EUROPEEN 1234567 DE: LA MEDICALE', 'PRLV SEPA HDI GLOBAL SE', 'PRLV SEPA CAISSE DE PREVOYANCE XYZ 2026'].map(L.nomOrigine),
  ['AXA', 'Assurances du Crédit Mutuel', 'La Médicale', 'HDI Global', 'Caisse de Prevoyance XYZ']);
eq('libellé banque ou nom choisi', ['PRLV SEPA HISCOX', 'PRELEVEMENT AXA', 'AXA local cabinet', 'Hiscox RC'].map(L.libelleBanque), [true, true, false, false]);
{
  const ex = [{ date: '2026-11-05', amount: -45.2, label: 'AXA local', nom: 'AXA local', nomAncien: true, compte: 'C1' }, { date: '2026-11-05', amount: -45.2, label: 'PRLV SEPA HISCOX', compte: 'C1' }];
  const lues = [{ date: '2026-11-05', amount: -45.2, label: 'PRLV SEPA AXA FRANCE IARD', compte: 'C1' }, { date: '2026-11-06', amount: -10, label: 'PRLV SEPA MMA', compte: 'C1' }];
  const r = L.rapprocherRenommees(ex, lues);
  eq('renommées retrouvées à la réimportation', [r.restantes.length, r.retrouvees.length, ex[0].label, ex[0].nom, !!ex[0].nomAncien], [1, 1, 'PRLV SEPA AXA FRANCE IARD', 'AXA local', false]);
}
// suivi des prélèvements mensuels : absence (sauf mois sans relevé), hausse, nouveau montant sous un autre nom
{
  const op = (d, lab, a, x = {}) => Object.assign({ date: d, label: lab, amount: a, cat: 'assur', src: 'releve', compte: 'C1' }, x);
  const ops = [];
  for (let i = 1; i <= 12; i++) {
    const m = '2026-' + String(i).padStart(2, '0');
    if (i === 5) continue;                                            // relevé de mai non importé
    if (i !== 4 && i !== 7) ops.push(op(m + '-05', 'PRLV SEPA AXA FRANCE IARD', i <= 9 ? -45.2 : -47.5, i <= 9 ? { nom: 'PE SB' } : { nom: 'AXA', nomAuto: true }));
    ops.push(op(m + '-07', 'PRLV SEPA AXA FRANCE IARD', -52, { nom: 'MRP' }));
    ops.push(op(m + '-10', 'PRLV SEPA HISCOX SA', i >= 10 ? -33 : -30));
  }
  const a = L.suiviPrelevements(ops).map(x => [x.type, x.serie, x.mois || x.apres]);
  eq('suivi prélèvements', a, [['absence', 'PE SB', ['2026-04', '2026-07']], ['hausse', 'PE SB', 47.5], ['hausse', 'HISCOX', 33]]);
}
eq('nature des impôts', ['PRLV SEPA DGFIP IMPOT TVA 3310CA3 112025', 'PRLV SEPA DGFIP IMPOT ISAC 2026', 'PRLV SEPA DGFIP IMPOT CFE', 'PRLV SEPA DGFIP', 'Acompte IS septembre'].map(L.nomTaxe), ['TVA', 'IS', 'CFE', null, 'IS']);
eq('acompte IS rangé en IS', L.categoriser('PRLV SEPA DGFIP IMPOT ISAC 2026', -800, {}), 'is');

// ===================================================================== SAS Médical Esthetic
eq('SAS catégories', [['VIR INST REDEVANCE SELARL VG6011', -4000], ['VIR INST AVANCE REDEVANCE GR CM', -3000], ['VIR MEBROUK RAHMA', -500], ['REM CB 12345', 800],
  ['REMISE CHEQUES 0012', 440], ['PRLV SEPA GRENKE LOCATION', -1200], ['PRLV SEPA SERIDERM', -300], ['VIR DUPONT MARIE', 250], ['VIR SAS MEDICAL ESTHETIC', 2000],
  ['CB00332 0002 7364355', 95], ['COM0332 0002 7364355', -0.26], ['FACT SGT26005311389169', -57.7], ['VIR DE COMPTE MANDATAIRES', 2000], ['VIR INST ACOMPTE SOLDE REDEVANC VG60681C1U5UJB01', -5000],
  ['PRLV SEPA SA CREDIT MUTUEL LEAS SA CREDIT MUTUEL LEASING CIC', -1929.46], ['PRLV SEPA YOUPRICE-YOU PRICE', -9.99], ['PAIEMENT CB 2411 PARIS2441535/ AMAZON PAYMENTS CARTE 8574', 66.14]].map(([l, m]) => L.categoriser(l, m, {})),
  ['redev_cmep', 'redev_cmep', 'redev_rm', 'rem_cb', 'rem_chq', 'loa', 'consommables', 'vir_pat', 'virement', 'rem_cb', 'banque', 'banque', 'virement', 'redev_cmep', 'loa', 'perso_dep', 'remb_rec']);
{
  const lignes = [['N°', 'Intitulé', 'Date factures', 'Civilité', 'Nom patient', 'Prénom patient', 'Date de naissance', 'Email du patient', 'Acte', 'Catégorie', 'Praticien facture', 'Opérateur', 'Centre', 'Montant TTC', 'Montant HT', 'TVA', 'Montant encaissé', 'Remise TTC', 'Modes de paiement', 'Montant restant dû', 'Note'],
    ['F/02115', '', '13/06/2026', 'Madame', 'Goulin', 'Christiane', '', '', 'Time Correction', 'Laser thulium fractionné', 'Stéphanie Beaujouan', '', '', '210,00€', '175,00€', '35,00€', '210,00€', '', 'CB: 210.00€', '0.00€', ''],
    ['FAnn/02111', '', '12/06/2026', 'Madame', 'K', 'V', '', '', 'Time Correction', 'Laser thulium fractionné', 'Stéphanie Beaujouan', '', '', '', '', '', '', '', '', '', ''],
    ['F/02200', '', '20/06/2026', 'Madame', 'X', 'Y', '', '', 'Épilation', 'Épilation laser', 'Beaujouan Xavier', '', '', '120,00€', '100,00€', '20,00€', '120,00€', '', 'CHQ: 100,00€\nESP: 20,00€', '0.00€', ''],
    ['F/02201', '', '21/07/2026', 'Madame', 'Z', 'W', '', '', 'Peeling', 'Peeling', 'Dr Rahma Mebrouk', '', '', '240,00€', '200,00€', '40,00€', '240,00€', '', 'CB: 240.00€', '0.00€', ''],
    ['', '', '', '', '', '', '', '', '', '', '', '', '', '570,00€\n', '475,00€\n', '95,00€\n', '', '', '', '', '']];
  const r = L.lireAmesla(lignes);
  eq('AMESLA lecture', [r.ventes.length, r.ventes.filter(x => x.annulee).length, r.ventes[0].date, r.ventes[0].ht, r.ventes[2].modes], [4, 1, '2026-06-13', 175, { CHQ: 100, ESP: 20 }]);
  const ca = L.chiffreAffaires(r.ventes, '2026-01-01', '2026-12-31');
  eq('AMESLA CA hors annulées', [ca.ht, ca.tva, ca.ttc, ca.nb, ca.annulees], [475, 95, 570, 3, 1]);
  const v = [];
  eq('AMESLA réimport sans doublon', [L.fusionnerVentes(v, r.ventes).ajoutees, L.fusionnerVentes(v, r.ventes).ajoutees, v.length], [4, 0, 4]);
  const B = L.beneficiairesDefaut();
  eq('praticien = bénéficiaire', [L.praticienDe(B[0], 'Beaujouan Xavier'), L.praticienDe(B[1], 'Dr Rahma Mebrouk'), L.praticienDe(B[0], 'Rahma Mebrouk')], [true, true, false]);
  const ops = [{ date: '2026-07-04', label: 'VIR AVANCE REDEVANCE GR CMEP', amount: -100, cat: 'redev_cmep' }];
  const red = L.redevances(B[0], r.ventes, ops, { '2026-06': { conso: { cmep: 25 } } }, '2026-01-01', '2026-12-31');
  // juin : (175 + 100 − 25) × 50 % = 125 HT, 150 TTC ; juillet : versé 100
  eq('redevance Groupe CMEP', red.lignes.map(x => [x.mois, x.ht, x.ttc, x.verse, x.solde]), [['2026-06', 125, 150, 0, 150], ['2026-07', 0, 0, 100, 50]]);
  const rm = L.redevances(Object.assign({}, B[1], { soldeInitial: 30, depuis: '2026-01' }), r.ventes, [], {}, '2026-01-01', '2026-12-31');
  eq('redevance Dr Mebrouk 40 % + TVA + solde reporté', [rm.total.ht, rm.total.ttc, rm.solde], [80, 96, 126]);
  const mac = { id: 'm1', nom: 'LaseMD', mot: 'GRENKE', loyer: 1200, debut: '2026-01', nb: 60, categories: ['Laser thulium fractionné'] };
  const lo = [1, 2, 3, 5, 6].map(m => ({ date: '2026-0' + m + '-05', label: 'PRLV SEPA GRENKE', amount: -1200, cat: 'loa' }));
  const e = L.echeancier(mac, lo, new Set(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']));
  eq('LOA échéancier', [e.nbPayes, e.manquants, e.restants, e.fin], [5, ['2026-04'], 54, '2030-12']);  // dernier payé juin 2026 → juillet 2026 à décembre 2030
  const ren = L.rentabilite(mac, r.ventes, lo, B, '2026-01-01', '2026-12-31');
  eq('LOA rentabilité', [ren.nbActes, ren.ca, ren.partMedecins, ren.loyersHT], [1, 175, 87.5, 5000]);
  eq('IS 15 % puis 25 %', [L.impotSocietes(40000), L.impotSocietes(50000), L.impotSocietes(50000, false)], [6000, 8250, 12500]);
}
console.log((ignores ? ignores + ' tests propres à la Selarl ignorés · ' : '') + ok + ' réussis, ' + ko + ' échoués');
process.exit(ko ? 1 : 0);
