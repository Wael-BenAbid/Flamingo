# Procédure de Migration : `kitchenOrders` → `table_orders`

## Contexte
La collection `kitchenOrders` (schéma iOS legacy) coexiste avec `table_orders` (schéma Web/Android unifié). Cette migration consolide vers `table_orders` comme source unique de vérité.

## Schémas

### `kitchenOrders` (legacy iOS)
| Champ | Type | Notes |
|-------|------|-------|
| `tableNumber` | `Int` | Numéro de table (entier) |
| `tableNumberStr` | `String` | Nom format Web (ex: "Cabane 5") |
| `items[]` | Array | `{name, quantity, note, itemId}` |
| `status` | String | `"pending" \| "preparing" \| "inProgress" \| "ready" \| "served"` |
| `category` | String? | `"cuisine" \| "bar"` |
| `notes` | String? | Notes libres |
| `createdAt` | Timestamp | Champ iOS |
| `createdAtWeb` | Timestamp | Champ Web (`created_at`) |
| `updatedAt` | Timestamp | MAJ |

### `table_orders` (Web/Android - cible)
| Champ | Type | Notes |
|-------|------|-------|
| `table_number` | `String` | Nom complet (ex: "Cabane 5") |
| `server_id` | `String` | UID serveur |
| `server_name` | `String` | Nom serveur |
| `status` | String | `"pending" \| "preparing" \| "ready" \| "paid"` |
| `items[]` | Array | `{item_id, name, quantity, notes, unit_price}` |
| `total_price` | Number | Total articles |
| `grandTotal` | Number? | Total final avec remise |
| `discountPercent` | Number | % remise |
| `discountAmount` | Number | Montant remise |
| `remarque` | String | Notes paiement |
| `customAdultPrice` | Number | Prix adulte personnalisé |
| `customChildPrice` | Number | Prix enfant personnalisé |
| `adults` | Number | Nb adultes |
| `children` | Number | Nb enfants |
| `clientName` | String | Nom client |
| `source` | String | `"walkin" \| "reservation_payment" \| "table_payment"` |
| `scheduled_time` | String? | Heure programmée |
| `created_at` | Timestamp | Création |
| `updated_at` | Timestamp | MAJ |
| `paidAt` | Timestamp? | Paiement |
| `voidedAt` | Timestamp? | Annulation |

## Mapping des champs

| `kitchenOrders` | → | `table_orders` | Transformation |
|-----------------|---|----------------|----------------|
| `tableNumberStr` | → | `table_number` | Priorité à `tableNumberStr`, sinon `"Table {tableNumber}"` |
| `tableNumber` (Int) | → | `table_number` | Fallback si `tableNumberStr` absent |
| `status` | → | `status` | `inProgress` → `preparing`, `served` → `served` |
| `items[]` | → | `items[]` | Mapping 1:1, `unit_price = 0` (corrigé au paiement) |
| `category` | → | `category` | Direct (`"cuisine" \| "bar"`) |
| `notes` | → | `notes` | Direct |
| `createdAtWeb` / `createdAt` | → | `created_at` | Priorité `createdAtWeb` |
| `updatedAt` | → | `updated_at` | Direct |

**Champs ajoutés (valeurs par défaut)** :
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
- `paidAt`: `null`
- `voidedAt`: `null`

## Script de migration

**Fichier** : `migrate-kitchen-orders.js` (à la racine du projet)

### Utilisation
```bash
# Mode simulation (recommandé en premier)
node migrate-kitchen-orders.js --dry-run

# Exécution réelle (nécessite credentials Firebase)
# Prérequis: gcloud auth application-default login
node migrate-kitchen-orders.js
```

### Fonctionnalités
- ✅ Mode DRY-RUN (`--dry-run` ou `-d`) — simulation sans écriture
- ✅ Conservation des IDs documents (même ID dans `table_orders`)
- ✅ Mapping statuts complet (`inProgress` → `preparing`)
- ✅ Priorité timestamps (`createdAtWeb` > `createdAt`)
- ✅ Items: `unit_price = 0` (sera mis à jour au paiement)
- ✅ Logs détaillés par document
- ✅ Résumé final (migrés, ignorés, erreurs)
- ✅ Idempotence (vérification `exists()` avant écriture)

## Étapes de migration en production

### 1. Préparation (obligatoire)
```bash
# 1. Backup Firestore complet
firebase firestore:export gs://flamingo-ea5e5-backups/backup-$(date +%F)

# 2. Vérifier le backup
firebase firestore:import gs://flamingo-ea5e5-backups/backup-$(date +%F) --dry-run
```

### 2. Test en environnement de staging
```bash
# Avec projet de staging
gcloud config set project flamingo-staging
node migrate-kitchen-orders.js --dry-run
node migrate-kitchen-orders.js
```

### 3. Validation post-migration
```bash
# Compter documents
firebase firestore:query "kitchenOrders" --count
firebase firestore:query "table_orders" --count

# Vérifier échantillon
firebase firestore:query "table_orders" --limit 10
```

### 4. Migration production
```bash
gcloud config set project flamingo-ea5e5
node migrate-kitchen-orders.js
```

### 5. Validation post-migration
- [ ] Compteur `kitchenOrders` = `table_orders` (nouveaux)
- [ ] iOS `OrderTicketView` affiche commandes migrées
- [ ] Web `KitchenOrders` affiche commandes migrées
- [ ] Android `KitchenDashboardScreen` affiche commandes migrées
- [ ] Statuts `paid` préservés
- [ ] Timestamps préservés

### 6. Nettoyage (après validation 1 semaine)
```bash
# Supprimer collection kitchenOrders
firebase firestore:delete kitchenOrders --recursive
```

## Rollback d'urgence
```bash
# Restaurer depuis backup
firebase firestore:import gs://flamingo-ea5e5-backups/backup-YYYY-MM-DD
```

## Vérifications post-migration iOS
Le modèle `KitchenOrder` (Swift) est déjà compatible grâce aux champs :
- `tableNumberStr` (`table_number`)
- `createdAtWeb` (`created_at`)
- `updatedAt` (`updated_at`)
- `status` mapping automatique via `KitchenOrderStatus`

Aucune modification de code iOS requise post-migration.

## Rollback d'urgence
```bash
# Si problème critique
firebase firestore:import gs://flamingo-ea5e5-backups/backup-YYYY-MM-DD
# Puis redéployer versions précédentes si nécessaire
```

## Checklist de validation

| Étape | Responsable | Date | Signé |
|-------|-------------|------|-------|
| Backup Firestore effectué | | | |
| Test DRY-RUN staging OK | | | |
| Migration staging OK | | | |
| Validation iOS/Android/Web staging | | | |
| Backup production effectué | | | |
| Migration production OK | | | |
| Validation iOS/Android/Web prod | | | |
| Suppression `kitchenOrders` | | | |

---

*Document généré le 13 décembre 2026 — Branche `fix/flamingo-complete-stabilization`*