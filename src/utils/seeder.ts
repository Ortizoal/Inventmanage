import { collection, doc, writeBatch, getDocs, Firestore } from 'firebase/firestore';
import { Product, Sale, StockMovement } from '../types';

export async function clearAllCollections(db: Firestore): Promise<void> {
  const collections = ['products', 'sales', 'stock_movements'];
  for (const colName of collections) {
    const snapshot = await getDocs(collection(db, colName));
    const batch = writeBatch(db);
    snapshot.docs.forEach((document) => {
      batch.delete(doc(db, colName, document.id));
    });
    await batch.commit();
  }
}

export async function seedSampleData(db: Firestore): Promise<void> {
  const batch = writeBatch(db);

  // 1. Core Products list
  const sampleProducts: Product[] = [
    {
      id: 'prod_mouse_001',
      name: 'Wireless Ergonomic Mouse',
      description: 'High-precision wireless optical mouse with ergonomic palm rest and adjustable DPI.',
      category: 'Electronics',
      sku: 'TECH-MOUSE-ERGO',
      purchasePrice: 15.00,
      sellingPrice: 39.90,
      currentStock: 18,
      minStockLevel: 10,
      createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'prod_keyboard_002',
      name: 'Mechanical Backlit Keyboard',
      description: '87-key compact mechanical keyboard with custom tactile brown switches and RGB backlighting.',
      category: 'Electronics',
      sku: 'TECH-KEY-MECH',
      purchasePrice: 35.00,
      sellingPrice: 79.50,
      currentStock: 6, // Low stock!
      minStockLevel: 12,
      createdAt: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'prod_hub_003',
      name: 'USB-C Multiport Hub (6-in-1)',
      description: 'Aluminum USB-C hub with HDMI 4K, 3 USB 3.0 ports, and SD/TF card reader slots.',
      category: 'Electronics',
      sku: 'TECH-HUB-6IN1',
      purchasePrice: 10.00,
      sellingPrice: 24.99,
      currentStock: 2, // Very low stock!
      minStockLevel: 8,
      createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'prod_flask_004',
      name: 'Stainless Vacuum Thermos (500ml)',
      description: 'Double-walled insulated water bottle. Keeps drinks cold for 24 hours or hot for 12.',
      category: 'Homeware',
      sku: 'HOME-FLASK-500',
      purchasePrice: 7.50,
      sellingPrice: 19.99,
      currentStock: 32,
      minStockLevel: 8,
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'prod_yoga_005',
      name: 'Eco-Friendly TPE Yoga Mat',
      description: 'Non-slip 6mm thick yoga mat made from recyclable TPE. Excellent cushioning and grip.',
      category: 'Sports',
      sku: 'SPRT-YOGA-MAT',
      purchasePrice: 12.50,
      sellingPrice: 29.90,
      currentStock: 14,
      minStockLevel: 5,
      createdAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'prod_mug_006',
      name: 'Premium Ceramic Coffee Mug',
      description: 'Handcrafted 400ml matte black stoneware mug with a natural wooden handle.',
      category: 'Kitchen',
      sku: 'KTCH-MUG-WOOD',
      purchasePrice: 4.00,
      sellingPrice: 12.99,
      currentStock: 4, // Low stock!
      minStockLevel: 6,
      createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  // Write Products to Firestore
  sampleProducts.forEach((product) => {
    const pRef = doc(db, 'products', product.id);
    batch.set(pRef, product);
  });

  // Helper dates
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();

  // 2. Sales History across past week
  const sampleSales: Sale[] = [
    {
      id: 'sale_001',
      items: [
        { productId: 'prod_mouse_001', name: 'Wireless Ergonomic Mouse', quantity: 2, purchasePrice: 15, sellingPrice: 39.90 },
        { productId: 'prod_flask_004', name: 'Stainless Vacuum Thermos (500ml)', quantity: 1, purchasePrice: 7.5, sellingPrice: 19.99 }
      ],
      totalAmount: 99.79,
      totalProfit: 62.29, // (39.9-15)*2 + (19.99-7.5) = 49.8 + 12.49
      paymentMethod: 'Card',
      date: new Date(now - 4 * day).toISOString()
    },
    {
      id: 'sale_002',
      items: [
        { productId: 'prod_keyboard_002', name: 'Mechanical Backlit Keyboard', quantity: 1, purchasePrice: 35, sellingPrice: 79.50 },
        { productId: 'prod_hub_003', name: 'USB-C Multiport Hub (6-in-1)', quantity: 3, purchasePrice: 10, sellingPrice: 24.99 }
      ],
      totalAmount: 154.47,
      totalProfit: 89.47, // (79.5-35) + (24.99-10)*3 = 44.5 + 44.97
      paymentMethod: 'Cash',
      date: new Date(now - 3 * day).toISOString()
    },
    {
      id: 'sale_003',
      items: [
        { productId: 'prod_yoga_005', name: 'Eco-Friendly TPE Yoga Mat', quantity: 2, purchasePrice: 12.5, sellingPrice: 29.90 },
        { productId: 'prod_mug_006', name: 'Premium Ceramic Coffee Mug', quantity: 1, purchasePrice: 4, sellingPrice: 12.99 }
      ],
      totalAmount: 72.79,
      totalProfit: 43.79, // (29.9-12.5)*2 + (12.99-4) = 34.8 + 8.99
      paymentMethod: 'Mobile',
      date: new Date(now - 2 * day).toISOString()
    },
    {
      id: 'sale_004',
      items: [
        { productId: 'prod_mouse_001', name: 'Wireless Ergonomic Mouse', quantity: 1, purchasePrice: 15, sellingPrice: 39.90 },
        { productId: 'prod_flask_004', name: 'Stainless Vacuum Thermos (500ml)', quantity: 2, purchasePrice: 7.5, sellingPrice: 19.99 }
      ],
      totalAmount: 79.88,
      totalProfit: 49.88, // (39.9-15) + (19.99-7.5)*2 = 24.9 + 24.98
      paymentMethod: 'Card',
      date: new Date(now - 1 * day).toISOString()
    },
    {
      id: 'sale_005',
      items: [
        { productId: 'prod_yoga_005', name: 'Eco-Friendly TPE Yoga Mat', quantity: 1, purchasePrice: 12.5, sellingPrice: 29.90 },
        { productId: 'prod_mug_006', name: 'Premium Ceramic Coffee Mug', quantity: 1, purchasePrice: 4, sellingPrice: 12.99 }
      ],
      totalAmount: 42.89,
      totalProfit: 26.39, // (29.9-12.5) + (12.99-4) = 17.4 + 8.99
      paymentMethod: 'Card',
      date: new Date(now).toISOString()
    }
  ];

  sampleSales.forEach((sale) => {
    const sRef = doc(db, 'sales', sale.id);
    batch.set(sRef, sale);
  });

  // 3. Stock movements audit logs corresponding to initial setup or restocking
  const sampleMovements: StockMovement[] = [
    {
      id: 'mv_001',
      productId: 'prod_mouse_001',
      productName: 'Wireless Ergonomic Mouse',
      type: 'IN',
      quantity: 21,
      reason: 'Initial Inventory Ingestion',
      date: new Date(now - 10 * day).toISOString()
    },
    {
      id: 'mv_002',
      productId: 'prod_mouse_001',
      productName: 'Wireless Ergonomic Mouse',
      type: 'OUT',
      quantity: -3,
      reason: 'Sales decrement',
      date: new Date(now - 4 * day).toISOString()
    },
    {
      id: 'mv_003',
      productId: 'prod_keyboard_002',
      productName: 'Mechanical Backlit Keyboard',
      type: 'IN',
      quantity: 7,
      reason: 'Initial Inventory Ingestion',
      date: new Date(now - 9 * day).toISOString()
    },
    {
      id: 'mv_004',
      productId: 'prod_keyboard_002',
      productName: 'Mechanical Backlit Keyboard',
      type: 'OUT',
      quantity: -1,
      reason: 'Sales decrement',
      date: new Date(now - 3 * day).toISOString()
    },
    {
      id: 'mv_005',
      productId: 'prod_hub_003',
      productName: 'USB-C Multiport Hub (6-in-1)',
      type: 'IN',
      quantity: 5,
      reason: 'Initial Store Ingest',
      date: new Date(now - 8 * day).toISOString()
    },
    {
      id: 'mv_006',
      productId: 'prod_hub_003',
      productName: 'USB-C Multiport Hub (6-in-1)',
      type: 'OUT',
      quantity: -3,
      reason: 'Sales decrement',
      date: new Date(now - 3 * day).toISOString()
    },
    {
      id: 'mv_007',
      productId: 'prod_flask_004',
      productName: 'Stainless Vacuum Thermos (500ml)',
      type: 'IN',
      quantity: 35,
      reason: 'Primary Restock Delivery',
      date: new Date(now - 7 * day).toISOString()
    },
    {
      id: 'mv_008',
      productId: 'prod_flask_004',
      productName: 'Stainless Vacuum Thermos (500ml)',
      type: 'OUT',
      quantity: -3,
      reason: 'Sales decrement',
      date: new Date(now - 1 * day).toISOString()
    }
  ];

  sampleMovements.forEach((movement) => {
    const mRef = doc(db, 'stock_movements', movement.id);
    batch.set(mRef, movement);
  });

  await batch.commit();
}
