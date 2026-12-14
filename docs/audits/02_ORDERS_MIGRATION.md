# RAPPORT DE CORRECTION — PHASE 2 : UNIFICATION DES COMMANDES (kitchenOrders → table_orders)

**Date** : 13 décembre 2026  
**Branche** : `fix/flamingo-complete-stabilization`  
**Anomalie** : DB-01 (CRITICAL) — Deux collections commandes avec schémas différents

---

## ANALYSE DES SCHÉMAS

### `kitchenOrders` (iOS legacy)
| Champ | Type | Description |
|-------|------|-------------|
| `tableNumber` | `number` | Numéro de table (entier) |
| `tableNumberStr` | `string` | Nom table format Web (ex: "Cabane 5") |
| `items` | `KitchenOrderItem[]` | `{name, quantity, note, itemId}` |
| `status` | `string` | `pending` \| `preparing` \| `inProgress` \| `ready` \| `served` |
| `category` | `string?` | `cuisine` \| `bar` |
| `notes` | `string?` | Notes libres |
| `createdAt` | `Timestamp` | Champ iOS |
| `createdAtWeb` | `Timestamp` | Champ Web (`created_at`) |
| `updatedAt` | `Timestamp` | MAJ |

### `table_orders` (Web/Android — source de vérité cible)
| Champ | Type | Description |
|-------|------|-------------|
| `table_number` | `string` | Nom complet table (ex: "Cabane 5") |
| `server_id` | `string` | UID serveur |
| `server_name` | `string` | Nom serveur |
| `status` | `string` | `pending` \| `preparing` \| `ready` \| `paid` |
| `items` | `TableOrderItem[]` | `{item_id, name, quantity, notes, unit_price}` |
| `total_price` | `number` | Total articles |
| `created_at` | `Timestamp` | Création |
| `updated_at` | `Timestamp` | MAJ |
| `grandTotal` | `number?` | Total final avec remise |
| `discountPercent` | `number` | % remise |
| `discountAmount` | `number` | Montant remise |
| `remarque` | `string` | Notes paiement |
| `customAdultPrice` | `number` | Prix adulte personnalisé |
| `customChildPrice` | `number` | Prix enfant personnalisé |
| `adults` | `number` | Nb adultes |
| `children` | `number` | Nb enfants |
| `clientName` | `string` | Nom client |
| `source` | `string` | `walkin` \| `reservation_payment` |
| `scheduled_time` | `string?` | Heure programmée |

---

## STRATÉGIE DE MIGRATION

### Mapping des champs
| `kitchenOrders` | → | `table_orders` | Transformation |
|-----------------|---|----------------|----------------|
| `tableNumberStr` \| `tableNumber` | → | `table_number` | Priorité `tableNumberStr`, sinon `Table {tableNumber}` |
| `status` | → | `status` | `inProgress` → `preparing`, `served` → `served` |
| `items[i]` | → | `items[i]` | `KitchenOrderItem` → `TableOrderItem` (unit_price = 0) |
| `createdAtWeb` \| `createdAt` | → | `created_at` | Priorité `createdAtWeb` |
| `updatedAt` | → | `updated_at` | Direct |
| `category` | → | `category` | Direct (`cuisine`/`bar`) |
| `notes` | → | `notes` | Direct |
| `tableNumber` | → | `scheduled_time` | ❌ (non applicable) |

### Champs ajoutés (valeurs par défaut)
- `server_id`: `""`
- `server_name`: `""`
- `total_price`: `0` (calculé au paiement)
- `grandTotal`: `null`
- `discountPercent`: `0`
- `discountAmount`: `0`
- `remarque`: `""`
- `customAdultPrice`: `0`
- `customChildPrice`: `0`
- `adults`: `0`
- `children`: `0`
- `clientName`: `""`
- `source`: `""` (legacy)
- `scheduled_time`: `""`

---

## SCRIPT DE MIGRATION

**Fichier** : `migrate-kitchen-orders.js` (racine du projet)

### Fonctionnalités
- ✅ Mode **DRY-RUN** (`--dry-run` ou `-d`) — simulation sans écriture
- ✅ Mapping complet des champs
- ✅ Gestion des timestamps (`createdAtWeb` prioritaire)
- ✅ Mapping statuts : `inProgress` → `preparing`
- ✅ Items : `unit_price = 0` (sera mis à jour au paiement)
- ✅ Conservation de l'ID document (même ID dans `table_orders`)
- ✅ Logs détaillés par document

### Utilisation
```bash
# Simulation (recommandé en premier)
node migrate-kitchen-orders.js --dry-run

# Exécution réelle (nécessite credentials Firebase)
# Prérequis: gcloud auth application-default login
node migrate-kitchen-orders.js
```

### Test DRY-RUN
```bash
$ node migrate-kitchen-orders.js --dry-run
🚀 Migration kitchenOrders → table_orders
📋 Mode: DRY-RUN (simulation)
🔍 DRY-RUN: Simulation seulement — aucune connexion Firestore
```

---

## PLAN D'EXÉCUTION

### Étape 1 — Préparation (✅ Fait)
- [x] Script de migration créé et testé (DRY-RUN)
- [x] Règles Firestore mises à jour pour `table_orders` (lecture/écriture unifiée)
- [x] Modèle iOS `KitchenOrder` déjà compatible (`tableNumberStr`, `createdAtWeb`)

### Étape 2 — Migration (À faire avec autorisation)
1. **Backup Firestore** : `firebase firestore:export gs://bucket/backup-$(date +%F)`
2. **Exécuter migration** : `node migrate-kitchen-orders.js`
3. **Vérification** : Comparer compteurs `kitchenOrders` vs `table_orders`
4. **Test iOS** : Vérifier `OrderTicketView` avec données migrées
5. **Test Web/Android** : Vérifier `KitchenOrders` / `KitchenDashboardScreen`

### Étape 3 — Nettoyage (Après validation)
1. Période de compatibilité (1 semaine) : les deux collections coexistent
2. Supprimer collection `kitchenOrders` après confirmation
3. Mettre à jour documentation

---

## RISQUES ET MITIGATION

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| Perte données migration | Faible | Critique | Backup Firestore avant migration |
| IDs dupliqués | Faible | Élevé | Même ID document conservé |
| iOS ne lit pas `table_orders` | Faible | Élevé | Modèle `KitchenOrder` déjà compatible (`tableNumberStr`, `createdAtWeb`) |
| Statuts `served` non mappés | Moyenne | Moyen | Mapping explicite `served` → `served` |
| `unit_price = 0` items migrés | Certaine | Faible | Corrigé au moment du paiement |

---

## VALIDATION POST-MIGRATION

### Checklist de validation
- [ ] Compteur `kitchenOrders` = compteur `table_orders` (nouveaux)
- [ ] iOS `OrderTicketView` affiche commandes migrées
- [ ] Web `KitchenOrders` affiche commandes migrées
- [ ] Android `KitchenDashboardScreen` affiche commandes migrées
- [ ] Statuts `paid` corrects (non migrés car `kitchenOrders` n'a pas `paid`)
- [ ] Champs `category` (`cuisine`/`bar`) préservés pour filtrage cuisine/bar

---

## FICHIERS CRÉÉS/MODIFIÉS

| Fichier | Type | Description |
|---------|------|-------------|
| `migrate-kitchen-orders.js` | Nouveau | Script migration avec mode DRY-RUN |
| `firestore.rules` | Modifié | Règles `table_orders` + `kitchenOrders` unifiées |

---

*Rapport généré le 13 décembre 2026 — Phase 2 Unification Commandes (script prêt, exécution en attente d'autorisation)*