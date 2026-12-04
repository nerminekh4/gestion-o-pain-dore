/* ================= CALCULS (fonctions sans affichage) ================= */
const UNITES = {g:['g',1],kg:['g',1000],ml:['ml',1],cl:['ml',10],l:['ml',1000],'pièce':['pièce',1]};

function vide(){
  return {ingredients:[],produits:[],reglages:{tauxHoraire:'',coutFour:'',heuresMois:'',charges:[],marge:'',tva:'',arrondi:''}};
}
const num = v => { const n = parseFloat(String(v ?? '').replace(',','.')); return isFinite(n) && n >= 0 ? n : 0; };
const dt = n => n.toLocaleString('fr-FR',{minimumFractionDigits:3,maximumFractionDigits:3}) + ' DT';
const prixDt = n => n == null ? 'choisir une marge' : dt(n);

function prixUnitaire(ing){           // prix pour 1 g, 1 ml ou 1 pièce
  const q = num(ing.qte) * UNITES[ing.unite][1];
  return q ? num(ing.prix) / q : 0;
}
function chargesParHeure(r){
  const total = r.charges.reduce((s,c)=>s+num(c.montant),0);
  return num(r.heuresMois) ? total / num(r.heuresMois) : 0;
}
function calculer(etat, p, t){        // coût d'une taille t du produit p
  const r = etat.reglages;
  const coef = num(t.coef);
  let matieres = 0, manque = false;
  for(const l of p.recette){
    const ing = etat.ingredients.find(i=>i.id===l.ing);
    if(!ing || !prixUnitaire(ing)) { manque = true; continue; }
    matieres += num(l.qte) * prixUnitaire(ing) * coef;
  }
  matieres *= 1 + num(p.perte)/100;
  const travail = num(t.minutes)/60 * num(r.tauxHoraire);
  const four = num(t.four)/60 * num(r.coutFour);
  const charges = num(t.minutes)/60 * chargesParHeure(r);
  const emballage = num(t.emballage);
  const calculable = p.recette.length > 0 && !manque && coef > 0;
  const cout = matieres + travail + four + charges + emballage;
  const saisie = p.marge === '' || p.marge == null ? r.marge : p.marge;
  const aMarge = saisie !== '' && saisie != null;   // aucune marge n’est imposée
  const marge = Math.min(num(saisie), 95);
  const brut = cout / (1 - marge/100) * (1 + num(r.tva)/100);
  const pas = num(r.arrondi);
  const conseille = !aMarge ? null : pas ? Math.ceil(brut/pas - 1e-9)*pas : brut;
  const retenu = num(t.prix);
  const margeReelle = retenu && calculable ? (1 - cout / (retenu/(1+num(r.tva)/100))) * 100 : null;
  return {matieres,travail,four,charges,emballage,cout,conseille,retenu,margeReelle,calculable,manque};
}

/* ---------- compréhension des réponses (écrites ou dictées) ---------- */
const MOTS = {'zéro':0,un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8,neuf:9,dix:10,onze:11,douze:12,quinze:15,vingt:20,trente:30,quarante:40,cinquante:50,soixante:60,cent:100};
function normaliser(txt){
  let s = ' ' + String(txt).toLowerCase().replace(/’/g,"'") + ' ';
  s = s.replace(/(\d)\s*virgule\s*(\d)/g,'$1.$2').replace(/(\d),(\d)/g,'$1.$2');
  s = s.replace(/(^|\s)(zéro|une|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|cinquante|soixante|cent)(?=\s)/g,(m,a,w)=>a+MOTS[w]);
  s = s.replace(/(?:\b1\s+)?\bdemi[- ](kilo|litre)/g,'0.5 $1').replace(/(\d+)\s*(kilos?|kg|litres?|l)\s+et\s+demie?/g,(m,n,u)=>(+n+0.5)+' '+u);
  s = s.replace(/(\d+)\s*(?:dinars?|dt)\s+(?:et\s+)?(\d{1,3})(?:\s*millimes?)?(?=\s)/g,(m,d,mil)=>String(+d + (+mil)/1000));
  s = s.replace(/(\d+)\s*millimes?/g,(m,n)=>String(+n/1000));
  return s.trim();
}
function lireNombre(txt){
  const s = normaliser(txt);
  if(/^(rien|aucun|aucune|non|pas de)\b/.test(s)) return 0;
  const m = s.match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}
function lireDuree(txt){              // en minutes : "45", "1 heure 30", "une demi-heure"
  const s = normaliser(txt).replace(/(?:\b1\s+)?\bdemi[- ]?heure/,'30 minutes');
  const h = s.match(/(\d+(?:\.\d+)?)\s*(?:heures?|h)(?![a-zà-ÿ])\s*(et demie?|(?:et\s+)?\d+)?/);
  if(!h) return lireNombre(s);
  const reste = !h[2] ? 0 : /demi/.test(h[2]) ? 30 : +h[2].match(/\d+/)[0];
  return +h[1]*60 + reste;
}
function lireQuantite(txt){           // "250 g", "1,5 kilo", "3 oeufs"
  const s = normaliser(txt);
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kilogrammes?|kilos?|kg|grammes?|gr|g|millilitres?|ml|centilitres?|cl|litres?|l|pièces?|unités?|oeufs?|œufs?)?(?![a-zà-ÿ])/);
  if(!m) return null;
  const u = m[2] || '';
  const unite = /^(kilo|kg)/.test(u)?'kg' : /^(g|gr|gramme)/.test(u)?'g' : /^(ml|milli)/.test(u)?'ml'
    : /^(cl|centi)/.test(u)?'cl' : /^(l$|litre)/.test(u)?'l' : u?'pièce':'';
  return {qte:parseFloat(m[1]),unite};
}
function lireAchat(txt){              // "25 kg à 40 dinars"
  const m = normaliser(txt).match(/^(.*?)\s+(?:à|a|pour|=|coûte|coute)\s+(.*)$/);
  if(!m) return null;
  const q = lireQuantite(m[1]), prix = lireNombre(m[2]);
  if(!q || !q.qte || !prix) return null;
  return {qte:q.qte,unite:q.unite||'pièce',prix};
}

