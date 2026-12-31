import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8');

const publicShell = source('../../frontend/src/pages/public/PublicShell.tsx');
const landing = source('../../frontend/src/pages/public/LandingPage.tsx');
const explore = source('../../frontend/src/pages/public/ExplorePage.tsx');
const publicStyles = source('../../frontend/src/styles/public.css');
const account = source('../../frontend/src/pages/customer/AccountPage.tsx');
const app = source('../../frontend/src/App.tsx');
const platformApi = source('../../backend/platform/src/app.ts');

test('sample offerings disable the booking and payment flow', () => {
  const bookingPanel = source('../../frontend/src/pages/public/BookingPanel.tsx');
  assert.match(bookingPanel, /if \(offering\.isSample\)/);
  assert.match(bookingPanel, /Booking unavailable/);
  assert.match(bookingPanel, /not verified live inventory/);
  assert.match(bookingPanel, /Dates, room counts, quotes,[\s\S]*?payment are disabled/);
});


test('public navigation retains stays, dining and experiences', () => {
  assert.match(publicShell, /Hotels & stays/);
  assert.match(publicShell, /kind=DINING/);
  assert.match(publicShell, /kind=EXPERIENCE/);
  assert.match(landing, /label: 'Dining'/);
  assert.match(landing, /label: 'Things to do'/);
});

test('explore preserves the selected sector while stay-only search uses AI filters', () => {
  assert.match(explore, /query\.set\('kind', kind\)/);
  assert.match(explore, /next\.set\('kind', kind\)/);
  assert.match(explore, /const isStaySearch = kind === 'STAY'/);
  assert.match(explore, /useApi<ExploreDirectoryResponse>\(directoryPath\)/);
  assert.match(explore, /BusinessDirectoryCard/);
  assert.match(explore, /DirectoryListingCard/);
});

