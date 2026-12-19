// API route pour l'envoi d'email via Nodemailer
// Cette route reçoit les données du formulaire et envoie un email
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

// Remplacez ces valeurs par vos informations SMTP réelles
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

import { autoriseDebit } from '@/lib/rateLimit';

export async function POST(req: NextRequest) {
  // Récupération des données du formulaire
  const { nom, email, message } = await req.json();

  // Anti-spam : relais SMTP non authentifié → débit très limité par IP.
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  if (!autoriseDebit(`contact:${ip}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json(
      { success: false, error: 'Trop de messages. Réessayez plus tard.' },
      { status: 429 }
    );
  }

  // Validation minimale : évite l'injection d'en-têtes et les relais d'abus.
  const nomOk = typeof nom === 'string' && nom.trim().length > 0 && nom.length <= 120 && !/[\r\n]/.test(nom);
  const emailOk = typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
  const messageOk = typeof message === 'string' && message.trim().length > 0 && message.length <= 5000;
  if (!nomOk || !emailOk || !messageOk) {
    return NextResponse.json(
      { success: false, error: 'Champs invalides.' },
      { status: 400 }
    );
  }

  try {
    // Envoi de l'email
    await transporter.sendMail({
      from: `EasyMedical <${process.env.SMTP_USER}>`,
      to: process.env.SMTP_USER, // L'email du destinataire (ex: admin)
      subject: `Nouveau message de contact de ${nom.trim()}`,
      text: `Nom: ${nom.trim()}\nEmail: ${email}\nMessage: ${message.trim()}`,
      replyTo: email,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Erreur lors de l\'envoi de l\'email.' }, { status: 500 });
  }
}
