/**
 * Ô Pain Doré : liaison entre l'outil et le Drive de la boulangerie.
 * À coller dans https://script.google.com avec le compte Google contact@opaindoretunisie.com.
 */
const DOSSIER = 'Ô Pain Doré - Coûts et prix';
const CLASSEUR = 'Ô Pain Doré - Produits et prix';
const FICHIER = 'donnees.json';

/** À lancer UNE fois, après avoir ajouté la propriété CODE_SECRET. */
function installer() {
  const props = PropertiesService.getScriptProperties();
  const code = props.getProperty('CODE_SECRET');
  if (!code || code.length < 12) {
    throw new Error('Ajoutez d\'abord la propriété CODE_SECRET (12 caractères minimum).');
  }
  if (!props.getProperty('DOSSIER_ID')) {
    const dossier = DriveApp.createFolder(DOSSIER);
    dossier.createFolder('Sauvegardes');
    const classeur = SpreadsheetApp.create(CLASSEUR);
    DriveApp.getFileById(classeur.getId()).moveTo(dossier);
    const fichier = dossier.createFile(FICHIER, '', 'application/json');
    props.setProperties({
      DOSSIER_ID: dossier.getId(),
      CLASSEUR_ID: classeur.getId(),
      FICHIER_ID: fichier.getId(),
      REV: '0'
    });
  }
  Logger.log('Installation terminée. Regardez dans le Drive : ' + DOSSIER);
}

function doPost(e) {
  const verrou = LockService.getScriptLock();
  try {
    const req = JSON.parse(e.postData.contents);
    const props = PropertiesService.getScriptProperties();
    if (!props.getProperty('CODE_SECRET') || req.code !== props.getProperty('CODE_SECRET')) {
      Utilities.sleep(1500); // ralentit les essais au hasard
      return reponse({ ok: false, erreur: 'Code secret incorrect' });
    }
    verrou.waitLock(20000);
    const rev = Number(props.getProperty('REV') || 0);
    const fichier = DriveApp.getFileById(props.getProperty('FICHIER_ID'));

    if (req.action === 'charger') {
      const texte = fichier.getBlob().getDataAsString('UTF-8');
      return reponse({ ok: true, rev: rev, donnees: texte ? JSON.parse(texte) : null });
    }
    if (req.action === 'enregistrer') {
      if (req.rev !== rev) return reponse({ ok: false, erreur: 'conflit', rev: rev });
      sauvegardeDuJour(props, fichier);
      fichier.setContent(JSON.stringify(req.donnees));
      ecrireTableaux(props.getProperty('CLASSEUR_ID'), req.tableaux);
      props.setProperty('REV', String(rev + 1));
      return reponse({ ok: true, rev: rev + 1 });
    }
    return reponse({ ok: false, erreur: 'Action inconnue' });
  } catch (err) {
    return reponse({ ok: false, erreur: String(err.message || err) });
  } finally {
    if (verrou.hasLock()) verrou.releaseLock();
  }
}

/** Une copie par jour, faite avant la première modification de la journée. */
function sauvegardeDuJour(props, fichier) {
  const jour = Utilities.formatDate(new Date(), 'Africa/Tunis', 'yyyy-MM-dd');
  if (props.getProperty('DERNIERE_COPIE') === jour || fichier.getSize() === 0) return;
  const dossiers = DriveApp.getFolderById(props.getProperty('DOSSIER_ID')).getFoldersByName('Sauvegardes');
  if (dossiers.hasNext()) {
    fichier.makeCopy('donnees-' + jour + '.json', dossiers.next());
    props.setProperty('DERNIERE_COPIE', jour);
  }
}

/** Réécrit les onglets lisibles du classeur. */
function ecrireTableaux(id, tableaux) {
  const classeur = SpreadsheetApp.openById(id);
  Object.keys(tableaux).forEach(function (nom) {
    const lignes = tableaux[nom].map(function (ligne) {
      return ligne.map(function (v) {
        // empêche qu'un texte soit interprété comme une formule
        return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
      });
    });
    const feuille = classeur.getSheetByName(nom) || classeur.insertSheet(nom);
    feuille.clearContents();
    feuille.getRange(1, 1, lignes.length, lignes[0].length).setValues(lignes);
    feuille.getRange(1, 1, 1, lignes[0].length).setFontWeight('bold').setBackground('#f3e6c8');
    feuille.setFrozenRows(1);
    feuille.autoResizeColumns(1, lignes[0].length);
  });
  const vide = classeur.getSheetByName('Sheet1') || classeur.getSheetByName('Feuille 1');
  if (vide && classeur.getSheets().length > 1) classeur.deleteSheet(vide);
}

function reponse(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet)).setMimeType(ContentService.MimeType.JSON);
}
