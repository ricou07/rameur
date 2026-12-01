import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from '../js/session.js';
import { buildTcx } from '../js/tcx.js';

function seance(heartRate) {
  const s = new Session();
  const t0 = Date.UTC(2026, 11, 1, 18, 0, 0);
  s.start(t0);
  s.update({ distance: 0, energy: 0, power: 150, strokeRate: 24, heartRate }, t0);
  for (let i = 1; i <= 3; i++) {
    s.update({ distance: i * 5, energy: i }, t0 + i * 1000);
    s.tick(t0 + i * 1000);
  }
  s.finish(t0 + 3000);
  return s;
}

test('en-tête et sport', () => {
  const x = buildTcx(seance(0));
  assert.ok(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(x.includes('<Activity Sport="Other">'));
  assert.ok(x.includes('<Id>2026-12-01T18:00:00.000Z</Id>'));
});

test('un Trackpoint par échantillon', () => {
  assert.equal(buildTcx(seance(0)).split('<Trackpoint>').length - 1, 3);
});

test('totaux du tour', () => {
  const x = buildTcx(seance(0));
  assert.ok(x.includes('<TotalTimeSeconds>3</TotalTimeSeconds>'));
  assert.ok(x.includes('<DistanceMeters>15</DistanceMeters>\n'), 'distance du tour');
  assert.ok(x.includes('<Calories>3</Calories>'));
});

test('fréquence cardiaque seulement si connue', () => {
  assert.ok(!buildTcx(seance(0)).includes('<HeartRateBpm>'));
  assert.ok(buildTcx(seance(140)).includes('<HeartRateBpm><Value>140</Value></HeartRateBpm>'));
});

test('puissance et cadence', () => {
  const x = buildTcx(seance(0));
  assert.ok(x.includes('<ns3:Watts>150</ns3:Watts>'));
  assert.ok(x.includes('<Cadence>24</Cadence>'));
});
