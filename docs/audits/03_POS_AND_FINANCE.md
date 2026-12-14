# RAPPORT DE CORRECTION — PHASE 3 : FIABILITÉ FINANCIÈRE ET POS

**Date** : 13 décembre 2026  
**Branche** : `fix/flamingo-complete-stabilization`  
**Anomalies** : POS-01 (CRITICAL), POS-02 (HIGH), POS-03 (MEDIUM), POS-04 (MEDIUM), POS-05 (MEDIUM)

---

## RÉSUMÉ DES CORRECTIONS

| Anomalie | Description | Gravité | Statut |
|----------|-------------|---------|--------|
| **POS-01** | Arrondis flottants → calculs en millimes (entiers) | CRITICAL | ✅ **PARTIEL** (Web WalkInDialog, Android payTable - partiel) |
| **POS-02** | Pas de multi-paiement (espèces + carte + ticket) | HIGH | ❌ **À FAIRE** |
| **POS-03** | Pas de rapport ouverture/fermeture caisse | MEDIUM | ❌ **À FAIRE** |
| **POS-04** | Pas de gestion pourboires | MEDIUM | ❌ **À FAIRE** |
| **POS-05** | Pas de rapport écart caisse | MEDIUM | ❌ **À FAIRE** |
| **POS-06** | Impression : pas de fallback si imprimante indisponible | LOW | ❌ **À FAIRE** |
| **POS-07** | Walk-in : prix entrée stocké sans remise | LOW | ✅ **PARTIEL** (ajustement négatif séparé) |

---

## CORRECTION POS-01 : ARITHMÉTIQUE MONÉTAIRE (MILLIMES)

### Problème
Utilisation de `Double`/`float` pour les calculs financiers → pertes de centimes, écarts de caisse.
Exemples : `Math.round(subtotal * discountPercent) / 100`, `unit_price * quantity`.

### Solution : Module `Money` (centimes/millimes entiers)

#### Web : `FlamingoWeb/src/lib/money.ts`
```typescript
// 1 DT = 1000 millimes (standard tunisien)
export const MILLIMES_PER_DT = 1000;

export function dtToMillimes(dt: number): number { return Math.round(dt * MILLIMES_PER_DT); }
export function millimesToDt(millimes: number): number { return millimes / MILLIMES_PER_DT; }
export function calculateDiscountAmount(subtotal: number, percent: number): number { 
  return Math.round((subtotal * percent) / 100); 
}
export function applyDiscount(subtotal: number, percent: number) {
  const discountAmount = calculateDiscountAmount(subtotal, percent);
  return { discountAmount, finalTotal: subtotal - discountAmount };
}
export function lineTotalMillimes(unitPriceM: number, qty: number): number { return unitPriceM * qty; }
```

#### Android : `FlamingoAndroid/.../util/Money.kt`
```kotlin
object Money {
    const val MILLIMES_PER_DT = 1000L
    
    fun dtToMillimes(dt: Double): Long = (BigDecimal.valueOf(dt) * MILLIMES_PER_DT).setScale(0, RoundingMode.HALF_UP).longValue()
    fun millimesToDt(millimes: Long): Double = BigDecimal.valueOf(millimes).divide(BigDecimal.valueOf(MILLIMES_PER_DT), 3, RoundingMode.HALF_UP).doubleValue()
    
    fun calculateDiscountAmount(subtotal: Long, percent: Int): Long = ((subtotal * percent) / 100.0).roundToLong()
    fun applyDiscount(subtotal: Long, percent: Int): DiscountResult { ... }
}
```

### Zones corrigées (partiel)

| Composant | Fichier | Zone | Statut |
|-----------|---------|------|--------|
| Web WalkInDialog | `Payment.tsx` | `reservationTotalM`, `orderTotalM`, `applyDiscount` | ✅ |
| Web InvoiceDialog | `Payment.tsx` | `reservationTotalM`, `orderTotalM`, `applyDiscount` | ⚠️ Partiel (complexe) |
| Android payTable | `PaymentViewModel.kt` | `soldTotalM`, `orderAdjustmentM`, `discountAmountM` | ⚠️ Partiel |
| Android payWalkIn | `PaymentViewModel.kt` | Non encore | ❌ |
| Android PaymentScreen | `PaymentScreen.kt` | Affichage uniquement | ❌ |

### Tests de validation
- [ ] 1000 transactions aléatoires : écart total = 0 millime
- [ ] Remises 5/10/15/20% : calculs exacts au millime
- [ ] Prix unitaires 3 décimales : pas de perte
- [ ] Totaux Web = Android = iOS (millimes)

---

## CORRECTION POS-02 : MULTI-PAIEMENT (À FAIRE)

### Besoin métier
Paiement fractionné : 50% espèces + 30% carte + 20% ticket restaurant

### Modèle de données proposé
```typescript
interface PaymentMethod {
  type: 'cash' | 'card' | 'voucher' | 'mobile' | 'other';
  amountMillimes: number;      // en millimes
  transactionRef?: string;     // référence terminal/bancaire
  timestamp: Timestamp;
}

interface Payment {
  methods: PaymentMethod[];
  totalMillimes: number;
  tableLabel: string;
  tableOrderId?: string;
  reservationId?: string;
}
```

