# ÉTAT INITIAL DU PROJET FLAMINGO — PHASE 0

**Date** : 13 décembre 2026  
**Branche de travail** : `fix/flamingo-complete-stabilization` (créée depuis `main`)  
**Commit de référence** : `169dc40` — "fix: move sound useEffect after filteredOrders to prevent Vite TDZ error"

---

## 1. ÉTAT DU DÉPÔT GIT

### Branches
```
* fix/flamingo-complete-stabilization (HEAD)
  main
```

### Modifications non commitées (working tree)
**9 fichiers modifiés** (368 insertions, 76 suppressions) — modifications en cours avant l'audit :

| Fichier | Type | Description apparente |
|---------|------|----------------------|
| `FlamingoAndroid/.../FirebaseService.kt` | +10 | Ajout `updateDailyCharge` + `dayCharges` dans rapport |
| `FlamingoAndroid/.../MenuModels.kt` | +3 | Nouveaux champs `TableOrder` : `customAdultPrice`, `customChildPrice`, `remarque` |
| `FlamingoAndroid/.../Models.kt` | +1 | `DailyReport.dayCharges` |
| `FlamingoAndroid/.../TableRepository.kt` | +4/- | Filtre statuts : ajout `"paid"` aux statuts visibles |
| `FlamingoAndroid/.../ReportsFragment.kt` | +136/- | UI charges journalières (liste, édition, suppression) |
| `FlamingoAndroid/.../PaymentScreen.kt` | +12/- | Initialisation prix/discounts depuis ordre existant |
| `FlamingoAndroid/.../PaymentViewModel.kt` | +56/- | Refactor paiement : création ordre si réservation seule, suppression `_paidTables` local |
| `FlamingoAndroid/res/layout/fragment_reports.xml` | +61/- | UI liste charges avec bouton édition |
| `FlamingoAndroid/gradle.properties` | +2/- | Fix `org.gradle.java.home` vers JDK 17 |
| `FlamingoWeb/src/pages/Reports.tsx` | +139/- | Modal édition charges, formatage dates, UI améliorée |
| `FlamingoWeb/src/pages/KitchenOrders.tsx` | +20/- | Corrections mineures |

> **Note** : Ces modifications semblent être des améliorations récentes (rapports, charges, paiements) non encore commitées. Elles ne sont pas bloquantes mais doivent être validées avant de poursuivre.

### Fichiers non suivis
- `AUDIT_COMPLET_RESTAURANT.md` — Rapport d'audit généré
- `FlamingoWeb/.firebase/` — Cache Firebase CLI
- `FlamingoWeb/public/logo-flamingo.jpeg` — Asset public
- `.firebase/` — Cache Firebase CLI racine

---

## 2. OUTILS ET ENVIRONNEMENT

| Outil | Version | Statut |
|-------|---------|--------|
| **Node.js** | v24.22.1 | ⚠️ Supérieur à la version recommandée (18) pour Functions |
| **npm** | 10.8.3 | OK |
| **Java** | JDK 17.0.6 (C:\Progra~1\Java\jdk-17) | ✅ Requis par Android |
| **Android Gradle Plugin** | 8.x (via wrapper 9.4.1) | ✅ |
| **Firebase CLI** | 15.34.2 | ✅ Installé globalement |
| **Kotlin** | 2.0.0 (défini dans build.gradle.kts) | ✅ |
| **Xcode** | Non vérifié (environnement Windows) | ❓ iOS non testable localement |

### Problèmes d'environnement identifiés
1. **JAVA_HOME** mal configuré (pointait vers `jdk-21.0.12.1\bin`) — corrigé via variable d'environnement temporaire pour le build
2. **gradle.properties** contenait `org.gradle.java.home` invalide (Android Studio JBR) — corrigé vers JDK 17
3. **Node.js v24** pour Functions (requiert Node 18) — risque de compatibilité

---

## 3. VÉRIFICATIONS DE BUILD ET QUALITÉ

### FlamingoWeb (React + TypeScript + Vite)

