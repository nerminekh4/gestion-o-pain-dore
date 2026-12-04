/* ================= ASSISTANT INTELLIGENT ET VÉRIFICATION =================
   L'IA ne fait que comprendre les phrases et remplir un "brouillon".
   Les calculs sont faits par calcul.js, et rien n'est enregistré sans accord. */

const copie = o => JSON.parse(JSON.stringify(o));
const nombre = v => v === null || v === undefined || v === '' || !isFinite(parseFloat(String(v).replace(',','.'))) ? null : num(v);
const brouillonVide = () => ({produit:null,ingredients:[],charges:[],reglages:{}});

/* la réponse de l'IA est remise en forme avant usage */
function propre(b){
  const liste = v => Array.isArray(v) ? v.filter(x=>x && typeof x === 'object') : [];
  const p = b.produit && typeof b.produit === 'object' ? {...b.produit,recette:liste(b.produit.recette),tailles:liste(b.produit.tailles)} : null;
  return {produit:p,ingredients:liste(b.ingredients),charges:liste(b.charges),reglages:b.reglages||{}};
}

/* applique le brouillon sur une COPIE des données */
function appliquer(base, b){
  const E = copie(base), problemes = [];
  const chercher = nom => E.ingredients.find(i=>cle(i.nom)===cle(String(nom)));
  for(const i of b.ingredients || []){
    if(!i.nom) continue;
    const unite = UNITES[i.unite] ? i.unite : null;
    let x = chercher(i.nom);
    if(!x){ x = {id:uid(),nom:String(i.nom),qte:'',unite:unite||'kg',prix:''}; E.ingredients.push(x); }
    if(unite) x.unite = unite;
    if(nombre(i.qte) !== null) x.qte = nombre(i.qte);
    if(nombre(i.prix) !== null) x.prix = nombre(i.prix);
  }
  for(const c of b.charges || []){
    if(!c.nom || nombre(c.montant) === null) continue;
    const deja = E.reglages.charges.find(x=>cle(x.nom)===cle(String(c.nom)));
    if(deja) deja.montant = nombre(c.montant); else E.reglages.charges.push({nom:String(c.nom),montant:nombre(c.montant)});
  }
  for(const k of ['tauxHoraire','coutFour','heuresMois','marge','tva','arrondi'])
    if(nombre((b.reglages||{})[k]) !== null) E.reglages[k] = nombre(b.reglages[k]);

  let produit = null;
  const d = b.produit;
  if(d && d.nom){
    const i = E.produits.findIndex(p=>cle(p.nom)===cle(String(d.nom)));
    const ancien = i >= 0 ? E.produits[i] : null;
    produit = ancien ? copie(ancien) : {id:uid(),nom:String(d.nom),categorie:CATEGORIES[0],parts:'',perte:'',marge:'',recette:[],tailles:[]};
    if(CATEGORIES.includes(d.categorie)) produit.categorie = d.categorie;
    for(const k of ['parts','perte','marge']) if(nombre(d[k]) !== null) produit[k] = nombre(d[k]);
    if((d.recette||[]).length){
      produit.recette = d.recette.filter(l=>l.nom).map(l=>{
        let x = chercher(l.nom);
        const u = UNITES[l.unite] ? l.unite : null;
        if(!x){ x = {id:uid(),nom:String(l.nom),qte:'',unite:u?UNITES[u][0]:'g',prix:''}; E.ingredients.push(x); }
        let q = nombre(l.qte);
        if(q !== null && u){
          if(UNITES[u][0] !== UNITES[x.unite][0]){ problemes.push(`« ${x.nom} » est acheté en ${x.unite} mais utilisé en ${u} : précisez la quantité.`); q = null; }
          else q = q * UNITES[u][1];
        }
        return {ing:x.id,qte:q===null?'':q};
      });
    }
    if((d.tailles||[]).length || !produit.tailles.length){
      const liste = (d.tailles||[]).length ? d.tailles : [{parts:produit.parts}];
      produit.tailles = liste.map((t,n)=>{
        const parts = nombre(t.parts) ?? '';
        const avant = (ancien?.tailles||[]).find(a=>num(a.parts)===num(parts)) || {};
        const val = k => nombre(t[k]) ?? avant[k] ?? '';
        const coef = parts !== '' && num(produit.parts) ? Math.round(num(parts)/num(produit.parts)*1000)/1000 : (avant.coef ?? '');
        return {nom:t.nom || avant.nom || (parts!==''?parts+' parts':'Taille '+(n+1)),parts,coef,minutes:val('minutes'),four:val('four'),emballage:val('emballage'),prix:val('prix')};
      });
    }
    delete produit.verifie;
    if(i >= 0) E.produits[i] = produit; else E.produits.push(produit);
  }
  return {E,produit,problemes};
}

