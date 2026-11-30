import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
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
  const imageUrls = [...new Set([listing.imageUrl, ...(listing.galleryImageUrls ?? [])].filter(Boolean))];
  const [activeImage, setActiveImage] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const availableImages = imageUrls.filter((url) => !failedImages.includes(url));
  const selectedImageIndex = Math.min(activeImage, Math.max(0, availableImages.length - 1));
  const selectedImage = availableImages[selectedImageIndex];
  const rates = listing.publishedRateNotes ?? [];
  const leadRate = rates[0];
  const rateSummary = rates.length > 1
    ? `${rates[0]?.rate} – ${rates[rates.length - 1]?.rate}`
    : leadRate?.rate;

  return (
    <article className="seven-directory-card">
      {selectedImage ? (
        <div
          className="seven-directory-gallery"
          onTouchStart={(event) => { touchStartX.current = event.changedTouches[0]?.clientX ?? null; }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            const end = event.changedTouches[0]?.clientX;
            touchStartX.current = null;
            if (start === null || end === undefined || availableImages.length < 2) return;
            const distance = end - start;
            if (Math.abs(distance) < 40) return;
            setActiveImage((current) => (current + (distance < 0 ? 1 : -1) + availableImages.length) % availableImages.length);
          }}
        >
          <a
            className="seven-directory-image-link"
            href={listing.imageSourceUrl || listing.sourceUrl || selectedImage}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`View ${listing.name} property photo at its source`}
          >
            <img
              src={selectedImage}
              alt={`${listing.name} in ${listing.city}, ${listing.state}`}
              loading="lazy"
              decoding="async"
              onError={() => {
                setFailedImages((current) => [...current, selectedImage]);
                setActiveImage(0);
              }}
            />
          </a>
          {availableImages.length > 1 && (
            <>
              <button
                type="button"
                className="seven-directory-gallery-arrow is-previous"
                aria-label={`Previous ${listing.name} photo`}
                onClick={() => setActiveImage((current) => (current - 1 + availableImages.length) % availableImages.length)}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="seven-directory-gallery-arrow is-next"
                aria-label={`Next ${listing.name} photo`}
                onClick={() => setActiveImage((current) => (current + 1) % availableImages.length)}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
              <span className="seven-directory-gallery-count" aria-live="polite">
                {selectedImageIndex + 1} / {availableImages.length}
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="seven-directory-image-link seven-business-directory-photo-placeholder" role="img" aria-label={`Original ${listing.name} photos are not available in the 7EVEN gallery yet`}>
          <span>Official property photos will appear here when supplied</span>
        </div>
      )}
      <div className="seven-directory-card-body">
        <div className="seven-directory-card-meta">
          <span>{categoryLabel[listing.kind]}</span>
          <span>Request through 7EVEN</span>
        </div>
        <h3>{listing.name}</h3>
        <p className="seven-directory-location">{listing.city}, {listing.state}</p>
        {listing.area && <p className="seven-directory-area">{listing.area}</p>}
        {leadRate && (
          <div className="seven-directory-price-summary">
            <span>Published price range</span>
            <strong>{rateSummary}</strong>
            <small>{rates.length > 1 ? `${rates.length} room types listed · confirm the final quote with the hotel` : 'Partner-provided reference · confirm the final quote with the hotel'}</small>
          </div>
        )}
        <p className="seven-directory-description">{listing.description}</p>
        <p className={"seven-directory-source-freshness" + (sourceFreshness.stale ? " is-stale" : "")}>
          <strong>{sourceFreshness.stale ? "Source verification overdue. " : "Source verification. "}</strong>
          {sourceFreshness.label}. {sourceFreshness.stale
            ? "This is a directory reference, not a current confirmation. Verify details directly with the venue."
            : "Confirm current details directly with the venue."}
        </p>
        <OfflineSaveButton listing={listing} />
        {/^https?:\/\//i.test(listing.sourceUrl) && (
          <a className="seven-directory-source-link" href={listing.sourceUrl} target="_blank" rel="noreferrer noopener">
            View source listing <span aria-hidden="true">↗</span>
          </a>
        )}
        {listing.imageSourceUrl && (
          <a className="seven-directory-photo-credit" href={listing.imageSourceUrl} target="_blank" rel="noreferrer noopener">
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
        {rates.length > 0 && (
          <section className="seven-directory-rate-notes" aria-label="Published room rate references">
            <p className="public-eyebrow">Published room rates · not live quotes</p>
            <p className="seven-directory-rate-warning">
              These are published or partner-provided reference prices, not date-specific quotes or live availability. The hotel must confirm the final total, room availability, and terms before payment.
            </p>
            <ul>
              {rates.map((note) => (
                <li key={`${note.source}:${note.roomType}`}>
                  <span><strong>{note.roomType}</strong>{note.description && <small>{note.description}</small>}<small>{note.source}</small></span>
                  <span className="seven-directory-rate-booking">
                    <strong>{note.rate}</strong>
                    <a className="btn btn-secondary" href={`#seven-booking-request-${listing.id}`}>Request this room</a>
                  </span>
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
        <div id={`seven-booking-request-${listing.id}`}>
          <BusinessBookingActions business={{
            id: listing.id,
            name: listing.name,
            category: listing.kind,
            city: listing.city,
            state: listing.state,
            websiteUrl: listing.websiteUrl,
            officialRoomsUrl: listing.officialRoomsUrl,
          }} />
        </div>
        <p className="seven-directory-disclaimer">Your request is stored in 7EVEN for follow-up. The business must confirm availability, final price, and terms before payment; submitting a request does not confirm a reservation.</p>
      </div>
    </article>
  );
}
