import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useStore } from '../context/StoreContext';
import { STARTER_TESTIMONIALS } from '../data/seedCatalog';
import { formatDateTime, type Review } from '../types/ecommerce';
import { ResilientImage } from '../components/ui/ResilientImage';

export const AboutPage: React.FC = () => {
  const { settings, navigate } = useStore();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Our Story</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#111111]">
          About {settings.brandName}
        </h1>
      </div>
      <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[#F2F0EC] border border-zinc-200">
        <ResilientImage
          src="/src/assets/images/hero_mkwears_lookbook_1795793267493.jpg"
          alt={`${settings.brandName} studio craftsmanship`}
          className="w-full h-full object-cover"
        />
      </div>
      <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-4 text-sm text-zinc-700 leading-relaxed">
        <p>{settings.aboutStoryText}</p>
        <p>
          Visit or reach us at <strong>{settings.address}</strong>, or contact our team directly at{' '}
          <strong>{settings.contactEmail}</strong>.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-5 py-2.5 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800"
          >
            Browse Our Collection
          </button>
        </div>
      </div>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { settings, showToast, openSupportChat } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || message.trim().length < 5) {
      showToast('Please complete all required fields.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const inqId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'inquiries', inqId), {
        id: inqId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        subject: subject.trim(),
        message: message.trim(),
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
      showToast('Inquiry submitted. Our team will respond via email.', 'success');
    } catch {
      showToast('Unable to submit inquiry right now. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <div className="lg:col-span-5 space-y-5">
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Get in Touch</p>
        <h1 className="font-display text-3xl font-bold text-[#111111]">Contact {settings.brandName}</h1>
        <p className="text-sm text-zinc-600 leading-relaxed">
          Have a wholesale question, press inquiry, or sizing request? Send us an inquiry below or open live support chat.
        </p>
        <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2.5 text-sm text-zinc-700">
          <p><strong>Email:</strong> {settings.contactEmail}</p>
          <p><strong>Phone:</strong> {settings.phoneNumber}</p>
          <p><strong>WhatsApp:</strong> {settings.whatsappNumber}</p>
          <p><strong>Address:</strong> {settings.address}</p>
        </div>
        <button
          type="button"
          onClick={() => openSupportChat({ initialCategory: 'General Question' })}
          className="px-4 py-2.5 text-xs font-semibold border border-[#111111] text-[#111111] rounded-lg hover:bg-[#111111] hover:text-white transition-colors"
        >
          Open Live Customer Chat
        </button>
      </div>

      <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
        {submitted ? (
          <div className="py-10 text-center space-y-3">
            <h2 className="font-display text-xl font-semibold text-[#065F46]">Inquiry Received</h2>
            <p className="text-sm text-zinc-600">
              Thank you for contacting {settings.brandName}. We will reply to your email shortly.
            </p>
            <button
              type="button"
              onClick={() => setSubmitted(false)}
              className="px-4 py-2 text-xs font-semibold bg-[#111111] text-white rounded-lg"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-medium text-zinc-700 mb-1">
                  Full Name *
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-medium text-zinc-700 mb-1">
                  Email Address *
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-phone" className="block text-xs font-medium text-zinc-700 mb-1">
                  Phone (Optional)
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-medium text-zinc-700 mb-1">
                  Subject *
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-medium text-zinc-700 mb-1">
                Message *
              </label>
              <textarea
                id="contact-message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Inquiry'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export const CustomerReviewsPage: React.FC = () => {
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'reviews'), where('status', '==', 'approved')),
      (snap) => {
        if (!snap.empty) {
          setReviews(snap.docs.map((d) => d.data() as Review));
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const list = reviews.length > 0 ? reviews : STARTER_TESTIMONIALS;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">Verified Feedback</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#111111]">Customer Reviews</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {list.map((rev) => (
          <article key={rev.id} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-600">{'★'.repeat(rev.rating)}</span>
              <span className="text-[#065F46] font-medium">Verified Buyer</span>
            </div>
            {rev.title && <h2 className="text-sm font-semibold text-[#111111]">{rev.title}</h2>}
            <p className="text-sm text-zinc-600 leading-relaxed">{rev.comment}</p>
            <div className="pt-3 border-t border-zinc-100 text-xs text-zinc-500">
              <p className="font-medium text-zinc-800">{rev.userName}</p>
              <p className="mt-0.5">{rev.productName} · {formatDateTime(rev.createdAt)}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

export const FaqPage: React.FC = () => {
  const { settings } = useStore();
  const faqs = [
    {
      q: 'How does Cash on Delivery (COD) work across Pakistan?',
      a: 'Place your order online and pay the exact PKR total in cash to the courier rider when your parcel arrives at your doorstep.',
    },
    {
      q: 'How long does delivery take?',
      a: `Standard delivery takes 2–4 working days in major cities and 4–6 working days nationwide. Orders above ${settings.currency} ${settings.freeShippingThresholdPkr.toLocaleString()} ship free.`,
    },
    {
      q: 'How can I exchange a size or request a refund?',
      a: 'Sign in to your Customer Dashboard, open Refund & Return Requests, select your delivered order item, upload clear photos, and submit. Our team reviews requests within 24 hours.',
    },
    {
      q: 'Can I confirm garment measurements before ordering?',
      a: 'Yes. Click "Ask About This Product" on any product page to message our Lahore studio directly with the item linked.',
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <h1 className="font-display text-3xl font-bold text-[#111111]">Frequently Asked Questions</h1>
      <div className="space-y-4">
        {faqs.map((item) => (
          <div key={item.q} className="bg-white border border-zinc-200 rounded-xl p-6 space-y-2">
            <h2 className="text-base font-semibold text-[#111111]">{item.q}</h2>
            <p className="text-sm text-zinc-600 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PolicyPage: React.FC<{ type: 'shipping' | 'return' }> = ({ type }) => {
  const { settings } = useStore();
  const isShipping = type === 'shipping';
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <h1 className="font-display text-3xl font-bold text-[#111111]">
        {isShipping ? 'Shipping Policy' : 'Return & Refund Policy'}
      </h1>
      <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
        {isShipping ? settings.shippingPolicyText : settings.returnPolicyText}
      </div>
    </div>
  );
};
