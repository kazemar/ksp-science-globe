import test from 'node:test';
import assert from 'node:assert/strict';
import { visitUrl } from '../src/visits.js';

const at = (url) => new URL(url);
const SITE = 'https://kazemar.github.io/ksp-science-globe/';

test('visites : seul le site principal compte', () => {
  for (const url of [`${SITE}beta/`, 'http://localhost:8080/', 'http://localhost:8080/ksp-science-globe/', 'https://autre.github.io/ksp-science-globe/']) assert.equal(visitUrl(at(url)), null, url);
  assert.ok(visitUrl(at(SITE)));
});

test("visites : rien du lien partagé ni des paramètres n'est envoyé", () => {
  const sent = new URL(visitUrl(at(`${SITE}?x=secret#Mun&share=1&data=secret`), 'https://forum.kerbalspaceprogram.com/topic/1/?q=secret#secret', 1920));
  assert.deepEqual(Object.fromEntries(sent.searchParams), { p: '/ksp-science-globe/', s: '1920', r: 'https://forum.kerbalspaceprogram.com/topic/1/' });
  assert.ok(!sent.href.includes('secret'));
  assert.equal(new URL(visitUrl(at(SITE), `${SITE}beta/`)).searchParams.has('r'), false);
});
