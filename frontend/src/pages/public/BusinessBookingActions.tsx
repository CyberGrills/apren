type BookingContact = {
  name: string;
  contactPhone?: string | null;
  contactWhatsapp?: string | null;
  contactEmail?: string | null;
  websiteContactEmail?: string | null;
  websiteUrl?: string | null;
  officialBookingUrl?: string | null;
  officialRoomsUrl?: string | null;
  bookingActionLabel?: string | null;
};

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
  const digits = (business.contactPhone ?? '').replace(/[^\d+]/g, '');
  const whatsappDigits = (business.contactWhatsapp ?? '').replace(/\D/g, '');
  const whatsappIsValid = /^\+?[1-9]\d{7,14}$/.test((business.contactWhatsapp ?? '').replace(/[\s()-]/g, ''));
  const bookingEmail = business.contactEmail?.trim();
  const validBookingEmail = bookingEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bookingEmail) ? bookingEmail : null;
  const website = webUrl(business.websiteUrl);
  const bookingPage = webUrl(business.officialBookingUrl);
  const roomsPage = webUrl(business.officialRoomsUrl);
  const bookingIsWhatsApp = Boolean(bookingPage && new URL(bookingPage).hostname === 'wa.me');
  const subject = encodeURIComponent('Booking enquiry — ' + business.name + ' via 7EVEN');
  const body = encodeURIComponent(
    'Hello, I found ' + business.name + ' on 7EVEN. Please confirm availability, current rates, and booking terms.\n\nMy preferred dates/details:\n'
  );
  const fallback = !digits && !whatsappIsValid && !validBookingEmail;
  return (
    <nav className="business-booking-actions" aria-label={business.name + ' booking and contact options'}>
      {whatsappIsValid && !bookingIsWhatsApp && (
        <a
          className="btn btn-primary"
          href={'https://wa.me/' + whatsappDigits + '?text=' + encodeURIComponent('Hello, I found ' + business.name + ' on 7EVEN. Please confirm availability, current rates, and booking terms.')}
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp to book
        </a>
      )}
      {digits && (
        <a className="btn btn-secondary" href={'tel:' + digits}>
          Call to book
        </a>
      )}
      {validBookingEmail && (
        <a className="btn btn-secondary" href={'mailto:' + validBookingEmail + '?subject=' + subject + '&body=' + body}>
          Email booking request
        </a>
      )}
      {fallback && (
        <a className="btn btn-primary" href={'mailto:7seven.com.ng@gmail.com?subject=' + subject + '&body=' + body}>
          Request booking with 7EVEN
        </a>
      )}
      {bookingPage && (
        <a className="btn btn-primary" href={bookingPage} target="_blank" rel="noopener noreferrer">
          {business.bookingActionLabel || (bookingIsWhatsApp ? 'Book via WhatsApp' : 'Book on official website')}
        </a>
      )}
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
      {business.websiteContactEmail && (
        <p className="business-booking-site-email">
          Website contact: <a href={'mailto:' + business.websiteContactEmail}>{business.websiteContactEmail}</a>
        </p>
      )}
      <p className="business-booking-note">
        This sends an enquiry to the business or 7EVEN. The venue must confirm availability, final price, and booking terms before payment.
      </p>
    </nav>
  );
}