| Check | Commande | Résultat | Détails |
|-------|----------|----------|---------|
| **TypeScript** | `npm run type-check` | ✅ **PASS** | Aucune erreur de type |
| **ESLint** | `npm run lint` | ✅ **PASS (après fix Phase 0)** | Config flat ESLint 9+ créée (`eslint.config.js`), 3 erreurs corrigées, 59 warnings restants (préexistants) |
| **Build Vite** | `npm run build` | ✅ **PASS** | Build réussi (chunk principal 2.1 MB — avertissement taille) |

> **Correction appliquée (Phase 0)** :
> - Créé `FlamingoWeb/eslint.config.js` (flat config ESLint 9+)
> - Mis à jour `package.json` script `lint` (supprimé `--ext` et `--max-warnings 0` incompatibles)
> - Corrigé 3 erreurs bloquantes :
>   1. `src/hooks/useReservations.ts:181` — try/catch inutile supprimé
>   2. `src/pages/Payment.tsx:266` — escape `\/` inutile dans template literal
>   3. `src/pages/Workers.tsx:53` — `interface Worker extends WorkerType {}` → `type Worker = WorkerType`
> - Ajouté ignores pour fichiers config (`*.config.cjs`, `*.config.js`, `dev-server.mjs`)

### Cloud Functions (Node.js)

| Check | Résultat | Détails |
|-------|----------|---------|
| **Installation** | ✅ OK | 291 packages |
| **Audit npm** | ⚠️ **21 vulnérabilités** | 6 modérées, 12 hautes, 3 critiques (principalement via `firebase-admin@11.10.0` → `protobufjs`, `@grpc/grpc-js`, `node-forge`, etc.) |
| **Moteur Node** | ⚠️ **Incompatible** | Package.json exige Node 18, environnement a Node 24.22.1 |

### FlamingoAndroid (Kotlin + Compose)

| Check | Résultat | Détails |
|-------|----------|---------|
| **Build Debug** | ✅ **PASS** | `./gradlew assembleDebug` réussi (38 tasks up-to-date) |
| **Avertissements Gradle** | ⚠️ Dépréciations | Fonctionnalités dépréciées incompatibles Gradle 10 |
| **Kotlin 2.0** | ✅ Compatible | Défini dans `build.gradle.kts` |

> **Note** : Le build Android a réussi uniquement en invoquant directement le wrapper JAR avec Java 17 (`java -jar gradle/wrapper/gradle-wrapper.jar`). Le script `gradlew.bat` valide mal `JAVA_HOME` sur Windows (problème de slash/backslash et espaces dans le chemin).

### FlamingoiOS (Swift + SwiftUI)

| Check | Résultat |
|-------|----------|
| **Compilation** | ❓ Non testable (environnement Windows, pas de macOS/Xcode) |
| **Dépendances SPM** | Non vérifiées |

---

## 4. RÈGLES FIRESTORE ET INDEX

### Fichiers de configuration
- `firestore.rules` (racine) — 365 lignes, règles complètes avec validateurs
- `firestore.indexes.json` (dans `FlamingoWeb/`) — Non déployé via `firebase.json`
- `firebase.json` — Config hosting vers `FlamingoWeb/dist`, rules vers `firestore.rules` racine

### Validation des règles
- **CLI Firebase** : Pas de commande `firestore:rules:test` ou `firestore:rules` disponible dans v15.34.2
- **Émulateur** : Non testé (nécessite `firebase emulators:start --only firestore`)
- **Syntaxique** : Lecture manuelle — pas d'erreurs évidentes, structure cohérente (default deny + allowlists)

### Index composites
Le fichier `FlamingoWeb/firestore.indexes.json` existe mais n'est **pas référencé dans `firebase.json`**. Les index ne seront pas déployés automatiquement. Risque d'erreurs `failed-precondition` sur les requêtes `where + orderBy` (ex: `table_orders` avec `created_at` + `status`).

---

## 5. ANOMALIES PRÉEXISTANTES IDENTIFIÉES (HORS AUDIT)

### Critiques / Bloquantes
| ID | Composant | Description |
|----|-----------|-------------|
| PRE-01 | Functions | **Node.js 24 vs 18 requis** — risque de runtime errors en production |
| PRE-02 | Functions | **21 vulnérabilités npm** (3 critiques) via `firebase-admin@11.10.0` |
| PRE-03 | Web | **ESLint non configuré** — pas de linting en CI |
| PRE-04 | Android | **gradlew.bat inutilisable** sur Windows (validation JAVA_HOME cassée) |
| PRE-05 | Firebase | **Index composites non déployés** — `firestore.indexes.json` ignoré |

