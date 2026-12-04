/* ================= ÉTAT ET SAUVEGARDE ================= */
const CLE = 'opd-couts-v1';
const lire = k => { try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } };
const ecrire = (k,v) => { try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
let S = Object.assign(vide(), lire(CLE+'-data') || {});
let cnx = lire(CLE+'-cnx') || {url:'',code:''};
let sync = lire(CLE+'-sync') || {rev:0,modifie:false};
let minuterie, envoiEnCours = false, version = 0;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);

function etat(msg, rouge){
  const e = document.getElementById('etat');
  e.textContent = msg; e.className = rouge ? 'rouge' : '';
}
function sauver(){
  version++; sync.modifie = true;
  ecrire(CLE+'-data',S); ecrire(CLE+'-sync',sync);
  if(!cnx.url){ etat('Mode essai : les données restent sur cet appareil'); return; }
  etat('Enregistrement…');
  clearTimeout(minuterie); minuterie = setTimeout(envoyer,1200);
}
async function appeler(corps){
  // text/plain évite le blocage CORS avec Google Apps Script
  const rep = await fetch(cnx.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({...corps,code:cnx.code})});
  const j = await rep.json();
  if(!j.ok && j.erreur !== 'conflit') throw new Error(j.erreur || 'Réponse inattendue');
  return j;
}
async function envoyer(){
  if(!cnx.url || envoiEnCours) return;
  envoiEnCours = true; const envoyee = version;
  try{
    const j = await appeler({action:'enregistrer',rev:sync.rev,donnees:S,tableaux:tableaux()});
    if(j.erreur === 'conflit') { await resoudreConflit(); }
    else{
      sync.rev = j.rev; sync.modifie = version !== envoyee; ecrire(CLE+'-sync',sync);
      etat('✔ Enregistré sur le Drive à ' + new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}));
    }
  }catch(e){ etat('⚠ Pas enregistré sur le Drive : ' + e.message + ' (gardé sur cet appareil)', true); }
  envoiEnCours = false;
  if(sync.modifie && version !== envoyee) envoyer();
}
async function resoudreConflit(){
  const j = await appeler({action:'charger'});
  if(confirm('Le Drive a été modifié depuis un autre appareil.\n\nOK : prendre la version du Drive (une copie de la vôtre sera téléchargée).\nAnnuler : garder la vôtre et remplacer celle du Drive.')){
    telecharger('copie-avant-synchro.json', JSON.stringify(S));
    S = Object.assign(vide(), j.donnees || {}); sync = {rev:j.rev,modifie:false};
    ecrire(CLE+'-data',S); ecrire(CLE+'-sync',sync); reinitialiserAssistant(); afficher(); etat('✔ Version du Drive chargée');
  }else{
    sync.rev = j.rev; ecrire(CLE+'-sync',sync); setTimeout(envoyer,0);
  }
}
async function connecter(){
  if(!cnx.url){ etat('Mode essai : les données restent sur cet appareil'); return; }
  etat('Connexion au Drive…');
  try{
    const j = await appeler({action:'charger'});
    const local = S.produits.length || S.ingredients.length;
    if(!j.donnees){ sync.rev = j.rev; if(local && !confirm('Le Drive est vide. Y envoyer les données déjà saisies sur cet appareil ?\n(Annuler les efface, par exemple après un essai.)')){ S = vide(); reinitialiserAssistant(); sync.modifie = false; ecrire(CLE+'-data',S); ecrire(CLE+'-sync',sync); afficher(); etat('✔ Connecté au Drive'); } else if(local){ sync.modifie = true; await envoyer(); } else etat('✔ Connecté au Drive'); return; }
    if(sync.modifie && local){
      if(sync.rev === j.rev) await envoyer(); else await resoudreConflit();
      return;
    }
    S = Object.assign(vide(), j.donnees); sync = {rev:j.rev,modifie:false};
    ecrire(CLE+'-data',S); ecrire(CLE+'-sync',sync); afficher(); etat('✔ Connecté au Drive');
  }catch(e){ etat('⚠ Drive injoignable : ' + e.message, true); }
}
function telecharger(nom, texte){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texte],{type:'application/json'})); a.download = nom; a.click();
}

/* ---------- les tableaux Excel / Google Sheets ---------- */
function tableaux(){
  const r3 = n => Math.round(n*1000)/1000;
  const prix = [['Catégorie','Produit','Taille','Coût de revient (DT)','Prix conseillé (DT)','Prix de vente retenu (DT)','Marge réelle (%)','Vérifié le']];
  const recettes = [['Produit','Parts de la recette','Ingrédient','Quantité','Unité','Perte (%)']];
  for(const p of S.produits){
    for(const t of p.tailles){
      const c = calculer(S,p,t);
      prix.push([p.categorie,p.nom,t.nom,c.calculable?r3(c.cout):'',c.calculable&&c.conseille!=null?r3(c.conseille):'',c.retenu||'',c.margeReelle==null?'':Math.round(c.margeReelle),p.verifie||'']);
    }
    for(const l of p.recette){
      const i = S.ingredients.find(x=>x.id===l.ing);
      recettes.push([p.nom,p.parts,i?i.nom:'?',num(l.qte),i?UNITES[i.unite][0]:'',num(p.perte)]);
    }
  }
  const ingredients = [['Ingrédient','Quantité achetée','Unité','Prix payé (DT)']].concat(S.ingredients.map(i=>[i.nom,num(i.qte),i.unite,num(i.prix)]));
  const g = S.reglages;
  const charges = [['Poste','Valeur'],['Coût d’une heure de travail (DT)',num(g.tauxHoraire)],['Coût d’une heure de four (DT)',num(g.coutFour)],
    ['Heures de production par mois',num(g.heuresMois)],['Marge visée (%)',num(g.marge)],['TVA (%)',num(g.tva)],['Arrondi du prix (DT)',num(g.arrondi)]]
    .concat(g.charges.map(c=>['Charge mensuelle : '+c.nom,num(c.montant)]));
  return {'Produits et prix':prix,'Recettes':recettes,'Ingrédients':ingredients,'Charges':charges};
}
function exporterExcel(){
  const faire = () => {
    const wb = XLSX.utils.book_new();
    for(const [nom,lignes] of Object.entries(tableaux())){
      const ws = XLSX.utils.aoa_to_sheet(lignes);
      ws['!cols'] = lignes[0].map(()=>({wch:24}));
      XLSX.utils.book_append_sheet(wb,ws,nom);
    }
    XLSX.writeFile(wb,'o-pain-dore-prix-' + new Date().toISOString().slice(0,10) + '.xlsx');
  };
  if(window.XLSX) return faire();
  const s = document.createElement('script');
  s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  s.onload = faire; s.onerror = () => alert('Impossible de charger le module Excel (vérifiez internet).');
  document.head.appendChild(s);
}

