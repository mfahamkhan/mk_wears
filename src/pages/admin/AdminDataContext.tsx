import React, { createContext, useContext, useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { getEmailServiceStatus } from '../../services/emailService';
import type {
  AppNotification,
  CartRecord,
  Conversation,
  Coupon,
  Inquiry,
  Order,
  RefundRequest,
  Review,
  UserProfile,
} from '../../types/ecommerce';

interface AdminDataContextValue {
  allOrders: Order[];
  allCustomers: UserProfile[];
  allReviews: Review[];
  allRefunds: RefundRequest[];
  allConversations: Conversation[];
  allInquiries: Inquiry[];
  allCoupons: Coupon[];
  allCarts: CartRecord[];
  adminNotifications: AppNotification[];
  emailConfigured: boolean;
}

const AdminDataContext = createContext<AdminDataContextValue | undefined>(undefined);

export const AdminDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAdmin, authUser } = useStore();
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [allCustomers, setAllCustomers] = useState<UserProfile[]>([]);
  const [allReviews, setAllReviews] = useState<Review[]>([]);
  const [allRefunds, setAllRefunds] = useState<RefundRequest[]>([]);
  const [allConversations, setAllConversations] = useState<Conversation[]>([]);
  const [allInquiries, setAllInquiries] = useState<Inquiry[]>([]);
  const [allCoupons, setAllCoupons] = useState<Coupon[]>([]);
  const [allCarts, setAllCarts] = useState<CartRecord[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AppNotification[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(false);

  useEffect(() => {
    if (!isAdmin || !authUser) return;

    void getEmailServiceStatus().then((res) => setEmailConfigured(res.configured));

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
      (s) => setAllOrders(s.docs.map((d) => d.data() as Order)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (s) => setAllCustomers(s.docs.map((d) => d.data() as UserProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), orderBy('createdAt', 'desc')),
      (s) => setAllReviews(s.docs.map((d) => d.data() as Review)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    const unsubRefunds = onSnapshot(
      query(collection(db, 'refundRequests'), orderBy('createdAt', 'desc')),
      (s) => setAllRefunds(s.docs.map((d) => d.data() as RefundRequest)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'refundRequests')
    );

    const unsubConvs = onSnapshot(
      query(collection(db, 'conversations'), orderBy('updatedAt', 'desc')),
      (s) => setAllConversations(s.docs.map((d) => d.data() as Conversation)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    const unsubInquiries = onSnapshot(
      query(collection(db, 'inquiries'), orderBy('createdAt', 'desc')),
      (s) => setAllInquiries(s.docs.map((d) => d.data() as Inquiry)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'inquiries')
    );

    const unsubCoupons = onSnapshot(
      collection(db, 'coupons'),
      (s) => setAllCoupons(s.docs.map((d) => d.data() as Coupon)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'coupons')
    );

    const unsubCarts = onSnapshot(
      collection(db, 'carts'),
      (s) => setAllCarts(s.docs.map((d) => d.data() as CartRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'carts')
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientType', '==', 'admin'),
        orderBy('createdAt', 'desc')
      ),
      (s) => setAdminNotifications(s.docs.map((d) => d.data() as AppNotification)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubOrders();
      unsubUsers();
      unsubReviews();
      unsubRefunds();
      unsubConvs();
      unsubInquiries();
      unsubCoupons();
      unsubCarts();
      unsubNotifs();
    };
  }, [isAdmin, authUser]);

  return (
    <AdminDataContext.Provider
      value={{
        allOrders,
        allCustomers,
        allReviews,
        allRefunds,
        allConversations,
        allInquiries,
        allCoupons,
        allCarts,
        adminNotifications,
        emailConfigured,
      }}
    >
      {children}
    </AdminDataContext.Provider>
  );
};

export function useAdminData(): AdminDataContextValue {
  const ctx = useContext(AdminDataContext);
  if (!ctx) throw new Error('useAdminData must be used inside AdminDataProvider');
  return ctx;
}
