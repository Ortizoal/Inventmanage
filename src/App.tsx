import React, { useState, useEffect, useMemo } from 'react';
import { 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  deleteDoc, 
  addDoc,
  writeBatch,
  query,
  orderBy,
  runTransaction
} from 'firebase/firestore';
import { db } from './firebase';
import { Product, Sale, SaleItem, StockMovement } from './types';
import { seedSampleData, clearAllCollections } from './utils/seeder';
import DashboardCharts from './components/DashboardCharts';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  History, 
  AlertTriangle, 
  Plus, 
  Search, 
  Filter, 
  TrendingUp, 
  DollarSign, 
  Boxes, 
  RefreshCcw, 
  Trash2, 
  Edit, 
  ArrowUpDown, 
  Check, 
  ChevronRight, 
  Database,
  Info
} from 'lucide-react';

export default function App() {
  // 1. Core State
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Navigation Tabs
  // 'dashboard' | 'products' | 'checkout' | 'logs'
  const [activeTab, setActiveTab] = useState<'dashboard' | 'products' | 'checkout' | 'logs'>('dashboard');
  
  // Search & Filter state
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  
  // Notification states
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Cart State for Sales tracking
  const [cart, setCart] = useState<{ [productId: string]: number }>({});
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Card' | 'Mobile'>('Card');

  // Modals / Form States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Form Fields State
  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    category: '',
    sku: '',
    purchasePrice: '',
    sellingPrice: '',
    currentStock: '',
    minStockLevel: ''
  });

  const [adjustmentForm, setAdjustmentForm] = useState({
    quantityChange: '',
    type: 'IN' as 'IN' | 'OUT' | 'ADJUSTMENT',
    reason: 'Restock'
  });

  // Browser low-stock push notifications state and tracking ref
  const [notificationPermission, setNotificationPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const prevStockRef = React.useRef<{ [id: string]: number }>({});

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast("This browser does not support push notifications.", "info");
      return;
    }
    
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === 'granted') {
        showToast("Low stock alerts successfully enabled!");
        new Notification("StockSync Pro Alerts Enabled", {
          body: "You will now receive notifications when stock levels drop below thresholds.",
          icon: '/favicon.ico'
        });
      } else {
        showToast("Notification permission was denied.", "error");
      }
    } catch (err) {
      console.error("Error requesting notification permission:", err);
      showToast("Failed to enable push notifications.", "error");
    }
  };

  // 2. Real-time Firebase Listeners
  useEffect(() => {
    setLoading(true);
    
    // Subscribe to products
    const unsubscribeProducts = onSnapshot(collection(db, 'products'), (snapshot) => {
      const prods: Product[] = [];
      snapshot.forEach((doc) => {
        prods.push({ id: doc.id, ...doc.data() } as Product);
      });

      // Notify if product stock drops below threshold
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        prods.forEach(p => {
          const prevStock = prevStockRef.current[p.id];
          if (
            prevStock !== undefined &&
            p.currentStock < prevStock &&
            p.currentStock <= p.minStockLevel &&
            prevStock > p.minStockLevel
          ) {
            try {
              new Notification(`Low Stock Alert: ${p.name}`, {
                body: `Stock has dropped to ${p.currentStock} units (Threshold: ${p.minStockLevel}). Please restock!`,
                icon: '/favicon.ico'
              });
            } catch (err) {
              console.warn("Failed to trigger Notification:", err);
            }
          }
        });
      }

      // Update ref
      const nextStock: { [id: string]: number } = {};
      prods.forEach(p => {
        nextStock[p.id] = p.currentStock;
      });
      prevStockRef.current = nextStock;

      setProducts(prods);
      setLoading(false);
    }, (error) => {
      console.error("Error loading products: ", error);
      showToast("Failed to sync products from server.", "error");
    });

    // Subscribe to sales (ordered by date)
    const qSales = query(collection(db, 'sales'), orderBy('date', 'desc'));
    const unsubscribeSales = onSnapshot(qSales, (snapshot) => {
      const salesList: Sale[] = [];
      snapshot.forEach((doc) => {
        salesList.push({ id: doc.id, ...doc.data() } as Sale);
      });
      setSales(salesList);
    }, (error) => {
      console.error("Error loading sales: ", error);
    });

    // Subscribe to stock movements
    const qMovements = query(collection(db, 'stock_movements'), orderBy('date', 'desc'));
    const unsubscribeMovements = onSnapshot(qMovements, (snapshot) => {
      const moves: StockMovement[] = [];
      snapshot.forEach((doc) => {
        moves.push({ id: doc.id, ...doc.data() } as StockMovement);
      });
      setMovements(moves);
    }, (error) => {
      console.error("Error loading movements: ", error);
    });

    return () => {
      unsubscribeProducts();
      unsubscribeSales();
      unsubscribeMovements();
    };
  }, []);

  // Show customized feedback
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // 3. Unique Categories derived list
  const categories = useMemo(() => {
    const list = new Set<string>();
    products.forEach(p => {
      if (p.category) list.add(p.category);
    });
    return ['All', ...Array.from(list)];
  }, [products]);

  // 4. Computed Metrics & Low Stock List
  const metrics = useMemo(() => {
    let totalItems = 0;
    let inventoryCost = 0;
    let inventoryRetailVal = 0;
    let lowStockCount = 0;

    products.forEach(p => {
      totalItems += p.currentStock;
      inventoryCost += p.currentStock * p.purchasePrice;
      inventoryRetailVal += p.currentStock * p.sellingPrice;
      if (p.currentStock <= p.minStockLevel) {
        lowStockCount++;
      }
    });

    const totalRevenue = sales.reduce((sum, s) => sum + s.totalAmount, 0);
    const totalProfit = sales.reduce((sum, s) => sum + s.totalProfit, 0);

    return {
      totalProducts: products.length,
      totalItems,
      inventoryCost,
      inventoryRetailVal,
      lowStockCount,
      totalRevenue,
      totalProfit,
      potentialProfit: inventoryRetailVal - inventoryCost
    };
  }, [products, sales]);

  const lowStockProducts = useMemo(() => {
    return products.filter(p => p.currentStock <= p.minStockLevel);
  }, [products]);

  // 5. Handlers
  const handleOpenAddModal = () => {
    setProductForm({
      name: '',
      description: '',
      category: 'Electronics',
      sku: `SKU-${Math.floor(100000 + Math.random() * 900000)}`,
      purchasePrice: '',
      sellingPrice: '',
      currentStock: '',
      minStockLevel: ''
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (product: Product) => {
    setSelectedProduct(product);
    setProductForm({
      name: product.name,
      description: product.description || '',
      category: product.category,
      sku: product.sku,
      purchasePrice: product.purchasePrice.toString(),
      sellingPrice: product.sellingPrice.toString(),
      currentStock: product.currentStock.toString(),
      minStockLevel: product.minStockLevel.toString()
    });
    setIsEditModalOpen(true);
  };

  const handleOpenAdjustModal = (product: Product) => {
    setSelectedProduct(product);
    setAdjustmentForm({
      quantityChange: '',
      type: 'IN',
      reason: 'Restock Shipment'
    });
    setIsAdjustModalOpen(true);
  };

  const handleAddProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name || !productForm.sku || !productForm.purchasePrice || !productForm.sellingPrice) {
      showToast("Please fill in all required fields.", "error");
      return;
    }

    const cost = parseFloat(productForm.purchasePrice);
    const sell = parseFloat(productForm.sellingPrice);
    const stock = parseInt(productForm.currentStock) || 0;
    const minLvl = parseInt(productForm.minStockLevel) || 0;

    if (cost < 0 || sell < 0 || stock < 0 || minLvl < 0) {
      showToast("Prices and stock parameters cannot be negative.", "error");
      return;
    }

    // Check SKU duplicate
    if (products.some(p => p.sku.trim().toLowerCase() === productForm.sku.trim().toLowerCase())) {
      showToast(`SKU "${productForm.sku}" is already registered to another product.`, "error");
      return;
    }

    try {
      const productRef = doc(collection(db, 'products'));
      const newProduct: Product = {
        id: productRef.id,
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        category: productForm.category || 'Uncategorized',
        sku: productForm.sku.trim().toUpperCase(),
        purchasePrice: cost,
        sellingPrice: sell,
        currentStock: stock,
        minStockLevel: minLvl,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await setDoc(productRef, newProduct);

      // Log the initial stock movement if stock > 0
      if (stock > 0) {
        const moveRef = doc(collection(db, 'stock_movements'));
        const movementLog: StockMovement = {
          id: moveRef.id,
          productId: productRef.id,
          productName: newProduct.name,
          type: 'IN',
          quantity: stock,
          reason: 'Initial inventory registration',
          date: new Date().toISOString()
        };
        await setDoc(moveRef, movementLog);
      }

      setIsAddModalOpen(false);
      showToast(`Product "${newProduct.name}" registered successfully!`);
    } catch (err) {
      console.error(err);
      showToast("Error creating product record.", "error");
    }
  };

  const handleEditProductSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    if (!productForm.name || !productForm.sku || !productForm.purchasePrice || !productForm.sellingPrice) {
      showToast("Please fill in all required fields.", "error");
      return;
    }

    const cost = parseFloat(productForm.purchasePrice);
    const sell = parseFloat(productForm.sellingPrice);
    const minLvl = parseInt(productForm.minStockLevel) || 0;

    if (cost < 0 || sell < 0 || minLvl < 0) {
      showToast("Prices and stock thresholds cannot be negative.", "error");
      return;
    }

    // SKU uniqueness exception check
    if (products.some(p => p.sku.trim().toLowerCase() === productForm.sku.trim().toLowerCase() && p.id !== selectedProduct.id)) {
      showToast("Another product is already using this SKU.", "error");
      return;
    }

    try {
      const productRef = doc(db, 'products', selectedProduct.id);
      const updatedProduct = {
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        category: productForm.category || 'Uncategorized',
        sku: productForm.sku.trim().toUpperCase(),
        purchasePrice: cost,
        sellingPrice: sell,
        minStockLevel: minLvl,
        updatedAt: new Date().toISOString()
      };

      await setDoc(productRef, updatedProduct, { merge: true });
      setIsEditModalOpen(false);
      setSelectedProduct(null);
      showToast("Product configuration updated successfully.");
    } catch (err) {
      console.error(err);
      showToast("Failed to update product.", "error");
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!window.confirm(`Are you sure you want to delete ${product.name}? This cannot be undone.`)) {
      return;
    }

    try {
      await deleteDoc(doc(db, 'products', product.id));
      showToast(`Removed "${product.name}" from inventory.`);
    } catch (err) {
      console.error(err);
      showToast("Could not delete product from Firestore.", "error");
    }
  };

  const handleAdjustStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    const qtyVal = parseInt(adjustmentForm.quantityChange);
    if (isNaN(qtyVal) || qtyVal <= 0) {
      showToast("Please enter a valid positive quantity change.", "error");
      return;
    }

    // Determine absolute quantity change (negative if movement type is OUT)
    const relativeChange = adjustmentForm.type === 'OUT' ? -qtyVal : qtyVal;
    const nextStock = selectedProduct.currentStock + relativeChange;

    if (nextStock < 0) {
      showToast(`Insufficient inventory. Current stock is ${selectedProduct.currentStock}, cannot subtract ${qtyVal}.`, "error");
      return;
    }

    try {
      // Execute as batch
      const batch = writeBatch(db);
      
      // Update product stock
      const productRef = doc(db, 'products', selectedProduct.id);
      batch.update(productRef, {
        currentStock: nextStock,
        updatedAt: new Date().toISOString()
      });

      // Insert log movement
      const movementRef = doc(collection(db, 'stock_movements'));
      const movementLog: StockMovement = {
        id: movementRef.id,
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        type: adjustmentForm.type,
        quantity: relativeChange,
        reason: adjustmentForm.reason.trim() || 'Manual Adjustment',
        date: new Date().toISOString()
      };
      batch.set(movementRef, movementLog);

      await batch.commit();
      setIsAdjustModalOpen(false);
      setSelectedProduct(null);
      showToast(`Successfully logged stock change for ${selectedProduct.name}.`);
    } catch (err) {
      console.error(err);
      showToast("Error committing stock update.", "error");
    }
  };

  // 6. Cash Register (Cart) Handlers
  const addToCart = (productId: string) => {
    const p = products.find(p => p.id === productId);
    if (!p) return;

    const currentInCart = cart[productId] || 0;
    if (currentInCart >= p.currentStock) {
      showToast(`Cannot add more. Limit of ${p.currentStock} items in stock.`, "info");
      return;
    }

    setCart(prev => ({
      ...prev,
      [productId]: currentInCart + 1
    }));
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => {
      const updated = { ...prev };
      delete updated[productId];
      return updated;
    });
  };

  const updateCartQty = (productId: string, qty: number) => {
    const p = products.find(p => p.id === productId);
    if (!p) return;

    if (qty <= 0) {
      removeFromCart(productId);
      return;
    }

    if (qty > p.currentStock) {
      showToast(`Only ${p.currentStock} units available in stock.`, "info");
      setCart(prev => ({ ...prev, [productId]: p.currentStock }));
      return;
    }

    setCart(prev => ({
      ...prev,
      [productId]: qty
    }));
  };

  const clearCart = () => {
    setCart({});
  };

  const computedCartTotals = useMemo(() => {
    let subtotal = 0;
    let costTotal = 0;
    const itemsList: SaleItem[] = [];

    Object.entries(cart).forEach(([prodId, qty]) => {
      const p = products.find(prod => prod.id === prodId);
      if (p) {
        const quantity = qty as number;
        const itemAmount = p.sellingPrice * quantity;
        const itemCost = p.purchasePrice * quantity;
        subtotal += itemAmount;
        costTotal += itemCost;
        itemsList.push({
          productId: prodId,
          name: p.name,
          quantity: quantity,
          purchasePrice: p.purchasePrice,
          sellingPrice: p.sellingPrice
        });
      }
    });

    return {
      totalAmount: subtotal,
      totalProfit: subtotal - costTotal,
      items: itemsList
    };
  }, [cart, products]);

  const handleCheckoutSubmit = async () => {
    if (Object.keys(cart).length === 0) {
      showToast("Cart is empty.", "error");
      return;
    }

    try {
      // Use firestore runTransaction to guarantee consistency and stock limits
      await runTransaction(db, async (transaction) => {
        // 1. Verify and read all products to ensure stock levels didn't change in the meantime
        const verifiedItems: { productRef: any; currentStock: number; newStock: number; product: Product; qty: number }[] = [];
        
        for (const [prodId, qty] of Object.entries(cart)) {
          const productRef = doc(db, 'products', prodId);
          const productSnap = await transaction.get(productRef);
          
          if (!productSnap.exists()) {
            throw new Error(`Product ID ${prodId} no longer exists.`);
          }
          
          const pData = productSnap.data() as Product;
          const quantity = qty as number;
          if (pData.currentStock < quantity) {
            throw new Error(`Insufficient stock for ${pData.name}. Requested: ${quantity}, Available: ${pData.currentStock}`);
          }

          verifiedItems.push({
            productRef,
            currentStock: pData.currentStock,
            newStock: pData.currentStock - quantity,
            product: pData,
            qty: quantity
          });
        }

        // 2. Perform updates for each product
        verifiedItems.forEach(({ productRef, newStock }) => {
          transaction.update(productRef, { 
            currentStock: newStock,
            updatedAt: new Date().toISOString()
          });
        });

        // 3. Create the Sales Record
        const saleRef = doc(collection(db, 'sales'));
        const saleRecord: Sale = {
          id: saleRef.id,
          items: computedCartTotals.items,
          totalAmount: computedCartTotals.totalAmount,
          totalProfit: computedCartTotals.totalProfit,
          paymentMethod,
          date: new Date().toISOString()
        };
        transaction.set(saleRef, saleRecord);

        // 4. Create stock movement logs for each sold item
        verifiedItems.forEach(({ product, qty }) => {
          const moveRef = doc(collection(db, 'stock_movements'));
          const movementLog: StockMovement = {
            id: moveRef.id,
            productId: product.id,
            productName: product.name,
            type: 'OUT',
            quantity: -qty,
            reason: `Sales receipt #${saleRef.id.slice(0, 6).toUpperCase()}`,
            date: new Date().toISOString()
          };
          transaction.set(moveRef, movementLog);
        });
      });

      clearCart();
      showToast("Sale completed successfully! Stock levels updated.", "success");
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : "Checkout transaction failed.", "error");
    }
  };

  // 7. Demo Database Helpers
  const handleSeedDatabase = async () => {
    try {
      setLoading(true);
      await clearAllCollections(db);
      await seedSampleData(db);
      showToast("Sample catalog and transactions loaded successfully!", "success");
    } catch (err) {
      console.error(err);
      showToast("Failed to seed sample database.", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleClearDatabase = async () => {
    if (!window.confirm("CRITICAL WARNING: This will permanently erase ALL products, transaction records, and logs in Firestore. Are you sure you wish to continue?")) {
      return;
    }
    try {
      setLoading(true);
      await clearAllCollections(db);
      clearCart();
      showToast("Database wiped clean.", "info");
    } catch (err) {
      console.error(err);
      showToast("Failed to reset database.", "error");
    } finally {
      setLoading(false);
    }
  };

  // 8. Filter products based on search & category
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(productSearch.toLowerCase()) || 
                            p.sku.toLowerCase().includes(productSearch.toLowerCase()) ||
                            p.category.toLowerCase().includes(productSearch.toLowerCase());
      const matchesCategory = categoryFilter === 'All' || p.category === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [products, productSearch, categoryFilter]);

  return (
    <div className="min-h-screen bg-zinc-50 font-sans text-zinc-900 flex flex-col antialiased">
      {/* 1. Header Navigation Bar */}
      <header id="main-navigation-header" className="sticky top-0 z-40 bg-white border-b border-zinc-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Title / Brand */}
            <div className="flex items-center space-x-2 shrink-0">
              <div className="p-2 bg-zinc-900 text-white rounded-lg">
                <Boxes size={18} className="sm:size-[22px]" />
              </div>
              <div className="hidden md:block">
                <h1 className="text-sm font-semibold text-zinc-900 tracking-tight">StockSync</h1>
                <p className="text-[9px] text-zinc-400 font-medium tracking-wide uppercase">Retail Inventory Manager</p>
              </div>
            </div>

            {/* Menu Tabs */}
            <nav className="flex space-x-1 sm:space-x-2 overflow-x-auto">
              <button
                id="tab-dashboard-btn"
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-medium transition-all duration-200 shrink-0 ${
                  activeTab === 'dashboard' 
                    ? 'bg-zinc-900 text-white' 
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                <LayoutDashboard size={14} />
                <span>Dashboard</span>
              </button>

              <button
                id="tab-products-btn"
                onClick={() => setActiveTab('products')}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-medium transition-all duration-200 shrink-0 ${
                  activeTab === 'products' 
                    ? 'bg-zinc-900 text-white' 
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                <Package size={14} />
                <span>Products</span>
              </button>

              <button
                id="tab-checkout-btn"
                onClick={() => setActiveTab('checkout')}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-medium relative transition-all duration-200 shrink-0 ${
                  activeTab === 'checkout' 
                    ? 'bg-zinc-900 text-white' 
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                <ShoppingCart size={14} />
                <span>Register Cart</span>
                {Object.keys(cart).length > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[9px] font-bold text-white ring-2 ring-white animate-pulse">
                    {(Object.values(cart) as number[]).reduce((a, b) => a + b, 0)}
                  </span>
                )}
              </button>

              <button
                id="tab-logs-btn"
                onClick={() => setActiveTab('logs')}
                className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-medium transition-all duration-200 shrink-0 ${
                  activeTab === 'logs' 
                    ? 'bg-zinc-900 text-white' 
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                <History size={14} />
                <span>Audit Logs</span>
              </button>
            </nav>

            {/* Quick System Action */}
            <div className="flex items-center space-x-2">
              <button
                onClick={handleSeedDatabase}
                className="hidden md:flex items-center space-x-1.5 px-3 py-1.5 border border-zinc-200 hover:border-zinc-300 text-zinc-700 hover:text-zinc-950 bg-white hover:bg-zinc-50 rounded-lg text-xs font-medium transition-all cursor-pointer"
                title="Populate demo transactions & products"
              >
                <Database size={13} className="text-zinc-500" />
                <span>Seed Demo Data</span>
              </button>
              
              <button
                onClick={handleClearDatabase}
                className="p-1.5 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                title="Wipe database"
              >
                <RefreshCcw size={15} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* 2. Top Banner Alert / Seed Hint */}
      {products.length === 0 && !loading && (
        <div id="seed-data-hint-banner" className="bg-amber-50 border-b border-amber-200 py-3 px-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="flex items-center space-x-2 text-amber-800 text-xs">
              <Info size={16} className="text-amber-500 shrink-0" />
              <span><strong>Welcome to StockSync!</strong> Your store database is currently empty. Would you like to load sample demo products and checkout history?</span>
            </div>
            <div className="flex space-x-2 shrink-0">
              <button
                onClick={handleSeedDatabase}
                className="px-3.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold rounded-md shadow-xs transition-colors cursor-pointer"
              >
                Load Demo Data
              </button>
              <button
                onClick={handleOpenAddModal}
                className="px-3.5 py-1 bg-white hover:bg-zinc-50 border border-amber-300 text-amber-800 text-[11px] font-medium rounded-md transition-all cursor-pointer"
              >
                Create Product Manually
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Main Content Wrapper */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        
        {/* Loading Indicator */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900"></div>
            <p className="text-xs text-zinc-500">Synchronizing with live inventory database...</p>
          </div>
        ) : (
          <>
            {/* 3A. TAB: DASHBOARD */}
            {activeTab === 'dashboard' && (
              <div id="dashboard-tab-view" className="space-y-6">
                
                {/* Analytics Metrics Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Metric 1 */}
                  <div className="bg-white p-4.5 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
                    <div>
                      <span className="text-zinc-500 text-[11px] font-semibold tracking-wider uppercase">Active Products</span>
                      <h4 className="text-2xl font-bold text-zinc-900 mt-1">{metrics.totalProducts}</h4>
                      <p className="text-[10px] text-zinc-400 mt-0.5">{metrics.totalItems} total stock units</p>
                    </div>
                    <div className="p-3 bg-zinc-100 rounded-lg text-zinc-700">
                      <Package size={20} />
                    </div>
                  </div>

                  {/* Metric 2 */}
                  <div className="bg-white p-4.5 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
                    <div>
                      <span className="text-zinc-500 text-[11px] font-semibold tracking-wider uppercase">Stock Valuation</span>
                      <h4 className="text-2xl font-bold text-zinc-900 mt-1">GH₵{metrics.inventoryCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h4>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Retail value: GH₵{metrics.inventoryRetailVal.toLocaleString('en-US', { maximumFractionDigits: 0 })}</p>
                    </div>
                    <div className="p-3 bg-zinc-100 rounded-lg text-zinc-700">
                      <ArrowUpDown size={20} />
                    </div>
                  </div>

                  {/* Metric 3 */}
                  <div className="bg-white p-4.5 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
                    <div>
                      <span className="text-zinc-500 text-[11px] font-semibold tracking-wider uppercase">Sales Volume</span>
                      <h4 className="text-2xl font-bold text-zinc-900 mt-1">GH₵{metrics.totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h4>
                      <p className="text-[10px] text-zinc-400 mt-0.5">{sales.length} checkout tickets</p>
                    </div>
                    <div className="p-3 bg-emerald-50 text-emerald-700 rounded-lg">
                      <TrendingUp size={20} />
                    </div>
                  </div>

                  {/* Metric 4 */}
                  <div className="bg-white p-4.5 rounded-xl border border-zinc-200 shadow-xs flex items-center justify-between">
                    <div>
                      <span className="text-emerald-700 text-[11px] font-semibold tracking-wider uppercase">Net Margin Earned</span>
                      <h4 className="text-2xl font-bold text-emerald-600 mt-1">GH₵{metrics.totalProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</h4>
                      <p className="text-[10px] text-zinc-400 mt-0.5">Potential margin: GH₵{metrics.potentialProfit.toLocaleString('en-US', { maximumFractionDigits: 0 })}</p>
                    </div>
                    <div className="p-3 bg-emerald-50 text-emerald-700 rounded-lg">
                      <DollarSign size={20} />
                    </div>
                  </div>
                </div>

                {/* Browser Native Push Notifications Control Panel */}
                <div id="push-notifications-setting" className="bg-white p-4.5 rounded-xl border border-zinc-200 shadow-xs flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-start space-x-3">
                      <div className={`p-2.5 rounded-lg shrink-0 ${notificationPermission === 'granted' ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-zinc-100 text-zinc-600 border border-zinc-200'}`}>
                        <Info size={16} />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-zinc-900">Low Stock Push Notifications</h4>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          {notificationPermission === 'granted' 
                            ? 'Activated: You will receive native system/desktop pop-ups instantly when any product stock drops below thresholds.'
                            : 'Get immediate browser/desktop push notifications when product inventory crosses the minimum safety limits.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 self-start sm:self-center shrink-0">
                      {notificationPermission !== 'granted' ? (
                        <button
                          onClick={requestNotificationPermission}
                          className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-bold rounded-lg transition-colors cursor-pointer flex items-center space-x-1 shadow-xs"
                        >
                          <span>Enable Push Alerts</span>
                        </button>
                      ) : (
                        <>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <Check size={10} className="mr-1" /> Active
                          </span>
                          <button
                            onClick={() => {
                              if (typeof window !== 'undefined' && 'Notification' in window) {
                                new Notification("StockSync Pro Test Alert", {
                                  body: "This is a test low-stock alert! Your system is fully ready to notify you.",
                                  icon: '/favicon.ico'
                                });
                                showToast("Sent a test notification!");
                              }
                            }}
                            className="px-2.5 py-1.5 border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                          >
                            Send Test Notification
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Troubleshoot notification permission issues when denied (e.g. inside iframes) */}
                  {notificationPermission === 'denied' && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 text-[11px] text-amber-800 space-y-2">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertTriangle size={13} className="text-amber-600 shrink-0" /> Why is permission Denied?
                      </p>
                      <ul className="list-disc pl-4 space-y-1.5 text-zinc-600">
                        <li>
                          <strong>Embedded Preview Limitation:</strong> Since this app is running inside an embedded <code>iframe</code> panel on Google AI Studio, browsers block system notification popups for security.
                        </li>
                        <li>
                          <strong>To Resolve:</strong> Click the <strong>"Open in standard tab"</strong> icon / button at the very top-right of your screen (or open the live URL in a new tab directly), then click <strong>Enable Push Alerts</strong> again.
                        </li>
                        <li>
                          <strong>Browser Preferences:</strong> If it remains blocked, click the padlock/settings icon on your browser address bar (left of the URL) and change the "Notification" setting from "Block" to "Allow".
                        </li>
                      </ul>
                    </div>
                  )}
                </div>

                {/* Low Stock Alerts & Fast Action List */}
                {metrics.lowStockCount > 0 && (
                  <div id="low-stock-alert-panel" className="bg-red-50/60 border border-red-200 rounded-xl p-5">
                    <div className="flex items-center space-x-2 text-red-800 font-semibold text-sm mb-3">
                      <AlertTriangle size={18} className="text-red-500 animate-bounce" />
                      <span>Low Stock Alerts ({metrics.lowStockCount} Products)</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {lowStockProducts.map(p => (
                        <div key={p.id} className="bg-white p-3.5 rounded-lg border border-red-100 shadow-2xs flex justify-between items-center text-xs">
                          <div>
                            <p className="font-semibold text-zinc-800 line-clamp-1">{p.name}</p>
                            <div className="flex space-x-2 mt-1.5 text-[10px] text-zinc-500 font-medium">
                              <span>SKU: {p.sku}</span>
                              <span>•</span>
                              <span>Stock: <span className="text-red-600 font-bold">{p.currentStock}</span> / {p.minStockLevel} (Min)</span>
                            </div>
                          </div>
                          <button
                            onClick={() => handleOpenAdjustModal(p)}
                            className="px-2.5 py-1 bg-zinc-900 hover:bg-zinc-800 text-white text-[10px] font-semibold rounded-md transition-colors cursor-pointer"
                          >
                            Restock
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SVG Visual Dashboard Charts */}
                <DashboardCharts sales={sales} products={products} />

                {/* Mini Quick Actions grid */}
                <div className="bg-white p-5 rounded-xl border border-zinc-200 shadow-xs">
                  <h3 className="font-semibold text-zinc-800 text-sm mb-3.5">Store Operations Quick Actions</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <button
                      onClick={handleOpenAddModal}
                      className="flex items-center justify-between p-3.5 border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/70 rounded-lg transition-all cursor-pointer group"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-zinc-100 group-hover:bg-zinc-200 text-zinc-800 rounded-lg transition-colors">
                          <Plus size={16} />
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-semibold text-zinc-800">Register New Product</p>
                          <p className="text-[10px] text-zinc-500">Add an item to the store catalog</p>
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>

                    <button
                      onClick={() => {
                        setActiveTab('checkout');
                        setCart({});
                      }}
                      className="flex items-center justify-between p-3.5 border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/70 rounded-lg transition-all cursor-pointer group"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100 rounded-lg transition-colors">
                          <ShoppingCart size={16} />
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-semibold text-zinc-800">New Checkout Sale</p>
                          <p className="text-[10px] text-zinc-500">Launch checkout cash register</p>
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>

                    <button
                      onClick={() => setActiveTab('logs')}
                      className="flex items-center justify-between p-3.5 border border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/70 rounded-lg transition-all cursor-pointer group"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="p-2 bg-zinc-100 group-hover:bg-zinc-200 text-zinc-800 rounded-lg transition-colors">
                          <History size={16} />
                        </div>
                        <div className="text-left">
                          <p className="text-xs font-semibold text-zinc-800">View Audit Logs</p>
                          <p className="text-[10px] text-zinc-500">Monitor stock movements audit</p>
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-zinc-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>

              </div>
            )}

            {/* 3B. TAB: PRODUCTS DIRECTORY */}
            {activeTab === 'products' && (
              <div id="products-tab-view" className="space-y-4">
                {/* Search & Action Bar */}
                <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs flex flex-col md:flex-row gap-3.5 justify-between items-stretch md:items-center">
                  {/* Search and category filters */}
                  <div className="flex flex-1 flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                      <input
                        type="text"
                        placeholder="Search product name, SKU or category..."
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-900 focus:bg-white transition-all"
                      />
                    </div>
                    
                    {/* Category Dropdown Filter */}
                    <div className="flex items-center space-x-2 shrink-0">
                      <Filter size={14} className="text-zinc-400" />
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-900 focus:bg-white transition-all"
                      >
                        {categories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Add Product Button */}
                  <button
                    onClick={handleOpenAddModal}
                    className="flex items-center justify-center space-x-1.5 px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer shrink-0"
                  >
                    <Plus size={15} />
                    <span>Register Product</span>
                  </button>
                </div>

                {/* Products Table Card */}
                <div className="bg-white rounded-xl border border-zinc-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 font-semibold text-[10px] tracking-wider uppercase">
                          <th className="py-3.5 px-4 font-bold">Product Information</th>
                          <th className="py-3.5 px-4 font-bold">SKU</th>
                          <th className="py-3.5 px-4 font-bold">Category</th>
                          <th className="py-3.5 px-4 font-bold text-right">Cost Price</th>
                          <th className="py-3.5 px-4 font-bold text-right">Retail Price</th>
                          <th className="py-3.5 px-4 font-bold text-right">Margin %</th>
                          <th className="py-3.5 px-4 font-bold text-center">Stock Level</th>
                          <th className="py-3.5 px-4 font-bold text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 text-xs text-zinc-700">
                        {filteredProducts.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-12 text-center text-zinc-400 font-medium">
                              No matching products found in store catalog.
                            </td>
                          </tr>
                        ) : (
                          filteredProducts.map(p => {
                            const isLow = p.currentStock <= p.minStockLevel;
                            const profitPercent = p.sellingPrice > 0 
                              ? Math.round(((p.sellingPrice - p.purchasePrice) / p.sellingPrice) * 100) 
                              : 0;

                            return (
                              <tr key={p.id} className="hover:bg-zinc-50/50 transition-colors">
                                <td className="py-3.5 px-4">
                                  <div>
                                    <p className="font-semibold text-zinc-900 text-xs">{p.name}</p>
                                    <p className="text-[10px] text-zinc-400 mt-0.5 line-clamp-1">{p.description || 'No description provided.'}</p>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 font-mono text-[11px] text-zinc-600">
                                  {p.sku}
                                </td>
                                <td className="py-3.5 px-4">
                                  <span className="px-2 py-0.5 bg-zinc-100 text-zinc-600 rounded-sm text-[10px] font-medium">
                                    {p.category}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 text-right font-medium">
                                  GH₵{p.purchasePrice.toFixed(2)}
                                </td>
                                <td className="py-3.5 px-4 text-right font-medium text-zinc-900">
                                  GH₵{p.sellingPrice.toFixed(2)}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  <span className={`font-semibold ${profitPercent >= 40 ? 'text-emerald-600' : 'text-zinc-600'}`}>
                                    {profitPercent}%
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 text-center">
                                  <div className="flex flex-col items-center">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                      p.currentStock === 0 
                                        ? 'bg-red-100 text-red-700' 
                                        : isLow 
                                          ? 'bg-amber-100 text-amber-700' 
                                          : 'bg-emerald-100 text-emerald-700'
                                    }`}>
                                      {p.currentStock} units
                                    </span>
                                    <span className="text-[9px] text-zinc-400 mt-0.5">Min: {p.minStockLevel}</span>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 text-center">
                                  <div className="flex items-center justify-center space-x-1">
                                    <button
                                      onClick={() => handleOpenAdjustModal(p)}
                                      className="px-2 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[10px] font-semibold rounded-md transition-all cursor-pointer"
                                      title="Add or subtract stock"
                                    >
                                      Adjust Stock
                                    </button>
                                    <button
                                      onClick={() => handleOpenEditModal(p)}
                                      className="p-1 text-zinc-400 hover:text-zinc-800 rounded-md hover:bg-zinc-100 transition-colors cursor-pointer"
                                      title="Edit details"
                                    >
                                      <Edit size={14} />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteProduct(p)}
                                      className="p-1 text-zinc-400 hover:text-red-500 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                                      title="Delete product"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* 3C. TAB: SALES CHECKOUT (REGISTER / CART) */}
            {activeTab === 'checkout' && (
              <div id="checkout-tab-view" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* Product picker pane */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs space-y-3">
                    <h3 className="font-semibold text-zinc-800 text-xs uppercase tracking-wider">Item Selector Register</h3>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                        <input
                          type="text"
                          placeholder="Search items to sell..."
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          className="w-full bg-zinc-50 border border-zinc-200 rounded-lg pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-900 focus:bg-white transition-all"
                        />
                      </div>
                      
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-900 focus:bg-white transition-all shrink-0"
                      >
                        {categories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Register Item List Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto pr-1">
                    {filteredProducts.length === 0 ? (
                      <div className="col-span-2 py-12 text-center text-zinc-400 text-xs">
                        No registered items found to checkout.
                      </div>
                    ) : (
                      filteredProducts.map(p => {
                        const inCartQty = cart[p.id] || 0;
                        const outOfStock = p.currentStock <= 0;
                        const availableLeft = p.currentStock - inCartQty;

                        return (
                          <div 
                            key={p.id} 
                            onClick={() => !outOfStock && availableLeft > 0 && addToCart(p.id)}
                            className={`p-4 bg-white rounded-xl border transition-all select-none flex flex-col justify-between h-32 ${
                              outOfStock || availableLeft <= 0
                                ? 'border-zinc-200 bg-zinc-50 opacity-65 cursor-not-allowed'
                                : 'border-zinc-200 hover:border-zinc-400 hover:shadow-xs cursor-pointer'
                            }`}
                          >
                            <div>
                              <div className="flex justify-between items-start gap-1">
                                <h4 className="font-bold text-zinc-800 text-xs line-clamp-1">{p.name}</h4>
                                <span className="font-semibold text-zinc-900 text-xs shrink-0">GH₵{p.sellingPrice.toFixed(2)}</span>
                              </div>
                              <p className="text-[10px] text-zinc-400 mt-1 uppercase tracking-wider font-mono">SKU: {p.sku}</p>
                            </div>

                            <div className="flex justify-between items-center mt-3 pt-2 border-t border-zinc-100">
                              <span className={`text-[10px] font-medium ${p.currentStock <= p.minStockLevel ? 'text-amber-600 font-semibold' : 'text-zinc-500'}`}>
                                {p.currentStock === 0 ? 'Out of Stock' : `${p.currentStock} in stock`}
                              </span>
                              
                              {inCartQty > 0 ? (
                                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-bold">
                                  {inCartQty} in cart
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 bg-zinc-100 text-zinc-700 rounded-md text-[10px] font-semibold group-hover:bg-zinc-200">
                                  Add to Sale
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Shopping cart checkout pane */}
                <div className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 shadow-xs p-5 flex flex-col justify-between min-h-[460px]">
                  <div>
                    <div className="flex justify-between items-center pb-3.5 border-b border-zinc-100 mb-4">
                      <div className="flex items-center space-x-2">
                        <ShoppingCart size={16} className="text-zinc-700" />
                        <h3 className="font-semibold text-zinc-800 text-sm">Active Bill Checkout</h3>
                      </div>
                      {Object.keys(cart).length > 0 && (
                        <button 
                          onClick={clearCart}
                          className="text-[11px] font-medium text-red-500 hover:text-red-700 transition-colors cursor-pointer"
                        >
                          Clear Cart
                        </button>
                      )}
                    </div>

                    {/* Cart Items list */}
                    <div className="space-y-3 max-h-64 overflow-y-auto pr-1 mb-6">
                      {Object.keys(cart).length === 0 ? (
                        <div className="py-12 text-center text-zinc-400 text-xs">
                          Cart is empty. Click items on the left to add them to checkout.
                        </div>
                      ) : (
                        Object.entries(cart).map(([prodId, qty]) => {
                          const p = products.find(prod => prod.id === prodId);
                          if (!p) return null;
                          const quantity = qty as number;
                          return (
                            <div key={prodId} className="flex justify-between items-center bg-zinc-50/70 p-2.5 rounded-lg border border-zinc-100 text-xs">
                              <div className="flex-1 min-w-0 pr-2">
                                <p className="font-semibold text-zinc-800 truncate" title={p.name}>{p.name}</p>
                                <p className="text-[10px] text-zinc-500 mt-0.5">GH₵{p.sellingPrice.toFixed(2)} each</p>
                              </div>

                              <div className="flex items-center space-x-2 shrink-0">
                                <input
                                  type="number"
                                  min="1"
                                  max={p.currentStock}
                                  value={quantity}
                                  onChange={(e) => updateCartQty(prodId, parseInt(e.target.value) || 0)}
                                  className="w-12 text-center border border-zinc-200 rounded-md py-1 bg-white text-xs focus:outline-none"
                                />
                                <span className="font-semibold text-zinc-950 w-16 text-right">
                                  GH₵{(p.sellingPrice * quantity).toFixed(2)}
                                </span>
                                <button
                                  onClick={() => removeFromCart(prodId)}
                                  className="p-1 text-zinc-400 hover:text-red-500 rounded-md hover:bg-zinc-100 transition-colors cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Summary, Payment and Action */}
                  <div className="pt-4 border-t border-zinc-100 space-y-4">
                    
                    {/* Payment Method Selector */}
                    {Object.keys(cart).length > 0 && (
                      <div className="space-y-1.5">
                        <label className="text-[10px] text-zinc-500 font-semibold tracking-wider uppercase">Payment Method</label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['Card', 'Cash', 'Mobile'] as const).map(method => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setPaymentMethod(method)}
                              className={`py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                                paymentMethod === method
                                  ? 'bg-zinc-900 text-white border-zinc-900 shadow-xs'
                                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300'
                              }`}
                            >
                              {method}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 text-xs font-medium text-zinc-600">
                      <div className="flex justify-between">
                        <span>Items Subtotal</span>
                        <span>GH₵{computedCartTotals.totalAmount.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-600">
                        <span>Margin Earnings</span>
                        <span>GH₵{computedCartTotals.totalProfit.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between font-bold text-zinc-900 text-sm pt-2 border-t border-zinc-100">
                        <span>Total Due</span>
                        <span>GH₵{computedCartTotals.totalAmount.toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      onClick={handleCheckoutSubmit}
                      disabled={Object.keys(cart).length === 0}
                      className={`w-full py-3 rounded-lg text-xs font-bold text-white shadow-xs transition-colors flex items-center justify-center space-x-1.5 cursor-pointer ${
                        Object.keys(cart).length === 0
                          ? 'bg-zinc-300 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <Check size={16} />
                      <span>Complete Checkout Sale</span>
                    </button>
                  </div>

                </div>

              </div>
            )}

            {/* 3D. TAB: AUDIT LOGS (STOCK MOVEMENTS) */}
            {activeTab === 'logs' && (
              <div id="logs-tab-view" className="space-y-4">
                <div className="bg-white p-4 rounded-xl border border-zinc-200 shadow-xs flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold text-zinc-800 text-sm">Inventory Audit Trail</h3>
                    <p className="text-xs text-zinc-500 mt-0.5">Chronological log tracking of stock movements, cashier sales decrements, and manual catalog updates.</p>
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-zinc-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-500 font-semibold text-[10px] tracking-wider uppercase">
                          <th className="py-3.5 px-4 font-bold">Movement Timestamp</th>
                          <th className="py-3.5 px-4 font-bold">Product Target</th>
                          <th className="py-3.5 px-4 font-bold text-center">Operation Type</th>
                          <th className="py-3.5 px-4 font-bold text-right">Adjustment Qty</th>
                          <th className="py-3.5 px-4 font-bold">Log Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100 text-xs text-zinc-700">
                        {movements.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-12 text-center text-zinc-400 font-medium">
                              No inventory movements recorded yet.
                            </td>
                          </tr>
                        ) : (
                          movements.map(m => (
                            <tr key={m.id} className="hover:bg-zinc-50/50 transition-colors">
                              <td className="py-3 px-4 font-mono text-[11px] text-zinc-500">
                                {new Date(m.date).toLocaleString()}
                              </td>
                              <td className="py-3 px-4 font-semibold text-zinc-900">
                                {m.productName}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span className={`px-2 py-0.5 rounded-sm text-[9px] font-bold ${
                                  m.type === 'IN' 
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                                    : m.type === 'OUT' 
                                      ? 'bg-rose-50 text-rose-700 border border-rose-200' 
                                      : 'bg-zinc-50 text-zinc-700 border border-zinc-200'
                                }`}>
                                  {m.type}
                                </span>
                              </td>
                              <td className={`py-3 px-4 text-right font-bold ${m.quantity > 0 ? 'text-blue-600' : 'text-rose-600'}`}>
                                {m.quantity > 0 ? `+${m.quantity}` : m.quantity} units
                              </td>
                              <td className="py-3 px-4 text-zinc-600 max-w-xs truncate" title={m.reason}>
                                {m.reason}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* 4. MODAL: REGISTER PRODUCT */}
      {isAddModalOpen && (
        <div id="add-product-modal" className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-xl max-w-lg w-full overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-100 flex justify-between items-center bg-zinc-50">
              <h3 className="font-bold text-zinc-900 text-sm">Register New Product In Catalog</h3>
              <button 
                onClick={() => setIsAddModalOpen(false)} 
                className="text-zinc-400 hover:text-zinc-600 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAddProductSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Product Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ergonomic Keyboard"
                    value={productForm.name}
                    onChange={(e) => setProductForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Category *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Electronics, Grocery"
                    value={productForm.category}
                    onChange={(e) => setProductForm(prev => ({ ...prev, category: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">SKU Identifier *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. TECH-KEY-002"
                    value={productForm.sku}
                    onChange={(e) => setProductForm(prev => ({ ...prev, sku: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white font-mono uppercase"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Description</label>
                  <textarea
                    placeholder="Detailed info, specs, or dimensions..."
                    value={productForm.description}
                    onChange={(e) => setProductForm(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white h-16 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Purchase Unit Cost (GH₵) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="e.g. 15.00"
                    value={productForm.purchasePrice}
                    onChange={(e) => setProductForm(prev => ({ ...prev, purchasePrice: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Retail Selling Price (GH₵) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="e.g. 39.99"
                    value={productForm.sellingPrice}
                    onChange={(e) => setProductForm(prev => ({ ...prev, sellingPrice: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Initial Stock Quantity</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={productForm.currentStock}
                    onChange={(e) => setProductForm(prev => ({ ...prev, currentStock: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Low Stock Threshold *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder="e.g. 5"
                    value={productForm.minStockLevel}
                    onChange={(e) => setProductForm(prev => ({ ...prev, minStockLevel: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 border border-zinc-200 hover:bg-zinc-50 rounded-lg text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Submit Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: EDIT PRODUCT */}
      {isEditModalOpen && selectedProduct && (
        <div id="edit-product-modal" className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-xl max-w-lg w-full overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-100 flex justify-between items-center bg-zinc-50">
              <h3 className="font-bold text-zinc-900 text-sm">Update Product Information</h3>
              <button 
                onClick={() => { setIsEditModalOpen(false); setSelectedProduct(null); }} 
                className="text-zinc-400 hover:text-zinc-600 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleEditProductSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Category *</label>
                  <input
                    type="text"
                    required
                    value={productForm.category}
                    onChange={(e) => setProductForm(prev => ({ ...prev, category: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">SKU Identifier *</label>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm(prev => ({ ...prev, sku: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white font-mono uppercase"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Description</label>
                  <textarea
                    value={productForm.description}
                    onChange={(e) => setProductForm(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white h-16 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Purchase Unit Cost (GH₵) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={productForm.purchasePrice}
                    onChange={(e) => setProductForm(prev => ({ ...prev, purchasePrice: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Retail Selling Price (GH₵) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={productForm.sellingPrice}
                    onChange={(e) => setProductForm(prev => ({ ...prev, sellingPrice: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>

                <div className="space-y-1 col-span-2">
                  <label className="text-[10px] text-zinc-500 font-semibold uppercase">Low Stock Alarm Threshold *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.minStockLevel}
                    onChange={(e) => setProductForm(prev => ({ ...prev, minStockLevel: e.target.value }))}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => { setIsEditModalOpen(false); setSelectedProduct(null); }}
                  className="px-4 py-2 border border-zinc-200 hover:bg-zinc-50 rounded-lg text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: ADJUST STOCK */}
      {isAdjustModalOpen && selectedProduct && (
        <div id="adjust-stock-modal" className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-xl max-w-sm w-full overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-100 flex justify-between items-center bg-zinc-50">
              <h3 className="font-bold text-zinc-900 text-sm">Adjust Inventory Stock</h3>
              <button 
                onClick={() => { setIsAdjustModalOpen(false); setSelectedProduct(null); }} 
                className="text-zinc-400 hover:text-zinc-600 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAdjustStockSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <span className="text-[10px] text-zinc-400 font-semibold uppercase block">Product Target</span>
                <p className="font-bold text-zinc-900 text-sm mt-0.5">{selectedProduct.name}</p>
                <div className="flex space-x-4 mt-2 bg-zinc-50 p-2.5 rounded-lg border border-zinc-100">
                  <div>
                    <span className="text-[9px] text-zinc-500 block">Current Stock</span>
                    <span className="font-bold text-zinc-900 text-xs">{selectedProduct.currentStock} units</span>
                  </div>
                  <div>
                    <span className="text-[9px] text-zinc-500 block">Min Threshold</span>
                    <span className="font-bold text-zinc-900 text-xs">{selectedProduct.minStockLevel} units</span>
                  </div>
                </div>
              </div>

              {/* Adjustment direction selector */}
              <div className="space-y-1">
                <label className="text-[10px] text-zinc-500 font-semibold uppercase block">Adjustment Type</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdjustmentForm(prev => ({ ...prev, type: 'IN', reason: 'Restock Shipment' }))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                      adjustmentForm.type === 'IN'
                        ? 'bg-blue-50 text-blue-700 border-blue-200 font-bold'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    Add Stock (IN)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustmentForm(prev => ({ ...prev, type: 'OUT', reason: 'Damaged or Lost' }))}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                      adjustmentForm.type === 'OUT'
                        ? 'bg-red-50 text-red-700 border-red-200 font-bold'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    Deduct Stock (OUT)
                  </button>
                </div>
              </div>

              {/* Quantity to adjust */}
              <div className="space-y-1">
                <label className="text-[10px] text-zinc-500 font-semibold uppercase block">Quantity *</label>
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="e.g. 10"
                  value={adjustmentForm.quantityChange}
                  onChange={(e) => setAdjustmentForm(prev => ({ ...prev, quantityChange: e.target.value }))}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                />
              </div>

              {/* Reason for adjustment */}
              <div className="space-y-1">
                <label className="text-[10px] text-zinc-500 font-semibold uppercase block">Log/Audit Reason *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Restock Shipment, Damaged Box, Correction"
                  value={adjustmentForm.reason}
                  onChange={(e) => setAdjustmentForm(prev => ({ ...prev, reason: e.target.value }))}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 focus:bg-white"
                />
              </div>

              <div className="pt-4 border-t border-zinc-100 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => { setIsAdjustModalOpen(false); setSelectedProduct(null); }}
                  className="px-4 py-2 border border-zinc-200 hover:bg-zinc-50 rounded-lg text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Log Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 7. Bottom Elegant Footer */}
      <footer id="main-navigation-footer-credits" className="bg-white border-t border-zinc-200 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center sm:text-left sm:flex sm:justify-between sm:items-center text-[11px] text-zinc-400">
          <p>© 2026 StockSync Retail Systems. All rights reserved.</p>
          <p className="mt-1 sm:mt-0 font-medium">Connected to Firestore (Durable Cloud Database)</p>
        </div>
      </footer>

      {/* 8. Toast Feedback Alert widget */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center p-4 rounded-xl shadow-lg border text-xs max-w-sm animate-fade-in-up bg-zinc-900 border-zinc-800 text-white">
          <div className="flex-1 mr-3">
            <p className="font-semibold text-white">{toast.message}</p>
          </div>
          <button 
            onClick={() => setToast(null)} 
            className="text-zinc-400 hover:text-white font-bold cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
