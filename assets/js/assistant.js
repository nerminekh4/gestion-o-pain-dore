/* ================= ASSISTANT (questions guidées + voix) ================= */
let chat = null, parle = true;
function reinitialiserAssistant(){ chat = null; }
const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;

function demarrer(mode){
  chat = {etape:mode||'menu',messages:[],p:{id:uid(),nom:'',categorie:'',parts:0,perte:5,marge:'',recette:[],tailles:[]},nouveaux:[],pile:[]};
  dire(question());
}
function question(){
  const c = chat;
  const reste = CATEGORIES.map((x,i)=>(i+1)+'. '+x).join('\n');
  return {
    menu:'Bonjour ! Que voulez-vous faire ?\n1. Calculer un gâteau ou un produit\n2. Enregistrer des charges\n3. Enregistrer le prix d’un ingrédient',
    nom:'Comment s’appelle le produit ?',
    libreCharge:'Dites une charge et son montant. Exemples :\n« loyer 1200 dinars » (par mois)\n« heure de travail 6 dinars »\n« heure de four 3 dinars »\n« heures de production 400 »\nDites « terminé » quand vous avez fini.',
    librePrix:'Dites l’ingrédient, la quantité achetée et le prix. Exemple : farine 25 kg à 40 dinars.\nDites « terminé » quand vous avez fini.',
    tauxHoraire:'Combien vous coûte une heure de travail ? (« passer » pour le remplir vous-même)',
    coutFour:'Combien coûte une heure de four ? (« passer » pour le remplir vous-même)',
    charges:'Une charge fixe du mois à ajouter ? Exemple : loyer 1200 dinars.\n« terminé » quand c’est fini, « passer » pour les remplir vous-même.',
    heuresMois:'Combien d’heures de travail en production par mois, pour toute l’équipe ? (« passer » possible)',
    categorie:'Dans quelle catégorie ? Donnez le numéro ou le nom.\n'+reste,
    parts:'Combien de parts (ou de pièces) donne votre recette de base ?',
    ingredient:c.p.recette.length?'Ingrédient suivant ? Dites « terminé » quand la recette est complète.':'Donnez le premier ingrédient (son nom seulement).',
    achat:`Je ne connais pas encore « ${c.courant} ». Comment l’achetez-vous ? Par exemple : 25 kg à 40 dinars.`,
    quantite:`Quelle quantité de « ${c.courant} » dans la recette ? Par exemple : 250 grammes.`,
    minutes:`Pour la recette de ${c.p.parts} parts, combien de minutes de travail (préparation et décoration) ?`,
    four:'Combien de minutes au four ? (0 si pas de cuisson)',
    emballage:'Combien coûte l’emballage (boîte, socle, ruban) en dinars ?',
    tailles:'Quelles tailles vendez-vous ? Donnez les nombres de parts, par exemple : 6, 8 et 12.',
    fini:'C’est enregistré. Vérifiez les minutes et l’emballage de chaque taille dans la fiche produit.'
  }[c.etape];
}
function dire(texte){
  chat.messages.push(['bot',texte]); dessinerFil();
  if(parle && window.speechSynthesis && onglet==='assistant'){
    speechSynthesis.cancel();
    // la liste des catégories n'est pas lue à voix haute
    const u = new SpeechSynthesisUtterance(texte.split('\n')[0]); u.lang='fr-FR'; speechSynthesis.speak(u);
  }
}
const cle = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/œ/g,'oe').replace(/^(de la |du |des |de |d'|la |le |les |l')/,'').replace(/s\b/g,'').trim();
function trouverIngredient(nom){
  return S.ingredients.find(i=>cle(i.nom)===cle(nom));
}
function repondre(texte){
  const t = texte.trim().replace(/[.!?]+$/,''); if(!t) return;
  if(!chat) demarrer();
  chat.messages.push(['moi',t]);
  const bas = t.toLowerCase();
  if(bas==='recommencer' || bas==='annuler'){ chat=null; demarrer(); return; }
  if(bas==='retour' || bas==='corriger'){
    if(!chat.pile.length || chat.etape==='fini') return dire('Rien à corriger ici. '+question());
    const messages = chat.messages, pile = chat.pile;
    chat = JSON.parse(pile.pop()); chat.messages = messages; chat.pile = pile;
    return dire('D’accord, on revient. '+question());
  }
  if(chat.etape==='fini'){ chat=null; demarrer(); if(!/^([123]|calcul|charge|prix)/.test(bas)) return; chat.messages.push(['moi',t]); }
  const avant = JSON.stringify({...chat,messages:[],pile:[]});
  const c = chat, p = c.p;
  const refuser = m => dire(m);
  const passer = /^(passer|passe|plus tard|je ne sais pas)/.test(bas);
  const termine = /^(terminé|termine|fini|c'est tout|stop|non)(?![a-zà-ÿ])/.test(bas);
  switch(c.etape){
    case 'menu':{
      if(/^(1|un)(?![a-zà-ÿ0-9])|calcul|gâteau|produit/.test(bas)) c.etape='nom';
      else if(/^(2|deux)(?![a-zà-ÿ0-9])|charge/.test(bas)) c.etape='libreCharge';
      else if(/^(3|trois)(?![a-zà-ÿ0-9])|prix|ingr/.test(bas)) c.etape='librePrix';
      else return refuser('Répondez 1, 2 ou 3.');
      break; }
    case 'libreCharge':{
      if(termine || passer){ c.etape='menu'; break; }
      const note = noterCharge(t); if(!note) return refuser('Il me faut un nom et un montant, par exemple : loyer 1200 dinars.');
      return dire(note+'\nUne autre charge ? Sinon dites « terminé ».'); }
    case 'librePrix':{
      if(termine || passer){ c.etape='menu'; break; }
      const note = noterPrix(t); if(!note) return refuser('Dites par exemple : farine 25 kg à 40 dinars.');
      return dire(note+'\nUn autre ingrédient ? Sinon dites « terminé ».'); }
    case 'tauxHoraire': case 'coutFour': case 'heuresMois':{
      if(!passer){
        const n = lireNombre(t); if(n===null) return refuser('Il me faut un nombre, ou « passer ».');
        S.reglages[c.etape]=n; sauver();
      }
      c.passes = [...(c.passes||[]),c.etape]; c.etape = suite(c); break; }
    case 'charges':{
      if(passer || termine){ c.passes = [...(c.passes||[]),'charges']; c.etape = suite(c); break; }
      const note = noterCharge(t); if(!note) return refuser('Par exemple : loyer 1200 dinars. Ou « terminé » / « passer ».');
      return dire(note+'\nUne autre ? Sinon « terminé ».'); }
    case 'nom':{
      p.nom = t.charAt(0).toUpperCase()+t.slice(1); c.etape='categorie';
      const deja = S.produits.find(x=>cle(x.nom)===cle(t));
      if(deja){
        // on complète la fiche existante (par exemple importée depuis le site)
        Object.assign(p,{id:deja.id,nom:deja.nom,categorie:deja.categorie,perte:deja.perte,marge:deja.marge});
        c.etape='parts'; c.messages.push(['bot',`« ${deja.nom} » existe déjà : je refais sa recette en gardant vos prix de vente.`]);
      }
      break; }
    case 'categorie':{
      const n = lireNombre(t);
      const cat = CATEGORIES.find(x=>x.toLowerCase()===bas) || (n ? CATEGORIES[n-1] : CATEGORIES.find(x=>x.toLowerCase().includes(bas)));
      if(!cat) return refuser('Je n’ai pas reconnu la catégorie. Donnez son numéro.');
      p.categorie=cat; c.etape='parts'; break; }
    case 'parts':{
      const n = lireNombre(t); if(!n) return refuser('Il me faut un nombre, par exemple 8.');
      p.parts=n; c.etape='ingredient'; break; }
    case 'ingredient':{
      if(/^(terminé|termine|fini|c'est tout|stop)/.test(bas)){
        if(!p.recette.length) return refuser('Il faut au moins un ingrédient.');
        c.etape='minutes'; break;
      }
      c.courant = t;
      c.etape = trouverIngredient(t) || c.nouveaux.some(x=>x.nom===t) ? 'quantite' : 'achat'; break; }
    case 'achat':{
      const a = lireAchat(t); if(!a) return refuser('Dites la quantité puis le prix, par exemple : 1 kg à 12 dinars, ou 30 pièces à 12 dinars.');
      c.nouveaux.push({id:uid(),nom:c.courant,...a}); c.etape='quantite'; break; }
    case 'quantite':{
      const q = lireQuantite(t); if(!q || !q.qte) return refuser('Je n’ai pas compris la quantité. Par exemple : 250 grammes, ou 3 pièces.');
      const ing = trouverIngredient(c.courant) || c.nouveaux.find(x=>x.nom===c.courant);
      const base = UNITES[ing.unite][0];
      if(q.unite && UNITES[q.unite][0]!==base) return refuser(`« ${ing.nom} » est acheté en ${ing.unite} : donnez la quantité en ${base==='g'?'grammes ou kilos':base==='ml'?'ml ou litres':'pièces'}.`);
      const qte = q.qte * (q.unite ? UNITES[q.unite][1] : 1);
      p.recette.push({ing:ing.id,qte});
      c.messages.push(['bot',`Noté : ${qte} ${base} de ${ing.nom}.`]); c.etape='ingredient'; break; }
    case 'minutes': case 'four': case 'emballage':{
      const n = c.etape==='emballage' ? lireNombre(t) : lireDuree(t); if(n===null) return refuser('Il me faut un nombre (0 si rien).');
      c[c.etape] = n;
      c.etape = {minutes:'four',four:'emballage',emballage:'tailles'}[c.etape]; break; }
    case 'tailles':{
      const nombres = (normaliser(t).match(/\d+/g)||[]).map(Number).filter(n=>n>0);
      if(!nombres.length) return refuser('Donnez au moins un nombre de parts, par exemple : 6, 8 et 12.');
      p.tailles = [...new Set(nombres)].map(n=>nouvelleTaille(n+' parts',n,p.parts,c.minutes,c.four,c.emballage));
      c.etape = suite(c); break; }
  }
  c.pile.push(avant);
  if(c.etape==='enregistrer') return enregistrerProduit();
  dire(question());
}
/* ce qui manque encore dans les charges, avant de calculer */
function suite(c){
  const g = S.reglages, vu = c.passes || [];
  if(!num(g.tauxHoraire) && !vu.includes('tauxHoraire')) return 'tauxHoraire';
  if(num(c.four) && !num(g.coutFour) && !vu.includes('coutFour')) return 'coutFour';
  if(!g.charges.length && !vu.includes('charges')) return 'charges';
  if(g.charges.length && !num(g.heuresMois) && !vu.includes('heuresMois')) return 'heuresMois';
  return 'enregistrer';
}
function enregistrerProduit(){
  const c = chat, p = c.p;
  for(const x of c.nouveaux) if(p.recette.some(l=>l.ing===x.id)) S.ingredients.push(x);
  const i = S.produits.findIndex(x=>x.id===p.id);
  if(i>=0){
    const anciennes = S.produits[i].tailles;
    for(const t of p.tailles) t.prix = anciennes.find(a=>num(a.parts)===num(t.parts))?.prix || '';
    for(const a of anciennes) if(num(a.prix) && !p.tailles.some(t=>num(t.parts)===num(a.parts))) p.tailles.push({...a,coef:Math.round(num(a.parts)/p.parts*1000)/1000,minutes:c.minutes,four:c.four,emballage:c.emballage});
    S.produits[i] = p;
  } else S.produits.push(p);
  sauver(); c.etape='fini';
  let r = `Voici « ${p.nom} » :\n`;
  for(const t of p.tailles){ const k = calculer(S,p,t); r += `• ${t.nom} : coût ${dt(k.cout)}, prix conseillé ${dt(k.conseille)}\n`; }
  if(!num(S.reglages.tauxHoraire) || !chargesParHeure(S.reglages)) r += '\n⚠ La page Charges est incomplète : le coût est plus bas que la réalité.';
  c.messages.push(['bot',r]);
  dire(question());
}
/* "loyer 1200 dinars" : range le montant au bon endroit */
function noterCharge(texte){
  const s = normaliser(texte).replace(/(\d) (\d{3})(?!\d)/g,'$1$2');
  const m = s.match(/^(.*?)\s*(?::|=|\s(?:à|a|de|est de|coûte|coute))?\s+(\d+(?:\.\d+)?)\s*(?:dinars?|dt|tnd|heures?)?(?:\s*(?:par|\/)\s*(?:mois|heure))?$/);
  if(!m || !m[1]) return null;
  const nom = m[1].replace(/\s*(:|=)$/,'').replace(/^(le |la |les |l'|1 |une? )/,'').trim(), montant = parseFloat(m[2]), g = S.reglages;
  if(!nom) return null;
  let note;
  if(/heures? de (production|travail) par mois|heures de production/.test(s)){ g.heuresMois = montant; note = `Noté : ${montant} heures de production par mois.`; }
  else if(/heure de (travail|main)|main[- ]d.(oeuvre|œuvre)|taux horaire/.test(s)){ g.tauxHoraire = montant; note = `Noté : une heure de travail coûte ${dt(montant)}.`; }
  else if(/heure de four/.test(s)){ g.coutFour = montant; note = `Noté : une heure de four coûte ${dt(montant)}.`; }
  else{
    const deja = g.charges.find(x=>cle(x.nom)===cle(nom));
    if(deja) deja.montant = montant; else g.charges.push({nom:nom.charAt(0).toUpperCase()+nom.slice(1),montant});
    note = `Noté : ${nom}, ${dt(montant)} par mois.`;
  }
  sauver(); return note;
}
/* "farine 25 kg à 40 dinars" */
function noterPrix(texte){
  const m = normaliser(texte).match(/^(.*?[a-zà-ÿœ].*?)\s+(\d+(?:\.\d+)?\s*(?:kilogrammes?|kilos?|kg|grammes?|gr|g|millilitres?|ml|centilitres?|cl|litres?|l|pièces?|unités?)?)\s+((?:à|a|pour|=|coûte|coute)\s+.*)$/);
  if(!m) return null;
  const achat = lireAchat(m[2]+' '+m[3]); if(!achat) return null;
  const nom = m[1].replace(/\s+(de|en)$/,'').trim();
  const deja = trouverIngredient(nom);
  if(deja) Object.assign(deja,achat); else S.ingredients.push({id:uid(),nom,...achat});
  sauver(); return `${deja?'Prix mis à jour':'Ajouté'} : ${nom}, ${achat.qte} ${achat.unite} à ${dt(achat.prix)}.`;
}
function dessinerFil(){
  const f = document.getElementById('fil'); if(!f) return;
  f.innerHTML = chat.messages.map(([q,m])=>`<div class="bulle ${q}">${esc(m)}</div>`).join('');
  f.scrollTop = f.scrollHeight;
}
function vueAssistant(){
  vue.innerHTML = entete('Assistant','Répondez à une question à la fois, en écrivant ou avec le bouton « Parler ». Après avoir parlé, relisez la phrase puis appuyez sur « Envoyer ».')
  + `<div class="carte"><div id="fil"></div>
  <div class="rangee"><input id="saisie" placeholder="Votre réponse…" autocomplete="off">
  ${Reco?'<button id="micro" data-a="micro">🎙️ Parler</button>':''}<button class="plein" data-a="envoyer">Envoyer</button></div>
  <div class="rangee"><button class="petit" data-a="son">${parle?'🔊 Voix activée':'🔇 Voix coupée'}</button><button class="petit" data-a="recommencer">Nouveau calcul</button>
  <span class="note">« retour » corrige la réponse précédente.</span></div>
  ${Reco?'':'<p><small>La dictée n’est pas disponible dans ce navigateur. Essayez Chrome, Edge ou Safari.</small></p>'}</div>`;
  if(!chat) demarrer(); else dessinerFil();
}
function soumettre(){
  const i = document.getElementById('saisie'); const t = i.value; i.value=''; repondre(t); i.focus();
}
document.addEventListener('keydown',e=>{ if(e.key==='Enter' && e.target.id==='saisie') soumettre(); });
let reco = null;
function ecouter(){
  if(reco){ reco.stop(); return; }
  window.speechSynthesis?.cancel();
  reco = new Reco(); reco.lang='fr-FR'; reco.interimResults=false;
  const bouton = () => document.getElementById('micro');
  bouton().classList.add('ecoute'); bouton().textContent='⏺ J’écoute…';
  // la phrase dictée s'affiche dans le champ : la personne vérifie puis envoie
  reco.onresult = e => { const i=document.getElementById('saisie'); if(i){ i.value=e.results[0][0].transcript; i.focus(); } };
  reco.onerror = e => { if(e.error==='not-allowed') alert('Autorisez le micro dans le navigateur.'); };
  reco.onend = () => { reco=null; const b=bouton(); if(b){ b.classList.remove('ecoute'); b.textContent='🎙️ Parler'; } };
  reco.start();
}

