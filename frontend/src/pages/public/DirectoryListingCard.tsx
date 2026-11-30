import { useState } from 'react';
import { getDirectorySourceFreshness, type DirectoryListing } from '../../lib/nigeriaDirectory.ts';
import { OfflineSaveButton } from '../../components/OfflineSaveButton.tsx';
import { BusinessBookingActions } from './BusinessBookingActions.tsx';

const categoryLabel = {
  STAY: 'Stay',
  DINING: 'Dining',
  EXPERIENCE: 'Experience',
} as const;

export function DirectoryListingCard({ listing }: { listing: DirectoryListing }) {
  const sourceFreshness = getDirectorySourceFreshness(listing.sourceCheckedAt);
  const [imageFailed, setImageFailed] = useState(false);
  const roomBookingPhone = (listing.contactWhatsapp ?? '').replace(/\D/g, '');
  return (
    <article className="seven-directory-card">
      {listing.imageUrl && !imageFailed ? (
        <a
          className="seven-directory-image-link"
          href={listing.sourceUrl}
          target="_blank"
          rel="noreferrer noopener"
          aria-label={`View ${listing.name} at its source website`}
        >
          <img
            src={listing.imageUrl}
            alt={`${listing.name} in ${listing.city}, ${listing.state}`}
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
          />
        </a>
      ) : (
        <div className="seven-directory-image-link seven-business-directory-photo-placeholder" role="img" aria-label={`Original ${listing.name} photos are being added`}>
          <span>{imageFailed ? 'Property image unavailable — contact the hotel for its latest gallery' : 'Property photos being added'}</span>
        </div>
      )}
      <div className="seven-directory-card-body">
        <div className="seven-directory-card-meta">
          <span>{categoryLabel[listing.kind]}</span>
          <span>{listing.bookingMode === 'EXTERNAL' ? 'External booking available' : 'Directory listing'}</span>
        </div>
        <h3>{listing.name}</h3>
        <p className="seven-directory-location">
          {listing.city}, {listing.state}
        </p>
        {listing.area && <p className="seven-directory-area">{listing.area}</p>}
        <p className="seven-directory-description">{listing.description}</p>
        <p className={"seven-directory-source-freshness" + (sourceFreshness.stale ? " is-stale" : "")}>
          <strong>{sourceFreshness.stale ? "Source verification overdue. " : "Source verification. "}</strong>
          {sourceFreshness.label}. {sourceFreshness.stale
            ? "This is a directory reference, not a current confirmation. Verify details directly with the venue."
            : "Confirm current details directly with the venue."}
        </p>
        <OfflineSaveButton listing={listing} />
        {/^https?:\/\//i.test(listing.sourceUrl) && (
          <a
            className="seven-directory-source-link"
            href={listing.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            View source listing <span aria-hidden="true">↗</span>
          </a>
        )}
        {listing.imageSourceUrl && (
          <a
            className="seven-directory-photo-credit"
            href={listing.imageSourceUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            Photo: {listing.imageSourceName}
          </a>
        )}
        {listing.facilityHighlights && (
          <section className="seven-directory-facilities" aria-label={`${listing.name} facilities`}>
            <h4>Facilities and experiences</h4>
            <ul>{listing.facilityHighlights.map((facility) => <li key={facility}>{facility}</li>)}</ul>
          </section>
        )}
        {(listing.mission || listing.vision) && (
          <section className="seven-directory-purpose" aria-label={`${listing.name} mission and vision`}>
            {listing.mission && <p><strong>Our mission</strong>{listing.mission}</p>}
            {listing.vision && <p><strong>Our vision</strong>{listing.vision}</p>}
          </section>
        )}
        {listing.publishedRateNotes && (
          <section className="seven-directory-rate-notes" aria-label="Published third-party rate references">
            <p className="public-eyebrow">Published rate references · not live quotes</p>
            <p className="seven-directory-rate-warning">
              These are published reference prices, not live quotes or date-specific availability. Confirm the final total and cancellation terms with the property before paying.
            </p>
            <ul>
              {listing.publishedRateNotes.map((note) => (
                <li key={`${note.source}:${note.roomType}`}>
                  <span><strong>{note.roomType}</strong>{note.description && <small>{note.description}</small>}<small>{note.source}</small></span>
                  <span className="seven-directory-rate-booking"><strong>{note.rate}</strong>{listing.bookingMode === 'EXTERNAL' && roomBookingPhone && (
                    <a className="btn btn-secondary" href={'https://wa.me/' + roomBookingPhone + '?text=' + encodeURIComponent('Hello Merry Spill, I found you on 7EVEN and would like to book the ' + note.roomType + ' at the published price ' + note.rate + '. Please confirm availability for my dates, the final total, and payment instructions.')} target="_blank" rel="noopener noreferrer">Book this room</a>
                  )}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {listing.externalListings && (
          <nav className="seven-directory-external-links" aria-label="Other booking and source listings">
            {listing.externalListings.map((source) => (
              <a key={source.url} href={source.url} target="_blank" rel="noreferrer noopener">
                {source.label} <span aria-hidden="true">↗</span>
              </a>
            ))}
          </nav>
        )}

        {listing.galleryImageUrls && listing.galleryImageUrls.length > 1 && (
          <div className="seven-business-photo-thumbnails" role="group" aria-label={`${listing.name} additional property photos`}>
            {listing.galleryImageUrls.slice(1, 4).map((url, index) => (
              <img key={url} src={url} alt={`${listing.name} property view ${index + 2}`} loading="lazy" decoding="async" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
            ))}
          </div>
        )}
        <BusinessBookingActions business={{
          name: listing.name,
          contactPhone: listing.contactPhone,
          contactWhatsapp: listing.contactWhatsapp,
          contactEmail: listing.contactEmail,
          websiteContactEmail: listing.websiteContactEmail,
          websiteUrl: listing.websiteUrl,
          officialBookingUrl: listing.officialBookingUrl,
          officialRoomsUrl: listing.officialRoomsUrl,
          bookingActionLabel: listing.bookingActionLabel,
        }} />
        <p className="seven-directory-disclaimer">{listing.bookingMode === 'EXTERNAL' ? 'External booking: your request opens the hotel’s official WhatsApp booking channel. The hotel confirms room availability, final price, payment instructions, and reservation status directly. This is not an instant 7EVEN inventory confirmation.' : 'Not bookable or payable through 7EVEN yet. Use the official or marketplace booking flow for date-specific rates and payment protections.'}</p>
      </div>
    </article>
  );
}
