import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useStore } from '../../context/StoreContext';

export const StoreFooter: React.FC = () => {
  const { navigate, settings, showToast } = useStore();
  const [email, setEmail] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    if (!marketingOptIn) {
      showToast('Please confirm marketing consent to subscribe.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'newsletterSubscribers', subId), {
        id: subId,
        email: clean,
        marketingOptIn: true,
        source: 'footer',
        createdAt: serverTimestamp(),
      });
      setEmail('');
      showToast('Subscribed to MK wears lookbook updates.', 'success');
    } catch {
      showToast('Unable to save subscription right now. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-[#111111] text-zinc-300 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="space-y-3">
          <h2 className="font-display text-xl font-bold text-white">{settings.brandName}</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            {settings.tagline || 'Contemporary Pakistani Wearables & Everyday Essentials'}
          </p>
          <div className="pt-2 text-xs text-zinc-400 space-y-1">
            <p>{settings.address}</p>
            <p>{settings.phoneNumber}</p>
            <p>{settings.contactEmail}</p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-4">Shop</h3>
          <ul className="space-y-2.5 text-sm">
            {[
              { label: 'Shop All', path: '/shop' },
              { label: 'New Arrivals', path: '/new-arrivals' },
              { label: 'Best Sellers', path: '/best-sellers' },
              { label: 'Special Offers', path: '/offers' },
              { label: 'Categories', path: '/categories' },
            ].map((item) => (
              <li key={item.path}>
                <button
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="text-zinc-400 hover:text-white transition-colors"
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-4">Customer Care</h3>
          <ul className="space-y-2.5 text-sm">
            {[
              { label: 'About Us', path: '/about' },
              { label: 'Contact Us', path: '/contact' },
              { label: 'Customer Reviews', path: '/reviews' },
              { label: 'FAQs', path: '/faq' },
              { label: 'Shipping Policy', path: '/shipping-policy' },
              { label: 'Return & Refund Policy', path: '/return-policy' },
            ].map((item) => (
              <li key={item.path}>
                <button
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="text-zinc-400 hover:text-white transition-colors"
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-white">Join the Dispatch</h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Receive new drop alerts and seasonal offers across Pakistan.
          </p>
          <form onSubmit={(e) => void handleNewsletter(e)} className="space-y-3">
            <div>
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="footer-newsletter-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-zinc-900 border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-white"
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={marketingOptIn}
                onChange={(e) => setMarketingOptIn(e.target.checked)}
                className="mt-0.5 rounded border-zinc-600 bg-zinc-900 text-[#065F46]"
              />
              <span>I agree to receive promotional updates from {settings.brandName}.</span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-xs font-semibold bg-white text-[#111111] rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-50"
            >
              {submitting ? 'Subscribing...' : 'Subscribe'}
            </button>
          </form>

          <div className="pt-2 flex items-center gap-4 text-xs">
            {settings.instagramUrl && (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-400 hover:text-white underline underline-offset-4"
              >
                Instagram
              </a>
            )}
            {settings.facebookUrl && (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-400 hover:text-white underline underline-offset-4"
              >
                Facebook
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <p>
            © {new Date().getFullYear()} {settings.brandName}. All rights reserved. Cash on Delivery nationwide across Pakistan.
          </p>
          <p className="font-mono">Currency: {settings.currency}</p>
        </div>
      </div>
    </footer>
  );
};
