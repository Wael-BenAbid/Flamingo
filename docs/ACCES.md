# Accès à Flamingo

Aucune adresse e-mail n'est écrite dans le code. Une personne est reconnue par l'identifiant
(UID) de son compte Firebase.

| Document Firestore | Signification | Qui peut l'écrire |
|---|---|---|
| `owners/{uid}` | Le propriétaire | Console Firebase uniquement |
| `admin/{uid}` | Un administrateur | Le propriétaire |
| `workers/{uid}`, champ `role` | Le rôle d'un employé | Le propriétaire |
| `access_requests/{uid}` | Une personne qui attend | La personne elle-même |
| `blocked_users/{uid}` | Un accès refusé ou désactivé | Le propriétaire |

## Accepter une personne

1. La personne se connecte (site ou téléphone). Elle voit que sa demande est envoyée.
2. Le propriétaire ouvre la page **Tracking** du site, choisit un rôle, puis **Accepter**.
3. Le site s'ouvre tout seul pour la personne. Sur téléphone, elle se reconnecte.

Un administrateur gère les fiches du personnel, mais ne peut ni donner ni changer un rôle.
La catégorie d'une fiche (« Serveur », « Barman »…) ne donne aucun accès à elle seule.

## Première mise en service

L'ordre compte. Le site est publié automatiquement à chaque fusion dans `main` : fusionner avant
les étapes 1 et 2 bloquerait tout le monde, propriétaire compris.

1. **Créer le propriétaire.** Console Firebase → Authentication : copier l'UID du compte.
   Puis Firestore → collection `owners` → nouveau document dont l'identifiant est cet UID,
   avec un champ quelconque (par exemple `createdAt`).
   Pour chaque administrateur à garder, vérifier que `admin/{UID}` existe, sinon le créer ;
   supprimer les autres.
2. **Publier les règles** : copier `firestore.rules` dans Firestore → Règles → Publier.
   Garder une copie des anciennes règles pour pouvoir revenir en arrière.
3. **Fusionner la branche dans `main`** : le nouveau site est mis en ligne.
4. **Installer la nouvelle application** sur les téléphones.
5. Ouvrir la page **Tracking** et redonner un rôle aux employés dont la fiche n'en a pas.

Entre les étapes 2 et 3, l'ancien site et les anciennes applications n'affichent pas les demandes
d'accès : faire les deux à la suite, en dehors des heures de service.

## Vérifier les règles

```bash
cd FlamingoWeb
npm run test:rules           # qui peut faire quoi, sur l'émulateur local
npm run test:e2e:emulators   # demande → acceptation → entrée, dans un navigateur
```

Il faut Java et la commande `firebase`, et `npm ci` dans `functions/` pour les données de démonstration.
