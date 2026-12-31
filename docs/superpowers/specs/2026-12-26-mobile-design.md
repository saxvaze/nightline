# Nightline on phones and tablets

Date: 2026-12-26

## Goal
The whole game can be played with two thumbs on a phone held sideways. It looks like the same game, starts in seconds, and does not cook the phone. The desktop game stays exactly as it was.

## What other games do
| Game | What we took |
|---|---|
| [Call of Duty: Mobile](https://blog.activision.com/call-of-duty/2019-10/Getting-a-Grip-on-the-Call-of-Duty-Mobile-Controls) | A stick that appears under the left thumb. Pushing it all the way forward sprints. Swiping the right side looks. Fire and aim are separate buttons on the right. A simple mode that fires by itself. Aim help that can be switched off |
| [PUBG Mobile](https://www.pocketgamer.com/playerunknowns-battlegrounds/pubg-for-mobile-cheats-and-tips-essential-tips-to-master-touch-screen-controls) | Dragging the stick further up locks the run, so the thumb can rest. Weapons in a row at the bottom |

## Decisions
1. **Decided before the first picture.** `HANDHELD` in `src/core/device.ts` is true when the main pointer is a finger. iPads count, although they call themselves Macs. Laptops with a touch screen do not. `?device=phone` and `?device=computer` overrule it for testing.
2. **What started the mission decides the controls.** An iPad with a mouse gets the mouse, and a finger gets the buttons.
3. **One stick, anywhere on the left.** It appears where the thumb lands. Half a push walks slowly, a full push forward sprints, dragging up to the arrows and letting go keeps running.
4. **The right thumb does two jobs.** Swiping looks. Holding Fire shoots, and the same thumb keeps turning the view, so nobody has to choose between shooting and aiming.
5. **Aim and Crouch are taps, not holds.** There are only two thumbs.
6. **Holding Fire repeats, also with the pistol and shotgun.** Tapping fast and aiming with one thumb does not work.
7. **Aim help is on, fire by itself is off.** Both are settings. The help slows the swipe on an enemy and leans towards them while aiming or firing. It never works through walls or in a gust, never turns by itself, and lets go when the player turns away.
8. **Sideways only.** Turning the phone upright pauses the game and says what to do.

## What the phone draws
A phone gets a lighter build of the same places. The rules are in `src/world/detail.ts`, and are set once before anything is built.

| | Computer | Phone |
|---|---|---|
| Triangles, busiest view | 2.3 million | 0.8 million |
| Real lamps at once | as the map asks | 6 |
| Memory for shapes and pictures, city | about 480 MB | about 205 MB |
| Picture | full resolution | 0.8, 1.65 or 2.6 million pixels drawn (Low, Medium, High), brought to the real screen and sharpened in the last step |
| Shadows and dark corners | yes | only on High |
| Frames a second | as the screen | at most 60 |

- Small shapes lose points that lie closer together than can be seen. Whatever glows is never touched: a visor or the dot in a sight tells the player something.
- Blocks further away than 18 m are drawn from a coarse copy.
- Matt things are left out of the puddles. Lights and signs stay in.
- When frames come late, the picture first gets less sharp, then gives up the costliest effects.
- Solid boxes, enemies and rules are the same as on a computer.

## What phones do that computers do not
- **An iPhone has no full screen in any browser.** The title menu has a row that says how to add the game to the home screen, which has one. Everywhere else the first tap in a menu asks for it.
- **From the home screen, an iPhone reports the page too low** after it is turned. `pageSize()` and the class `alone` correct that.
- **A phone may take the graphics memory from a page in the background.** The game then loads again, once, and goes on from the checkpoint.
- **Safari never sped up one very long loop** in `Sculpt.bake`. Split into two small functions it is 20 times faster there.

## Left out
Tilting to aim, a second fire button on the left, moving the buttons about, controllers. The first is worth trying next, after the controls have been felt on real phones.

## Measured and not measured
- Every button, two thumbs at once, and turning the phone were tested by sending real touches in Chrome at three sizes, and by hand in Safari on the iPhone simulator.
- Speed was measured on a Mac only. **How it runs, how warm it gets and how the thumbs feel on a real phone has to be tried on one.**
