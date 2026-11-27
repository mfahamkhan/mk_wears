/**
 * Secure Firebase Admin Provisioning Script for MK wears
 *
 * Usage:
 *   ADMIN_EMAIL="maazkamilsangal@gmail.com" ADMIN_PASSWORD="YourStrongPassword" npm run provision:admin
 */
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, applicationDefault, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'maazkamilsangal@gmail.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminPassword || adminPassword.length < 8) {
    console.error('Error: ADMIN_PASSWORD environment variable is required (minimum 8 characters).');
    process.exit(1);
  }

  const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) {
    console.error('Error: firebase-applet-config.json not found in project root.');
    process.exit(1);
  }

  const config = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
    projectId: string;
    firestoreDatabaseId?: string;
  };

  const app = getApps().length
    ? getApp()
    : initializeApp({
        credential: applicationDefault(),
        projectId: config.projectId,
      });

  const auth = getAuth(app);
  const db =
    config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)'
      ? getFirestore(app, config.firestoreDatabaseId)
      : getFirestore(app);

  let userRecord;
  try {
    userRecord = await auth.getUserByEmail(adminEmail);
    userRecord = await auth.updateUser(userRecord.uid, {
      password: adminPassword,
      emailVerified: true,
      displayName: 'MK wears Administrator',
    });
    console.log(`Updated existing Auth user: ${userRecord.uid}`);
  } catch {
    userRecord = await auth.createUser({
      email: adminEmail,
      password: adminPassword,
      emailVerified: true,
      displayName: 'MK wears Administrator',
    });
    console.log(`Created new Auth user: ${userRecord.uid}`);
  }

  await auth.setCustomUserClaims(userRecord.uid, { admin: true });
  console.log(`Assigned { admin: true } custom claim to ${adminEmail}`);

  const now = FieldValue.serverTimestamp();
  await db.collection('admins').doc(userRecord.uid).set(
    {
      uid: userRecord.uid,
      email: adminEmail,
      createdAt: now,
    },
    { merge: true }
  );

  await db.collection('users').doc(userRecord.uid).set(
    {
      uid: userRecord.uid,
      fullName: 'MK wears Administrator',
      email: adminEmail,
      phone: '',
      role: 'admin',
      status: 'active',
      marketingOptIn: false,
      wishlist: [],
      recentlyViewed: [],
      orderCount: 0,
      lifetimeSpendPkr: 0,
      createdAt: now,
      updatedAt: now,
    },
    { merge: true }
  );

  const settingsRef = db.collection('businessSettings').doc('default');
  const settingsSnap = await settingsRef.get();
  if (!settingsSnap.exists) {
    await settingsRef.set({
      id: 'default',
      brandName: 'MK wears',
      tagline: 'Contemporary Pakistani Wearables & Everyday Essentials',
      logoUrl: '',
      contactEmail: adminEmail,
      phoneNumber: '+92 300 0000000',
      whatsappNumber: '+923000000000',
      address: 'Gulberg III, Lahore, Pakistan',
      instagramUrl: 'https://instagram.com/mkwears.pk',
      facebookUrl: 'https://facebook.com/mkwears.pk',
      currency: 'PKR',
      defaultShippingFeePkr: 250,
      freeShippingThresholdPkr: 5000,
      abandonedCartMinutes: 45,
      allowCancelStatuses: ['Pending', 'Confirmed'],
      heroBannerTitle: 'Crafted for Everyday Movement Across Pakistan',
      heroBannerSubtitle: 'Breathable cotton-linen tailoring, heavyweight French-terry fleece, and utility trousers built for Lahore heat and Islamabad evenings.',
      heroBannerImage: '/src/assets/images/hero_mkwears_lookbook_1795793267493.jpg',
      heroCtaText: 'Shop New Arrivals',
      promoBannerEnabled: true,
      promoBannerText: 'Season Drop: Free Cash on Delivery nationwide on orders above PKR 5,000',
      promoBannerEndsAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      shippingPolicyText: 'Standard Cash on Delivery nationwide across Pakistan takes 2-4 business days in major cities (Lahore, Karachi, Islamabad, Rawalpindi, Faisalabad) and 4-6 business days elsewhere.',
      returnPolicyText: 'Unused, unwashed items with original tags may be returned or exchanged within 7 days of delivery. Submit a return request from your Customer Dashboard with clear photos.',
      aboutStoryText: 'MK wears began with a focused mission in Lahore: craft dependable everyday wearables tailored for South Asian climates without inflated retail markups.',
      updatedAt: now,
    });
    console.log(`Seeded businessSettings/default with contactEmail: ${adminEmail}`);
  }

  console.log('Admin provisioning completed successfully.');
}

main().catch((err) => {
  console.error('Admin provisioning failed:', err);
  process.exit(1);
});