/* ce qui manque : calculé par l'application, pas par l'IA */
function manques(E, p){
  const m = [], g = E.reglages;
  if(!p) return m;
  const vide = v => v === '' || v == null;
  if(!num(p.parts)) m.push('le nombre de parts de la recette');
  if(!p.recette.length) m.push('la liste des ingrédients');
  for(const l of p.recette){
    const x = E.ingredients.find(i=>i.id===l.ing);
    if(vide(l.qte)) m.push('la quantité de '+x.nom);
    if(!prixUnitaire(x)) m.push('le prix d’achat de '+x.nom);
  }
  if(p.tailles.some(t=>!num(t.parts))) m.push('le nombre de parts de chaque taille');
  if(p.tailles.some(t=>vide(t.minutes))) m.push('le temps de travail');
  if(p.tailles.some(t=>vide(t.four))) m.push('le temps de four (0 si aucun)');
  if(p.tailles.some(t=>vide(t.emballage))) m.push('le coût de l’emballage (0 si aucun)');
  if(vide(g.tauxHoraire)) m.push('le coût d’une heure de travail');
  if(p.tailles.some(t=>num(t.four)) && vide(g.coutFour)) m.push('le coût d’une heure de four');
  if(!g.charges.length) m.push('les charges fixes du mois');
  else if(!num(g.heuresMois)) m.push('les heures de production par mois');
  if(vide(p.marge) && vide(g.marge)) m.push('la marge voulue');
  return m;
}

function recapitulatif(b){
  const {E,produit:p,problemes} = appliquer(S,b);
  let h = '<div class="bulle bot"><b>Récapitulatif à vérifier</b>';
  const g = b.reglages || {};
  const noms = {tauxHoraire:'Heure de travail (DT)',coutFour:'Heure de four (DT)',heuresMois:'Heures de production par mois',marge:'Marge générale (%)',tva:'TVA (%)',arrondi:'Arrondi (DT)'};
  const lignes = [];
  for(const c of b.charges||[]) lignes.push(`Charge ${c.nom} : ${c.montant} DT par mois`);
  for(const k in noms) if(nombre(g[k]) !== null) lignes.push(`${noms[k]} : ${g[k]}`);
  for(const i of b.ingredients||[]) lignes.push(`Achat ${i.nom} : ${i.qte ?? '?'} ${i.unite ?? ''} à ${i.prix ?? '?'} DT`);
  if(lignes.length) h += '\n' + lignes.map(l=>'• '+esc(l)).join('\n');
  if(p){
    h += `\n\n<b>${esc(p.nom)}</b> (${esc(p.categorie)}), recette pour ${esc(p.parts||'?')} parts`;
    for(const l of p.recette){ const x = E.ingredients.find(i=>i.id===l.ing); h += `\n• ${esc(x.nom)} : ${l.qte===''?'?':esc(l.qte)} ${UNITES[x.unite][0]}`; }
    for(const t of p.tailles){
      const c = calculer(E,p,t);
      h += `\n\n<b>${esc(t.nom)}</b> : travail ${esc(t.minutes===''?'?':t.minutes)} min, four ${esc(t.four===''?'?':t.four)} min, emballage ${esc(t.emballage===''?'?':t.emballage)} DT`
        + (c.calculable ? `\nCoût ${dt(c.cout)} · Prix conseillé ${prixDt(c.conseille)}` : '\nCoût : pas encore calculable');
    }
    const m = manques(E,p);
    if(m.length) h += `\n\n<span class="rouge">Calcul incomplet. Il manque : ${esc(m.join(', '))}.</span>`;
  }
  if(problemes.length) h += `\n<span class="rouge">${esc(problemes.join('\n'))}</span>`;
  return h + `\n</div><div class="rangee"><button class="plein" data-a="confirmer">✔ C’est correct, enregistrer</button><button data-a="corriger">✎ Corriger</button><button class="suppr" data-a="abandonner">Abandonner</button></div>`;
}

function aQuelqueChose(b){
  return b && (b.produit?.nom || b.ingredients?.length || b.charges?.length || Object.values(b.reglages||{}).some(v=>nombre(v)!==null));
}

