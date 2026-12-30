import { describe, expect, it } from 'vitest';
import { INJECT } from '../src/entities/inject';
import { STORM } from '../src/maps/storm';
import { ROAR } from '../src/maps/tide';
import { DRONE_CRASHES, DRONE_SHOTS, GUST_AT, LAP, WORLD, WORLD_IDS, worldFor, worldUrl, type World } from '../src/sounds/world';

describe('the recorded sounds of the world', () => {
  it('has a file for everything that is played, and none that nobody plays', () => {
    expect(Object.keys(import.meta.glob('../src/sounds/world/*.mp3')).map((f) => f.slice(20, -4)).sort()).toEqual([...WORLD_IDS].sort());
    for (const id of WORLD_IDS) expect(worldUrl(id), id).toBeTruthy();
  });
  it('loads the blizzard and the sea only where they are heard, and drones everywhere', () => {
    expect(worldFor('mountain')).toContain('storm-wind'); expect(worldFor('mountain')).not.toContain('sea-storm');
    expect(worldFor('breakwater')).toContain('wave-crash'); expect(worldFor('breakwater')).not.toContain('storm-rise');
    for (const place of ['city', 'train', 'skyline', 'valley', 'range']) { const list = worldFor(place); expect(list).toContain('drone-fly'); expect(list).toContain('stim-needle'); expect(list.some((id) => /^(storm|sea|wave)-/.test(id)), place).toBe(false); }
  });
  it('has every take of a drone it chooses from', () => {
    for (let i = 1; i <= DRONE_SHOTS; i++) expect(WORLD_IDS).toContain(`drone-shot-${i}`);
    for (let i = 1; i <= DRONE_CRASHES; i++) expect(WORLD_IDS).toContain(`drone-crash-${i}`);
  });
  it('lets a drone fall screaming until it hits the ground', () => { for (const height of [2.6, 3.8, 4.8]) expect(WORLD['drone-down'].secs).toBeGreaterThan(Math.sqrt((2 * height) / 14)); });
  it('is out of the pocket before the needle is in', () => { expect(WORLD['stim-pocket'].secs).toBeLessThan(INJECT.secs * INJECT.at); });
  it('brings the gust when the warning is over, and the wave when it breaks', () => { expect(GUST_AT).toBe(STORM.warn); expect(WORLD['wave-rise'].secs).toBeCloseTo(ROAR, 2); });
  it('has loops much longer than what they repeat', () => { for (const id of ['drone-fly', 'storm-wind', 'sea-storm'] as World[]) expect(WORLD[id].secs, id).toBeGreaterThan(LAP * 8); });
});
