# Flamingo — Audit UI/UX & Proposition Design System « Flamingo UI »

> **Document d'audit et de spécification** — Étape 1 obligatoire avant toute modification de code.

---

## 1. Diagnostic Visuel & Ergonomique Cross-Plateforme

### 1.1 FlamingoWeb (React + TypeScript + Tailwind)

| Aspect | Constat |
|--------|---------|
| **Design Tokens** | ✅ Bien centralisés via CSS variables (`index.css`) + `tailwind.config.cjs`. Palette cohérente (Flamingo Rose `#FF7A85`, Navy `#1A365D`, Gold `#FCD34D`, Sand `#FAFAF9`). Modes clair/sombre complets. |
| **Composants UI** | ✅ Bibliothèque `components/ui/` basée sur Radix/Base UI + CVA (Button, Card, Badge, Dialog, Input, Table, Skeleton, etc.). Variantes `default/outline/ghost/destructive` et tailles `xs/sm/default/lg/icon`. |
| **Typographie** | Police `Geist Variable` / `Inter` définie. **Manque** : `tabular-nums` pour prix/chronomètres, scale typographique explicite (h1–h6, body, caption, mono). |
| **Espacement / Rayons** | Radius via CSS variables (`--radius`, `--radius-lg/md/sm`). **Incohérence** : certains composants utilisent `rounded-lg` (8px) d'autres `rounded-2xl` (16px) sans système unifié. |
| **Écrans critiques** | |
| • `Dashboard.tsx` | KPIs lisibles, mais cartes hétérogènes (certaines glass, d'autres neutres). Graphiques (Recharts) sans thème unifié. |
| • `PlaceOrder.tsx` (POS) | Grille tables + panier latéral. **Problèmes** : zones tactiles < 44px sur mobile, prix sans `tabular-nums`, contraste états « Libre / Occupée / À encaisser » faible. |
| • `KitchenOrders.tsx` (KDS) | Liste commandes avec chronomètres. **Problèmes** : pas de code couleur urgence (ex. >15min = rouge), cartes trop compactes, scroll horizontal possible sur tablette. |
| • `Payment.tsx` | Formulaire dense, champs montant/prix sans alignement tabulaire, remise % sans chips visuels prédéfinis (0/5/10/15/20). |
| • `Inventory.tsx` | Tableau stock avec seuils. **Problèmes** : pas de skeleton loading, empty state générique, actions (réappro) peu visibles. |
| **États UI** | ✅ Skeletons (`components/ui/skeleton.tsx`), ✅ Empty states épars, ⚠️ Toasts/Alertes non standardisés, ⚠️ Confirmations destructives (annulation commande, clôture caisse) manquantes ou incohérentes. |
| **Responsive** | Sidebar collapsible, breakpoints Tailwind. **Problème** : POS (`PlaceOrder`) non utilisable sur < 1024px (grille tables + panier). |

---

### 1.2 FlamingoAndroid (Kotlin + Jetpack Compose)

| Aspect | Constat |
|--------|---------|
| **Design Tokens** | ⚠️ **Fragmentés** : `FlamingoTheme.kt` (Material3 `ColorScheme`) + `colors.xml` (legacy Views) + **définitions inline** dans chaque screen (`Ocean`, `Surface`, `Raised`, `Amber`, `Coral`, `Teal`, `Pearl`, `Mist`, `Crimson` dans `MenuOrderingScreen.kt`, `KitchenDashboardScreen.kt`, `PaymentScreen.kt`, etc.). |
| **Composants** | Pas de bibliothèque de composants réutilisables. Chaque screen réimplémente cartes, badges, boutons. `TableTileStyle` (data class) unique tentative. |
| **Typographie** | Material3 par défaut. **Manque** : `fontFamily` custom, `tabular-nums` (pas de `fontFeatureSettings`), tailles non harmonisées. |
| **Espacement / Rayons** | Hardcodés (`16.dp`, `12.dp`, `8.dp`, `20.dp`) sans système d'espacement (spacing scale). |
| **Écrans critiques** | |
| • `TablesGridScreen.kt` | Grille positions/tables. **Problèmes** : tailles cartes fixes, pas d'adaptation tablette/landscape, états visuels (Libre/Occupée/À encaisser) peu contrastés. |
| • `MenuOrderingScreen.kt` (POS) | **Problèmes majeurs** : couleurs inline, panier non persistent visible, quantités sans stepper tactile ≥ 48px, prix non tabulaires, navigation retour peu évidente. |
| • `KitchenDashboardScreen.kt` (KDS) | Onglets catégories + cartes tickets. **Problèmes** : chronomètre sans code couleur urgence, cartes trop denses, pas de pull-to-refresh visuel, scroll horizontal sur téléphones. |
| • `PaymentScreen.kt` | Formulaire complexe (walk-in, réservation, remise, prix custom). **Problèmes** : champs montant alignés à gauche, pas de chips remise %, validation visuelle faible. |
| • `InventoryFragment.kt` (Views legacy) | RecyclerView + XML. **Incohérence** : mix Compose / Views, thème `colors.xml` différent de `FlamingoTheme.kt`. |
| **États UI** | ⚠️ Loading : `CircularProgressIndicator` brut. ⚠️ Empty states : texte seul. ❌ Confirmations destructives absentes. ❌ Snackbars/Toasts non standardisés. |
| **Tactile / Accessibilité** | ❌ Zones tactiles souvent < 48dp. ❌ `contentDescription` manquantes. ❌ Contraste dark mode non vérifié. |

---

### 1.3 FlamingoiOS (Swift + SwiftUI)

| Aspect | Constat |
|--------|---------|
| **Design Tokens** | ❌ **Inexistants centralisés**. Couleurs définies dans `LoginView.swift` (`extension Color` : `oceanNight`, `deepSurface`, `raisedSurface`, `warmAmber`, `coralSunset`, `lagoonTeal`, `pearlWhite`, `mutedMist`, `crimsonAlert`). **Chaque view réimporte ou redéfinit**. |
| **Composants** | Aucun composant réutilisable (pas de `FlamingoButton`, `FlamingoCard`, `StatusBadge`, `PriceText`, etc.). Chaque vue construit ses propres `RoundedRectangle`, `Capsule`, `ButtonStyle`. |
| **Typographie** | Système par défaut. **Manque** : `tabular-nums` (`.monospacedDigit()`), scale typographique, poids cohérents. |
| **Espacement / Rayons** | Hardcodés (`16`, `12`, `20`, `10`, `8`) sans design tokens. |
| **Écrans critiques** | |
| • `MainTabView.swift` | Navigation par onglets. **Problème** : `.tint(.teal)` hardcodé (ne correspond pas à la marque Flamingo). Double onglet « Paiement » (lignes 76-87). |
| • `PlaceOrderView.swift` (POS) | **Problèmes** : fond `Color.oceanNight` hardcodé, grille tables non responsive (scroll horizontal), panier sheet sans résumé prix tabulaire, zones tactiles < 44pt. |
| • `OrderTicketView.swift` (KDS) | **Problèmes** : cartes tickets denses, chronomètre sans urgence visuelle, statuts (En attente/En préparation/Prête/Servie) avec couleurs personnalisées par view (`warmAmber`, `coralSunset`, `lagoonTeal`) — **incohérence totale**. |
| • `PaymentView.swift` | Formulaire long, montants non alignés, remise % sans chips, validation visuelle faible. |
| • `InventoryView.swift` | Liste + formulaires. **Problèmes** : pas de skeleton, empty state basique, seuils stock peu visibles. |
| **États UI** | ⚠️ Loading : `ProgressView()` brut. ⚠️ Empty states : texte seul. ❌ Alertes destructives (`destructive` role) absentes. ❌ Toasts/banners non standardisés. |
| **Responsive / Tailles** | Pas d'adaptation iPad / Split View. Pas de `GeometryReader` pour grilles adaptatives. |

---

### 1.4 Synthèse des Incohérences Majeures Cross-Plateforme

| Token / Règle | Web | Android | iOS | Écart |
|---------------|-----|---------|-----|-------|
| **Primary (CTA)** | `#FF7A85` (Flamingo Rose) | `#FF7A85` ✅ | `.teal` ❌ / `warmAmber` `#F59B35` ❌ | **Majeur** |
| **Secondary** | `#1A365D` (Navy) | `#1A365D` ✅ | `oceanNight` `#0B1628` / `deepSurface` `#13203A` | **Majeur** |
| **Accent / Warning** | `#FCD34D` (Gold) | `#FCD34D` ✅ | `warmAmber` `#F59B35` / `coralSunset` `#E8603A` | **Majeur** |
| **Success** | `#10B981` (Emerald) | `#10B981` ✅ | `lagoonTeal` `#2EC4B6` | **Majeur** |
| **Error / Destructive** | `#E63946` (Crimson) | `#E63946` ✅ | `crimsonAlert` `#E63946` ✅ | OK |
| **Background Light** | `#FAFAF9` (Sand) | `#FAFAF9` ✅ | **Mode clair absent** (tout dark) | **Majeur** |
| **Background Dark** | `#0E1C2E` | `#0E1C2E` ✅ | `#0B1628` (oceanNight) | Mineur |
| **Surface Dark** | `#1A2E42` | `#1A2E42` ✅ | `#13203A` (deepSurface) | Mineur |
| **Radius système** | `--radius` (16px) + variants | Hardcodé 8–20dp | Hardcodé 8–20pt | **Majeur** |
| **Spacing scale** | Tailwind (4px base) | Aucun | Aucun | **Majeur** |
| **Tabular nums** | ❌ Manquant | ❌ Manquant | ❌ Manquant | **Majeur** |
| **Touch target min** | 44px (Tailwind `h-11`+) | Souvent < 48dp | Souvent < 44pt | **Majeur** |
| **Statut Table** | Classes CSS épars | `TableTileStyle` partiel | Inline par view | **Majeur** |
| **Statut Commande KDS** | CSS épars | Inline par screen | Inline par view (`warmAmber`/`coralSunset`/`lagoonTeal`) | **Majeur** |
| **Chips Remise %** | ❌ Absent | ❌ Absent | ❌ Absent | **Majeur** |
| **Confirmations destructives** | ⚠️ Partielles | ❌ Absentes | ❌ Absentes | **Majeur** |

---

## 2. Proposition Design System Unifié — « Flamingo UI »

### 2.1 Philosophie
- **POS-first** : lisibilité extrême en lumière vive (salle) et pénombre (cuisine/soirée).
- **Touch-first** : zones ≥ 48×48 dp/pt, espacement généreux, feedback visuel immédiat (ripple/press/scale).
- **Data-dense** : alignement tabulaire des nombres, hiéarchie prix/totaux > labels, chronomètres proéminents.
- **Cohérence cross-platform** : mêmes tokens (couleurs, spacing, radius, typographie, ombres) → même langage visuel.
- **Prêt SaaS** : tokens externalisables (JSON/Theme) pour future personnalisation par restaurant sans refactor.

---

### 2.2 Palette Sémantique Unifiée (Light & Dark)

| Rôle | Light | Dark | Usage POS |
|------|-------|------|-----------|
| **Primary / Brand** | `#FF7A85` (Flamingo) | `#FF7A85` | CTA principaux (Valider, Encaisser, Envoyer cuisine) |
| **Primary Container** | `#FFE4E7` | `#5C0020` | Boutons secondaires liés au primary, chips actives |
| **Secondary** | `#1A365D` (Navy) | `#3A6099` (NavyMedium) | Actions secondaires, navigation, texte principal |
| **Secondary Container** | `#D1E0F5` | `#1A365D` | Surfaces liées secondary |
| **Tertiary / Accent** | `#FCD34D` (Gold) | `#FCD34D` | Accents, badges « Attention », remise %, stock bas |
| **Tertiary Container** | `#FFF3C0` | `#3D2E00` | Chips accent, badges warning |
| **Success** | `#059669` (Emerald 600) | `#34D399` (Emerald 400) | Statut « Servie », « Payé », stock OK |
| **Success Container** | `#D1FAE5` | `#064E3B` | Badges success, fonds cartes positives |
| **Warning** | `#D97706` (Amber 600) | `#FBBF24` (Amber 400) | Statut « En attente >15min », stock bas |
| **Warning Container** | `#FEF3C7` | `#78350F` | Badges warning |
| **Error / Destructive** | `#DC2626` (Red 600) | `#EF4444` (Red 400) | Annulation, suppression, erreur critique |
| **Error Container** | `#FEE2E2` | `#7F1D1D` | Badges error, fonds alertes |
| **Background** | `#FAFAF9` (Sand) | `#0E1C2E` (NavyNight) | Fond écrans |
| **Surface** | `#FFFFFF` | `#1A2E42` (DarkSurface) | Cartes, modales, sheets |
| **Surface Variant** | `#FFF0F1` | `#243852` (DarkSurfaceVariant) | Cartes surélevées, inputs, chips |
| **Outline** | `#E8B4B8` (RoseBorder) | `#2E4A6A` (DarkOutline) | Bordures, dividers |
| **On Primary** | `#FFFFFF` | `#FFFFFF` | Texte sur primary |
| **On Secondary** | `#FFFFFF` | `#FFFFFF` | Texte sur secondary |
| **On Tertiary** | `#1A1000` | `#1A1000` | Texte sur accent |
| **On Background** | `#1A365D` (NavyText) | `#F7F7F6` (PearlWhite) | Texte principal |
| **On Surface** | `#1A365D` | `#F7F7F6` | Texte sur cartes |
| **On Surface Variant** | `#4A5568` (SlateText) | `#8FA3B5` (MistGray) | Texte secondaire, labels |
| **Inverse Surface** | `#1A365D` | `#F7F7F6` | Modales inversées, toasts |
| **Inverse On Surface** | `#FFFFFF` | `#0E1C2E` | Texte sur inverse |
| **Shadow / Elevation** | `0 2px 8px rgba(26,54,93,0.08)` | `0 4px 16px rgba(0,0,0,0.4)` | Ombres cohérentes |

> **Note** : Les valeurs Light sont optimisées pour lecture en plein jour (salle). Les valeurs Dark pour cuisine/soirée (faible lumière).

---

### 2.3 Échelle Typographique Unifiée

| Token | Taille | Poids | Line-height | Usage | `fontFeatureSettings` |
|-------|--------|-------|-------------|-------|------------------------|
| `displayLarge` | 57 / 36sp | 400 | 1.12 | Hero, écran verrouillage | — |
| `displayMedium` | 45 / 28sp | 400 | 1.16 | Titres écrans (Dashboard, Rapports) | — |
| `displaySmall` | 36 / 22sp | 400 | 1.22 | Sous-titres sections | — |
| `headlineLarge` | 32 / 20sp | 600 | 1.25 | Cartes KPI, titres cartes | — |
| `headlineMedium` | 28 / 18sp | 600 | 1.29 | Titres listes, en-têtes tableaux | — |
| `headlineSmall` | 24 / 16sp | 600 | 1.33 | Labels forts, statuts | — |
| `titleLarge` | 22 / 14sp | 500 | 1.27 | Items liste, noms produits | — |
| `titleMedium` | 16 / 12sp | 500 | 1.50 | Labels champs, badges | — |
| `titleSmall` | 14 / 11sp | 500 | 1.43 | Métadonnées, timestamps | — |
| `bodyLarge` | 16 / 12sp | 400 | 1.50 | Corps de texte, descriptions | — |
| `bodyMedium` | 14 / 11sp | 400 | 1.43 | Texte secondaire, aide | — |
| `bodySmall` | 12 / 10sp | 400 | 1.33 | Légendes, mentions légales | — |
| `labelLarge` | 14 / 12sp | 500 | 1.43 | Boutons, actions | — |
| `labelMedium` | 12 / 10sp | 500 | 1.33 | Chips, onglets | — |
| `labelSmall` | 11 / 9sp | 500 | 1.50 | Overlines, catégories | — |
| **`priceLarge`** | **32 / 24sp** | **600** | **1.2** | **Totaux, prix principaux** | **`tabular-nums`** |
| **`priceMedium`** | **24 / 18sp** | **600** | **1.25** | **Prix unitaires, lignes commande** | **`tabular-nums`** |
| **`priceSmall`** | **16 / 12sp** | **500** | **1.4** | **Remises, taxes, détails** | **`tabular-nums`** |
| **`timerLarge`** | **48 / 36sp** | **600** | **1.1** | **Chronometre KDS (mm:ss)** | **`tabular-nums`** |
| **`timerMedium`** | **28 / 20sp** | **600** | **1.2** | **Chrono compact** | **`tabular-nums`** |
| `monoLarge` | 16 / 12sp | 400 | 1.5 | IDs, références | `tabular-nums` |
| `monoMedium` | 14 / 11sp | 400 | 1.43 | Codes, numéros table | `tabular-nums` |

> **Police recommandée** : `Inter` (variable) + `JetBrains Mono` / `SF Mono` / `Roboto Mono` pour `tabular-nums`. Sur iOS : `.monospacedDigit()`. Sur Android : `fontFamily = FontFamily.Monospace` + `fontFeatureSettings = "tnum"`. Sur Web : `font-variant-numeric: tabular-nums`.

---

### 2.4 Système d'Espacement & Rayons (8px Base)

| Token | Valeur | Usage |
|-------|--------|-------|
| `space-0` | 0 | Reset |
| `space-1` | 4px / 4dp / 4pt | Micro-gap (icône + label) |
| `space-2` | 8px | Gap standard (chips, inline) |
| `space-3` | 12px | Gap confortable (form fields) |
| `space-4` | 16px | **Base** (padding cartes, marges écrans) |
| `space-5` | 20px | Padding modales, sheets |
| `space-6` | 24px | Sections, grille cartes |
| `space-8` | 32px | Grandes sections, hero |
| `space-10` | 40px | Écarts majeurs |
| `space-12` | 48px | Espace vertical page |

| Rayon | Token | Valeur | Usage |
|-------|-------|--------|-------|
| `radius-none` | `none` | 0 | Badges, chips |
| `radius-sm` | `sm` | 4px / 4dp | Inputs, petits boutons |
| `radius-md` | `md` | 8px / 8dp | Boutons standards, cartes compactes |
| `radius-lg` | `lg` | 12px / 12dp | **Défaut cartes, modales, sheets** |
| `radius-xl` | `xl` | 16px / 16dp | Cartes hero, modales larges |
| `radius-2xl` | `2xl` | 24px / 24dp | Écran verrouillage, onboarding |
| `radius-full` | `full` | 9999px | Pills, avatars, FAB |

---

### 2.5 Règles Ergonomiques POS (Non-Négociables)

1. **Touch Target Minimum** : 48×48 dp/pt/px (Web: `min-h-[44px] min-w-[44px]`, Android: `Modifier.minimumInteractiveComponentSize()`, iOS: `.contentShape(Rect()).frame(minWidth: 44, minHeight: 44)`).
2. **Alignement Tabulaire** : Tous les montants, quantités, chronomètres → police monospace `tabular-nums`, alignés à droite.
3. **Hiérarchie Prix** : Total > Sous-total > Prix unitaire > Remise > Taxe. Total toujours `priceLarge` + gras, couleur `onSurface`.
4. **États Table (Plan de salle)** — Codes couleur **unifiés** :
   - `Libre` : `Success Container` + icône ✓ / `Success` texte
   - `Occupée` : `Primary Container` + `Primary` texte
   - `À encaisser` : `Warning Container` + `Warning` texte + icône 💰
   - `Réservée` : `Secondary Container` + `Secondary` texte + icône 📅
   - `Nettoyage` : `Surface Variant` + `On Surface Variant` + icône 🧹
5. **États Commande KDS** — Codes couleur **unifiés** :
   - `En attente` : `Warning` + `Warning Container` + ⏳
   - `En préparation` : `Primary` + `Primary Container` + 🍳
   - `Prête` : `Success` + `Success Container` + ✅
   - `Servie` : `Secondary` + `Secondary Container` + 🍽️
   - `Annulée` : `Error` + `Error Container` + ❌
6. **Chronomètre Urgence KDS** :
   - ≤ 10 min : normal
   - 10–15 min : `Warning` (texte + contour)
   - > 15 min : `Error` (fond `Error Container` + clignotement doux)
7. **Chips Remise %** : Prédéfinis `[0, 5, 10, 15, 20]` → `Tertiary Container` + `Tertiary` texte, sélection = `Tertiary` fond + `On Tertiary` texte.
8. **Feedback Tactile** : Press → scale 0.97 + ombre réduite (Web: `active:scale-[0.98]`, Android: `Modifier.pointerInput`, iOS: `ButtonStyle` press).
9. **Confirmations Destructives** : Modal avec titre rouge, bouton primaire `Error` + label « Confirmer suppression », bouton secondaire `Ghost` « Annuler ».
10. **Skeletons** : Mêmes dimensions que contenu réel, animation `pulse` / `shimmer` cohérente.
11. **Empty States** : Illustration + titre + action primaire (ex. « Ajouter un produit »).

---

### 2.6 Composants de Base Unifiés (Spécification)

| Composant | Variantes | Props Clés | Notes POS |
|-----------|-----------|------------|-----------|
| `FlamingoButton` | `primary`, `secondary`, `tertiary`, `ghost`, `destructive`, `outline` | `size: sm/md/lg/xl`, `iconStart`, `iconEnd`, `loading`, `fullWidth` | `xl` = 56px hauteur (caisse), `loading` = spinner intégré |
| `FlamingoCard` | `elevated`, `outlined`, `filled`, `glass` (dark) | `padding`, `onPress`, `border` | `glass` uniquement dark mode |
| `FlamingoBadge` / `StatusChip` | `success`, `warning`, `error`, `info`, `neutral`, `primary` | `size: sm/md`, `icon`, `dot` | `dot` = indicateur 8px pour statuts table/KDS |
| `FlamingoInput` / `MoneyInput` | `default`, `error`, `success` | `label`, `hint`, `prefix` (💰), `suffix` (DT), `tabular` | `MoneyInput` force `tabular-nums`, align right |
| `FlamingoSelect` / `DiscountChips` | `chips`, `menu` | `options`, `maxSelection` | `DiscountChips` = grille 2×3 pour % |
| `FlamingoTable` / `DataGrid` | `striped`, `bordered`, `compact` | `columns`, `rowActions`, `sortable` | `compact` = densité cuisine |
| `FlamingoModal` / `Sheet` / `Drawer` | `center`, `bottom`, `side` | `size: sm/md/lg/full`, `dismissible` | `bottom` = panier POS, `side` = filtres rapports |
| `FlamingoToast` / `Banner` | `success`, `warning`, `error`, `info` | `action`, `duration`, `persistent` | `persistent` pour erreurs critiques |
| `FlamingoSkeleton` | `text`, `circular`, `rectangular`, `card` | `lines`, `width`, `height` | Correspondre exactement au composant réel |
| `FlamingoEmptyState` | `illustrated`, `minimal` | `title`, `subtitle`, `action` | Illustration vectorielle Flamingo |
| `PriceText` | `large`, `medium`, `small` | `amount`, `currency`, `sign` | **Always tabular-nums, right-align** |
| `TimerText` | `large`, `medium` | `seconds`, `urgentThreshold` | Auto-coloration selon seuils |

---

## 3. Plan de Refonte Écran par Écran (Étape 2)

### 3.1 FlamingoWeb (Priorité Haute)

| Écran | Actions Principales |
|-------|---------------------|
| **Design Tokens** | Créer `src/theme/tokens.ts` (export JSON + CSS-in-JS), migrer `index.css` → tokens, configurer Tailwind `theme.extend` depuis tokens. |
| **Composants Base** | Refactor `components/ui/` → `FlamingoButton`, `FlamingoCard`, `StatusBadge`, `PriceText`, `TimerText`, `DiscountChips`, `ConfirmDialog`, `FlamingoToast`. |
| **Navigation / Layout** | `AppLayout.tsx` : sidebar responsive, header avec indicateur rôle/statut, `FlamingoBreadcrumb`. |
| **Dashboard** | KPI cards → `FlamingoCard` unifiées, graphiques Recharts themés (couleurs tokens), skeletons. |
| **PlaceOrder (POS)** | Grille tables responsive (CSS Grid), cartes tables `StatusBadge` unifié, panier `Drawer` droit (mobile) / fixe (desktop), `PriceText` partout, `DiscountChips`, `FlamingoButton` XL pour « Encaisser ». |
| **KitchenOrders (KDS)** | `FlamingoCard` par ticket, `TimerText` large + coloration urgence, `StatusBadge` unifié, pull-to-refresh, onglets catégories `FlamingoTabs`. |
| **Payment** | Formulaire `FlamingoInput`/`MoneyInput`, `DiscountChips`, résumé prix `PriceText` alignés, `ConfirmDialog` pour annulation. |
| **Inventory** | `FlamingoTable` avec tri/filtre, `StatusBadge` stock (OK/Bas/Critique), `FlamingoButton` réappro, skeletons lignes. |
| **Reservations / Workers / Reports / Settings** | Appliquer composants unifiés, empty states, toasts. |

---

### 3.2 FlamingoAndroid (Priorité Haute)

| Écran | Actions Principales |
|-------|---------------------|
| **Design Tokens** | Centraliser dans `ui/theme/` : `Color.kt` (tokens Light/Dark), `Type.kt` (TextStyle + `tabular-nums`), `Shape.kt` (CornerSize), `Spacing.kt` (Dp), `Elevation.kt`, `FlamingoTheme.kt` (Material3 `ColorScheme` + `Typography` + `Shapes` + `ContentAlpha`). Supprimer `colors.xml` legacy. |
| **Composants Compose** | `ui/components/` : `FlamingoButton`, `FlamingoCard`, `StatusChip`, `PriceText`, `TimerText`, `DiscountChips`, `ConfirmDialog`, `FlamingoSnackbar`, `FlamingoSkeleton`, `EmptyState`, `TableTile`, `KitchenTicketCard`. |
| **TablesGridScreen** | `LazyVerticalGrid` adaptatif (columns = largeur / 120dp), `TableTile` avec `StatusChip`, touch target 56dp. |
| **MenuOrderingScreen (POS)** | `FlamingoButton` XL pour actions, `PriceText` tabular, `DiscountChips` grid, panier `ModalBottomSheet` persistant, `FlamingoCard` pour articles. |
| **KitchenDashboardScreen (KDS)** | `KitchenTicketCard` avec `TimerText` + coloration urgence, `StatusChip` unifié, `PullToRefreshBox`, onglets `FlamingoTabs`. |
| **PaymentScreen** | `MoneyInput` aligné droit, `DiscountChips`, résumé `PriceText`, `ConfirmDialog` destructive. |
| **Inventory** | `FlamingoTable` (Compose `LazyColumn` + `Row`), `StatusChip` stock, `FlamingoSkeleton`. |
| **Fragments Legacy (Views XML)** | Migrer vers Compose ou au minimum utiliser `MaterialTheme` colors via `MaterialComponents` theme. |
| **Navigation** | `NavHost` + `BottomNavigation` avec `FlamingoTheme` tint. |

---

### 3.3 FlamingoiOS (Priorité Haute)

| Écran | Actions Principales |
|-------|---------------------|
| **Design Tokens** | Créer `Core/Theme/` : `Colors.swift` (Light/Dark `Color` extensions), `Typography.swift` (Font + `tabular-nums`), `Spacing.swift` (CGFloat), `CornerRadius.swift`, `Shadow.swift`, `AppTheme.swift` (EnvironmentKey + ViewModifier `.flamingoTheme()`). |
| **Composants SwiftUI** | `Core/Components/` : `FlamingoButton`, `FlamingoCard`, `StatusBadge`, `PriceText`, `TimerText`, `DiscountChips`, `ConfirmAlert`, `FlamingoToast` (overlay), `FlamingoSkeleton`, `EmptyState`, `TableTile`, `KitchenTicketCard`. |
| **MainTabView** | Remplacer `.tint(.teal)` par `AppTheme.primary`, corriger double onglet Paiement. |
| **PlaceOrderView (POS)** | Grille `LazyVGrid` adaptative (GeometryReader), `TableTile` + `StatusBadge`, panier `sheet` avec `PriceText`, `DiscountChips`, `FlamingoButton` XL. |
| **OrderTicketView (KDS)** | `KitchenTicketCard` avec `TimerText` + coloration urgence, `StatusBadge` unifié, `PullToRefresh` (iOS 15+), onglets `Picker` stylisé. |
| **PaymentView** | `MoneyInput` (TextField + `.monospacedDigit()` + align right), `DiscountChips`, résumé `PriceText`, `ConfirmAlert` destructive. |
| **InventoryView** | `List` + `FlamingoCard` lignes, `StatusBadge` stock, `FlamingoSkeleton`, `EmptyState`. |
| **Autres Views** | Appliquer composants unifiés, `.flamingoTheme()` modifier sur racine. |

---

## 4. Livrables Étape 1 (Ce Document)

- ✅ `UI_UX_AUDIT.md` — Ce rapport complet.
- 📋 **Prochaine étape (après validation)** : Implémentation Étape 2 par plateforme, suivie de l'Étape 3 (vérification build + rapport `UI_IMPROVEMENTS_REPORT.md`).

---

## 5. Questions pour Validation

Avant de lancer l'Étape 2, merci de confirmer ou d'ajuster :

1. **Mode clair / sombre** : Garder les deux modes sur les 3 plateformes ? (Web/Android ont les deux, iOS actuellement dark-only).
2. **Police** : `Inter` + `JetBrains Mono` (Web), `Inter` + `Roboto Mono` (Android), `SF Pro` + `SF Mono` (iOS) — validé ?
3. **Rayon par défaut cartes** : `12dp/pt/px` (`radius-lg`) — validé ?
4. **Touch target minimum** : `48dp/pt/px` — validé ?
5. **Chips remise %** : Valeurs fixes `[0, 5, 10, 15, 20]` ou configurables par restaurant (futur SaaS) ?
6. **Animations** : Durée standard `150ms` (micro) / `250ms` (macro) avec `cubic-bezier(0.16, 1, 0.3, 1)` — validé ?
7. **Priorité écrans** : POS (`PlaceOrder`/`MenuOrdering`/`PlaceOrderView`) + KDS (`KitchenOrders`/`KitchenDashboard`/`OrderTicketView`) en premier — validé ?

---

*Document généré le 2026-12-13 — Prêt pour revue et validation avant Étape 2.*