function confirmer(){
  if(!chat?.brouillon) return;
  const {E,produit} = appliquer(S,chat.brouillon);
  if(produit && !manques(E,produit).length) produit.verifie = aujourdhui();
  S = E; sauver();
  chat.dernier = chat.brouillon; chat.brouillon = null;
  chat.etape = chat.ia ? 'libre' : 'fini';
  dire('C’est enregistré.' + (produit && !produit.verifie ? ' Le produit reste « à vérifier » car il manque des informations.' : '') + ' Pour corriger, dites-le moi.');
}
function corriger(){
  if(!chat) return;
  if(!(chat.ia && iaPossible()) && chat.pile.length){
    const {messages,pile} = chat;
    chat = JSON.parse(pile.pop()); chat.messages = messages; chat.pile = pile;
    return dire('D’accord, on revient. '+question());
  }
  dire('Dites-moi ce qu’il faut changer. Par exemple : « la quantité de farine est fausse, c’est … grammes ».');
  document.getElementById('saisie')?.focus();
}
function abandonner(){ chat = null; demarrer(); dessinerFil(); }

/* fin du questionnaire simple : même vérification que le mode intelligent */
function proposerGuide(avant){
  const c = chat, p = c.p;
  const b = brouillonVide();
  b.ingredients = c.nouveaux.filter(x=>p.recette.some(l=>l.ing===x.id)).map(x=>({nom:x.nom,qte:x.qte,unite:x.unite,prix:x.prix}));
  b.produit = {nom:p.nom,categorie:p.categorie,parts:p.parts,
    recette:p.recette.map(l=>{ const x = S.ingredients.find(i=>i.id===l.ing) || c.nouveaux.find(i=>i.id===l.ing); return {nom:x.nom,qte:l.qte,unite:UNITES[x.unite][0]}; }),
    tailles:p.tailles.map(t=>({parts:t.parts,minutes:t.minutes,four:t.four,emballage:t.emballage}))};
  c.brouillon = b; c.etape = 'verification';
  dire(question());
}

/* ---------- appel à l'IA, à travers le script du Drive ---------- */
function contexteIA(){
  return {categories:CATEGORIES,
    ingredients:S.ingredients.map(i=>({nom:i.nom,qte:i.qte,unite:i.unite,prix:i.prix})),
    produits:S.produits.map(p=>p.nom),
    charges:S.reglages.charges,
    reglages:Object.fromEntries(['tauxHoraire','coutFour','heuresMois','marge','tva','arrondi'].map(k=>[k,S.reglages[k]]))};
}
/* un produit déjà enregistré, au format du brouillon, pour pouvoir le corriger */
function ouvrirProduit(nom){
  const p = S.produits.find(x=>cle(x.nom)===cle(String(nom)));
  if(!p) return null;
  return {...brouillonVide(),produit:{nom:p.nom,categorie:p.categorie,parts:p.parts,perte:p.perte,marge:p.marge,
    recette:p.recette.map(l=>{ const x = S.ingredients.find(i=>i.id===l.ing); return {nom:x?.nom||'',qte:l.qte,unite:x?UNITES[x.unite][0]:'g'}; }),
    tailles:p.tailles.map(({nom,parts,minutes,four,emballage,prix})=>({nom,parts,minutes,four,emballage,prix}))}};
}
async function demanderIA(texte, deuxieme){
  const c = chat;
  if(c.attente) return;
  c.attente = true; dessinerFil();
  try{
    const base = c.brouillon || brouillonVide();
    const essai = appliquer(S,base);
    const j = await appeler({action:'ia',message:texte,brouillon:base,contexte:contexteIA(),
      manques:manques(essai.E,essai.produit),historique:c.messages.slice(-9,-1)});
    if(chat !== c) return;
    const rep = j.reponse || {};
    c.attente = false;
    if(rep.ouvrir && !deuxieme && !c.brouillon?.produit){
      const trouve = ouvrirProduit(rep.ouvrir);
      if(trouve){ c.brouillon = trouve; return demanderIA(texte,true); }
    }
    if(rep.brouillon && aQuelqueChose(rep.brouillon)){
      c.brouillon = propre(rep.brouillon); c.etape = 'verification';
    }
    dire(String(rep.message || (c.brouillon ? question() : 'Pouvez-vous reformuler ?')));
  }catch(e){
    if(chat !== c) return;
    c.attente = false; c.ia = false; iaCoupee = true;
    const garde = c.brouillon;
    c.etape = garde ? 'verification' : 'menu';
    c.messages.push(['bot','L’assistant intelligent est indisponible ('+e.message+'). Je continue avec des questions simples.']);
    dire(question());
    if(onglet==='assistant') afficher();
  }
}
