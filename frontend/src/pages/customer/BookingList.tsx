import type { Reservation } from '@7even/contracts';
import { ArrowUpRight, CalendarDays } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PaymentMethodDialog } from '../../components/PaymentMethodDialog.tsx';
import {
  EmptyState,
  ErrorNotice,
  Field,
  Modal,
  Money,
  StatusBadge,
  useFeedback,
} from '../../components/ui.tsx';
import { api, ApiError } from '../../lib/api.ts';
import { friendlyDate, localDateNow } from '../public/PublicShell.tsx';
import { useSevenLanguage } from '../../lib/sevenLanguage.ts';

type BookingFilter = 'ALL' | 'UPCOMING' | 'PAST' | 'CANCELLED';

export function BookingList({
  reservations,
  reload,
}: {
  reservations: Reservation[];
  reload: () => void;
}) {
  const language = useSevenLanguage();
  const pcm = language === 'pcm';
  const { showSuccess } = useFeedback();
  const [paying, setPaying] = useState<Reservation | null>(null);
  const [cancel, setCancel] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<BookingFilter>('ALL');
  const [search, setSearch] = useState('');
  const today = localDateNow();
  const isCancelled = (reservation: Reservation) => ['CANCELLED', 'EXPIRED'].includes(reservation.status);
  const isPast = (reservation: Reservation) => reservation.status === 'FULFILLED' || (!isCancelled(reservation) && (reservation.endDate ?? reservation.startDate) < today);
  const counts: Record<BookingFilter, number> = {
    ALL: reservations.length,
    UPCOMING: reservations.filter((reservation) => !isCancelled(reservation) && !isPast(reservation)).length,
    PAST: reservations.filter((reservation) => !isCancelled(reservation) && isPast(reservation)).length,
    CANCELLED: reservations.filter(isCancelled).length,
  };
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const visibleReservations = reservations
    .filter((reservation) => {
      if (filter === 'UPCOMING' && (isCancelled(reservation) || isPast(reservation))) return false;
      if (filter === 'PAST' && (isCancelled(reservation) || !isPast(reservation))) return false;
      if (filter === 'CANCELLED' && !isCancelled(reservation)) return false;
      return !normalizedSearch || [reservation.title, reservation.city, reservation.reference]
        .some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
    })
    .sort((a, b) => {
      const aPast = isPast(a) || isCancelled(a);
      const bPast = isPast(b) || isCancelled(b);
      if (aPast !== bPast) return Number(aPast) - Number(bPast);
      return aPast ? b.startDate.localeCompare(a.startDate) : a.startDate.localeCompare(b.startDate);
    });
  const attempt = useRef<Record<string, string>>({});
  function key(action: string) {
    attempt.current[action] ??= crypto.randomUUID();
    return attempt.current[action];
  }
  async function cancelBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cancel) return;
    setBusy(cancel.id);
    setError(null);
    try {
      const result = await api<Reservation>(`/reservations/${cancel.id}/actions`, {
        method: 'POST',
        body: { action: 'CANCEL', expectedRevision: cancel.revision, reason: reason.trim() },
        idempotencyKey: key(`cancel:${cancel.id}:${cancel.revision}:${reason.trim()}`),
      });
      showSuccess(
        `${result.reference} is ${result.status.toLowerCase().replaceAll('_', ' ')}. Payment and refund status are shown separately.`,
        'Booking updated.',
      );
      setCancel(null);
      setReason('');
      reload();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : (pcm ? 'We no fit cancel this booking. Refresh am and try again.' : 'We could not cancel this booking. Refresh it and try again.'),
      );
      if (cause instanceof ApiError && cause.status === 409) {
        setCancel(null);
        reload();
      }
    } finally {
      setBusy(null);
    }
  }
  if (!reservations.length)
    return (
      <EmptyState
        title={pcm ? 'Your next plan fit start here.' : 'A little space for your next plan.'}
        description={pcm ? 'Your hotel stays, tables and experiences go show here once you make reservation.' : 'Your stays, tables and experiences will appear here once you make a reservation.'}
        action={
          <Link className="btn btn-primary" to="/explore">
            {pcm ? 'Find your next place' : 'Find somewhere good'} <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        }
      />
    );
  return (
    <>
      {error && !cancel && <ErrorNotice message={error} retry={reload} />}
      <section className="customer-booking-tools" aria-label={pcm ? 'Find your bookings' : 'Find your bookings'}>
        <label className="customer-booking-search">
          <span>{pcm ? 'Search bookings' : 'Search bookings'}</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={pcm ? 'Hotel, city or reference' : 'Hotel, city or reference'}
          />
        </label>
        <fieldset className="customer-booking-filters" aria-label="Filter bookings"><legend className="sr-only">Filter bookings</legend>
          {(['ALL', 'UPCOMING', 'PAST', 'CANCELLED'] as const).map((value) => (
            <button key={value} type="button" className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              <span>{value === 'ALL' ? 'All' : value === 'UPCOMING' ? 'Upcoming' : value === 'PAST' ? (pcm ? 'Don pass' : 'Past') : 'Cancelled'}</span>
              <span className="customer-booking-filter-count">{counts[value]}</span>
            </button>
          ))}
        </fieldset>
      </section>
      {!visibleReservations.length ? (
        <EmptyState
          title={normalizedSearch ? (pcm ? 'No booking match wetin you search.' : 'No bookings match your search.') : (filter === 'UPCOMING' ? 'No upcoming bookings' : filter === 'PAST' ? 'No past bookings yet' : 'No cancelled bookings')}
          description={normalizedSearch ? 'Try another hotel name, city or booking reference.' : 'Your bookings will appear here when they match this section.'}
          action={<button type="button" className="btn btn-secondary" onClick={() => { setFilter('ALL'); setSearch(''); }}>Show all bookings</button>}
        />
      ) : (
      <div className="customer-bookings">
        {visibleReservations.map((reservation) => (
          <article className="customer-booking" key={reservation.id}>
            {reservation.image ? (
              <img src={reservation.image} alt="" width="400" height="300" loading="lazy" />
            ) : (
              <div className="customer-booking-placeholder">
                <CalendarDays size={32} aria-hidden="true" />
              </div>
            )}
            <div className="customer-booking-content">
              <div className="customer-booking-top">
                <span className="public-eyebrow">
                  {reservation.kind === 'STAY'
                    ? 'Your stay'
                    : reservation.kind === 'DINING'
                      ? 'Your table'
                      : 'Your experience'}{' '}
                  / {reservation.city}
                </span>
                <StatusBadge status={reservation.status} />
              </div>
              <h2>
                <Link to={`/places/${reservation.offeringId}`}>{reservation.title}</Link>
              </h2>
              <p className="customer-booking-date">
                {friendlyDate(reservation.startDate)}
                {reservation.endDate && ` to ${friendlyDate(reservation.endDate)}`}
                {reservation.kind !== 'STAY' &&
                  reservation.startAt &&
                  ` · ${new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(reservation.startAt))} WAT`}
              </p>
              {reservation.stayTerms && (
                <section className="booking-rate-policy" aria-label="Booked room and rate terms">
                  <p><strong>{reservation.stayTerms.roomType.name || reservation.stayTerms.roomType.bedConfiguration || 'Room'}</strong> · {reservation.stayTerms.ratePlan.name}</p>
                  <p className="public-small">{reservation.stayTerms.ratePlan.mealPlan} · {reservation.stayTerms.roomType.maxOccupancy} guests maximum · {reservation.stayTerms.cancellationPolicySnapshot.refundable === true ? 'Refundable' : reservation.stayTerms.cancellationPolicySnapshot.refundable === false ? 'Non-refundable' : 'Refund terms not specified'}</p>
                  {reservation.stayTerms.nightlyBreakdown.map((night) => (
                    <p className="public-small" key={night.date}>
                      {friendlyDate(night.date)} · <Money minor={night.amountMinor} /> × {night.quantity}
                    </p>
                  ))}
                  {reservation.stayTerms.cancellationPolicySnapshot.policy && (
                    <p className="public-small">{reservation.stayTerms.cancellationPolicySnapshot.policy}</p>
                  )}
                </section>
              )}
              <dl className="customer-booking-details">
                <div>
                  <dt>{pcm ? 'Booking reference' : 'Reference'}</dt>
                  <dd>{reservation.reference}</dd>
                </div>
                <div>
                  <dt>Total</dt>
                  <dd>
                    <Money minor={reservation.price.totalMinor} />
                  </dd>
                </div>
                <div>
                  <dt>{pcm ? 'Payment status' : 'Payment'}</dt>
                  <dd>
                    <StatusBadge status={reservation.paymentStatus} />
                  </dd>
                </div>
                <div>
                  <dt>{pcm ? 'Payment to property' : 'Payment delivery'}</dt>
                  <dd>
                    <StatusBadge status={reservation.settlementStatus} />
                  </dd>
                </div>
              </dl>
              {reservation.status === 'HELD' && (
                <p className="public-small">
                  {reservation.holdExpiresAt
                    ? `Held until ${new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(reservation.holdExpiresAt))} WAT.`
                    : (pcm ? 'Your reservation dey wait for payment.' : 'Your reservation is awaiting payment.')}{' '}
                  {pcm ? 'We go confirm am only after we verify payment and availability.' : 'Confirmation depends on verified payment and availability.'}
                </p>
              )}
              {reservation.status === 'PAYMENT_REVIEW' && (
                <p className="customer-review-message">
                  This payment needs review. Do not pay again. Your booking is not confirmed while
                  the issue is being checked.
                </p>
              )}
              <div className="customer-booking-actions">
                {reservation.status === 'HELD' &&
                  ['UNPAID', 'PENDING', 'FAILED'].includes(reservation.paymentStatus) && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy === reservation.id}
                      onClick={() => setPaying(reservation)}
                    >
                      {busy === reservation.id ? (pcm ? 'We dey open payment…' : 'Opening payment…') : 'Continue to payment'}
                    </button>
                  )}
                {['HELD', 'CONFIRMED'].includes(reservation.status) && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setCancel(reservation);
                      setError(null);
                      setReason('');
                    }}
                  >
                    Cancel booking
                  </button>
                )}
                <Link className="public-text-link" to={`/places/${reservation.offeringId}`}>
                  {pcm ? 'View this place' : 'View the place'} <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      )}
      {paying && <PaymentMethodDialog reservation={paying} onClose={() => setPaying(null)} />}
      {cancel && (
        <Modal
          title={pcm ? 'You wan cancel this booking?' : 'Cancel this booking?'}
          busy={!!busy}
          onClose={() => {
            if (!busy) setCancel(null);
          }}
        >
          <form onSubmit={cancelBooking}>
            <p>
              {cancel.title} · {cancel.reference}
            </p>
            {cancel.stayTerms && (
              <section className="booking-rate-policy" aria-label="Saved cancellation terms">
                <p className="public-small"><strong>{cancel.stayTerms.ratePlan.name}</strong> · {cancel.stayTerms.ratePlan.refundable === true ? 'Refundable rate' : cancel.stayTerms.ratePlan.refundable === false ? 'Non-refundable rate' : 'Refund terms not specified'}</p>
                {cancel.stayTerms.cancellationPolicySnapshot.policy && (
                  <p className="public-small">{cancel.stayTerms.cancellationPolicySnapshot.policy}</p>
                )}
                <p className="public-small">Cancellation window: {cancel.stayTerms.cancellationPolicySnapshot.cancellationHours} hours before check-in.</p>
              </section>
            )}
            <p className="public-small">
              If a refund is due, it will be tracked separately. Cancelling does not promise an immediate refund.
            </p>
            <Field label={pcm ? 'Why you wan cancel am?' : 'Reason for cancelling'}>
              <textarea
                className="field-input"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={3}
                maxLength={500}
                required
                rows={3}
              />
            </Field>
            {error && <ErrorNotice message={error} retry={reload} />}
            <div className="customer-modal-actions">
              <button
                className="btn btn-secondary"
                type="button"
                disabled={!!busy}
                onClick={() => setCancel(null)}
              >
                Keep booking
              </button>
              <button className="btn btn-primary" type="submit" disabled={!!busy}>
                {busy ? (pcm ? 'We dey cancel…' : 'Cancelling…') : 'Cancel booking'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
