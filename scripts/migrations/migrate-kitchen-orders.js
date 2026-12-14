/**
 * Migration Script: kitchenOrders → table_orders
 * 
 * Usage:
 *   set DRY_RUN=true && node migrate-kitchen-orders.js     # Simulation seulement (cmd)
 *   $env:DRY_RUN="true"; node migrate-kitchen-orders.js    # Simulation seulement (PowerShell)
 *   node migrate-kitchen-orders.js                         # Exécution réelle (nécessite credentials)
 *   node migrate-kitchen-orders.js --dry-run               # Alternative pour dry-run
 * 
 * Prérequis:
 *   - Firebase Admin SDK configuré (GOOGLE_APPLICATION_CREDENTIALS ou `gcloud auth application-default login`)
 *   - Projet Firebase: flamingo-ea5e5
 *   - Règles Firestore permettant lecture/écriture kitchenOrders et table_orders
 */

const admin = require('firebase-admin');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const DRY_RUN = process.env.DRY_RUN === 'true' || process.argv.includes('--dry-run') || process.argv.includes('-d');

let db = null;

function initFirestore() {
  if (db) return db;
  const app = admin.initializeApp({
    projectId: 'flamingo-ea5e5',
  });
  db = getFirestore(app);
  return db;
}

function mapKitchenStatusToTable(status) {
  const map = {
    'pending': 'pending',
    'preparing': 'preparing',
    'inProgress': 'preparing',
    'ready': 'ready',
    'served': 'served',
  };
  return map[status] || 'pending';
}

function mapKitchenOrderItem(kItem) {
  return {
    item_id: kItem.itemId || '',
    name: kItem.name || '',
    quantity: kItem.quantity || 1,
    notes: kItem.note || '',
    unit_price: 0, // Sera mis à jour lors du paiement
  };
}

async function migrate() {
  console.log(`🚀 Migration kitchenOrders → table_orders`);
  console.log(`📋 Mode: ${DRY_RUN ? 'DRY-RUN (simulation)' : 'EXÉCUTION RÉELLE'}`);
  console.log('');

  if (DRY_RUN) {
    console.log('🔍 DRY-RUN: Simulation seulement — aucune connexion Firestore');
    console.log('   Pour exécuter vraiment, assurez-vous d\'avoir les credentials Firebase:');
    console.log('   - gcloud auth application-default login');
    console.log('   - ou GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json');
    return;
  }

  const db = initFirestore();
  const kitchenOrdersRef = db.collection('kitchenOrders');
  const snapshot = await kitchenOrdersRef.get();

  if (snapshot.empty) {
    console.log('✅ Aucune commande dans kitchenOrders — rien à migrer');
    return;
  }

  console.log(`📊 ${snapshot.size} document(s) à migrer`);
  console.log('');

  let migrated = 0;
  let skipped = 0;
  let errors = 0;

  for (const doc of snapshot.docs) {
    const kOrder = doc.data();
    const kId = doc.id;

    console.log(`\n🔄 Migration ${kId}...`);

    try {
      // Construire table_number
      let tableNumber = '';
      if (kOrder.tableNumberStr && kOrder.tableNumberStr.trim()) {
        tableNumber = kOrder.tableNumberStr.trim();
      } else if (kOrder.tableNumber && kOrder.tableNumber > 0) {
        tableNumber = `Table ${kOrder.tableNumber}`;
      } else {
        tableNumber = `Table ${kId.slice(0, 8)}`;
      }

      // Mapper le statut
      const status = mapKitchenStatusToTable(kOrder.status);

      // Timestamps
      const createdAt = kOrder.createdAtWeb || kOrder.createdAt || FieldValue.serverTimestamp();
      const updatedAt = kOrder.updatedAt || FieldValue.serverTimestamp();

      // Mapper les items
      const items = (kOrder.items || []).map(mapKitchenOrderItem);

      // Calculer total_price (approximatif - sera corrigé au paiement)
      const total_price = items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);

      const tableOrder = {
        table_number: tableNumber,
        server_id: '',
        server_name: '',
        status,
        items,
        total_price,
        created_at: createdAt,
        updated_at: updatedAt,
        category: kOrder.category || 'cuisine',
        notes: kOrder.notes || '',
        scheduled_time: '',
      };

      if (DRY_RUN) {
        console.log(`   📝 DRY-RUN: Would create table_orders/${kId}`);
        console.log(`      table_number: ${tableNumber}`);
        console.log(`      status: ${status}`);
        console.log(`      items: ${items.length}`);
        console.log(`      created_at: ${kOrder.createdAtWeb?.toDate?.() || kOrder.createdAt?.toDate?.() || 'serverTimestamp'}`);
      } else {
        await db.collection('table_orders').doc(kId).set(tableOrder);
        console.log(`   ✅ Créé table_orders/${kId}`);
      }

      migrated++;

    } catch (err) {
      console.error(`   ❌ Erreur migration ${kId}:`, err.message);
      errors++;
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log(`📈 RÉSUMÉ:`);
  console.log(`   Migrés: ${migrated}`);
  console.log(`   Ignorés: ${skipped}`);
  console.log(`   Erreurs: ${errors}`);

  if (DRY_RUN) {
    console.log('\n⚠️  Mode DRY-RUN — aucune écriture effectuée');
    console.log('   Pour exécuter vraiment: node migrate-kitchen-orders.js');
  } else {
    console.log('\n✅ Migration terminée');
    console.log('🔍 Vérifiez les données dans Firebase Console avant de supprimer kitchenOrders');
  }
}

migrate()
  .then(() => {
    console.log('\n🏁 Script terminé');
    process.exit(0);
  })
  .catch((err) => {
    console.error('💥 Erreur fatale:', err);
    process.exit(1);
  });