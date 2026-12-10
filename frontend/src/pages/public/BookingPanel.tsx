import type { Offering, Quote, Reservation } from '@7even/contracts';
import { ArrowUpRight, LockKeyhole } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { PaymentMethodDialog } from '../../components/PaymentMethodDialog.tsx';
import { ErrorNotice, Field, Money } from '../../components/ui.tsx';
import { useSession } from '../../context/SessionContext.tsx';
import { api } from '../../lib/api.ts';
import { recordRecoveryEvent, recoverySessionId } from '../../lib/recoveryTelemetry.ts';
import { addDays, friendlyDate, localDateNow } from './PublicShell.tsx';
import { useSevenLanguage } from '../../lib/sevenLanguage.ts';


type StayPlanChoice = {
  offeringId: string;
  offeringTitle: string;
  roomType: { id: string; name: string; maxOccupancy: number; bedConfiguration: string };
  ratePlan: {
    id: string; code: string; name: string; currencyCode: string; mealPlan: string;
    refundable: boolean | null; cancellationPolicy: string; revision: number;
  };
  nightlyRates: Array<{ date: string; amountMinor: string }>;
  stayTotalPerRoomMinor: string;
  rooms: number;
  totalMinor: string;
  available: boolean;
  unavailableReason: string | null;
};
type StayRatePlanResponse = {
  offeringId: string; checkInDate: string; checkOutDate: string; nights: number;
  plans: StayPlanChoice[];
};
type StayQuoteResponse = {
  quote: Quote;
  roomType: StayPlanChoice['roomType'];
  ratePlan: StayPlanChoice['ratePlan'];
  nightlyBreakdown: Array<{ date: string; amountMinor: string; quantity: number; lineTotalMinor: string }>;
  cancellationPolicySnapshot: { refundable: boolean | null; policy: string; cancellationHours: number };
};

