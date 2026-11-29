import { getOfficialFestivalSchedule } from '../../backend/platform/src/officialFestivalSchedule.ts';

type Request = { method?: string };
type Response = {
  setHeader(name: string, value: string): void;
  status(code: number): Response;
  json(body: unknown): unknown;
};

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=3600');
  res.setHeader('Vary', 'Accept-Encoding');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: { code: 'METHOD_NOT_ALLOWED' } });
  }
  try {
    const schedule = await getOfficialFestivalSchedule();
    return res.status(200).json({ data: schedule });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({
      error: {
        code: 'OFFICIAL_EVENT_SOURCE_UNAVAILABLE',
        message: 'The official event programme is temporarily unavailable. Please try again later.',
      },
    });
  }
}
