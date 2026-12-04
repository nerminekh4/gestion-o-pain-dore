/* ---------- actions ---------- */
function acces(chemin){ const k = chemin.split('.'), fin = k.pop(); return [k.reduce((o,x)=>o[x],S), fin]; }
function nouvelleTaille(nom,parts,refParts,minutes=0,four=0,emballage=0){
  return {nom,parts,coef:Math.round(parts/(refParts||1)*1000)/1000,minutes,four,emballage,prix:''};
}
// évite de redessiner pendant un clic (sinon le bouton visé disparaît avant la fin du clic)
let appuye = false;
document.addEventListener('pointerdown',()=>appuye=true,true);
['pointerup','pointercancel'].forEach(n=>document.addEventListener(n,()=>setTimeout(()=>appuye=false,50),true));
function quandRelache(f){ setTimeout(()=>appuye ? quandRelache(f) : f(), 30); }
document.addEventListener('change',e=>{
  const c = e.target.dataset.c; if(!c) return;
  const [obj,k] = acces(c); obj[k] = e.target.value.trim();
  const m = c.match(/^produits\.(\d+)\.(parts|tailles\.(\d+)\.parts)$/);
  if(m){
    const p = S.produits[m[1]], liste = m[3]!==undefined ? [p.tailles[m[3]]] : p.tailles;
    for(const t of liste) t.coef = Math.round(num(t.parts)/(num(p.parts)||1)*1000)/1000;
  }
  sauver();
  // on laisse le focus passer au champ suivant avant de redessiner
  quandRelache(()=>{
    const actif = document.activeElement?.dataset?.c, y = scrollY;
    afficher(); scrollTo(0,y);
    if(actif) document.querySelector(`[data-c="${actif}"]`)?.focus();
  });
});
document.addEventListener('click',e=>{
  const b = e.target.closest('button'); if(!b) return;
  if(b.dataset.onglet){ onglet = b.dataset.onglet; ouvert = null; afficher(); return scrollTo(0,0); }
  const a = b.dataset.a; if(!a) return;
  const p = S.produits.find(x=>x.id===ouvert);
  switch(a){
    case 'ouvrir': ouvert = b.dataset.id; afficher(); return scrollTo(0,0);
    case 'direCharge': case 'direPrix': onglet='assistant'; chat=null; demarrer(a==='direCharge'?'libreCharge':'librePrix'); afficher(); return;
    case 'lien':{
      const lien = location.origin + location.pathname + '#drive=' + encodeURIComponent(cnx.url);
      return navigator.clipboard.writeText(lien).then(()=>alert('Lien copié. Le code secret n’est pas dedans : donnez-le à part.'),()=>prompt('Copiez ce lien :',lien)); }
    case 'retour': ouvert = null; return afficher();
    case 'excel': return exporterExcel();
    case 'micro': return ecouter();
    case 'envoyer': return soumettre();
    case 'son': parle = !parle; if(!parle) window.speechSynthesis?.cancel(); b.textContent = parle?'🔊 Voix activée':'🔇 Voix coupée'; return;
    case 'recommencer': chat = null; return afficher();
    case 'connecter':
      cnx = {url:document.getElementById('url').value.trim(),code:document.getElementById('code').value};
      if(cnx.url && !cnx.url.startsWith('https://script.google.com/')) { cnx.url=''; return alert('L’adresse doit commencer par https://script.google.com/'); }
      ecrire(CLE+'-cnx',cnx); sync.rev = sync.rev||0; return connecter();
    case 'deconnecter':
      if(!confirm('Effacer les données et le code sur cet appareil ? Le Drive n’est pas touché.')) return;
      clearTimeout(minuterie); try{ ['-data','-cnx','-sync'].forEach(k=>localStorage.removeItem(CLE+k)); }catch(err){}
      S = vide(); cnx = {url:'',code:''}; sync = {rev:0,modifie:false}; chat = null; afficher(); return connecter();
    case 'nouveauProduit':{
      const n = {id:uid(),nom:'Nouveau produit',categorie:CATEGORIES[0],parts:8,perte:5,marge:'',recette:[],tailles:[nouvelleTaille('8 parts',8,8)]};
      S.produits.push(n); ouvert = n.id; break; }
    case 'ligne': p.recette.push({ing:'',qte:''}); break;
    case 'taille': p.tailles.push(nouvelleTaille('Nouvelle taille',num(p.parts),num(p.parts))); break;
    case 'supprProduit': if(!confirm('Supprimer « '+p.nom+' » ?')) return; S.produits = S.produits.filter(x=>x!==p); ouvert=null; break;
    case 'ingredient': S.ingredients.push({id:uid(),nom:'',qte:1,unite:'kg',prix:''}); break;
    case 'supprIng':{
      const x = S.ingredients[b.dataset.k];
      if(S.produits.some(pr=>pr.recette.some(l=>l.ing===x.id))) return alert('Cet ingrédient est utilisé dans une recette. Retirez-le d’abord de la recette.');
      if(!confirm('Supprimer cet ingrédient ?')) return;
      S.ingredients.splice(b.dataset.k,1); break; }
    case 'charge': S.reglages.charges.push({nom:'',montant:''}); break;
    case 'suppr': { const [o,k] = acces(b.dataset.c); o[k].splice(b.dataset.k,1); break; }
    case 'carteSite':{
      let n = 0;
      for(const x of CARTE_SITE){
        if(S.produits.some(y=>cle(y.nom)===cle(x.nom))) continue;
        S.produits.push({id:uid(),nom:x.nom,categorie:x.categorie,parts:x.parts,perte:5,marge:'',recette:[],
          tailles:x.tailles.map(t=>({...nouvelleTaille(t.nom,t.parts,x.parts),prix:t.prix}))});
        n++;
      }
      alert(n ? n+' produits ajoutés. Vérifiez les prix de vente.' : 'Tous les produits du site sont déjà là.');
      break; }
  }
  sauver(); afficher();
});
/* lien d'invitation : pré-remplit l'adresse de liaison */
const invitation = location.hash.match(/^#drive=(.+)$/);
if(invitation){
  const url = decodeURIComponent(invitation[1]);
  if(url.startsWith('https://script.google.com/') && url !== cnx.url && confirm('Relier cet appareil au Drive indiqué par ce lien ?')){
    cnx = {url,code:''}; ecrire(CLE+'-cnx',cnx); onglet = 'drive';
  }
  history.replaceState(null,'',location.pathname);
}
afficher();
if(cnx.url && !cnx.code) etat('Entrez le code secret dans la page Drive'); else connecter();