test('empty later explore pages offer a way back without discarding active filters', () => {
  assert.match(explore, /page > 1 \? \(/);
  assert.match(explore, /Previous results/);
  assert.match(explore, /const previous = new URLSearchParams\(params\)/);
  assert.match(explore, /previous\.set\('page', String\(page - 1\)\)/);
});


test('destination input label uses its generated unique input id', () => {
  const locations = source('../../frontend/src/components/LocationFields.tsx');
  assert.match(locations, /const inputId = `\$\{id\}-input`/);
  assert.match(locations, /<label htmlFor=\{inputId\}>Where<\/label>/);
  assert.match(locations, /<input\s+id=\{inputId\}/);
  assert.doesNotMatch(locations, /id="seven-city"|htmlFor="seven-city"/);
});

test('Explore checkout minimum follows check-in and requires at least one night', () => {
  assert.match(explore, /min={startDate \? addCalendarDays\(startDate, 1\) : localDateNow\(\)}/);
  assert.match(explore, /if \(endDate && nextStart && endDate <= nextStart\) setEndDate\(''\)/);
  assert.match(explore, /value={endDate}[\s\S]*?onChange={\(event\) => setEndDate\(event.target.value\)}/);
});

test('Explore redesign keeps all three categories and mobile filters in normal document flow', () => {
  assert.match(explore, /aria-label="Explore categories"/);
  assert.match(explore, /label: 'Hotels & stays'/);
  assert.match(explore, /label: 'Dining'/);
  assert.match(explore, /label: 'Things to do'/);
  assert.match(explore, /aria-controls="explore-filter-form"/);
  assert.match(explore, /filtersOpen \? 'is-open' : ''/);
  assert.match(publicStyles, /\.explore-filters\.is-open\s*\{\s*display:\s*grid;/);
  assert.match(publicStyles, /@media \(max-width: 640px\)/);
});

test('hamburger navigation closes predictably and stays within the mobile viewport', () => {
  assert.match(publicShell, /aria-controls="public-mobile-nav"/);
  assert.match(publicShell, /aria-expanded={open}/);
  assert.match(publicShell, /event\.key === 'Escape'/);
  assert.match(publicShell, /closeOnOutsideClick/);
  assert.match(publicShell, /\[location\.pathname, location\.search\]/);
  assert.match(publicStyles, /\.public-mobile-nav\s*\{[\s\S]*?box-shadow/);
  assert.match(publicStyles, /@media \(max-width: 600px\)/);
  assert.match(publicStyles, /max-height: min\(70vh, 32rem\)/);
});

test('public directory renders canonical business profiles separately from booking inventory', () => {
  assert.match(app, /path="\/directory" element={<DirectoryPage \/>}/);
  assert.doesNotMatch(landing, /Browse demo properties|demo-catalog-entry|\/demo\/hotels/);
  assert.match(landing, /to=\{kind === 'ALL' \? '\/directory' : `\/directory\?kind=\$\{kind\}`\}/);
  const directoryPage = source('../../frontend/src/pages/public/DirectoryPage.tsx');
  const businessCard = source('../../frontend/src/pages/public/BusinessDirectoryCard.tsx');
  const platform = source('../../backend/platform/src/app.ts');
  const routeStart = platform.indexOf("route('get', '/directory'");
  const routeEnd = platform.indexOf("route('get', '/locations'", routeStart);
  const directoryRoute = platform.slice(routeStart, routeEnd);
  assert.match(directoryRoute, /ws\.workflow_state_code = 'APPROVED'/);
  assert.match(directoryRoute, /b\.details->>'isSample' IS DISTINCT FROM 'true'/);
  assert.match(directoryRoute, /businessesTotal/);
  assert.match(directoryRoute, /false AS bookable/);
  assert.match(directoryRoute, /REVIEW_REQUIRED/);
  assert.match(directoryPage, /listing\.kind !== 'STAY'/);
  assert.match(businessCard, /Request through 7EVEN using the button above/);
  assert.match(businessCard, /Property evidence requires review/);
});

test('business directory cards expose working contact-to-book actions without implying instant 7EVEN inventory', () => {
  const actions = source('../../frontend/src/pages/public/BusinessBookingActions.tsx');
  const directory = source('../../frontend/src/lib/nigeriaDirectory.ts');
  const businessCard = source('../../frontend/src/pages/public/BusinessDirectoryCard.tsx');
  const listingCard = source('../../frontend/src/pages/public/DirectoryListingCard.tsx');
  assert.match(actions, /Request booking with 7EVEN/);
  assert.match(actions, /booking-requests/);
  assert.doesNotMatch(actions, /WhatsApp to book|Call to book|Email booking request|Book on official website/);
  assert.match(actions, /idempotencyKey: crypto\.randomUUID\(\)/);
  assert.match(businessCard, /BusinessBookingActions/);
  assert.match(listingCard, /BusinessBookingActions/);
  assert.match(directory, /Merry Spill Hotel and Apartment/);
  assert.match(directory, /merryspillhotelandapartment@gmail\.com/);
  assert.match(directory, /\+234 913 080 5610/);
  assert.match(directory, /Classic Standard Room/);
  assert.match(directory, /Presidential Apartment/);
  assert.match(directory, /bookingMode: 'EXTERNAL'/);
  assert.match(directory, /bookable: true/);
  assert.match(directory, /galleryImageUrls/);
  assert.match(directory, /https:\/\/wa\.me\/2349130805610/);
  assert.match(actions, /saved securely in 7EVEN/);
  assert.match(listingCard, /Request through 7EVEN/);
  assert.match(listingCard, /Request this room/);
  assert.match(listingCard, /note\.roomType/);
  assert.match(listingCard, /Your request is stored in 7EVEN/);
  assert.match(directory, /name: 'First Bar'/);
  assert.match(directory, /kind: 'DINING'/);
  assert.doesNotMatch(directory, /First Star Hotel|partner-first-star-hotel/);
});

test('published offering cards have explicit booking CTAs and the loader slowly draws one seasonal 7 mark', () => {
  const ui = source('../../frontend/src/components/ui.tsx');
  const loaderStyles = source('../../frontend/src/styles/brand-intro.css');
  const intro = source('../../frontend/src/components/BrandIntro.tsx');
  assert.ok(ui.includes('offering-booking-cta'));
  assert.ok(ui.includes('seven-loading-draw'));
  assert.ok(ui.includes('<Brand compact />'));
  assert.equal(ui.includes('seven-loading-stack'), false);
  assert.equal(ui.includes('seven-loading-spinner'), false);
  assert.ok(loaderStyles.includes('seven-logo-trace 5.2s'));
  assert.ok(loaderStyles.includes('var(--season-accent)'));
  assert.ok(loaderStyles.includes('prefers-reduced-motion'));
  assert.ok(intro.includes('window.setTimeout(dismiss, 5600)'));
});

test('customer wallet, benefits and exchange routes expose existing reward operations', () => {
  assert.ok(app.includes('path="/app/points" element={<AccountPage tab="wallet" />}'));
  assert.ok(app.includes('path="/app/benefits" element={<AccountPage tab="benefits" />}'));
  assert.ok(app.includes('path="/app/exchange" element={<AccountPage tab="exchange" />}'));
  assert.ok(account.includes("useApi<Reward[]>(user && tab === 'wallet' ? '/rewards' : null)"));
  assert.ok(account.includes("api('/trades'"));
});

test('customer account navigation exposes every page with a matching icon and mobile-friendly labels', () => {
  for (const value of ['profile', 'bookings', 'wallet', 'benefits', 'exchange', 'activity']) {
    assert.ok(account.includes(`value: '${value}'`));
  }
  for (const icon of ['CircleUserRound', 'CalendarDays', 'Coins', 'Gift', 'Repeat2', 'Bell']) {
    assert.ok(account.includes(icon));
  }
  assert.ok(account.includes('Points & wallet'));
  assert.ok(account.includes('Points are earned after an eligible booking is completed'));
  assert.ok(account.includes('does not exchange cash, foreign currency or cryptocurrency'));
  assert.ok(app.includes('path="/app/wallet" element={<AccountPage tab="wallet" />}'));
  const customerStyles = source('../../frontend/src/styles/customer.css');
  assert.match(customerStyles, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(customerStyles, /customer-tabs a:focus-visible/);
});

test('stay search room limit matches the reservation API maximum', () => {
  assert.match(explore, /id="explore-rooms"[\s\S]*?max=\{20\}/);
  const stayBooking = source('../../backend/platform/src/stayBooking.ts');
  assert.match(stayBooking, /rooms: z\.number\(\)\.int\(\)\.min\(1\)\.max\(20\)/);
});

test('checkout shows service fees separately when the quote includes one', () => {
  const bookingPanel = source('../../frontend/src/pages/public/BookingPanel.tsx');
  assert.match(bookingPanel, /quote\.price\.serviceMinor !== '0'/);
  assert.match(bookingPanel, /<dt>\{pcm \? 'Service charge' : 'Service fee'\}<\/dt>[\s\S]*?<Money minor={quote\.price\.serviceMinor} \/>/);
  assert.match(bookingPanel, /<dt>\{pcm \? 'Total' : 'Total'\}<\/dt>[\s\S]*?<Money minor={quote\.price\.totalMinor} \/>/);
});

test('sample offerings never present illustrative prices as bookable rates', () => {
  const ui = source('../../frontend/src/components/ui.tsx');
  assert.match(ui, /offering\.isSample \? \([\s\S]*?Illustrative listing only\. This place is not available to book through 7even\./);
  assert.match(ui, /: \([\s\S]*?<Money minor={offering\.priceMinor} \/>/);
});


test('7EVEN powered-by-āprən watermark is global, decorative and does not intercept page interaction', () => {
  assert.match(app, /className="apren-watermark" aria-hidden="true"/);
  assert.doesNotMatch(app, /7EVEN · powered by āprən/);
  assert.match(source('../../frontend/src/styles/global.css'), /data:image\/svg\+xml,[^\"]*7EVEN%20%C2%B7%20%C4%81pr%C9%99n/);
  assert.match(source('../../frontend/src/styles/global.css'), /\.apren-watermark\s*\{[\s\S]*?position:\s*fixed/);
  assert.match(source('../../frontend/src/styles/global.css'), /pointer-events:\s*none/);
});


test('failed city loading exposes one retry control instead of duplicate retry actions', () => {
  const locations = source('../../frontend/src/components/LocationFields.tsx');
  assert.match(locations, /<ErrorNotice[\s\S]*?retry=\{\(\) => setAttempt\(\(value\) => value \+ 1\)\}/);
  assert.doesNotMatch(locations, /className="location-retry"|Reload cities/);
});


test('Google Maps proof of concept is lazy, key-gated, and does not fabricate property markers', () => {
  const mapScene = source('../../frontend/src/components/GoogleMapsScene.tsx');
  assert.match(mapScene, /VITE_GOOGLE_MAPS_API_KEY/);
  assert.match(mapScene, /IntersectionObserver/);
  assert.match(mapScene, /Property pins will appear only when 7even has verified coordinates/);
  assert.match(mapScene, /does not request your location or change search, booking, or payment state/);
  assert.doesNotMatch(mapScene, /new google\.maps\.Marker/);
  assert.doesNotMatch(explore, /GoogleMapsScene/);
});


test('virtual pilot scene remains dormant on Explore and respects reduced motion when reused', () => {
  const pilot = source('../../frontend/src/components/ScrollPilotScene.tsx');
  const styles = source('../../frontend/src/styles/scroll-pilot-scene.css');
  assert.doesNotMatch(explore, /ScrollPilotScene/);
  assert.match(styles, /position: sticky/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
  assert.match(styles, /\.seven-pilot-avatar \{ animation: none !important; \}/);
  assert.match(pilot, /No booking action is triggered/);
  assert.match(pilot, /aria-hidden="true"/);
  assert.match(pilot, /className="seven-pilot-portrait"/);
  assert.match(pilot, /linearGradient id="pilot-skin"/);
  assert.match(pilot, /pattern id="pilot-coils"/);
  assert.match(pilot, /linearGradient id="pilot-jacket"/);
  assert.match(pilot, /className="seven-pilot-head"/);
  assert.match(pilot, /className="seven-pilot-eyes"/);
  assert.match(pilot, /className="seven-pilot-mouth"/);
  assert.match(styles, /\.seven-pilot-avatar\.is-speaking \.seven-pilot-mouth/);
});


test('Naija Pidgin preference is shared across public pages and respects account preference', () => {
  const language = source('../../frontend/src/lib/sevenLanguage.ts');
  const profile = source('../../frontend/src/pages/customer/ProfileView.tsx');
  assert.match(language, /7even-language-style/);
  assert.match(language, /7even-language-change/);
  assert.match(publicShell, /useSevenLanguage/);
  assert.match(publicShell, /user\?\.profileDetails\?\.preferredLanguage/);
  assert.match(landing, /7even-language-change/);
  assert.match(explore, /useSevenLanguage/);
  assert.match(account, /useSevenLanguage/);
  assert.match(profile, /preferredLanguage/);
  assert.match(profile, /Naija Pidgin/);
});

test('Naija Pidgin keeps verified availability and payment wording explicit', () => {
  assert.match(explore, /Confirm room availability, final price and capacity before you book/);
  assert.match(explore, /Only verified 7even stays/);
});


test('Naija Pidgin reaches hotel detail, booking, sign-in, profile and customer updates', () => {
  const languageHook = /useSevenLanguage/;
  const offering = source('../../frontend/src/pages/public/OfferingPage.tsx');
  const bookingPanel = source('../../frontend/src/pages/public/BookingPanel.tsx');
  const auth = source('../../frontend/src/pages/public/AuthPage.tsx');
  const profile = source('../../frontend/src/pages/customer/ProfileView.tsx');
  const updates = source('../../frontend/src/pages/customer/ActivityView.tsx');
  const bookings = source('../../frontend/src/pages/customer/BookingList.tsx');
  for (const page of [offering, bookingPanel, auth, profile, updates, bookings]) {
    assert.match(page, languageHook);
    assert.match(page, /const pcm =/);
  }
  assert.match(bookingPanel, /When you go enter/);
  assert.match(profile, /preferredLanguage/);
  assert.match(updates, /Mark as read/);
  assert.match(bookings, /payment and availability/);
});


test('Pidgin booking panel uses distinct customer-facing copy and preserves payment verification', () => {
  const bookingPanel = source('../../frontend/src/pages/public/BookingPanel.tsx');
  assert.match(bookingPanel, /How many rooms\?/);
  assert.match(bookingPanel, /How many people\?/);
  assert.match(bookingPanel, /Wetin you go pay/);
  assert.match(bookingPanel, /We dey verify payment securely/);
  assert.match(bookingPanel, /We go confirm your booking after payment don verify/);
  assert.match(bookingPanel, /this booking no confirm until 7even verify my payment/);
  assert.match(bookingPanel, /cancellation rule/);
  assert.doesNotMatch(bookingPanel, /pcm \? 'Rooms' : 'Rooms'/);
  assert.doesNotMatch(bookingPanel, /pcm \? 'Your price' : 'Your price'/);
});

test('Pidgin hotel details explain cancellation, payment verification and eligible points', () => {
  const offering = source('../../frontend/src/pages/public/OfferingPage.tsx');
  assert.match(offering, /Wetin you suppose know before booking/);
  assert.match(offering, /payment provider don verify the payment/);
  assert.match(offering, /business own policy/);
  assert.match(offering, /bookings wey qualify after dem complete/);
});

test('language preference synchronizes across browser tabs through the storage event', () => {
  const language = source('../../frontend/src/lib/sevenLanguage.ts');
  assert.match(language, /addEventListener\('storage', syncFromStorage\)/);
  assert.match(language, /event\.key !== '7even-language-style'/);
  assert.match(language, /event\.newValue === 'pcm' \? 'pcm' : 'en'/);
  assert.match(language, /removeEventListener\('storage', syncFromStorage\)/);
});


test('Pidgin booking and payment dialog localize customer actions without changing payment routing', () => {
  const bookingPanel = source('../../frontend/src/pages/public/BookingPanel.tsx');
  const paymentDialog = source('../../frontend/src/components/PaymentMethodDialog.tsx');
  const offering = source('../../frontend/src/pages/public/OfferingPage.tsx');
  assert.match(bookingPanel, /Sign in make you see the full price/);
  assert.match(bookingPanel, /We dey check am/);
  assert.match(paymentDialog, /useSevenLanguage/);
  assert.match(paymentDialog, /How you wan pay/);
  assert.match(paymentDialog, /Card or bank transfer/);
  assert.match(paymentDialog, /We go confirm your reservation only after server don verify payment/);
  assert.match(paymentDialog, /Continue make payment/);
  assert.match(paymentDialog, /openCheckout\(checkout, navigate\)/);
  assert.match(paymentDialog, /payments\/\$\{options\.existingPaymentId\}\/checkout/);
  assert.match(offering, /Make you enjoy your stay/);
  assert.match(offering, /Where the place dey/);
});


test('virtual pilot audio is user-initiated, captioned, language-aware and stoppable', () => {
  const pilot = source('../../frontend/src/components/ScrollPilotScene.tsx');
  assert.match(pilot, /useSevenLanguage/);
  assert.match(pilot, /PILOT_VOICE_TRACKS/);
  assert.match(pilot, /primary-en-ng\.mp3/);
  assert.match(pilot, /primary-pcm-ng\.mp3/);
  assert.match(pilot, /ref=\{audioRef\}/);
  assert.match(pilot, /onCanPlay=/);
  assert.match(pilot, /onError=/);
  assert.doesNotMatch(pilot, /SpeechSynthesisUtterance|speechSynthesis/);
  assert.match(pilot, /onClick={playPilot}/);
  assert.match(pilot, /onClick={pausePilot}/);
  assert.match(pilot, /aria-live="polite"/);
  assert.match(pilot, /No booking action is triggered/);
  assert.match(pilot, /function resumePilot\(\)/);
  assert.match(pilot, /function mutePilot\(\)/);
  assert.match(pilot, /function replayPilot\(\)/);
  assert.match(pilot, /return \(\) => \{\s*audio\.pause\(\);/);
});

test('7even install page explains PWA installation without claiming app-store availability', () => {
  const appSource = source('../../frontend/src/App.tsx');
  const shellSource = source('../../frontend/src/pages/public/PublicShell.tsx');
  assert.match(appSource, /path="\/install"/);
  assert.match(appSource, /beforeinstallprompt/);
  assert.match(appSource, /Add to Home Screen/);
  assert.match(appSource, /not a Play Store or Apple App Store download/);
  assert.match(shellSource, /to="\/install"/);
});

test('failed Google Maps script is cleaned up so a later mount can retry', () => {
  const mapScene = source('../../frontend/src/components/GoogleMapsScene.tsx');
  assert.match(mapScene, /function fail\(error: Error\)[\s\S]*?script\.remove\(\)/);
  assert.match(mapScene, /timeoutId = window\.setTimeout\([\s\S]*?Google Maps took too long to load/);
  assert.match(mapScene, /script\.removeEventListener\('load', finish\)/);
  assert.match(mapScene, /script\.removeEventListener\('error', handleError\)/);
});

test('migration ledger RLS remains restricted to the two existing server roles', () => {
  const migration = source('../../database/migrations/030_enable_rls_for_migrations_table.sql');
  assert.match(migration, /ALTER TABLE seven\.migrations ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /FOR ALL TO seven_app/);
  assert.match(migration, /FOR SELECT TO seven_readonly/);
  assert.doesNotMatch(migration, /TO anon|TO authenticated/);
});

test('Explore surfaces approved directory profiles and source-backed dining and experience listings without enabling bookings', () => {
  assert.match(explore, /\/directory\?kind=/);
  assert.match(explore, /offering\.businessId === profile\.id/);
  assert.match(explore, /sevenPartnerDirectoryListings/);
  assert.match(explore, /const candidates = nearbySearch\s*\?\s*\[\]\s*:\s*kind === 'STAY'\s*\?\s*sevenPartnerDirectoryListings/);
  assert.match(explore, /listing\.kind !== kind/);
  assert.match(explore, /BusinessDirectoryCard key=\{profile\.id\}/);
  assert.match(explore, /DirectoryListingCard key=\{listing\.id\}/);
  assert.match(explore, /directoryProfiles\.length === 0 && directoryListings\.length === 0/);
  const businessCard = source('../../frontend/src/pages/public/BusinessDirectoryCard.tsx');
  const listingCard = source('../../frontend/src/pages/public/DirectoryListingCard.tsx');
  assert.match(businessCard, /Directory only/);
  assert.match(businessCard, /Property evidence requires review/);
  assert.match(businessCard, /Request through 7EVEN using the button above/);
  assert.match(listingCard, /Request through 7EVEN/);
});

test('hotel candidate scan binds its batch limit as PostgreSQL bigint', () => {
  assert.ok(platformApi.includes('LIMIT $6::bigint'));
});

test('business name search exposes debounced external suggestions with keyboard and empty states', () => {
  const explore = source('../../frontend/src/pages/public/ExplorePage.tsx');
  const combobox = source('../../frontend/src/pages/public/BusinessNameCombobox.tsx');
  const styles = source('../../frontend/src/styles/public.css');
  assert.match(explore, /BusinessNameCombobox/);
  assert.ok(combobox.includes('/discovery/search'));
  assert.ok(combobox.includes('new AbortController()'));
  assert.ok(combobox.includes('aria-autocomplete="list"'));
  assert.ok(combobox.includes('aria-expanded={open && query.length >= 2}'));
  assert.ok(combobox.includes('aria-busy={loading}'));
  assert.ok(combobox.includes("event.key === 'ArrowDown'"));
  assert.ok(combobox.includes("event.key === 'ArrowUp'"));
  assert.ok(combobox.includes("event.key === 'Escape'"));
  assert.ok(combobox.includes('role="listbox"'));
  assert.ok(combobox.includes('role="option"'));
  assert.ok(combobox.includes('No matching places found'));
  assert.ok(combobox.includes('Searching business names'));
  assert.ok(combobox.includes('not a 7EVEN listing'));
  assert.ok(styles.includes('.explore-business-suggestions'));
});
test('customer bookings support mobile search and lifecycle filters without hiding reservation actions', () => {
  const bookings = source('../../frontend/src/pages/customer/BookingList.tsx');
  assert.match(bookings, /type BookingFilter = 'ALL' \| 'UPCOMING' \| 'PAST' \| 'CANCELLED'/);
  assert.match(bookings, /aria-pressed={filter === value}/);
  assert.match(bookings, /reservation\.reference/);
  assert.match(bookings, /reservation\.endDate \?\? reservation\.startDate/);
  assert.match(bookings, /visibleReservations\.map/);
  assert.match(bookings, /Continue to payment/);
  assert.match(bookings, /Cancel booking/);
  const styles = source('../../frontend/src/styles/customer.css');
  assert.match(styles, /\.customer-booking-tools/);
  assert.match(styles, /@media \(max-width: 600px\)[\s\S]*?\.customer-booking-tools/);
});

test('payment submission uses a synchronous ref lock to prevent rapid duplicate checkout requests', () => {
  const dialog = source('../../frontend/src/components/PaymentMethodDialog.tsx');
  assert.match(dialog, /const submitting = useRef\(false\)/);
  assert.match(dialog, /if \(!options \|\| submitting\.current\) return/);
  assert.match(dialog, /submitting\.current = true/);
  assert.match(dialog, /submitting\.current = false/);
});


test('hotel booking room count matches the stay quote API maximum', () => {
  const bookingPanel = source('../../frontend/src/pages/public/BookingPanel.tsx');
  const stayBooking = source('../../backend/platform/src/stayBooking.ts');
  assert.match(bookingPanel, /const maxQuantity = offering\.kind === 'STAY'[\s\S]*?Math\.min\(20, offering\.capacity\)/);
  assert.match(bookingPanel, /requestedRooms <= maxQuantity/);
  assert.match(bookingPanel, /max=\{maxQuantity\}/);
  assert.match(bookingPanel, /Up to \$\{maxQuantity\} per reservation/);
  assert.match(stayBooking, /rooms: z\.number\(\)\.int\(\)\.min\(1\)\.max\(20\)/);
});


test('directory booking requests persist, remain separate from reservations, and are visible to customers and platform operations', () => {
  const migration = source('../../database/migrations/052_booking_requests.sql');
  const routes = source('../../backend/platform/src/bookingRequests.ts');
  const account = source('../../frontend/src/pages/customer/AccountPage.tsx');
  const admin = source('../../frontend/src/pages/workspace/AdminBookingRequests.tsx');
  assert.match(migration, /CREATE TABLE seven\.booking_requests/);
  assert.match(migration, /Persisted customer booking enquiries\. These are not reservations, inventory holds, payment intents, or confirmed bookings/);
  assert.match(routes, /INSERT INTO seven\.booking_requests/);
  assert.match(routes, /api\/me\/booking-requests/);
  assert.match(routes, /api\/admin\/booking-requests/);
  assert.match(routes, /booking_request\.submitted/);
  assert.match(account, /Your booking requests/);
  assert.match(admin, /Accepting a request here does not create a reservation/);
});
