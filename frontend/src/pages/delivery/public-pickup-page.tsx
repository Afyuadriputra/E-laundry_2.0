import React, { useState } from 'react';
import { Truck, CheckCircle2, AlertCircle, Loader2, ArrowLeft, ExternalLink } from 'lucide-react';
import { pickupDeliveryApi } from '../../services/pickup-delivery';
import { getJakartaDateString, normalizeApiErrorMessage, normalizePhoneE164 } from '../../lib/utils';
import type { PickupRequest } from '../../types/pickup-delivery';

export const PublicPickupPage: React.FC = () => {
  const [requesterName, setRequesterName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [requestedDate, setRequestedDate] = useState(getJakartaDateString(0));
  const [timeStart, setTimeStart] = useState('09:00');
  const [timeEnd, setTimeEnd] = useState('12:00');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<PickupRequest | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (!requesterName.trim() || !phone.trim() || !pickupAddress.trim()) {
      setErrorMsg('Nama, nomor WhatsApp, dan alamat penjemputan wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await pickupDeliveryApi.createPublicPickupRequest({
        requester_name: requesterName.trim(),
        phone_e164: normalizePhoneE164(phone.trim()),
        pickup_address: pickupAddress.trim(),
        requested_date: requestedDate,
        requested_time_start: timeStart,
        requested_time_end: timeEnd,
        notes: notes.trim() || undefined,
      });
      setSubmitted(created);
    } catch (err) {
      setErrorMsg(normalizeApiErrorMessage(err, 'Gagal mengirim permintaan penjemputan.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    const trackPath = submitted.tracking_token ? `/track/${submitted.tracking_token}` : submitted.tracking_url || '/';
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5 text-center">
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Permintaan Jemput Diterima</h1>
            <p className="text-xs text-slate-500 mt-1">
              Nomor Permintaan: <strong className="font-mono text-slate-900">{submitted.request_number}</strong>
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs space-y-1.5">
            <div><span className="text-slate-500">Pemohon:</span> <strong>{submitted.requester_name}</strong></div>
            <div><span className="text-slate-500">Alamat:</span> {submitted.pickup_address}</div>
            <div><span className="text-slate-500">Jadwal:</span> {submitted.requested_date} ({submitted.requested_time_start} - {submitted.requested_time_end})</div>
          </div>
          <div className="flex flex-col gap-2">
            <a
              href={trackPath}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Pantau Status Penjemputan</span>
            </a>
            <button
              type="button"
              onClick={() => {
                setSubmitted(null);
                setNotes('');
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
            >
              Buat Permintaan Baru
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-lg mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </a>
          <span className="text-xs font-semibold text-teal-700">Layanan Jemput Cucian</span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Ajukan Penjemputan Cucian</h1>
              <p className="text-xs text-slate-500">Tanpa perlu login. Kurir kami akan menjemput sesuai jadwal.</p>
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="pickup-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap <span className="text-rose-500">*</span>
              </label>
              <input
                id="pickup-name"
                type="text"
                required
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="Contoh: Ibu Siti"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pickup-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor WhatsApp <span className="text-rose-500">*</span>
              </label>
              <input
                id="pickup-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="081234567890"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pickup-address" className="block text-xs font-semibold text-slate-700 mb-1">
                Alamat Lengkap Penjemputan <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="pickup-address"
                rows={3}
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="Jalan, nomor rumah, patokan..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="pickup-date" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Jemput
                </label>
                <input
                  id="pickup-date"
                  type="date"
                  required
                  value={requestedDate}
                  onChange={(e) => setRequestedDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pickup-start" className="block text-xs font-semibold text-slate-700 mb-1">
                  Dari Jam
                </label>
                <input
                  id="pickup-start"
                  type="time"
                  required
                  value={timeStart}
                  onChange={(e) => setTimeStart(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pickup-end" className="block text-xs font-semibold text-slate-700 mb-1">
                  Sampai Jam
                </label>
                <input
                  id="pickup-end"
                  type="time"
                  required
                  value={timeEnd}
                  onChange={(e) => setTimeEnd(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pickup-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan (Opsional)
              </label>
              <input
                id="pickup-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: 2 kantong pakaian, titip di pos satpam"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Truck className="w-4 h-4" />}
              <span>{isSubmitting ? 'Mengirim...' : 'Kirim Permintaan Penjemputan'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
