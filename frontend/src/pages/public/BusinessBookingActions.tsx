import { useState } from 'react';
import { api } from '../../lib/api.ts';

type BookingContact = {
  id: string;
  name: string;
  category: 'STAY' | 'DINING' | 'EXPERIENCE';
  city: string;
  state: string;
  websiteUrl?: string | null;
  officialRoomsUrl?: string | null;
};
type SavedRequest = { id: string; status: string; createdAt: string };

function webUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function BusinessBookingActions({ business }: { business: BookingContact }) {
  const website = webUrl(business.websiteUrl);
  const roomsPage = webUrl(business.officialRoomsUrl);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [partySize, setPartySize] = useState(1);
  const [details, setDetails] = useState('');
  const [saved, setSaved] = useState<SavedRequest | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaved(null);
    setSubmitting(true);
    try {
      const result = await api<SavedRequest>('/booking-requests', {
        method: 'POST',
        idempotencyKey: crypto.randomUUID(),
        body: {
          listingId: business.id,
          businessName: business.name,
          category: business.category,
          city: business.city,
          state: business.state,
          preferredStartDate: startDate || null,
          preferredEndDate: endDate || null,
          partySize,
          requestDetails: details,
        },
      });
      setSaved(result);
      setDetails('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We could not save your request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="business-booking-actions" aria-label={business.name + ' booking request through 7EVEN'}>
      <h4>Request booking with 7EVEN</h4>
      <p className="business-booking-note">
        Your request is saved securely in 7EVEN. Our team will review it and coordinate confirmation with the business. This is not a confirmed reservation and does not start payment.
      </p>
      <form className="seven-booking-request-form" onSubmit={submit}>
        <label>
          Preferred date
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        {business.category === 'STAY' && (
          <label>
            Check-out date
            <input type="date" min={startDate || undefined} value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </label>
        )}
        <label>
          {business.category === 'STAY' ? 'Number of rooms / guests' : 'Number of guests'}
          <input type="number" min="1" max="50" value={partySize} onChange={(event) => setPartySize(Number(event.target.value))} required />
        </label>
        <label>
          What would you like to book?
          <textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={2000} rows={3} placeholder="Room category, table, experience, preferred time, or special request" />
        </label>
        <button className="btn btn-primary" type="submit" disabled={submitting}>
          {submitting ? 'Saving request…' : 'Submit booking request'}
        </button>
      </form>
      {saved && (
        <p role="status" className="business-booking-success">
          Request saved. Reference: <strong>{saved.id}</strong>. Track updates in My Bookings.
        </p>
      )}
      {error && <p role="alert" className="business-booking-error">{error}</p>}
      {roomsPage && (
        <a className="btn btn-secondary" href={roomsPage} target="_blank" rel="noopener noreferrer">
          View rooms and rates
        </a>
      )}
      {website && (
        <a className="business-booking-website" href={website} target="_blank" rel="noopener noreferrer">
          Official website
        </a>
      )}
    </section>
  );
}
