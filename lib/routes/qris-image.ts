import type { VercelRequest, VercelResponse } from '@vercel/node';
import QRCode from 'qrcode';
import { method, sql } from '../db';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!method(req, res, ['GET'])) return;

  try {
    const transactionId = String(req.query.transaction_id || '').trim();
    if (!transactionId) {
      res.status(400).setHeader('Content-Type', 'text/plain; charset=utf-8').end('transaction_id wajib');
      return;
    }

    const result = await sql`
      SELECT qr_payload, status, expires_at
      FROM transactions
      WHERE id = ${transactionId}
      LIMIT 1
    `;

    if (!result.rowCount) {
      res.status(404).setHeader('Content-Type', 'text/plain; charset=utf-8').end('Transaksi tidak ditemukan');
      return;
    }

    const transaction = result.rows[0];
    if (transaction.status !== 'pending' || new Date(transaction.expires_at).getTime() <= Date.now()) {
      res.status(410).setHeader('Content-Type', 'text/plain; charset=utf-8').end('QRIS tidak lagi aktif');
      return;
    }

    const payload = String(transaction.qr_payload || '').trim();
    if (!payload) {
      res.status(404).setHeader('Content-Type', 'text/plain; charset=utf-8').end('Payload QRIS tidak tersedia');
      return;
    }

    const png = await QRCode.toBuffer(payload, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 420,
      color: { dark: '#000000', light: '#FFFFFF' }
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(png.length));
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).end(png);
  } catch (error) {
    console.error('[qris-image]', error);
    res.status(500).setHeader('Content-Type', 'text/plain; charset=utf-8').end('Gagal membuat gambar QRIS');
  }
}
