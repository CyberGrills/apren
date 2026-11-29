const SOURCE_URL = 'https://ibomfest.akwaibomstate.gov.ng/schedule';
const SOURCE_ORIGIN = new URL(SOURCE_URL).origin;

export type OfficialFestivalEvent = {
  date: string;
  title: string;
  description: string;
  venue: string;
  time: string | null;
  image: string | null;
  sourceUrl: string;
};

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, number: string) => String.fromCodePoint(Number(number)));
}

function plainText(value: string): string {
  return decodeHtml(value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function absoluteAsset(value: string): string | null {
  const cleaned = decodeHtml(value.trim());
  if (!cleaned || cleaned.startsWith('data:')) return null;
  try {
    const url = new URL(cleaned, SOURCE_ORIGIN);
    return url.protocol === 'https:' && url.hostname === 'ibomfest.akwaibomstate.gov.ng'
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function isoDate(value: string): string | null {
  const match = value.match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(20\d{2})\b/i);
  if (!match) return null;
  const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const month = months.indexOf(match[2].toLowerCase()) + 1;
  return month ? `${match[3]}-${String(month).padStart(2, '0')}-${match[1].padStart(2, '0')}` : null;
}

export function parseOfficialFestivalSchedule(html: string): OfficialFestivalEvent[] {
  const events: OfficialFestivalEvent[] = [];
  const heading = /<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi;
  for (const match of html.matchAll(heading)) {
    const title = plainText(match[1]);
    if (!title || /flagship events|ibom christmas unplugged/i.test(title)) continue;
    const start = Math.max(0, (match.index ?? 0) - 2600);
    const end = Math.min(html.length, (match.index ?? 0) + match[0].length + 1800);
    const context = html.slice(start, end);
    const text = plainText(context);
    const dateMatch = text.match(/\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+20\d{2}\b/i);
    const date = dateMatch ? isoDate(dateMatch[0]) : null;
    if (!date) continue;
    const titleIndex = text.toLowerCase().lastIndexOf(title.toLowerCase());
    const beforeTitle = titleIndex >= 0 ? text.slice(Math.max(0, titleIndex - 900), titleIndex) : text;
    const afterTitle = titleIndex >= 0 ? text.slice(titleIndex + title.length, titleIndex + title.length + 900) : text;
    const description = afterTitle.split(/Add to My Plan|Time to be announced|Flagship/)[0].trim().slice(0, 700);
    const venueMatch = afterTitle.match(/\b(?:Unity Park|Amphitheatre[^.]{0,100}|Arise Palm[^.]{0,140})/i);
    const timeMatch = afterTitle.match(/\b(?:\d{1,2}(?::\d{2})?\s?(?:AM|PM))\b/i);
    const imageMatch = context.match(/<(?:img|source)\b[^>]*(?:src|srcset)=["']([^"'\s,]+)["'][^>]*>/i);
    const image = imageMatch ? absoluteAsset(imageMatch[1]) : null;
    events.push({
      date,
      title,
      description: description || 'Event details published by the official festival programme.',
      venue: venueMatch ? plainText(venueMatch[0]) : 'See official programme',
      time: timeMatch?.[0] ?? null,
      image,
      sourceUrl: SOURCE_URL,
    });
  }
  return events.filter((event, index, all) =>
    all.findIndex((candidate) => candidate.date === event.date && candidate.title === event.title) === index,
  );
}

export async function getOfficialFestivalSchedule(fetcher: typeof fetch = fetch) {
  const response = await fetcher(SOURCE_URL, {
    headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': '7EVEN-Events-Indexer/1.0 (+https://apren.vercel.app)' },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`Official festival source returned HTTP ${response.status}`);
  const html = await response.text();
  const events = parseOfficialFestivalSchedule(html);
  if (events.length < 5) throw new Error('Official festival schedule structure could not be validated');
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return {
    season: plainText(titleMatch?.[1] ?? 'Official festival programme'),
    sourceUrl: SOURCE_URL,
    fetchedAt: new Date().toISOString(),
    events,
  };
}
