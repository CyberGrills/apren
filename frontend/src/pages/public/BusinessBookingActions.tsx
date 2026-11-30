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
  const website = webUrl(business.websiteUrl);
  const roomsPage = webUrl(business.officialRoomsUrl);
  const subject = encodeURIComponent('Booking request — ' + business.name + ' via 7EVEN');
  const body = encodeURIComponent(
    'Hello 7EVEN, I would like to request a booking for ' + business.name + '.\n\n' +
    'Please forward my request to the business and confirm availability, final price, and booking terms.\n\n' +
    'Preferred date(s):\nNumber of guests: \nRoom/table/experience details: \nSpecial requests: \n\n' +
    'I understand this is a request only and is not confirmed until 7EVEN and the business confirm it.'
  );
  return (
    <nav className="business-booking-actions" aria-label={business.name + ' booking request through 7EVEN'}>
      <a className="btn btn-primary" href={'mailto:7seven.com.ng@gmail.com?subject=' + subject + '&body=' + body}>
        Request booking with 7EVEN
      </a>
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
      <p className="business-booking-note">
        Your request goes to 7EVEN first. The business must confirm availability, final price, and booking terms before any payment. Sending a request does not confirm a reservation.
      </p>
    </nav>
  );
}