export function BookingPanel({ offering }: { offering: Offering }) {
  const language = useSevenLanguage();
  const pcm = language === 'pcm';
  const { user } = useSession();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const requestedDate = searchParams.get('startDate') ?? '';
  const selectedDate =
    /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && requestedDate >= localDateNow()
      ? requestedDate
      : '';
  const requestedEnd = searchParams.get('endDate') ?? '';
  const firstWindow = offering.windows.find(
    (window) =>
      window.remaining > 0 &&
      window.serviceDate >= localDateNow() &&
      (!selectedDate || window.serviceDate === selectedDate),
  );
  const [startDate, setStartDate] = useState(
    selectedDate || firstWindow?.serviceDate || localDateNow(),
  );
  const [endDate, setEndDate] = useState(
    requestedEnd &&
      /^\d{4}-\d{2}-\d{2}$/.test(requestedEnd) &&
      requestedEnd > (selectedDate || firstWindow?.serviceDate || localDateNow())
      ? requestedEnd
      : addDays(selectedDate || firstWindow?.serviceDate || localDateNow(), 1),
  );
  const [windowId, setWindowId] = useState(firstWindow?.id ?? '');
  const maxQuantity = offering.kind === 'STAY'
    ? Math.min(20, offering.capacity)
    : Math.min(100, offering.capacity);
  const requestedRooms = Number(searchParams.get('rooms') ?? '1');
  const initialQuantity = Number.isSafeInteger(requestedRooms) && requestedRooms >= 1 && requestedRooms <= maxQuantity
    ? String(requestedRooms)
    : '1';
  const [quantity, setQuantity] = useState(initialQuantity);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [stayPlans, setStayPlans] = useState<StayPlanChoice[]>([]);
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState('');
  const [selectedRatePlanId, setSelectedRatePlanId] = useState('');
  const [ratePlansLoading, setRatePlansLoading] = useState(false);
  const [ratePlansError, setRatePlansError] = useState<string | null>(null);
  const [stayQuoteSnapshot, setStayQuoteSnapshot] = useState<StayQuoteResponse | null>(null);
  const [held, setHeld] = useState<Reservation | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [policyAccepted, setPolicyAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isStay = offering.kind === 'STAY';
  const paymentButtonRef = useRef<HTMLButtonElement>(null);
  const recoveryStarted = useRef(false);
  const recoveryCheckoutViewed = useRef(false);
  const recoveryHeld = useRef(false);
  useEffect(() => {
    const onPageHide = () => {
      if (recoveryStarted.current && recoveryCheckoutViewed.current && !recoveryHeld.current && isStay) {
        void recordRecoveryEvent({ offeringId: offering.id, event: 'ABANDON', keepalive: true });
      }
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [offering.id, isStay]);
  const keys = useRef({
    quote: crypto.randomUUID(),
    reserve: crypto.randomUUID(),
    checkout: crypto.randomUUID(),
  });
  const selectedRoomPlans = stayPlans.filter((plan) => plan.roomType.id === selectedRoomTypeId);
  const selectedPlan = stayPlans.find((plan) => plan.ratePlan.id === selectedRatePlanId) ?? null;
  const roomTypes = Array.from(new Map(stayPlans.map((plan) => [plan.roomType.id, { ...plan.roomType, offeringId: plan.offeringId, offeringTitle: plan.offeringTitle }] as const)).values());
  useEffect(() => {
    if (!isStay || offering.isSample || !startDate || !endDate || endDate <= startDate) {
      setStayPlans([]);
      setSelectedRoomTypeId('');
      setSelectedRatePlanId('');
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({ checkInDate: startDate, checkOutDate: endDate, rooms: quantity || '1' });
    setRatePlansLoading(true);
    setRatePlansError(null);
    void api<StayRatePlanResponse>(`/offerings/${encodeURIComponent(offering.id)}/stay-rate-plans?${params}`, { signal: controller.signal })
      .then((result) => {
        setStayPlans(result.plans);
        const preferredRoom = result.plans.find((plan) => plan.roomType.id === selectedRoomTypeId && plan.available)
          ?? result.plans.find((plan) => plan.available)
          ?? result.plans[0];
        const preferredPlan = result.plans.find((plan) => plan.roomType.id === preferredRoom?.roomType.id && plan.available)
          ?? result.plans.find((plan) => plan.roomType.id === preferredRoom?.roomType.id);
        setSelectedRoomTypeId(preferredRoom?.roomType.id ?? '');
        setSelectedRatePlanId(preferredPlan?.ratePlan.id ?? '');
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setStayPlans([]);
          setRatePlansError(cause instanceof Error ? cause.message : 'Room rates are temporarily unavailable.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setRatePlansLoading(false); });
    return () => controller.abort();
  }, [isStay, offering.id, offering.isSample, startDate, endDate, quantity, selectedRoomTypeId]);
  function clearQuote() {
    setQuote(null);
    setStayQuoteSnapshot(null);
    setPolicyAccepted(false);
    setError(null);
    keys.current = {
      quote: crypto.randomUUID(),
      reserve: crypto.randomUUID(),
      checkout: crypto.randomUUID(),
    };
  }
  async function getQuote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    if (isStay && !recoveryStarted.current) {
      recoveryStarted.current = true;
      void recordRecoveryEvent({ offeringId: offering.id, event: 'BOOKING_START' });
    }
    try {
      const nextQuote = isStay
        ? await api<StayQuoteResponse>('/stay-quotes', {
            method: 'POST',
            body: {
              offeringId: selectedPlan?.offeringId ?? offering.id,
              roomTypeId: selectedRoomTypeId,
              ratePlanId: selectedRatePlanId,
              checkInDate: startDate,
              checkOutDate: endDate,
              rooms: Number(quantity),
              recoverySessionId: recoverySessionId(),
            },
            idempotencyKey: quote ? crypto.randomUUID() : keys.current.quote,
          })
        : { quote: await api<Quote>('/quotes', {
            method: 'POST',
            body: { offeringId: offering.id, startDate, quantity: Number(quantity), windowId },
            idempotencyKey: quote ? crypto.randomUUID() : keys.current.quote,
          }) };
      const quoteResult = nextQuote.quote;
      keys.current.reserve = crypto.randomUUID();
      keys.current.checkout = crypto.randomUUID();
      setQuote(quoteResult);
      setStayQuoteSnapshot(isStay ? nextQuote as StayQuoteResponse : null);
      setPolicyAccepted(false);
      if (isStay) {
        recoveryCheckoutViewed.current = true;
        void recordRecoveryEvent({
          offeringId: offering.id,
          event: 'CHECKOUT_VIEW',
          amountMinor: quoteResult.price.totalMinor,
        });
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : (pcm ? 'We no fit check this price now. Abeg try again.' : 'We could not check this price. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  }
  async function checkout() {
    if (!quote) return;
    setBusy(true);
    setError(null);
    try {
      const reservation =
        held ??
        (await api<Reservation>('/reservations', {
          method: 'POST',
          body: { quoteId: quote.id },
          idempotencyKey: keys.current.reserve,
        }));
      recoveryHeld.current = true;
      setHeld(reservation);
      setPaymentOpen(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : (pcm ? 'We no fit open payment. Check your bookings before you start another reservation.' : 'We could not open payment. Check your bookings before starting another reservation.'),
      );
    } finally {
      setBusy(false);
    }
  }
  if (offering.isSample) {
    return (
      <aside className="booking-panel booking-panel-unavailable" aria-labelledby="booking-title">
        <div className="booking-panel-top">
          <span className="public-eyebrow">{pcm ? 'Sample place' : 'Sample listing'}</span>
          <h2 id="booking-title">{pcm ? 'Booking no dey available' : 'Booking unavailable'}</h2>
        </div>
        <p role="status">
          {pcm
            ? 'Na sample listing be this, e no be confirmed hotel availability. We don disable dates, room numbers, price checks, reservations and payment until we verify the property.'
            : 'This is an illustrative listing, not verified live inventory. Dates, room counts, quotes, reservations, and payment are disabled until the property is verified.'}
        </p>
        <Link className="btn btn-secondary booking-cta" to="/explore?kind=STAY">
          {pcm ? 'See places wey you fit stay' : 'Browse stays'}
        </Link>
      </aside>
    );
  }

  return (
    <aside className="booking-panel" aria-labelledby="booking-title">
      <div className="booking-panel-top">
        <span className="public-eyebrow">{pcm ? 'Make your plan' : 'Make a plan'}</span>
        <h2 id="booking-title">
          {isStay ? 'Choose your room and rate' : <><Money minor={offering.priceMinor} currency={offering.currency} /><small>{offering.unitLabel}</small></>}
        </h2>
      </div>
      <form onSubmit={getQuote}>
        <fieldset disabled={busy || !!held} className="booking-fieldset">
          {isStay ? (
            <div className="public-form-row">
              <Field label={pcm ? 'When you go enter' : 'Check-in'}>
                <input
                  className="field-input"
                  type="date"
                  min={localDateNow()}
                  value={startDate}
                  required
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (e.target.value >= endDate) setEndDate(addDays(e.target.value, 1));
                    clearQuote();
                  }}
                />
              </Field>
              <Field label={pcm ? 'When you go comot' : 'Check-out'}>
                <input
                  className="field-input"
                  type="date"
                  min={addDays(startDate, 1)}
                  value={endDate}
                  required
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    clearQuote();
                  }}
                />
              </Field>
            </div>
          ) : (
            <Field label={pcm ? 'Choose date and time' : 'Choose a date and time'}>
              <select
                className="field-input"
                required
                value={windowId}
                onChange={(e) => {
                  const selected = offering.windows.find((window) => window.id === e.target.value);
                  setWindowId(e.target.value);
                  if (selected) setStartDate(selected.serviceDate);
                  clearQuote();
                }}
              >
                <option value="">{pcm ? 'Choose available time' : 'Choose an available time'}</option>
                {offering.windows
                  .filter((window) => window.remaining > 0 && window.serviceDate >= localDateNow())
                  .map((window) => (
                    <option key={window.id} value={window.id}>
                      {friendlyDate(window.serviceDate)} ·{' '}
                      {new Intl.DateTimeFormat('en-NG', {
                        hour: 'numeric',
                        minute: '2-digit',
                        timeZone: 'Africa/Lagos',
                      }).format(new Date(window.startAt))}{' '}
                      · {window.remaining} available
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {isStay && (
            <>
              <Field label="Room category">
                <select className="field-input" value={selectedRoomTypeId} required disabled={busy || ratePlansLoading || roomTypes.length === 0}
                  onChange={(event) => {
                    const nextRoom = event.target.value;
                    setSelectedRoomTypeId(nextRoom);
                    const firstPlan = stayPlans.find((plan) => plan.roomType.id === nextRoom && plan.available)
                      ?? stayPlans.find((plan) => plan.roomType.id === nextRoom);
                    setSelectedRatePlanId(firstPlan?.ratePlan.id ?? '');
                    clearQuote();
                  }}>
                  <option value="">Choose a room category</option>
                  {roomTypes.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.bedConfiguration || 'Bed details not supplied'} · up to {room.maxOccupancy} guests</option>)}
                </select>
              </Field>
              <Field label="Rate plan">
                <select className="field-input" value={selectedRatePlanId} required disabled={busy || ratePlansLoading || selectedRoomPlans.length === 0}
                  onChange={(event) => { setSelectedRatePlanId(event.target.value); clearQuote(); }}>
                  <option value="">Choose a rate plan</option>
                  {selectedRoomPlans.map((plan) => <option key={plan.ratePlan.id} value={plan.ratePlan.id} disabled={!plan.available}>
                    {plan.ratePlan.name} · {plan.ratePlan.mealPlan}{plan.ratePlan.refundable === true ? ' · Refundable' : ''}
                    {!plan.available ? ' · Not available for these dates' : ''}
                  </option>)}
                </select>
              </Field>
              {ratePlansLoading && <p className="public-small" role="status">Checking room rates and availability…</p>}
              {ratePlansError && <p className="public-small" role="alert">{ratePlansError}</p>}
              {!ratePlansLoading && !ratePlansError && stayPlans.length === 0 && <p className="public-small">No active room categories and rate plans are available for these dates.</p>}
              {selectedPlan && (
                <section className="booking-rate-policy" aria-label="Selected room rate details">
                  <p className="public-small">
                    <strong>{selectedPlan.roomType.name}</strong> · {selectedPlan.ratePlan.name} · {selectedPlan.ratePlan.mealPlan} · {selectedPlan.roomType.bedConfiguration}
                  </p>
                  <p className="public-small">
                    {selectedPlan.ratePlan.refundable === true ? 'Refundable rate' : selectedPlan.ratePlan.refundable === false ? 'Non-refundable rate' : 'Refund terms not specified'}
                    {selectedPlan.available ? ' · Available for all selected nights.' : ' · Not currently bookable for all selected nights.'}
                  </p>
                  {selectedPlan.ratePlan.cancellationPolicy && <p className="public-small">{selectedPlan.ratePlan.cancellationPolicy}</p>}
                  <p className="public-small"><strong>Nightly room prices before applicable taxes and fees</strong></p>
                  {selectedPlan.nightlyRates.map((night) => (
                    <p className="public-small" key={night.date}>{friendlyDate(night.date)} · <Money minor={night.amountMinor} /></p>
                  ))}
                </section>
              )}
            </>
          )}
          <Field
            label={isStay ? (pcm ? 'How many rooms?' : 'Rooms') : (pcm ? 'How many people?' : 'Guests')}
            hint={pcm ? `You fit book up to ${maxQuantity} for one reservation.` : `Up to ${maxQuantity} per reservation.`}
          >
            <input
              className="field-input"
              type="number"
              value={quantity}
              min={1}
              max={maxQuantity}
              required
              onChange={(e) => {
                setQuantity(e.target.value);
                clearQuote();
              }}
            />
          </Field>
        </fieldset>
        {!user ? (
          <Link
            className="btn btn-primary booking-cta"
            to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`}
          >
            {pcm ? 'Sign in make you see the full price' : 'Sign in to check the full price'} <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        ) : (
          !held && (
            <button
              className="btn btn-secondary booking-cta"
              type="submit"
              disabled={busy || (!isStay && !windowId) || (isStay && (ratePlansLoading || !selectedPlan?.available))}
            >
              {busy ? (pcm ? 'We dey check am…' : 'Checking…') : quote ? (pcm ? 'Check price again' : 'Check price again') : (pcm ? 'See the full price' : 'See the full price')}
            </button>
          )
        )}
      </form>
      {quote && (
        <div className="quote-breakdown" aria-live="polite">
          <p className="public-eyebrow">{pcm ? 'Wetin you go pay' : 'Your price'}</p>
          {stayQuoteSnapshot && <p className="public-small"><strong>{stayQuoteSnapshot.roomType.bedConfiguration || 'Room'}</strong> · {stayQuoteSnapshot.ratePlan.name} · {stayQuoteSnapshot.ratePlan.mealPlan}</p>}
          {stayQuoteSnapshot?.nightlyBreakdown.map((night) => <p className="public-small" key={night.date}>{friendlyDate(night.date)} · <Money minor={night.amountMinor} /> × {night.quantity}</p>)}
          {stayQuoteSnapshot && (
            <section className="booking-rate-policy" aria-label="Selected rate plan terms">
              <p className="public-small"><strong>{stayQuoteSnapshot.cancellationPolicySnapshot.refundable === true ? 'Refundable rate' : stayQuoteSnapshot.cancellationPolicySnapshot.refundable === false ? 'Non-refundable rate' : 'Refund terms not specified'}</strong></p>
              {stayQuoteSnapshot.cancellationPolicySnapshot.policy && <p className="public-small">{stayQuoteSnapshot.cancellationPolicySnapshot.policy}</p>}
            </section>
          )}
          <dl>
            <div>
              <dt>
                {quote.quantity} × {quote.units}{' '}
                {isStay ? (quote.units === 1 ? (pcm ? 'night' : 'night') : (pcm ? 'nights' : 'nights')) : (pcm ? 'booking' : 'booking units')}
              </dt>
              <dd>
                <Money minor={quote.price.subtotalMinor} />
              </dd>
            </div>
            {quote.price.discountMinor !== '0' && (
              <div>
                <dt>{pcm ? 'Discount' : 'Discount'}</dt>
                <dd>
                  −<Money minor={quote.price.discountMinor} />
                </dd>
              </div>
            )}
            {quote.price.serviceMinor !== '0' && (
              <div>
                <dt>{pcm ? 'Service charge' : 'Service fee'}</dt>
                <dd>
                  <Money minor={quote.price.serviceMinor} />
                </dd>
              </div>
            )}
            <div>
              <dt>{pcm ? 'Tax' : 'Tax'}</dt>
              <dd>
                <Money minor={quote.price.taxMinor} />
              </dd>
            </div>
            <div className="quote-total">
              <dt>{pcm ? 'Total' : 'Total'}</dt>
              <dd>
                <Money minor={quote.price.totalMinor} />
              </dd>
            </div>
          </dl>
          <p className="public-small">
            {held
              ? (pcm
                  ? `We dey hold am till ${new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(held.holdExpiresAt ?? quote.expiresAt))} WAT. We go confirm your booking after payment don verify.`
                  : `Held until ${new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(held.holdExpiresAt ?? quote.expiresAt))} WAT. Your booking is confirmed after payment is verified.`)
              : (pcm ? 'This price go expire soon. We go hold availability only when you continue.' : 'This price expires shortly. Availability is held only when you continue.')}
          </p>
          <label className="checkout-policy-acceptance">
            <input
              type="checkbox"
              checked={policyAccepted}
              onChange={(event) => setPolicyAccepted(event.target.checked)}
              disabled={busy}
            />
            <span>
              {pcm
                ? `I don check the cancellation rule (${stayQuoteSnapshot?.cancellationPolicySnapshot.cancellationHours ?? offering.cancellationHours} hours before the booking starts). I understand say this booking no confirm until 7even verify my payment.`
                : `I have reviewed the cancellation policy (${stayQuoteSnapshot?.cancellationPolicySnapshot.cancellationHours ?? offering.cancellationHours} hours before the booking starts) and understand that this reservation is not confirmed until 7even verifies my payment.`}
            </span>
          </label>
          <button
            type="button"
            className="btn btn-primary booking-cta"
            ref={paymentButtonRef}
            onClick={checkout}
            disabled={busy || !policyAccepted}
          >
            {busy
              ? (pcm ? 'We dey open payment…' : 'Opening payment…')
              : held
                ? (pcm ? 'Continue make payment' : 'Continue to payment')
                : (pcm ? 'Reserve and continue make payment' : 'Reserve and continue to payment')}
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
      {error && <ErrorNotice message={error} />}
      {held && (
        <Link className="public-text-link" to="/app/bookings">
          {pcm ? 'See am for your bookings' : 'View this in your bookings'}
        </Link>
      )}
      <p className="booking-assurance">
        <LockKeyhole size={15} aria-hidden="true" /> {pcm ? 'We dey verify payment securely.' : 'Payments are checked on the server.'}
      </p>
      <p className="public-small">
        {stayQuoteSnapshot?.cancellationPolicySnapshot.policy || (pcm
          ? `Cancellation rule: cancel at least ${offering.cancellationHours} hours before the booking starts. The business own policy still apply.`
          : `Cancellation rules: ${offering.cancellationHours} hours before the booking starts. The business's policy applies.`)}
      </p>
      {paymentOpen && held && (
        <PaymentMethodDialog
          reservation={held}
          onClose={() => setPaymentOpen(false)}
          returnFocusRef={paymentButtonRef}
        />
      )}
    </aside>
  );
}
