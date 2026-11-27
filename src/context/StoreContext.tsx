import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  sendEmailVerification,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ADMIN_EMAILS, auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_BUSINESS_SETTINGS,
  STARTER_CATEGORIES,
  STARTER_COUPONS,
  STARTER_PRODUCTS,
  STARTER_PROMOTIONS,
  seedInitialCatalogToFirestore,
} from '../data/seedCatalog';
import {
  computeEffectivePrice,
  type AppNotification,
  type BusinessSettings,
  type CartItem,
  type Category,
  type Conversation,
  type Coupon,
  type Order,
  type Product,
  type Promotion,
  type UserProfile,
} from '../types/ecommerce';

const LOCAL_CART_KEY = 'mkwears_guest_cart_v1';
const LOCAL_RECENT_KEY = 'mkwears_recent_v1';

export interface ChatLaunchContext {
  productId?: string;
  productTitle?: string;
  productImage?: string;
  orderId?: string;
  orderNumber?: string;
  initialCategory?: string;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  currentPath: string;
  navigate: (to: string) => void;
  authUser: User | null;
  userProfile: UserProfile | null;
  authLoading: boolean;
  isAdmin: boolean;
  needsEmailVerification: boolean;
  refreshAuthUser: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  settings: BusinessSettings;
  categories: Category[];
  products: Product[];
  promotions: Promotion[];
  activeCoupons: Coupon[];
  catalogFromSeedFallback: boolean;
  cartItems: CartItem[];
  appliedCoupon: Coupon | null;
  cartSubtotalPkr: number;
  cartDiscountPkr: number;
  cartShippingPkr: number;
  cartTotalPkr: number;
  cartCount: number;
  cartDrawerOpen: boolean;
  openCartDrawer: () => void;
  closeCartDrawer: () => void;
  addToCart: (product: Product, size: string, color: string, quantity?: number) => void;
  updateCartQty: (productId: string, size: string, color: string, quantity: number) => void;
  removeFromCart: (productId: string, size: string, color: string) => void;
  applyCouponCode: (code: string) => { ok: boolean; message: string };
  clearCouponCode: () => void;
  clearLocalCart: () => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => Promise<void>;
  recentlyViewedIds: string[];
  trackRecentlyViewed: (productId: string) => void;
  myOrders: Order[];
  myNotifications: AppNotification[];
  myConversations: Conversation[];
  unreadCustomerMessages: number;
  chatOpen: boolean;
  chatContext: ChatLaunchContext | null;
  openSupportChat: (ctx?: ChatLaunchContext) => void;
  closeSupportChat: () => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: () => void;
}

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname || '/');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [claimAdmin, setClaimAdmin] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [categories, setCategories] = useState<Category[]>(STARTER_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(STARTER_PRODUCTS);
  const [promotions, setPromotions] = useState<Promotion[]>(STARTER_PROMOTIONS);
  const [activeCoupons, setActiveCoupons] = useState<Coupon[]>(STARTER_COUPONS);
  const [catalogFromSeedFallback, setCatalogFromSeedFallback] = useState(true);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [appliedCouponCode, setAppliedCouponCode] = useState<string>('');
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_RECENT_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [myNotifications, setMyNotifications] = useState<AppNotification[]>([]);
  const [myConversations, setMyConversations] = useState<Conversation[]>([]);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatContext, setChatContext] = useState<ChatLaunchContext | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const seededAttemptedRef = useRef(false);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const navigate = useCallback((to: string) => {
    const clean = to.startsWith('/') ? to : `/${to}`;
    if (clean !== window.location.pathname) {
      window.history.pushState({}, '', clean);
    }
    setCurrentPath(clean);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const isAdmin = useMemo(() => {
    if (!authUser || !authUser.emailVerified) return false;
    const email = (authUser.email || '').toLowerCase();
    return (
      claimAdmin ||
      ADMIN_EMAILS.includes(email) ||
      userProfile?.role === 'admin'
    );
  }, [authUser, claimAdmin, userProfile]);

  const needsEmailVerification = Boolean(authUser && !authUser.emailVerified);

  // Public catalog listeners
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'businessSettings', 'default'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as BusinessSettings);
        }
      },
      (err) => {
        console.warn('Settings listener warning:', err.message);
      }
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), orderBy('sortOrder', 'asc')),
      (snap) => {
        if (!snap.empty) {
          setCategories(snap.docs.map((d) => d.data() as Category));
        }
      },
      (err) => {
        console.warn('Categories listener warning:', err.message);
      }
    );

    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        if (!snap.empty) {
          setProducts(snap.docs.map((d) => d.data() as Product));
          setCatalogFromSeedFallback(false);
        } else {
          setProducts(STARTER_PRODUCTS);
          setCatalogFromSeedFallback(true);
        }
      },
      (err) => {
        console.warn('Products listener warning:', err.message);
      }
    );

    const unsubPromos = onSnapshot(
      collection(db, 'promotions'),
      (snap) => {
        if (!snap.empty) {
          setPromotions(snap.docs.map((d) => d.data() as Promotion));
        }
      },
      (err) => {
        console.warn('Promotions listener warning:', err.message);
      }
    );

    return () => {
      unsubSettings();
      unsubCats();
      unsubProducts();
      unsubPromos();
    };
  }, []);

  // Auth state listener + profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setClaimAdmin(false);
        setUserProfile(null);
        setMyOrders([]);
        setMyNotifications([]);
        setMyConversations([]);
        setAuthLoading(false);
        return;
      }

      try {
        const tokenRes = await user.getIdTokenResult();
        setClaimAdmin(Boolean(tokenRes.claims.admin));

        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const newProfile: UserProfile = {
            uid: user.uid,
            fullName: user.displayName || (user.email ? user.email.split('@')[0] : 'Customer'),
            email: (user.email || '').toLowerCase(),
            phone: '',
            role: 'customer',
            status: 'active',
            marketingOptIn: false,
            wishlist: [],
            recentlyViewed: [],
            orderCount: 0,
            lifetimeSpendPkr: 0,
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newProfile);
        } else {
          setUserProfile(snap.data() as UserProfile);
        }
      } catch (err) {
        console.error('Auth profile bootstrap error:', err);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Seed starter catalog automatically if an admin is logged in and Firestore products are empty
  useEffect(() => {
    if (isAdmin && catalogFromSeedFallback && !seededAttemptedRef.current) {
      seededAttemptedRef.current = true;
      seedInitialCatalogToFirestore(authUser?.email || '')
        .then((seeded) => {
          if (seeded) {
            showToast('Starter catalog and business settings initialized in Firestore.', 'success');
          }
        })
        .catch((err) => {
          console.error('Initial catalog seed error:', err);
        });
    }
  }, [isAdmin, catalogFromSeedFallback, authUser?.email, showToast]);

  // Authenticated user Firestore listeners
  useEffect(() => {
    if (authLoading || !authUser) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', authUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${authUser.uid}`)
    );

    const unsubCart = onSnapshot(
      doc(db, 'carts', authUser.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { items?: CartItem[]; couponCode?: string };
          if (Array.isArray(data.items) && data.items.length > 0) {
            setCartItems(data.items);
            if (data.couponCode) setAppliedCouponCode(data.couponCode);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `carts/${authUser.uid}`)
    );

    const unsubOrders = onSnapshot(
      query(
        collection(db, 'orders'),
        where('userId', '==', authUser.uid),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setMyOrders(snap.docs.map((d) => d.data() as Order));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubNotifications = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientType', '==', 'customer'),
        where('recipientId', '==', authUser.uid),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setMyNotifications(snap.docs.map((d) => d.data() as AppNotification));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    const unsubConversations = onSnapshot(
      query(
        collection(db, 'conversations'),
        where('userId', '==', authUser.uid),
        orderBy('updatedAt', 'desc')
      ),
      (snap) => {
        setMyConversations(snap.docs.map((d) => d.data() as Conversation));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    const unsubCoupons = onSnapshot(
      query(collection(db, 'coupons'), where('active', '==', true)),
      (snap) => {
        if (!snap.empty) {
          setActiveCoupons(snap.docs.map((d) => d.data() as Coupon));
        }
      },
      (err) => console.warn('Coupons listener warning:', err.message)
    );

    return () => {
      unsubProfile();
      unsubCart();
      unsubOrders();
      unsubNotifications();
      unsubConversations();
      unsubCoupons();
    };
  }, [authLoading, authUser]);

  // Persist cart to localStorage and Firestore carts/{uid}
  const persistCart = useCallback(
    async (nextItems: CartItem[], couponCode = appliedCouponCode) => {
      try {
        localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(nextItems));
      } catch {
        // Ignore storage quota errors
      }
      if (!authUser) return;
      const subtotal = nextItems.reduce((s, item) => s + item.unitPricePkr * item.quantity, 0);
      try {
        await setDoc(
          doc(db, 'carts', authUser.uid),
          {
            userId: authUser.uid,
            customerEmail: authUser.email || '',
            customerName: userProfile?.fullName || authUser.displayName || '',
            marketingOptIn: Boolean(userProfile?.marketingOptIn),
            items: nextItems,
            subtotalPkr: subtotal,
            couponCode: couponCode || '',
            status: nextItems.length > 0 ? 'active' : 'converted',
            lastActivityAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Cart sync warning:', err);
      }
    },
    [authUser, appliedCouponCode, userProfile]
  );

  // Sync guest cart items to Firestore when user logs in
  useEffect(() => {
    if (authUser && cartItems.length > 0) {
      void persistCart(cartItems, appliedCouponCode);
    }
  }, [authUser?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const addToCart = useCallback(
    (product: Product, size: string, color: string, quantity = 1) => {
      const variation = product.variations.find((v) => v.size === size && v.color === color);
      if (!variation || variation.stock <= 0) {
        showToast('Selected variation is currently out of stock.', 'error');
        return;
      }

      const pricing = computeEffectivePrice(product, promotions, variation.priceOverridePkr);
      setCartItems((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === product.id && i.size === size && i.color === color
        );
        let next: CartItem[];
        if (idx > -1) {
          const currentQty = prev[idx].quantity;
          const targetQty = Math.min(variation.stock, currentQty + quantity);
          if (targetQty === currentQty) {
            showToast(`Maximum available stock (${variation.stock}) already in bag.`, 'info');
            return prev;
          }
          next = prev.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  quantity: targetQty,
                  unitPricePkr: pricing.finalPricePkr,
                  originalPricePkr: pricing.originalPricePkr,
                  maxStock: variation.stock,
                }
              : item
          );
        } else {
          const qty = Math.min(variation.stock, Math.max(1, quantity));
          next = [
            ...prev,
            {
              productId: product.id,
              productName: product.name,
              slug: product.slug,
              sku: product.sku,
              image: product.images[0] || '',
              size,
              color,
              quantity: qty,
              unitPricePkr: pricing.finalPricePkr,
              originalPricePkr: pricing.originalPricePkr,
              maxStock: variation.stock,
            },
          ];
        }
        void persistCart(next);
        return next;
      });
      setCartDrawerOpen(true);
      showToast(`Added ${product.name} (${size}) to your bag.`, 'success');
    },
    [promotions, persistCart, showToast]
  );

  const updateCartQty = useCallback(
    (productId: string, size: string, color: string, quantity: number) => {
      setCartItems((prev) => {
        const next =
          quantity <= 0
            ? prev.filter(
                (i) => !(i.productId === productId && i.size === size && i.color === color)
              )
            : prev.map((i) =>
                i.productId === productId && i.size === size && i.color === color
                  ? { ...i, quantity: Math.min(i.maxStock, quantity) }
                  : i
              );
        void persistCart(next);
        return next;
      });
    },
    [persistCart]
  );

  const removeFromCart = useCallback(
    (productId: string, size: string, color: string) => {
      setCartItems((prev) => {
        const next = prev.filter(
          (i) => !(i.productId === productId && i.size === size && i.color === color)
        );
        void persistCart(next);
        return next;
      });
    },
    [persistCart]
  );

  const clearLocalCart = useCallback(() => {
    setCartItems([]);
    setAppliedCouponCode('');
    try {
      localStorage.removeItem(LOCAL_CART_KEY);
    } catch {
      // Ignore
    }
  }, []);

  const cartSubtotalPkr = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPricePkr * item.quantity, 0),
    [cartItems]
  );

  const appliedCoupon = useMemo(() => {
    if (!appliedCouponCode) return null;
    return (
      activeCoupons.find(
        (c) => c.code.toUpperCase() === appliedCouponCode.toUpperCase() && c.active
      ) || null
    );
  }, [activeCoupons, appliedCouponCode]);

  const cartDiscountPkr = useMemo(() => {
    if (!appliedCoupon || cartSubtotalPkr < appliedCoupon.minOrderPkr) return 0;
    if (appliedCoupon.discountType === 'percent') {
      const raw = Math.round((cartSubtotalPkr * appliedCoupon.discountValue) / 100);
      return appliedCoupon.maxDiscountPkr ? Math.min(raw, appliedCoupon.maxDiscountPkr) : raw;
    }
    return Math.min(cartSubtotalPkr, appliedCoupon.discountValue);
  }, [appliedCoupon, cartSubtotalPkr]);

  const cartShippingPkr = useMemo(() => {
    if (cartItems.length === 0) return 0;
    const afterDiscount = Math.max(0, cartSubtotalPkr - cartDiscountPkr);
    return afterDiscount >= settings.freeShippingThresholdPkr
      ? 0
      : settings.defaultShippingFeePkr;
  }, [cartItems.length, cartSubtotalPkr, cartDiscountPkr, settings]);

  const cartTotalPkr = Math.max(0, cartSubtotalPkr - cartDiscountPkr) + cartShippingPkr;
  const cartCount = useMemo(
    () => cartItems.reduce((sum, i) => sum + i.quantity, 0),
    [cartItems]
  );

  const applyCouponCode = useCallback(
    (code: string) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return { ok: false, message: 'Enter a coupon code.' };
      const match = activeCoupons.find((c) => c.code.toUpperCase() === normalized && c.active);
      if (!match) {
        return { ok: false, message: `Coupon "${normalized}" was not found or is inactive.` };
      }
      if (match.usedCount >= match.usageLimit) {
        return { ok: false, message: `Coupon "${normalized}" has reached its redemption limit.` };
      }
      if (cartSubtotalPkr < match.minOrderPkr) {
        return {
          ok: false,
          message: `Minimum order of PKR ${match.minOrderPkr.toLocaleString()} required for ${normalized}.`,
        };
      }
      setAppliedCouponCode(match.code);
      void persistCart(cartItems, match.code);
      return { ok: true, message: `Coupon ${match.code} applied.` };
    },
    [activeCoupons, cartSubtotalPkr, cartItems, persistCart]
  );

  const clearCouponCode = useCallback(() => {
    setAppliedCouponCode('');
    void persistCart(cartItems, '');
  }, [cartItems, persistCart]);

  const wishlistIds = userProfile?.wishlist || [];

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!authUser) {
        showToast('Please sign in to save items to your wishlist.', 'info');
        navigate('/login');
        return;
      }
      const exists = wishlistIds.includes(productId);
      const next = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      try {
        await updateDoc(doc(db, 'users', authUser.uid), {
          wishlist: next,
          updatedAt: serverTimestamp(),
        });
        showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.', 'success');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
      }
    },
    [authUser, wishlistIds, navigate, showToast]
  );

  const trackRecentlyViewed = useCallback(
    (productId: string) => {
      setRecentlyViewedIds((prev) => {
        const next = [productId, ...prev.filter((id) => id !== productId)].slice(0, 10);
        try {
          localStorage.setItem(LOCAL_RECENT_KEY, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    []
  );

  const unreadCustomerMessages = useMemo(
    () => myConversations.reduce((sum, c) => sum + Number(c.unreadByCustomer || 0), 0),
    [myConversations]
  );

  const openSupportChat = useCallback((ctx?: ChatLaunchContext) => {
    setChatContext(ctx || null);
    setChatOpen(true);
  }, []);

  const closeSupportChat = useCallback(() => {
    setChatOpen(false);
  }, []);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setAuthUser({ ...auth.currentUser } as User);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast(`Verification email sent to ${auth.currentUser.email}.`, 'success');
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out successfully.', 'info');
    navigate('/');
  }, [navigate, showToast]);

  const value: StoreContextValue = {
    currentPath,
    navigate,
    authUser,
    userProfile,
    authLoading,
    isAdmin,
    needsEmailVerification,
    refreshAuthUser,
    resendVerificationEmail,
    logout,
    settings,
    categories,
    products,
    promotions,
    activeCoupons,
    catalogFromSeedFallback,
    cartItems,
    appliedCoupon,
    cartSubtotalPkr,
    cartDiscountPkr,
    cartShippingPkr,
    cartTotalPkr,
    cartCount,
    cartDrawerOpen,
    openCartDrawer: () => setCartDrawerOpen(true),
    closeCartDrawer: () => setCartDrawerOpen(false),
    addToCart,
    updateCartQty,
    removeFromCart,
    applyCouponCode,
    clearCouponCode,
    clearLocalCart,
    wishlistIds,
    toggleWishlist,
    recentlyViewedIds,
    trackRecentlyViewed,
    myOrders,
    myNotifications,
    myConversations,
    unreadCustomerMessages,
    chatOpen,
    chatContext,
    openSupportChat,
    closeSupportChat,
    toast,
    showToast,
    dismissToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
