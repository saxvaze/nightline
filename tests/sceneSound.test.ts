import { describe, expect, it } from 'vitest';
import { DONE, LAND } from '../src/entities/greatShot';
import { MENU_AT } from '../src/entities/lastLook';
import { SCENES, sceneUrl, type Scene } from '../src/sounds/scenes';

describe('the sound of the death and of a great shot', () => {
  it('has a recording for every scene, and none that nobody plays', () => {
    expect(Object.keys(import.meta.glob('../src/sounds/scenes/*.mp3')).map((f) => f.slice(21, -4)).sort()).toEqual(Object.keys(SCENES).sort());
    for (const id of Object.keys(SCENES) as Scene[]) expect(sceneUrl(id), id).toBeTruthy();
  });
  it('lets the bullet be heard for its whole flight', () => { expect(SCENES['headshot-flight'].secs).toBeGreaterThanOrEqual(LAND); expect(SCENES['headshot-flight'].secs).toBeLessThan(LAND + 0.1); });
  it('lets the hit ring while the body falls, and is over soon after the player is back', () => { expect(LAND + SCENES['headshot-hit'].secs).toBeGreaterThan(DONE); expect(LAND + SCENES['headshot-hit'].secs).toBeLessThan(DONE + 0.7); });
  it('lets the world drain away until the menu is there', () => { expect(SCENES.death.secs).toBeGreaterThan(MENU_AT); expect(SCENES.death.secs).toBeLessThan(MENU_AT + 0.7); });
});
