import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOfficialFestivalSchedule } from '../../backend/platform/src/officialFestivalSchedule.ts';

test('parses organiser event titles, dates, venues, descriptions and official artwork', () => {
  const html = `
    <title>Flagship Events | Ibom Christmas Festival</title>
    <article>
      <img src="/media/opening.jpg" alt="Opening poster">
      <p>30 Nov 2026</p><p>Time to be announced</p><h3>Opening Ceremony</h3>
      <p>Ibom Christmas Unplugged opens with a Carnival Street Party.</p><p>Unity Park</p>
    </article>
    <article>
      <img src="https://ibomfest.akwaibomstate.gov.ng/media/carols.jpg">
      <p>18 Dec 2026</p><h3>Akwa Ibom Christmas Carols Festival</h3>
      <p>Choirs gather for Peace on Earth.</p><p>Amphitheatre, Unity Park, Uyo</p>
    </article>`;
  const events = parseOfficialFestivalSchedule(html);
  assert.equal(events.length, 2);
  assert.ok(events[0]);
  assert.ok(events[1]);
  assert.equal(events[0].date, '2026-11-30');
  assert.equal(events[0].title, 'Opening Ceremony');
  assert.equal(events[0].image, 'https://ibomfest.akwaibomstate.gov.ng/media/opening.jpg');
  assert.equal(events[1].date, '2026-12-18');
  assert.equal(events[1].title, 'Akwa Ibom Christmas Carols Festival');
  assert.equal(events[1].description, 'Choirs gather for Peace on Earth.');
  assert.equal(events[1].venue, 'Amphitheatre, Unity Park, Uyo');
  assert.equal(events[1].image, 'https://ibomfest.akwaibomstate.gov.ng/media/carols.jpg');
});

test('rejects unrelated image hosts and ignores headings without event dates', () => {
  const html = `
    <article><img src="https://evil.example/poster.jpg"><p>30 Nov 2026</p><h3>Opening Ceremony</h3></article>
    <h2>Flagship Events</h2>`;
  const events = parseOfficialFestivalSchedule(html);
  assert.equal(events.length, 1);
  assert.ok(events[0]);
  assert.equal(events[0].image, null);
});