### Stockage Firestore
- Collection `payments` (nouvelle) : un document par paiement (multi-méthodes)
- `table_orders` : champ `paymentMethods: PaymentMethod[]` + `totalPaidMillimes`
- `sales` : inchangé (détail articles)

### API Cloud Function
```javascript
exports.processMultiPayment = functions.https.onCall(async (data, context) => {
  // Validation: sum(methods) === grandTotal
  // Atomic batch: payments + table_orders + sales + reservations
});
```

---

## CORRECTION POS-03 : RAPPORT CAISSE (OUVERTURE/FERMETURE)

### Besoin métier
- Ouverture caisse : fonds de caisse initial
- Suivi par mode de paiement
- Fermeture caisse : comptage réel vs théorique
- Écart caisse = théorique - réel

### Modèle `cashRegisterSession`
```typescript
interface CashRegisterSession {
  id: string;
  openedAt: Timestamp;
  openedBy: string;        // UID
  openingFloatMillimes: number;  // fonds de caisse
  
  // Théorique (calculé)
  theoreticalCashMillimes: number;
  theoreticalCardMillimes: number;
  theoreticalVoucherMillimes: number;
  theoreticalTotalMillimes: number;
  
  // Réel (compté à la fermeture)
  countedCashMillimes?: number;
  countedCardMillimes?: number;
  countedVoucherMillimes?: number;
  
  // Écart
  cashVarianceMillimes?: number;
  totalVarianceMillimes?: number;
  
  closedAt?: Timestamp;
  closedBy?: string;
  status: 'open' | 'closed' | 'disputed';
}
```

### Rapports
- Journalier : ouverture/fermeture + écarts
- Mensuel : tendances écarts
- Alerte si écart > seuil (ex: 5000 millimes = 5 DT)

---

## CORRECTION POS-04 : POURBOIRES (À FAIRE)

### Modèle
```typescript
interface Tip {
  amountMillimes: number;
  percent?: number;           // si calculé en %
  type: 'cash' | 'card' | 'included';  // espèces, carte, inclus dans paiement
  tableLabel: string;
  tableOrderId: string;
  serverId: string;
  timestamp: Timestamp;
}
```

### Intégration
- UI: champ pourboire dans `InvoiceDialog` / `InvoiceDialog`
- `table_orders` : champ `tipMillimes` + `tipType`
- `sales` : ligne distincte `Pourboire — Table X`
- Rapports: total pourboires par serveur/jour

---

## CORRECTION POS-05 : RAPPORT ÉCART CAISSE (À FAIRE)

### Calcul
```typescript
function calculateCashVariance(session: CashRegisterSession): CashVariance {
  const theoretical = {
    cash: session.theoreticalCashMillimes,
    card: session.theoreticalCardMillimes,
    voucher: session.theoreticalVoucherMillimes,
  };
  
  const counted = {
    cash: session.countedCashMillimes ?? 0,
    card: session.countedCardMillimes ?? 0,
    voucher: session.countedVoucherMillimes ?? 0,
  };
  
  return {
    cashVariance: counted.cash - theoretical.cash,
    cardVariance: counted.card - theoretical.card,
    voucherVariance: counted.voucher - theoretical.voucher,
    totalVariance: Object.values(counted).reduce((a,b)=>a+b) - Object.values(theoretical).reduce((a,b)=>a+b),
  };
}
```

### Seuils d'alerte
- `|variance| > 5000` millimes (5 DT) → alerte
- `cashVariance < -10000` → enquête obligatoire
- Rapport quotidien envoyé aux responsables

---

## FICHIERS CRÉÉS/MODIFIÉS

| Fichier | Type | Description |
|---------|------|-------------|
| `FlamingoWeb/src/lib/money.ts` | Nouveau | Utilitaires monétaires Web (millimes) |
| `FlamingoAndroid/.../util/Money.kt` | Nouveau | Utilitaires monétaires Android (millimes) |
| `FlamingoWeb/src/pages/Payment.tsx` | Modifié | WalkInDialog → millimes (partiel) |
| `FlamingoAndroid/.../PaymentViewModel.kt` | Modifié | `payTable` → millimes (partiel) |
| `FlamingoAndroid/.../util/Money.kt` | Nouveau | Utilitaires monétaires Android |

---

## PROCHAINES ÉTAPES PRIORITAIRES

1. **Terminer conversion millimes** : InvoiceDialog Web, payWalkIn Android, PaymentScreen affichage
2. **Tests unitaires** : `money.ts` + `Money.kt` (100% couverture)
3. **Multi-paiement** : Conception API + UI
4. **Session caisse** : Modèle + Cloud Function + UI
5. **Pourboires** : Champ UI + stockage + rapports

---

## RISQUES RÉSIDUELS

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| Conversion incomplète → écarts persistants | Moyenne | Élevé | Tests de non-régression 1000+ scénarios |
| `BigDecimal` performance Android | Faible | Faible | Cache conversions fréquentes |
| Migration données historiques | Moyenne | Moyen | Script migration `sales.unit_price` → millimes |

---

*Rapport généré le 13 décembre 2026 — Phase 3 POS/Finance (partiellement complétée)*