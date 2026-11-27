import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { MessageSquare, Paperclip, Send, X, ArrowLeft, ExternalLink } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';
import { uploadImageFile } from '../../services/storageService';
import { formatDateTime, type ChatMessage } from '../../types/ecommerce';
import { ResilientImage } from '../ui/ResilientImage';

const SUPPORT_CATEGORIES = [
  'Sizing & Fit',
  'Stock Availability',
  'Colors & Variations',
  'Delivery Times',
  'Order Status',
  'General Question',
];

export const FloatingSupportWidget: React.FC = () => {
  const {
    authUser,
    userProfile,
    needsEmailVerification,
    myConversations,
    unreadCustomerMessages,
    chatOpen,
    chatContext,
    openSupportChat,
    closeSupportChat,
    settings,
    navigate,
    showToast,
  } = useStore();

  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [creatingNew, setCreatingNew] = useState(false);

  const [category, setCategory] = useState('Sizing & Fit');
  const [subject, setSubject] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [replyText, setReplyText] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (chatContext?.productTitle) {
      setCreatingNew(true);
      setSelectedConvId(null);
      setCategory(chatContext.initialCategory || 'Sizing & Fit');
      setSubject(`Question about ${chatContext.productTitle}`);
    } else if (chatContext?.orderNumber) {
      setCreatingNew(true);
      setSelectedConvId(null);
      setCategory('Order Status');
      setSubject(`Inquiry for Order ${chatContext.orderNumber}`);
    }
  }, [chatContext]);

  const activeConv = myConversations.find((c) => c.id === selectedConvId) || null;

  useEffect(() => {
    if (!authUser || !selectedConvId) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'conversations', selectedConvId, 'messages'),
      orderBy('createdAt', 'asc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as ChatMessage));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${selectedConvId}/messages`)
    );

    if (activeConv && activeConv.unreadByCustomer > 0) {
      void updateDoc(doc(db, 'conversations', selectedConvId), {
        unreadByCustomer: 0,
        updatedAt: serverTimestamp(),
      });
    }

    return () => unsub();
  }, [authUser, selectedConvId, activeConv]);

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authUser) return;
    setUploading(true);
    try {
      const convFolder = selectedConvId || `draft_${authUser.uid}`;
      const url = await uploadImageFile(file, `chat/${convFolder}/${authUser.uid}`);
      setAttachmentUrl(url);
      showToast('Image attached.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || needsEmailVerification) return;
    if (!subject.trim() || (!firstMessage.trim() && !attachmentUrl)) {
      showToast('Please enter a subject and message.', 'error');
      return;
    }
    setSending(true);
    try {
      const convId = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const notifId = `notif_chat_${Date.now()}`;
      const senderName = userProfile?.fullName || authUser.displayName || authUser.email || 'Customer';

      const batch = writeBatch(db);
      batch.set(doc(db, 'conversations', convId), {
        id: convId,
        userId: authUser.uid,
        customerName: senderName,
        customerEmail: (authUser.email || '').toLowerCase(),
        category,
        subject: subject.trim(),
        productId: chatContext?.productId || '',
        productTitle: chatContext?.productTitle || '',
        productImage: chatContext?.productImage || '',
        orderId: chatContext?.orderId || '',
        orderNumber: chatContext?.orderNumber || '',
        status: 'open',
        lastMessageText: firstMessage.trim() || 'Sent an image',
        lastMessageAt: serverTimestamp(),
        lastSenderRole: 'customer',
        unreadByCustomer: 0,
        unreadByAdmin: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'conversations', convId, 'messages', msgId), {
        id: msgId,
        conversationId: convId,
        senderId: authUser.uid,
        senderName,
        senderRole: 'customer',
        text: firstMessage.trim(),
        attachmentUrl: attachmentUrl || '',
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientType: 'admin',
        recipientId: 'admin',
        type: 'new_message',
        title: `New Support Message`,
        message: `${senderName}: ${subject.trim()}`,
        link: '/admin/conversations',
        read: false,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      setFirstMessage('');
      setAttachmentUrl('');
      setCreatingNew(false);
      setSelectedConvId(convId);
      showToast('Conversation started. Our team will reply shortly.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'conversations');
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !activeConv || (!replyText.trim() && !attachmentUrl)) return;
    setSending(true);
    try {
      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const senderName = userProfile?.fullName || authUser.displayName || 'Customer';
      const batch = writeBatch(db);

      batch.set(doc(db, 'conversations', activeConv.id, 'messages', msgId), {
        id: msgId,
        conversationId: activeConv.id,
        senderId: authUser.uid,
        senderName,
        senderRole: 'customer',
        text: replyText.trim(),
        attachmentUrl: attachmentUrl || '',
        createdAt: serverTimestamp(),
      });

      batch.update(doc(db, 'conversations', activeConv.id), {
        status: 'open',
        lastMessageText: replyText.trim() || 'Sent an image',
        lastMessageAt: serverTimestamp(),
        lastSenderRole: 'customer',
        unreadByAdmin: (activeConv.unreadByAdmin || 0) + 1,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setReplyText('');
      setAttachmentUrl('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `conversations/${activeConv.id}/messages`);
    } finally {
      setSending(false);
    }
  };

  const cleanWhatsapp = (settings.whatsappNumber || '').replace(/[^0-9]/g, '');
  const whatsappHref = cleanWhatsapp
    ? `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(
        chatContext?.productTitle
          ? `Assalam-o-Alaikum ${settings.brandName}, I have a question about ${chatContext.productTitle}.`
          : `Assalam-o-Alaikum ${settings.brandName}, I need assistance.`
      )}`
    : '';

  return (
    <>
      {!chatOpen && (
        <button
          type="button"
          onClick={() => openSupportChat()}
          aria-label="Open MK wears live support chat"
          className="fixed bottom-20 md:bottom-6 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 bg-[#111111] text-white text-xs font-semibold rounded-full shadow-lg hover:bg-zinc-800 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#065F46]"
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          <span>Support Chat</span>
          {unreadCustomerMessages > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] bg-emerald-500 text-white rounded-full tabular-nums">
              {unreadCustomerMessages}
            </span>
          )}
        </button>
      )}

      {chatOpen && (
        <section
          role="dialog"
          aria-label="Customer Support Chat"
          className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[390px] h-[540px] max-h-[82vh] bg-white border border-zinc-200 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 bg-[#111111] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {(selectedConvId || creatingNew) && authUser && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedConvId(null);
                    setCreatingNew(false);
                  }}
                  aria-label="Back to conversations"
                  className="p-1 text-zinc-300 hover:text-white"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <div className="min-w-0">
                <h3 className="text-sm font-semibold truncate">{settings.brandName} Support</h3>
                <p className="text-[11px] text-zinc-400 truncate">Direct store messaging</p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeSupportChat}
              aria-label="Close support chat"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-300 hover:text-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 bg-[#FAF9F7]">
            {!authUser ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4 p-4">
                <p className="text-sm font-medium text-[#111111]">
                  Sign in to message {settings.brandName} directly
                </p>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Keep your product sizing, order status, and delivery conversations saved in your account.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    closeSupportChat();
                    navigate('/login');
                  }}
                  className="px-4 py-2.5 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
                >
                  Sign In / Register
                </button>
                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#065F46] font-medium hover:underline"
                  >
                    <span>Or message via WhatsApp</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            ) : needsEmailVerification ? (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-2 text-xs text-amber-900">
                <p className="font-semibold">Email Verification Required</p>
                <p>Please verify your email address in your Account page before starting a live support thread.</p>
                <button
                  type="button"
                  onClick={() => {
                    closeSupportChat();
                    navigate('/account');
                  }}
                  className="underline font-semibold"
                >
                  Go to Account Verification
                </button>
              </div>
            ) : creatingNew ? (
              <form onSubmit={(e) => void handleCreateConversation(e)} className="space-y-3">
                {chatContext?.productTitle && (
                  <div className="flex items-center gap-2.5 p-2.5 bg-white border border-zinc-200 rounded-lg">
                    <ResilientImage
                      src={chatContext.productImage}
                      alt={chatContext.productTitle}
                      className="w-10 h-10 rounded object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] text-zinc-500">Linked Product</p>
                      <p className="text-xs font-semibold truncate">{chatContext.productTitle}</p>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="chat-topic-select" className="block text-xs font-medium text-zinc-700 mb-1">
                    Topic
                  </label>
                  <select
                    id="chat-topic-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="chat-subject-input" className="block text-xs font-medium text-zinc-700 mb-1">
                    Subject
                  </label>
                  <input
                    id="chat-subject-input"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Size M chest measurement"
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="chat-first-message" className="block text-xs font-medium text-zinc-700 mb-1">
                    Message
                  </label>
                  <textarea
                    id="chat-first-message"
                    rows={4}
                    required={!attachmentUrl}
                    value={firstMessage}
                    onChange={(e) => setFirstMessage(e.target.value)}
                    placeholder="Ask about sizing, fabric weight, delivery..."
                    className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 cursor-pointer hover:text-[#111111]">
                    <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{uploading ? 'Uploading...' : attachmentUrl ? 'Image attached' : 'Attach image'}</span>
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleFileAttach(e)} />
                  </label>
                  <button
                    type="submit"
                    disabled={sending || uploading}
                    className="px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
                  >
                    {sending ? 'Sending...' : 'Start Thread'}
                  </button>
                </div>
              </form>
            ) : activeConv ? (
              <div className="space-y-3">
                <div className="p-2.5 bg-white border border-zinc-200 rounded-lg text-xs">
                  <p className="font-semibold text-[#111111]">{activeConv.subject}</p>
                  <p className="text-zinc-500 mt-0.5">
                    {activeConv.category} · Status: <span className="capitalize">{activeConv.status}</span>
                  </p>
                </div>

                <div className="space-y-2.5">
                  {messages.map((m) => {
                    const mine = m.senderRole === 'customer';
                    return (
                      <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                            mine
                              ? 'bg-[#111111] text-white'
                              : 'bg-white border border-zinc-200 text-[#111111]'
                          }`}
                        >
                          {m.attachmentUrl && (
                            <ResilientImage
                              src={m.attachmentUrl}
                              alt="Support attachment"
                              className="w-40 h-32 object-cover rounded mb-1.5"
                            />
                          )}
                          {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                        </div>
                        <span className="mt-1 text-[10px] text-zinc-400">
                          {m.senderName} · {formatDateTime(m.createdAt)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-zinc-700">Your Conversations</h4>
                  <button
                    type="button"
                    onClick={() => {
                      setSubject('');
                      setCreatingNew(true);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#111111] text-white rounded-md hover:bg-zinc-800"
                  >
                    New Message
                  </button>
                </div>

                {myConversations.length === 0 ? (
                  <p className="py-10 text-center text-xs text-zinc-500">
                    No support threads yet. Start a conversation anytime.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myConversations.map((conv) => (
                      <button
                        key={conv.id}
                        type="button"
                        onClick={() => setSelectedConvId(conv.id)}
                        className="w-full text-left p-3 bg-white border border-zinc-200 rounded-lg hover:border-zinc-400 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#111111] truncate">
                            {conv.subject}
                          </span>
                          {conv.unreadByCustomer > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#065F46] text-white rounded tabular-nums">
                              {conv.unreadByCustomer} new
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-zinc-500 truncate">{conv.lastMessageText}</p>
                        <p className="mt-1 text-[10px] text-zinc-400 capitalize">
                          {conv.category} · {conv.status}
                        </p>
                      </button>
                    ))}
                  </div>
                )}

                {whatsappHref && (
                  <div className="pt-3 border-t border-zinc-200 text-center">
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[#065F46] hover:underline"
                    >
                      <span>Prefer WhatsApp? Message {settings.whatsappNumber}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {activeConv && authUser && !creatingNew && (
            <form
              onSubmit={(e) => void handleSendReply(e)}
              className="p-3 border-t border-zinc-200 bg-white flex items-center gap-2"
            >
              <label className="p-2 text-zinc-500 hover:text-[#111111] cursor-pointer" aria-label="Attach image">
                <Paperclip className="w-4 h-4" aria-hidden="true" />
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleFileAttach(e)} />
              </label>
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className="flex-1 px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#111111]"
              />
              <button
                type="submit"
                disabled={sending || uploading || (!replyText.trim() && !attachmentUrl)}
                aria-label="Send message"
                className="w-9 h-9 flex items-center justify-center bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-40"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
};
