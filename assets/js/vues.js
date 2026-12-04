/* ================= LES PAGES ================= */
const CATEGORIES = ['Gâteaux de fêtes','Grands gâteaux','Pâtisseries','Viennoiseries','Pains','Cakes','Snacks et salés','Salades','Café et boissons'];
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Pour ajouter un futur outil : une ligne ici + sa fonction dans PAGES.
const ONGLETS = [['accueil','Accueil'],['assistant','Assistant'],['produits','Produits & prix'],['ingredients','Ingrédients'],['charges','Charges'],['drive','Drive']];
let onglet = 'accueil', ouvert = null;
const vue = document.getElementById('vue');

// champ relié à une donnée : data-c = chemin dans S
const champ = (chemin,val,nombre,extra='') => `<input data-c="${chemin}" value="${esc(val)}" ${nombre?'inputmode="decimal"':''} ${extra}>`;
const choix = (chemin,val,liste) => `<select data-c="${chemin}">${liste.map(([v,t])=>`<option value="${esc(v)}" ${v===val?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
const entete = (titre,intro) => `<h2>${titre}</h2><p class="intro">${intro}</p>`;

function afficher(){
  document.getElementById('nav').innerHTML = ONGLETS.map(([k,t])=>`<button data-onglet="${k}" class="${k===onglet?'actif':''}">${t}</button>`).join('');
  PAGES[onglet]();
}

function vueAccueil(){
  const g = S.reglages;
  const faits = [
    [num(g.tauxHoraire) && chargesParHeure(g), '1', 'Vos charges', 'Coût d’une heure de travail, du four, loyer, électricité… Écrivez-les, ou dictez-les à l’assistant.', 'charges','Remplir les charges'],
    [S.ingredients.some(i=>prixUnitaire(i)), '2', 'Vos ingrédients', 'Ce que vous achetez et à quel prix : « sac de farine 25 kg à … dinars ».', 'ingredients','Voir les ingrédients'],
    [S.produits.some(p=>p.recette.length), '3', 'Vos gâteaux', 'L’assistant pose les questions une par une et calcule chaque taille.', 'assistant','Calculer un gâteau']];
  vue.innerHTML = entete('Bonjour','Ici, vous calculez ce que coûte chaque produit et à quel prix le vendre. Suivez les trois étapes, dans l’ordre que vous voulez.')
  + `<div class="etapes">${faits.map(([ok,n,t,d,k,b])=>`<div class="carte"><div class="numero">${n}</div><h3>${t}</h3><p>${d}</p>
     <p class="${ok?'vert':'note'}">${ok?'✔ Commencé':'○ À faire'}</p><button class="plein" data-onglet="${k}">${b}</button></div>`).join('')}</div>
  <div class="carte" style="margin-top:14px"><h3>Comment le prix est calculé</h3>
  <p><b>Coût de revient</b> = ingrédients (avec les pertes) + temps de travail + four + part des charges fixes + emballage.<br>
  <b>Prix conseillé</b> = coût ÷ (1 − marge), plus la TVA s’il y en a, arrondi au-dessus.<br>
  <b>Prix de vente retenu</b> = celui que vous décidez. L’outil vous montre la marge qu’il vous laisse.</p></div>`;
}

function vueProduits(){
  if(ouvert) return vueFiche();
  let h = entete('Produits & prix','Tous les produits et leurs prix. « À compléter » veut dire que la recette ou un prix d’achat manque.')
  + `<div class="rangee" style="margin:0 0 14px"><button class="plein" data-a="nouveauProduit">+ Nouveau produit</button><button data-a="excel">Télécharger en Excel</button></div>`;
  if(!S.produits.length) h += `<div class="carte">Aucun produit pour le moment. Calculez le premier avec l’assistant, ou avec « Nouveau produit ».</div>`;
  for(const cat of [...new Set([...CATEGORIES,...S.produits.map(p=>p.categorie)])]){
    const liste = S.produits.filter(p=>p.categorie===cat);
    if(!liste.length) continue;
    h += `<div class="carte"><h3>${esc(cat)}</h3><div class="defile"><table><tr><th>Produit</th><th>Taille</th><th>Coût</th><th>Conseillé</th><th>Prix de vente</th></tr>`;
    for(const p of liste){
      p.tailles.forEach((t,n)=>{
        const c = calculer(S,p,t), perte = c.calculable && c.retenu && c.margeReelle<0;
        h += `<tr><td>${n?'':`<button class="petit" data-a="ouvrir" data-id="${p.id}">${esc(p.nom)} ›</button><br><small class="${p.verifie?'vert':'note'}">${p.verifie?'✔ vérifié':'à vérifier'}</small>`}</td><td>${esc(t.nom)}</td>
        <td>${c.calculable?dt(c.cout):'<span class="note">à compléter</span>'}</td><td>${c.calculable?prixDt(c.conseille):'–'}</td>
        <td class="${perte?'rouge':''}">${c.retenu?dt(c.retenu):'–'}${perte?' sous le coût':''}</td></tr>`;
      });
    }
    h += `</table></div></div>`;
  }
  vue.innerHTML = h;
}

function vueFiche(){
  const i = S.produits.findIndex(p=>p.id===ouvert);
  if(i<0){ ouvert=null; return vueProduits(); }
  const p = S.produits[i], base = `produits.${i}`;
  const ings = [['','— choisir —'],...S.ingredients.map(x=>[x.id,x.nom])];
  let h = `<div class="rangee" style="margin:0 0 14px"><button data-a="retour">← Tous les produits</button></div>`
  + entete(esc(p.nom),'Remplissez de haut en bas : le résultat se met à jour tout seul.')
  + `<div class="carte"><h3>1. Le produit</h3><div class="grille">
    <label>Nom${champ(base+'.nom',p.nom)}</label>
    <label>Catégorie${choix(base+'.categorie',p.categorie,CATEGORIES.map(c=>[c,c]))}</label>
    <label>La recette donne <small>nombre de parts, ou de pièces</small>${champ(base+'.parts',p.parts,true)}</label>
    <label>Pertes (%) <small>pâte restante, ratés, invendus</small>${champ(base+'.perte',p.perte,true)}</label>
    <label>Marge voulue (%) <small>vide = marge générale de la page Charges</small>${champ(base+'.marge',p.marge,true)}</label>
  </div></div>
  <div class="carte"><h3>2. La recette de base</h3><p class="note">Quantités en grammes, millilitres ou pièces. Un nouvel ingrédient s’ajoute d’abord dans la page Ingrédients.</p>`;
  p.recette.forEach((l,k)=>{
    const ing = S.ingredients.find(x=>x.id===l.ing);
    h += `<div class="ligne"><label>Ingrédient${choix(`${base}.recette.${k}.ing`,l.ing,ings)}</label>
    <label>Quantité ${ing?'('+UNITES[ing.unite][0]+')':''}${champ(`${base}.recette.${k}.qte`,l.qte,true)}</label>
    <div><button class="petit suppr" data-a="suppr" data-c="${base}.recette" data-k="${k}">Retirer</button></div></div>`;
  });
  h += `<div class="rangee"><button class="petit" data-a="ligne">+ Ajouter un ingrédient</button></div></div>
  <div class="carte"><h3>3. Les tailles</h3><p class="note">« Multiplicateur » : combien de fois la recette de base. Il se calcule avec le nombre de parts, et vous pouvez le corriger.</p>`;
  p.tailles.forEach((t,k)=>{
    const b = `${base}.tailles.${k}`;
    h += `<div class="ligne"><label>Nom de la taille${champ(b+'.nom',t.nom)}</label><label>Parts${champ(b+'.parts',t.parts,true)}</label><label>Multiplicateur${champ(b+'.coef',t.coef,true)}</label>
    <label>Travail (minutes)${champ(b+'.minutes',t.minutes,true)}</label><label>Four (minutes)${champ(b+'.four',t.four,true)}</label><label>Emballage (DT)${champ(b+'.emballage',t.emballage,true)}</label>
    <label>Prix de vente (DT)${champ(b+'.prix',t.prix,true)}</label><div><button class="petit suppr" data-a="suppr" data-c="${base}.tailles" data-k="${k}">Retirer</button></div></div>`;
  });
  h += `<div class="rangee"><button class="petit" data-a="taille">+ Ajouter une taille</button></div></div>
  <div class="carte"><h3>4. Le résultat</h3>${detail(p)}
  <div class="rangee">${p.verifie?`<span class="vert">✔ Vérifié le ${esc(p.verifie)}</span>`:'<button class="plein" data-a="verifier">J’ai vérifié ce calcul</button>'}</div></div>
  <button class="suppr" data-a="supprProduit">Supprimer ce produit</button>`;
  vue.innerHTML = h;
}

function detail(p){
  if(!p.recette.length) return '<p>Ajoutez la recette pour connaître le coût. Sans recette, seul votre prix de vente est gardé.</p>';
  let h = '<div class="resultat">', manque = false;
  for(const t of p.tailles){
    const c = calculer(S,p,t); manque = manque || c.manque;
    h += `<div class="carte"><div class="etiquette">${esc(t.nom)}</div>
    <div class="note">Prix conseillé</div><div class="prix">${c.calculable?prixDt(c.conseille):'à compléter'}</div>
    <dl><dt>Ingrédients</dt><dd>${dt(c.matieres)}</dd><dt>Travail</dt><dd>${dt(c.travail)}</dd><dt>Four</dt><dd>${dt(c.four)}</dd><dt>Charges</dt><dd>${dt(c.charges)}</dd><dt>Emballage</dt><dd>${dt(c.emballage)}</dd>
    <dt><b>Coût de revient</b></dt><dd><b>${c.calculable?dt(c.cout):'–'}</b></dd></dl>
    ${c.margeReelle==null?'':`<p class="${c.margeReelle<0?'rouge':'vert'}">À ${dt(c.retenu)} : marge ${Math.round(c.margeReelle)} %</p>`}</div>`;
  }
  h += '</div>';
  if(manque) h += '<p class="rouge">Il manque un ingrédient ou son prix d’achat : le coût n’est pas encore fiable.</p>';
  if(!num(S.reglages.tauxHoraire) || !chargesParHeure(S.reglages)) h += '<p class="rouge">La page Charges est incomplète : le coût affiché est plus bas que la réalité.</p>';
  return h;
}

function vueIngredients(){
  let h = entete('Ingrédients','Un ingrédient = ce que vous achetez et son prix. Quand un prix change, tous les produits se recalculent.')
  + `<div class="aide">Exemple : pour un sac de 25 kg, écrivez quantité <b>25</b>, unité <b>kg</b>, puis le <b>prix payé pour tout le sac</b>.</div><div class="carte">`;
  if(!S.ingredients.length) h += '<p class="note">Aucun ingrédient pour le moment.</p>';
  S.ingredients.forEach((x,k)=>{
    const b = `ingredients.${k}`;
    h += `<div class="ligne"><label>Ingrédient${champ(b+'.nom',x.nom)}</label><label>Quantité achetée${champ(b+'.qte',x.qte,true)}</label>
    <label>Unité${choix(b+'.unite',x.unite,Object.keys(UNITES).map(u=>[u,u]))}</label><label>Prix payé (DT)${champ(b+'.prix',x.prix,true)}</label>
    <div><button class="petit suppr" data-a="supprIng" data-k="${k}">Retirer</button></div></div>`;
  });
  vue.innerHTML = h + `<div class="rangee"><button class="plein" data-a="ingredient">+ Ajouter un ingrédient</button><button data-a="direPrix">Le dicter à l’assistant</button></div></div>`;
}

function vueCharges(){
  const g = S.reglages;
  const v = x => num(x) ? x : '';   // une case non remplie reste vide
  let h = entete('Charges','Tout ce que vous payez en plus des ingrédients. Écrivez les montants ici, ou dictez-les à l’assistant : il les range à leur place.')
  + `<div class="rangee" style="margin:0 0 14px"><button data-a="direCharge">Dicter mes charges à l’assistant</button></div>
  <div class="carte"><h3>Travail et four</h3><div class="grille">
  <label>Une heure de travail coûte (DT) <small>salaire et charges d’une personne</small>${champ('reglages.tauxHoraire',v(g.tauxHoraire),true)}</label>
  <label>Une heure de four coûte (DT) <small>électricité ou gaz</small>${champ('reglages.coutFour',v(g.coutFour),true)}</label></div></div>
  <div class="carte"><h3>Charges fixes de chaque mois</h3><p class="note">Loyer, eau, électricité hors four, assurance… Ne comptez pas deux fois les salaires ou l’énergie du four.</p>`;
  g.charges.forEach((c,k)=>{
    h += `<div class="ligne"><label>Nom de la charge${champ(`reglages.charges.${k}.nom`,c.nom)}</label><label>Montant par mois (DT)${champ(`reglages.charges.${k}.montant`,c.montant,true)}</label>
    <div><button class="petit suppr" data-a="suppr" data-c="reglages.charges" data-k="${k}">Retirer</button></div></div>`;
  });
  h += `<div class="rangee"><button class="petit" data-a="charge">+ Ajouter une charge</button></div>
  <div class="grille" style="margin-top:14px"><label>Heures de travail en production par mois <small>toute l’équipe additionnée ; sert à répartir les charges</small>${champ('reglages.heuresMois',v(g.heuresMois),true)}</label></div>
  <p>Part des charges fixes : <b>${dt(chargesParHeure(g))}</b> par heure de travail.</p></div>
  <div class="carte"><h3>Prix de vente</h3><div class="grille">
  <label>Marge voulue (%) <small>part du prix de vente ; nécessaire pour avoir un prix conseillé</small>${champ('reglages.marge',g.marge,true)}</label>
  <label>TVA (%) <small>à confirmer avec le comptable</small>${champ('reglages.tva',g.tva,true)}</label>
  <label>Arrondir au-dessus (DT) <small>facultatif : 0,5 = prix en demi-dinars</small>${champ('reglages.arrondi',g.arrondi,true)}</label></div></div>`;
  vue.innerHTML = h;
}

function vueDrive(){
  vue.innerHTML = entete('Drive','Les données sont enregistrées dans le Drive du compte Google de Ô Pain Doré. À régler une fois sur chaque appareil.')
  + `<div class="carte"><div class="grille"><label>Adresse de liaison <small>se termine par /exec</small><input id="url" value="${esc(cnx.url)}"></label>
  <label>Code secret <small>demandez-le à la personne qui gère l’outil</small><input id="code" type="password" value="${esc(cnx.code)}"></label></div>
  <div class="rangee"><button class="plein" data-a="connecter">Connecter</button>${cnx.url?'<button data-a="lien">Copier le lien pour un autre appareil</button>':''}<button class="suppr" data-a="deconnecter">Déconnecter cet appareil</button></div></div>
  <div class="carte"><h3>Repartir de zéro</h3><p class="note">Efface tous les produits, ingrédients et charges, ici et dans le Drive (les sauvegardes du Drive restent).</p><button class="suppr" data-a="toutEffacer">Tout effacer</button></div>
  <div class="aide">Modifiez toujours les données <b>ici</b>, pas dans le tableau Google Sheets : il est réécrit à chaque enregistrement.</div>`;
}

const PAGES = {accueil:vueAccueil,assistant:()=>vueAssistant(),produits:vueProduits,ingredients:vueIngredients,charges:vueCharges,drive:vueDrive};
