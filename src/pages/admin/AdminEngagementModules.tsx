import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Send, Search } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { useAdminData } from './AdminDataContext';
import { dispatchTransactionalEmail } from '../../services/emailService';
import {
  formatDateTime,
  formatPkr,
  type ChatMessage,
  type Conversation,
  type ConversationStatus,
  type Inquiry,
  type InternalNote,
} from '../../types/ecommerce';
import { ResilientImage } from '../../components/ui/ResilientImage';

export const ConversationsModule: React.FC = () => {
  const { authUser, settings, showToast } = useStore();
  const { allConversations, allOrders, allCustomers } = useAdminData();

  const [filter, setFilter] = useState<'all' | 'unread' | 'open' | 'resolved' | 'archived'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [internalNotes, setInternalNotes] = useState<InternalNote[]>([]);
  const [replyText, setReplyText] = useState('');
  const [noteText, setNoteText] = useState('');

  const filtered = useMemo(() => {
    return allConversations.filter((c) => {
      if (filter === 'unread' && (c.unreadByAdmin || 0) <= 0) return false;
      if ((filter === 'open' || filter === 'resolved' || filter === 'archived') && c.status !== filter) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          c.customerName.toLowerCase().includes(q) ||
          c.customerEmail.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allConversations, filter, search]);

  const activeConv: Conversation | null =
    allConversations.find((c) => c.id === selectedId) || null;

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      setInternalNotes([]);
      return;
    }

    const unsubMsg = onSnapshot(
      query(collection(db, 'conversations', selectedId, 'messages'), orderBy('createdAt', 'asc')),
      (s) => setMessages(s.docs.map((d) => d.data() as ChatMessage)),
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedId}/messages`)
    );

    const unsubNotes = onSnapshot(
      query(collection(db, 'conversations', selectedId, 'internal'), orderBy('createdAt', 'asc')),
      (s) => setInternalNotes(s.docs.map((d) => d.data() as InternalNote)),
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedId}/internal`)
    );

    if (activeConv && activeConv.unreadByAdmin > 0) {
      void updateDoc(doc(db, 'conversations', selectedId), {
        unreadByAdmin: 0,
        updatedAt: serverTimestamp(),
      });
    }

    return () => {
      unsubMsg();
      unsubNotes();
    };
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const customerProfile = activeConv
    ? allCustomers.find((u) => u.uid === activeConv.userId)
    : undefined;
  const customerOrders = activeConv
    ? allOrders.filter((o) => o.userId === activeConv.userId)
    : [];

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !authUser || !replyText.trim()) return;
    try {
      const msgId = `msg_${Date.now()}`;
      const batch = writeBatch(db);
      batch.set(doc(db, 'conversations', activeConv.id, 'messages', msgId), {
        id: msgId,
        conversationId: activeConv.id,
        senderId: authUser.uid,
        senderName: `${settings.brandName} Support`,
        senderRole: 'admin',
        text: replyText.trim(),
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'conversations', activeConv.id), {
        lastMessageText: replyText.trim(),
        lastMessageAt: serverTimestamp(),
        lastSenderRole: 'admin',
        unreadByCustomer: (activeConv.unreadByCustomer || 0) + 1,
        unreadByAdmin: 0,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      if (activeConv.customerEmail) {
        await dispatchTransactionalEmail({
          to: activeConv.customerEmail,
          subject: `New reply: ${activeConv.subject} | ${settings.brandName}`,
          eventType: 'support_reply',
          headline: `Reply from ${settings.brandName} Support`,
          brandName: settings.brandName,
          bodyLines: [
            `Hi ${activeConv.customerName},`,
            replyText.trim(),
          ],
        });
      }

      setReplyText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `conversations/${activeConv.id}/messages`);
    }
  };

  const handleAddInternalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !authUser || !noteText.trim()) return;
    const noteId = `note_${Date.now()}`;
    await setDoc(doc(db, 'conversations', activeConv.id, 'internal', noteId), {
      id: noteId,
      authorId: authUser.uid,
      authorName: authUser.email || 'Admin',
      note: noteText.trim(),
      createdAt: serverTimestamp(),
    });
    setNoteText('');
    showToast('Internal note saved.', 'success');
  };

  const updateConvStatus = async (status: ConversationStatus) => {
    if (!activeConv) return;
    await updateDoc(doc(db, 'conversations', activeConv.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    showToast(`Thread marked ${status}.`, 'info');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">Customer Conversations</h2>
          <p className="text-xs text-zinc-500">Real-time support inbox with order context and private admin notes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer/subject..."
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg"
            />
          </div>
          {(['all', 'unread', 'open', 'resolved', 'archived'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize ${
                filter === f ? 'bg-[#111111] text-white' : 'bg-white border border-zinc-200 text-zinc-700'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Left Thread List */}
        <div className="lg:col-span-4 bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100 overflow-y-auto max-h-[600px]">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">No conversations match this filter.</p>
          ) : (
            filtered.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => setSelectedId(conv.id)}
                className={`w-full text-left p-4 hover:bg-zinc-50 transition-colors ${
                  selectedId === conv.id ? 'bg-zinc-100' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111111] truncate">{conv.customerName}</span>
                  {conv.unreadByAdmin > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#065F46] text-white rounded tabular-nums">
                      {conv.unreadByAdmin}
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-zinc-800 truncate mt-0.5">{conv.subject}</p>
                <p className="text-[11px] text-zinc-500 truncate mt-0.5">{conv.lastMessageText}</p>
              </button>
            ))
          )}
        </div>

        {/* Center Message Thread */}
        <div className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl flex flex-col max-h-[600px]">
          {!activeConv ? (
            <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 p-8">
              Select a conversation to inspect messages and reply.
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-zinc-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold truncate">{activeConv.subject}</h3>
                  <p className="text-[11px] text-zinc-500 capitalize">
                    {activeConv.category} · {activeConv.status}
                  </p>
                </div>
                <div className="flex gap-1.5 shrink-0 text-[11px]">
                  {activeConv.status !== 'resolved' ? (
                    <button type="button" onClick={() => void updateConvStatus('resolved')} className="px-2.5 py-1 bg-[#065F46] text-white rounded">
                      Resolve
                    </button>
                  ) : (
                    <button type="button" onClick={() => void updateConvStatus('open')} className="px-2.5 py-1 border border-zinc-300 rounded">
                      Reopen
                    </button>
                  )}
                  <button type="button" onClick={() => void updateConvStatus('archived')} className="px-2.5 py-1 border border-zinc-300 rounded">
                    Archive
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF9F7]">
                {messages.map((m) => {
                  const isAdm = m.senderRole === 'admin';
                  return (
                    <div key={m.id} className={`flex flex-col ${isAdm ? 'items-end' : 'items-start'}`}>
                      <div className={`max-w-[85%] rounded-lg px-3 py-2 text-xs ${isAdm ? 'bg-[#111111] text-white' : 'bg-white border border-zinc-200 text-[#111111]'}`}>
                        {m.attachmentUrl && <ResilientImage src={m.attachmentUrl} alt="Attachment" className="w-40 h-32 object-cover rounded mb-1" />}
                        <p className="whitespace-pre-wrap">{m.text}</p>
                      </div>
                      <span className="text-[10px] text-zinc-400 mt-1">{m.senderName} · {formatDateTime(m.createdAt)}</span>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={(e) => void handleSendAdminReply(e)} className="p-3 border-t border-zinc-200 flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write live reply..."
                  className="flex-1 px-3 py-2 text-xs border border-zinc-300 rounded-lg"
                />
                <button type="submit" className="px-3.5 py-2 bg-[#111111] text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1">
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </>
          )}
        </div>

        {/* Right Context Panel: Customer Profile, Orders, Linked Product & Private Notes */}
        <div className="lg:col-span-3 bg-white border border-zinc-200 rounded-xl p-4 space-y-5 overflow-y-auto max-h-[600px] text-xs">
          {!activeConv ? (
            <p className="text-zinc-400 text-center py-8">Customer context appears here.</p>
          ) : (
            <>
              <div className="space-y-1">
                <p className="font-semibold uppercase tracking-wider text-zinc-500">Customer</p>
                <p className="font-semibold text-[#111111]">{customerProfile?.fullName || activeConv.customerName}</p>
                <p className="text-zinc-600">{activeConv.customerEmail}</p>
                {customerProfile?.phone && <p className="text-zinc-600">{customerProfile.phone}</p>}
              </div>

              {activeConv.productTitle && (
                <div className="p-2.5 bg-[#FAF9F7] border border-zinc-200 rounded-lg space-y-1">
                  <p className="font-semibold uppercase tracking-wider text-zinc-500 text-[10px]">Linked Product</p>
                  <div className="flex items-center gap-2">
                    <ResilientImage src={activeConv.productImage} alt={activeConv.productTitle} className="w-9 h-9 rounded object-cover" />
                    <span className="font-medium text-[#111111] line-clamp-2">{activeConv.productTitle}</span>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="font-semibold uppercase tracking-wider text-zinc-500">Recent Orders ({customerOrders.length})</p>
                {customerOrders.slice(0, 4).map((o) => (
                  <div key={o.id} className="p-2 bg-zinc-50 border border-zinc-200 rounded flex justify-between">
                    <span className="font-mono font-semibold">{o.orderNumber}</span>
                    <span>{o.status} · {formatPkr(o.totalPkr, settings.currency)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-3 border-t border-zinc-200">
                <p className="font-semibold text-[#111111]">Private Admin Internal Notes</p>
                <div className="space-y-1.5">
                  {internalNotes.map((n) => (
                    <div key={n.id} className="p-2 bg-amber-50 border border-amber-200 rounded">
                      <p className="text-zinc-800">{n.note}</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5">{n.authorName}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={(e) => void handleAddInternalNote(e)} className="flex gap-1.5">
                  <input
                    type="text"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Private note..."
                    className="flex-1 px-2.5 py-1.5 border border-zinc-300 rounded text-xs"
                  />
                  <button type="submit" className="px-2.5 py-1.5 bg-zinc-800 text-white rounded font-semibold">
                    Save
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const InquiriesModule: React.FC = () => {
  const { settings, showToast } = useStore();
  const { allInquiries } = useAdminData();
  const [search, setSearch] = useState('');
  const [replyingTo, setReplyingTo] = useState<Inquiry | null>(null);
  const [replyText, setReplyText] = useState('');

  const filtered = allInquiries.filter((inq) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      inq.name.toLowerCase().includes(q) ||
      inq.email.toLowerCase().includes(q) ||
      inq.subject.toLowerCase().includes(q)
    );
  });

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyingTo || !replyText.trim()) return;
    await updateDoc(doc(db, 'inquiries', replyingTo.id), {
      status: 'replied',
      adminReply: replyText.trim(),
      repliedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const emailRes = await dispatchTransactionalEmail({
      to: replyingTo.email,
      subject: `Re: ${replyingTo.subject} | ${settings.brandName}`,
      eventType: 'inquiry_reply',
      headline: `Response to your inquiry`,
      brandName: settings.brandName,
      bodyLines: [`Hi ${replyingTo.name},`, replyText.trim()],
    });
    showToast(
      emailRes.sent ? 'Reply saved and emailed.' : 'Reply saved (email hook logged).',
      'success'
    );
    setReplyingTo(null);
    setReplyText('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">General Inquiries</h2>
          <p className="text-xs text-zinc-500">Contact form submissions from storefront visitors.</p>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search inquiries..."
          className="px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
        />
      </div>

      {replyingTo && (
        <form onSubmit={(e) => void handleReply(e)} className="bg-white border border-zinc-300 rounded-xl p-5 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="font-semibold">Reply to {replyingTo.name} ({replyingTo.email})</span>
            <button type="button" onClick={() => setReplyingTo(null)} className="text-zinc-500">Cancel</button>
          </div>
          <textarea rows={3} required value={replyText} onChange={(e) => setReplyText(e.target.value)} className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg" />
          <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg">
            Send Email Reply
          </button>
        </form>
      )}

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <p className="p-8 bg-white border border-zinc-200 rounded-xl text-center text-sm text-zinc-500">
            No general inquiries yet.
          </p>
        ) : (
          filtered.map((inq) => (
            <div key={inq.id} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-[#111111]">{inq.subject}</span>
                <span className="px-2 py-0.5 bg-zinc-100 rounded capitalize">{inq.status}</span>
              </div>
              <p className="text-zinc-700">{inq.message}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-zinc-500">
                <span>{inq.name} · {inq.email} {inq.phone ? `· ${inq.phone}` : ''}</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setReplyingTo(inq)} className="font-semibold text-[#111111] underline">
                    Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDoc(doc(db, 'inquiries', inq.id), { status: 'resolved', updatedAt: serverTimestamp() })}
                    className="font-semibold text-[#065F46] underline"
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDoc(doc(db, 'inquiries', inq.id), { status: 'archived', updatedAt: serverTimestamp() })}
                    className="text-zinc-500 underline"
                  >
                    Archive
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const PromotionsCouponsModule: React.FC = () => {
  const { promotions, categories, settings, showToast } = useStore();
  const { allCoupons } = useAdminData();

  const [promoTitle, setPromoTitle] = useState('');
  const [promoTarget, setPromoTarget] = useState<'all' | 'category'>('all');
  const [promoCatId, setPromoCatId] = useState(categories[0]?.id || '');
  const [promoValue, setPromoValue] = useState(10);
  const [promoDays, setPromoDays] = useState(5);
  const [isFlashSale, setIsFlashSale] = useState(true);

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState(15);
  const [minOrderPkr, setMinOrderPkr] = useState(3000);
  const [usageLimit, setUsageLimit] = useState(200);

  const createPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoTitle.trim()) return;
    const id = `promo_${Date.now()}`;
    const start = new Date();
    const end = new Date(Date.now() + promoDays * 86400000);
    await setDoc(doc(db, 'promotions', id), {
      id,
      title: promoTitle.trim(),
      targetType: promoTarget,
      targetIds: promoTarget === 'category' ? [promoCatId] : [],
      discountType: 'percent',
      discountValue: Number(promoValue),
      startsAt: Timestamp.fromDate(start),
      endsAt: Timestamp.fromDate(end),
      isFlashSale,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setPromoTitle('');
    showToast('Promotional campaign created.', 'success');
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean.length < 3) return;
    const id = `coupon_${Date.now()}`;
    await setDoc(doc(db, 'coupons', id), {
      id,
      code: clean,
      description: `${discountValue}${discountType === 'percent' ? '%' : ` ${settings.currency}`} off orders above ${formatPkr(minOrderPkr, settings.currency)}`,
      discountType,
      discountValue: Number(discountValue),
      minOrderPkr: Number(minOrderPkr),
      usageLimit: Number(usageLimit),
      usedCount: 0,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setCode('');
    showToast(`Coupon ${clean} created.`, 'success');
  };

  return (
    <div className="space-y-8">
      <h2 className="font-display text-2xl font-bold">Promotions & Coupons</h2>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={(e) => void createPromotion(e)} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4 text-xs">
          <h3 className="text-sm font-semibold">Launch Scheduled / Flash Sale</h3>
          <input type="text" required value={promoTitle} onChange={(e) => setPromoTitle(e.target.value)} placeholder="Campaign title (e.g. Eid Preview Drop)" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
          <div className="grid grid-cols-2 gap-3">
            <select value={promoTarget} onChange={(e) => setPromoTarget(e.target.value as 'all' | 'category')} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white">
              <option value="all">All Products</option>
              <option value="category">Specific Category</option>
            </select>
            {promoTarget === 'category' && (
              <select value={promoCatId} onChange={(e) => setPromoCatId(e.target.value)} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block mb-1 font-medium">Discount %</label>
              <input type="number" min={1} max={80} value={promoValue} onChange={(e) => setPromoValue(Number(e.target.value))} className="w-full px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block mb-1 font-medium">Duration (Days)</label>
              <input type="number" min={1} max={90} value={promoDays} onChange={(e) => setPromoDays(Number(e.target.value))} className="w-full px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
            </div>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={isFlashSale} onChange={(e) => setIsFlashSale(e.target.checked)} /> Enable live countdown banner</label>
          <button type="submit" className="w-full py-2.5 bg-[#111111] text-white font-semibold rounded-lg">Create Promotion</button>
        </form>

        <form onSubmit={(e) => void createCoupon(e)} className="bg-white border border-zinc-200 rounded-xl p-5 space-y-4 text-xs">
          <h3 className="text-sm font-semibold">Create Coupon Code</h3>
          <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (e.g. LAHORE15)" className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-mono uppercase" />
          <div className="grid grid-cols-2 gap-3">
            <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white">
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed ({settings.currency})</option>
            </select>
            <input type="number" min={1} value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} placeholder="Value" className="px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block mb-1 font-medium">Min Order ({settings.currency})</label>
              <input type="number" min={0} value={minOrderPkr} onChange={(e) => setMinOrderPkr(Number(e.target.value))} className="w-full px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block mb-1 font-medium">Usage Limit</label>
              <input type="number" min={1} value={usageLimit} onChange={(e) => setUsageLimit(Number(e.target.value))} className="w-full px-3 py-2 border border-zinc-300 rounded-lg tabular-nums" />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 bg-[#111111] text-white font-semibold rounded-lg">Create Coupon</button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Active Promotions ({promotions.length})</h3>
          {promotions.map((p) => (
            <div key={p.id} className="p-3 border border-zinc-100 rounded-lg flex items-center justify-between">
              <div>
                <p className="font-semibold">{p.title}</p>
                <p className="text-zinc-500">{p.discountValue}% off · {p.targetType}</p>
              </div>
              <button
                type="button"
                onClick={() => updateDoc(doc(db, 'promotions', p.id), { active: !p.active, updatedAt: serverTimestamp() })}
                className={`px-2.5 py-1 rounded font-medium ${p.active ? 'bg-emerald-50 text-[#065F46]' : 'bg-zinc-100 text-zinc-500'}`}
              >
                {p.active ? 'Active' : 'Paused'}
              </button>
            </div>
          ))}
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Coupons ({allCoupons.length})</h3>
          {allCoupons.map((c) => (
            <div key={c.id} className="p-3 border border-zinc-100 rounded-lg flex items-center justify-between">
              <div>
                <p className="font-mono font-bold text-[#111111]">{c.code}</p>
                <p className="text-zinc-500">Used {c.usedCount}/{c.usageLimit} · Min {formatPkr(c.minOrderPkr, settings.currency)}</p>
              </div>
              <button
                type="button"
                onClick={() => updateDoc(doc(db, 'coupons', c.id), { active: !c.active, updatedAt: serverTimestamp() })}
                className={`px-2.5 py-1 rounded font-medium ${c.active ? 'bg-emerald-50 text-[#065F46]' : 'bg-zinc-100 text-zinc-500'}`}
              >
                {c.active ? 'Active' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const AbandonedCartsModule: React.FC = () => {
  const { settings, showToast } = useStore();
  const { allCarts } = useAdminData();

  const cartsWithItems = allCarts.filter((c) => Array.isArray(c.items) && c.items.length > 0);

  const sendReminder = async (cart: (typeof cartsWithItems)[number]) => {
    if (!cart.marketingOptIn || !cart.customerEmail) return;
    const res = await dispatchTransactionalEmail({
      to: cart.customerEmail,
      subject: `You left items in your ${settings.brandName} bag`,
      eventType: 'abandoned_cart_reminder',
      headline: `Your ${settings.brandName} bag is waiting`,
      brandName: settings.brandName,
      bodyLines: [
        `Hi ${cart.customerName || 'there'},`,
        `You have ${cart.items.length} wearable item(s) saved in your bag worth ${formatPkr(cart.subtotalPkr, settings.currency)}.`,
        `Complete your Cash on Delivery order before stock runs low.`,
      ],
    });
    showToast(
      res.sent
        ? `Recovery reminder emailed to ${cart.customerEmail}.`
        : `Reminder logged (${res.notice || 'Configure EMAIL_API_KEY'}).`,
      'info'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold">Abandoned & Active Carts</h2>
        <p className="text-xs text-zinc-500">
          Automated or manual recovery reminders are strictly restricted to customers who opted into marketing communication.
        </p>
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl divide-y divide-zinc-100">
        {cartsWithItems.length === 0 ? (
          <p className="p-8 text-center text-sm text-zinc-500">No active or abandoned carts with items right now.</p>
        ) : (
          cartsWithItems.map((cart) => (
            <div key={cart.userId} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-[#111111]">
                  {cart.customerName || cart.customerEmail || cart.userId}
                </p>
                <p className="text-zinc-600">
                  {cart.items.length} item(s) · Value: <strong className="tabular-nums">{formatPkr(cart.subtotalPkr, settings.currency)}</strong> · Status: <span className="capitalize">{cart.status}</span>
                </p>
                <p className="text-zinc-400">
                  Last activity: {formatDateTime(cart.lastActivityAt)} · Marketing consent:{' '}
                  {cart.marketingOptIn ? 'Opted In' : 'Not Opted In'}
                </p>
              </div>

              <button
                type="button"
                disabled={!cart.marketingOptIn || !cart.customerEmail}
                onClick={() => void sendReminder(cart)}
                className="px-4 py-2 font-semibold bg-[#111111] text-white rounded-lg disabled:bg-zinc-200 disabled:text-zinc-500"
              >
                {cart.marketingOptIn ? 'Send Recovery Reminder' : 'Consent Required'}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
