# Ô Pain Doré · Espace gestion

**Combien coûte vraiment un gâteau, et à quel prix le vendre ? Une application que la boulangerie utilise sur téléphone,
avec un assistant à qui l'on peut parler.**

Ô Pain Doré est une boulangerie-pâtisserie de Tunis. Après son [site vitrine](https://www.opaindoretunisie.com), il lui fallait
un outil de gestion simple : calculer le coût de revient de chaque produit et en déduire un prix de vente juste, sans tableur
compliqué. L'Espace gestion pose les questions une par une, à l'écrit ou à la voix, fait les calculs et range tout dans le
Drive de la boulangerie.

![Accueil de l'Espace gestion : trois étapes, les charges, les ingrédients et les gâteaux](docs/captures/accueil.webp)

---

## Ce que fait l'application

- **Calcule le coût de revient de chaque produit** : ingrédients (avec les pertes), temps de travail, four, part des charges
  fixes et emballage, pour chaque taille d'un même gâteau.
- **Propose un prix de vente** à partir de la marge voulue, avec la TVA et un arrondi au demi-dinar si on le souhaite,
  puis montre la marge réelle du prix retenu et signale un produit vendu sous son coût.
- **Un assistant qui comprend le français parlé** : on peut dicter « sac de farine 25 kilos à 40 dinars » ou
  « une heure et demie ». En mode simple, il pose les questions une à une ; en mode intelligent (Gemini), on parle librement.
- **Rien n'est enregistré sans accord** : l'IA ne fait que remplir un brouillon, les calculs sont faits par le code,
  et la personne confirme ou corrige avant l'enregistrement.
- **Les données restent chez la boulangerie** : synchronisation avec son Google Drive (fichier de données, classeur
  Google Sheets mis à jour automatiquement, sauvegarde quotidienne), gestion des conflits entre deux appareils.
- **Installable comme une application** et utilisable sans connexion : tout se resynchronise au retour du réseau.
- **Export Excel** de tous les produits et de leurs prix.

<p align="center"><img src="docs/captures/assistant-mobile.webp" alt="L'assistant sur téléphone" width="260"></p>

## Les six onglets

| Onglet | Ce qu'on y fait |
|---|---|
| Accueil | Les trois étapes à suivre (charges, ingrédients, gâteaux) et la formule du prix, expliquée simplement |
| Assistant | Calculer un gâteau, enregistrer des charges ou le prix d'un ingrédient, en écrivant ou en parlant |
| Produits & prix | Tous les produits par catégorie : coût, prix conseillé, prix de vente, et une fiche détaillée par produit |
| Ingrédients | Ce qui est acheté et à quel prix ; un changement de prix recalcule tous les produits |
| Charges | Heure de travail, heure de four, charges fixes du mois, marge, TVA, arrondi |
| Drive | Relier l'appareil au Drive de la boulangerie, ou envoyer un lien d'invitation à un autre appareil |

## Comment le prix est calculé

```
Coût de revient = ingrédients × (1 + pertes) + travail + four + part des charges fixes + emballage
Prix conseillé  = coût ÷ (1 − marge), plus la TVA éventuelle, arrondi au-dessus
Marge réelle    = ce que laisse le prix de vente finalement retenu
```

## La pile technique

- **Application web installable (PWA)** en JavaScript natif, sans framework : environ 900 lignes réparties en six fichiers.
- **Service worker** : l'interface reste disponible hors ligne.
- **Web Speech API** : dictée et lecture à voix haute des questions.
- **Google Apps Script** (`drive/Code.gs`, environ 160 lignes) : enregistrement dans le Drive, classeur Google Sheets,
  sauvegarde quotidienne et passerelle vers **Gemini** (offre gratuite) pour l'assistant intelligent.
- **GitHub Pages** pour l'hébergement de l'interface.

## Organisation des fichiers

```
index.html, manifest.webmanifest, sw.js   l'interface et l'installation hors ligne
assets/js/calcul.js        les calculs de coût et de prix, et la lecture des nombres dictés
assets/js/drive.js         sauvegarde locale, synchronisation avec le Drive, export Excel
assets/js/vues.js          les pages (accueil, produits, ingrédients, charges, Drive)
assets/js/assistant.js     l'assistant : questions, dictée, voix
assets/js/verification.js  le brouillon de l'IA, vérifié puis confirmé avant enregistrement
assets/js/app.js           les actions et le démarrage
drive/Code.gs              le script à installer dans le compte Google de la boulangerie
```

## Lancer en local

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Sans Drive relié, l'application fonctionne en **mode essai** : les données restent dans le navigateur et l'assistant
utilise le mode questions simples.

## Installer la liaison avec le Drive

1. Dans le compte Google de la boulangerie, créer un projet Apps Script et y coller `drive/Code.gs`.
2. Ajouter la propriété de script `CODE_SECRET` (12 caractères minimum) : c'est le code demandé sur chaque appareil.
3. Exécuter `installer()` une fois (il crée le dossier, le classeur et le dossier de sauvegardes dans le Drive),
   puis déployer en **application Web** ; l'adresse obtenue se termine par `/exec`.
4. Pour l'assistant intelligent : ajouter la propriété de script `GEMINI_KEY` (clé créée sur aistudio.google.com),
   puis exécuter `testerIA()`.
5. Dans l'application, onglet **Drive** : coller l'adresse `/exec` et le code secret.

## Données

**Ne jamais ajouter dans ce dépôt de données, de coûts, le code secret ni la clé IA** : tout vit dans le Drive de la
boulangerie. Les captures ci-dessus sont prises en mode essai, sans aucune donnée.
