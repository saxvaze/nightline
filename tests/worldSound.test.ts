import { describe, expect, it } from 'vitest';
import { INJECT } from '../src/entities/inject';
import { STORM } from '../src/maps/storm';
import { ROAR } from '../src/maps/tide';
import { SCORE, THINGS, THING_TAKES, type Thing } from '../src/sounds/things';
import { DRONE_CRASHES, DRONE_SHOTS, GUST_AT, LAP, WORLD, WORLD_IDS, worldFor, worldUrl, type World } from '../src/sounds/world';

describe('the recorded sounds of the world', () => {
  it('has a file for everything that is played, and none that nobody plays', () => {
    expect(Object.keys(import.meta.glob(['../src/sounds/world/*.mp3', '../src/sounds/things/*.mp3'])).map((f) => f.split('/').at(-1)!.slice(0, -4)).sort()).toEqual([...WORLD_IDS].sort());
    for (const id of WORLD_IDS) expect(worldUrl(id), id).toBeTruthy();
  });
  it('loads the blizzard and the sea only where they are heard, and drones everywhere', () => {
    expect(worldFor('mountain')).toContain('storm-wind'); expect(worldFor('mountain')).not.toContain('sea-storm');
    expect(worldFor('breakwater')).toContain('wave-crash'); expect(worldFor('breakwater')).not.toContain('storm-rise');
    for (const place of ['city', 'train', 'skyline', 'valley', 'cedar']) { const list = worldFor(place); expect(list).toContain('drone-fly'); expect(list).toContain('stim-needle'); expect(list.some((id) => /^(storm|sea|wave)-/.test(id)), place).toBe(false); expect(list.includes('wood-night'), place).toBe(place === 'cedar'); expect(list.includes('wood-river'), place).toBe(place === 'cedar' || place === 'valley'); }
  });
  it('has every take of a drone it chooses from', () => {
    for (let i = 1; i <= DRONE_SHOTS; i++) expect(WORLD_IDS).toContain(`drone-shot-${i}`);
    for (let i = 1; i <= DRONE_CRASHES; i++) expect(WORLD_IDS).toContain(`drone-crash-${i}`);
  });
  it('lets a drone fall screaming until it hits the ground', () => { for (const height of [2.6, 3.8, 4.8]) expect(WORLD['drone-down'].secs).toBeGreaterThan(Math.sqrt((2 * height) / 14)); });
  it('is out of the pocket before the needle is in', () => { expect(WORLD['stim-pocket'].secs).toBeLessThan(INJECT.secs * INJECT.at); });
  it('brings the gust when the warning is over, and the wave when it breaks', () => { expect(GUST_AT).toBe(STORM.warn); expect(WORLD['wave-rise'].secs).toBeCloseTo(ROAR, 2); });
  it('has loops much longer than what they repeat', () => { for (const id of ['drone-fly', 'storm-wind', 'sea-storm', 'wood-night', 'wood-river'] as World[]) expect(WORLD[id].secs, id).toBeGreaterThan(LAP * 8); });
});

describe('everything else that is recorded', () => {
  const on = (id: Thing) => (THINGS[id] as { on?: string }).on?.split(' ');
  it('numbers its takes from one without a gap', () => { for (const [name, ids] of Object.entries(THING_TAKES)) if (ids.length > 1) expect(ids, name).toEqual(ids.map((_, i) => `${name}-${i + 1}`)); });
  it('has more than one take of what repeats most', () => { for (const name of ['foe-guard', 'foe-heavy', 'step-wet', 'step-metal', 'step-snow', 'step-moss', 'hit-metal', 'hit-stone', 'body-plate', 'body-cloth', 'body-head', 'knock-tin', 'whiz', 'kill']) expect(THING_TAKES[name].length, name).toBeGreaterThan(1); });
  it('is loaded on the maps that have it, and only there', () => {
    const maps = ['city', 'skyline', 'train', 'mountain', 'valley', 'breakwater', 'cedar'];
    for (const id of Object.keys(THINGS) as Thing[]) for (const map of on(id) ?? []) expect(maps, id).toContain(map);
    expect(worldFor('breakwater')).toContain('slam-shut'); expect(worldFor('city')).not.toContain('slam-shut'); expect(worldFor('cedar')).toContain('step-moss-1'); expect(worldFor('train')).toContain('loop-rail'); expect(worldFor('valley')).toContain('wood-river');
    for (const map of maps) for (const id of ['foe-guard-1', 'ping', 'music-calm', 'music-fight', 'explode'] as World[]) expect(worldFor(map), map).toContain(id);
  });
  it('comes with the heavy weapon it belongs to, wherever that is, and with no other', () => {
    for (const id of ['bell', 'heave', 'big-blast', 'load-open', 'load-slide', 'load-shut', 'loop-rocket'] as World[]) { expect(worldFor('city', ['launcher']), id).toContain(id); expect(worldFor('city', ['pistol', 'mg']), id).not.toContain(id); }
    expect(worldFor('train', ['mg'])).toContain('loop-spin'); expect(worldFor('train', ['pistol'])).not.toContain('loop-spin');
  });
  it('is loaded wherever a mission plays it', () => {
    const files = import.meta.glob('../src/missions/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const places: Record<string, string[]> = { skyline: ['skyline'], northbound: ['train'], whiteout: ['mountain'], treeline: ['valley'], longshot: ['cedar'], breakwater: ['breakwater'], deadDrop: ['city'] };
    for (const [name, maps] of Object.entries(places)) for (const [, id] of files[`../src/missions/${name}.ts`].matchAll(/g\.play\('(horn|engine|breaker)'\)/g)) for (const map of maps) expect(on(id as Thing) ?? [map], `${id} in ${name}`).toContain(map);
    expect(on('shell')).toContain('mountain'); // The shelling of Treeline comes before the fall, up on the terrace of Whiteout
  });
  it('keeps short what comes again and again', () => {
    for (const id of Object.keys(THINGS) as Thing[]) if (/^(step|hit|body|foe|whiz)-?/.test(id)) expect(THINGS[id].secs, id).toBeLessThan(0.4);
    for (const id of ['ui', 'work', 'empty', 'dial'] as Thing[]) expect(THINGS[id].secs, id).toBeLessThan(0.15);
  });
  it('lasts as long as what it warns of', () => { expect(THINGS.shell.secs).toBeCloseTo(0.95, 2); expect(THINGS.charge.secs).toBeCloseTo(0.62, 1); expect(THINGS['slam-open'].secs).toBeGreaterThan(1); expect(THINGS['slam-shut'].secs).toBeGreaterThan(0.86); });
  it('has two pieces of music of exactly the same bars', () => { for (const id of ['music-calm', 'music-fight'] as Thing[]) expect(THINGS[id].secs, id).toBeCloseTo(SCORE + LAP, 2); });
  it('has loops that go round without a seam', () => { for (const id of Object.keys(THINGS) as Thing[]) if (id.startsWith('loop-')) expect(THINGS[id].secs, id).toBeGreaterThan(LAP * 5); });
});