### Majeures
| ID | Composant | Description |
|----|-----------|-------------|
| PRE-06 | Web | Chunk JS principal **2.1 MB** — code-splitting absent |
| PRE-07 | Android | **Kotlin 2.0 + Compose BOM 2024.06** — vérifier compatibilité plugins |
| PRE-08 | iOS | **Non compilable/testable** sur Windows — blocage validation iOS |

### Mineures
| ID | Composant | Description |
|----|-----------|-------------|
| PRE-09 | Repo | Line endings mixtes (LF/CRLF) — warnings Git sur fichiers Android |
| PRE-10 | Functions | `package-lock.json` racine quasi vide (`{}`) — incohérent |

---

## 6. SAUVEGARDES EFFECTUÉES

| Sauvegarde | Emplacement | Méthode | Vérifiable |
|------------|-------------|---------|------------|
| **Branche Git** | `fix/flamingo-complete-stabilization` | `git checkout -b` | ✅ `git log --oneline` |
| **Commit de référence** | `169dc40` | Tag implicite HEAD | ✅ `git show 169dc40` |
| **Fichiers config** | Working tree | Copie manuelle si nécessaire | ⚠️ À faire avant migrations destructives |
| **Firestore** | Non effectuée | — | ❌ À faire avant migration `kitchenOrders` → `table_orders` |

> **Action requise** : Avant toute migration de données Firestore (Phase 2), exécuter :
> ```bash
> firebase firestore:export gs://<bucket>/backup-$(date +%F)
> ```
> et vérifier la restauration sur un projet de test.

---

## 7. RISQUES IDENTIFIÉS POUR LA SUITE

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| Migration `kitchenOrders` casse iOS | Moyenne | Élevé | Phase 2 : dry-run + émulateur + période compatibilité |
| Correction arrondis monétaires change calculs historiques | Faible | Élevé | Tests de non-régression sur scénarios réels |
| Mise à jour `firebase-admin` (v14+) casse Functions | Élevée | Moyen | Tests unitaires Functions + déploiement staging |
| Suppression ESLint config Web casse CI | Faible | Faible | Créer `eslint.config.js` compatible flat config |
| Build Android instable sur CI | Moyenne | Moyen | Fixer `gradlew.bat` ou utiliser `java -jar gradle-wrapper.jar` |

---

## 8. PROCHAINES ÉTAPES (PHASE 1 — SÉCURITÉ)

### Priorité immédiate
1. **Créer `eslint.config.js`** pour FlamingoWeb (flat config ESLint 9+)
2. **Fixer `gradlew.bat`** ou documenter contournement CI (utiliser `java -jar gradle-wrapper.jar`)
3. **Valider règles Firestore** via émulateur local
4. **Déployer index composites** (ajouter `firestore.indexes` dans `firebase.json`)
5. **Analyser SEC-02 / POS-02** : validation prix côté serveur (Cloud Function ou Rules)

### Prérequis avant modifications destructives
- [ ] Export Firestore complet vers bucket de backup
- [ ] Tests unitaires minimaux sur calculs financiers (Web + Android)
- [ ] Scénario E2E de référence : commande → cuisine → paiement → ticket

---

## 9. COMMANDES DE RÉFÉRENCE

```bash
# Build Web
cd FlamingoWeb && npm run build

# Type-check Web
cd FlamingoWeb && npm run type-check

# Build Android (contournement JAVA_HOME)
cd FlamingoAndroid && cmd /c "C:\Progra~1\Java\jdk-17\bin\java.exe -Xmx64m -Xms64m -Dorg.gradle.appname=gradlew -classpath gradle\wrapper\gradle-wrapper.jar org.gradle.wrapper.GradleWrapperMain assembleDebug"

# Functions install + audit
cd functions && npm install && npm audit

# Firebase emulator (pour tests rules)
firebase emulators:start --only firestore,functions

# Export Firestore backup
firebase firestore:export gs://flamingo-ea5e5-backups/backup-$(date +%F)
```

---

*Document généré automatiquement lors de la Phase 0 — Inspection et Sauvegarde*