/** The recordings by file name. Vite gives the address, nothing is loaded here. */
const FILES = import.meta.glob<string>('./*.mp3', { eager: true, query: '?url', import: 'default' });

/** From when to when each word is heard, in seconds. */
export type Said = readonly (readonly [from: number, to: number])[];
/** A line somebody speaks aloud. It is found by its text, so a changed text needs a new recording. */
export interface Voice { id: string; url: string; mission: string; text: string; secs: number; said: Said }

/**
 * Made with ElevenLabs (model eleven_v4, voice "Rai", Cx1u6YPIa1SPiAbYj3gJ): a dry, tired young man who never raises his voice until he has to.
 * How each line was directed stands above it. Several lines of one mission were spoken in one take, with a long pause between them, and cut apart.
 */
const LINES: readonly Omit<Voice, 'url'>[] = [
  // [dry] [quietly] You're late, courier. [short pause] Noodle bar on the avenue. Look for the fox.
  { id: 'late', mission: 'dead-drop', secs: 5.2, text: "You're late, courier. Noodle bar on the avenue. Look for the fox.", said: [[0.24, 0.4], [0.48, 0.92], [1.04, 1.56], [2.56, 2.72], [2.8, 2.96], [3.04, 3.12], [3.16, 3.2], [3.28, 3.92], [4.16, 4.24], [4.32, 4.4], [4.48, 4.56], [4.8, 5.28]] },
  // [quietly] [cautiously]
  { id: 'coat', mission: 'dead-drop', secs: 3.76, text: 'Keep your coat shut. Orison has people on the street tonight.', said: [[0.08, 0.32], [0.4, 0.48], [0.56, 0.8], [0.88, 1.48], [1.76, 2.16], [2.24, 2.32], [2.4, 2.64], [2.72, 2.8], [2.84, 2.88], [2.96, 3.2], [3.32, 3.84]] },
  // [calm] [low voice] Midnight, Orison cuts the power to District 9. [bitterly] They told the news it is empty.
  { id: 'power', mission: 'dead-drop', secs: 5.92, text: 'Midnight, Orison cuts the power to District 9. They told the news it is empty.', said: [[0.16, 0.96], [1.2, 1.68], [1.8, 1.92], [2, 2.08], [2.24, 2.4], [2.48, 2.56], [2.76, 2.96], [3.04, 3.6], [4.04, 4.08], [4.12, 4.32], [4.36, 4.4], [4.56, 4.8], [4.88, 4.96], [5.08, 5.2], [5.28, 6]] },
  // [serious] Eleven thousand people live there. [quietly] The proof is in the plaza kiosk.
  { id: 'proof', mission: 'dead-drop', secs: 5.04, text: 'Eleven thousand people live there. The proof is in the plaza kiosk.', said: [[0.08, 0.56], [0.8, 1.2], [1.36, 1.68], [1.76, 1.92], [2, 2.56], [2.96, 3.12], [3.28, 3.44], [3.52, 3.6], [3.68, 3.76], [3.8, 3.84], [3.92, 4.24], [4.32, 5.12]] },
  // [matter of fact] Pull it, then get on the Nightline. [firmly] Last train north, 23:40.
  { id: 'train', mission: 'dead-drop', secs: 4.56, text: 'Pull it, then get on the Nightline. Last train north, 23:40.', said: [[0.08, 0.24], [0.32, 0.64], [0.8, 0.96], [1.04, 1.12], [1.2, 1.28], [1.32, 1.36], [1.48, 2.08], [2.32, 2.56], [2.68, 2.8], [2.88, 3.36], [3.52, 4.64]] },
  // [nervous] [quietly] ...Those are not customers. [shouting] Get DOWN!
  { id: 'down', mission: 'dead-drop', secs: 3.2, text: '...Those are not customers. Get down!', said: [[0.36, 0.64], [0.72, 0.88], [1.04, 1.2], [1.56, 2.12], [2.4, 2.56], [2.64, 3.28]] },

  // ---- The rest of Dead Drop
  // [urgent] One of them dropped a Wasp by the bar. Take it!
  { id: 'wasp', mission: 'dead-drop', secs: 2.51, text: 'One of them dropped a Wasp by the bar. Take it!', said: [[0.08, 0.16], [0.2, 0.24], [0.32, 0.4], [0.48, 0.64], [0.72, 0.76], [0.8, 1.12], [1.2, 1.28], [1.32, 1.36], [1.44, 1.8], [1.92, 2.16], [2.24, 2.48]] },
  // [calm] [quietly] Roadblock is down. Go north, under the highway.
  { id: 'under', mission: 'dead-drop', secs: 2.93, text: 'Roadblock is down. Go north, under the highway.', said: [[0.2, 0.4], [0.48, 0.56], [0.64, 1.12], [1.36, 1.44], [1.52, 2.08], [2.2, 2.32], [2.36, 2.4], [2.48, 2.88]] },
  // [dry] There is a side street on the right if the avenue gets hot.
  { id: 'side', mission: 'dead-drop', secs: 3.04, text: 'There is a side street on the right if the avenue gets hot.', said: [[0.16, 0.2], [0.23, 0.27], [0.35, 0.43], [0.51, 0.75], [0.83, 0.99], [1.07, 1.15], [1.23, 1.31], [1.43, 1.55], [1.63, 1.71], [1.75, 1.79], [1.87, 2.19], [2.27, 2.43], [2.51, 2.85]] },
  // [focused] It is copying. Stay close to the kiosk or the link drops.
  { id: 'copy', mission: 'dead-drop', secs: 3.47, text: 'It is copying. Stay close to the kiosk or the link drops.', said: [[0.13, 0.17], [0.2, 0.24], [0.32, 0.96], [1.12, 1.28], [1.36, 1.6], [1.64, 1.68], [1.76, 1.84], [1.88, 2.32], [2.4, 2.48], [2.52, 2.56], [2.64, 2.8], [2.88, 3.4]] },
  // [worried] Big one coming from the station side. [firmly] Go for the helmet.
  { id: 'heavy', mission: 'dead-drop', secs: 3.15, text: 'Big one coming from the station side. Go for the helmet.', said: [[0.06, 0.22], [0.3, 0.46], [0.58, 0.7], [0.78, 0.86], [0.9, 0.94], [1.02, 1.34], [1.42, 1.94], [2.27, 2.31], [2.38, 2.46], [2.54, 2.62], [2.7, 3.14]] },
  // [relieved] Got it. I opened the gates. [urgent] That train will not wait!
  { id: 'gates', mission: 'dead-drop', secs: 3.56, text: 'Got it. I opened the gates. That train will not wait!', said: [[0.1, 0.26], [0.46, 0.74], [0.82, 0.9], [0.98, 1.06], [1.1, 1.14], [1.18, 1.7], [1.99, 2.03], [2.1, 2.34], [2.42, 2.66], [2.78, 2.9], [2.98, 3.4]] },
  // [annoyed] They shut the gates again. [firmly] The building site next door. Go up.
  { id: 'up', mission: 'dead-drop', secs: 3.9, text: 'They shut the gates again. The building site next door. Go up.', said: [[0.06, 0.3], [0.34, 0.46], [0.54, 0.7], [0.74, 0.94], [1.02, 1.62], [1.95, 1.99], [2.14, 2.3], [2.38, 2.62], [2.74, 2.86], [2.98, 3.34], [3.42, 3.5], [3.58, 3.89]] },

  // ---- Skyline
  // [dry] Twelfth floor. The lift still works. I checked. [short pause] Twice.
  { id: 'lift', mission: 'skyline', secs: 4.47, text: 'Twelfth floor. The lift still works. I checked. Twice.', said: [[0.13, 0.33], [0.41, 1.05], [1.29, 1.37], [1.45, 1.61], [1.69, 1.85], [1.93, 2.57], [2.73, 2.81], [2.89, 3.49], [3.77, 4.37]] },
  // [cautiously] Drones. They heard the lift.
  { id: 'drones', mission: 'skyline', secs: 2.47, text: 'Drones. They heard the lift.', said: [[0.09, 1.01], [1.29, 1.45], [1.57, 1.69], [1.73, 1.77], [1.85, 2.29]] },
  // [matter of fact] Delivery drones use those pads. Run at it. [dry] Do not think about it.
  { id: 'pads', mission: 'skyline', secs: 4.67, text: 'Delivery drones use those pads. Run at it. Do not think about it.', said: [[0.06, 0.46], [0.54, 0.78], [0.94, 1.1], [1.22, 1.34], [1.38, 1.9], [2.06, 2.22], [2.3, 2.38], [2.46, 2.82], [3.15, 3.19], [3.34, 3.74], [3.82, 3.98], [4.06, 4.3], [4.42, 4.56]] },
  // [deadpan] Your ride is a rubbish barge. Do not breathe in.
  { id: 'barge', mission: 'skyline', secs: 3.33, text: 'Your ride is a rubbish barge. Do not breathe in.', said: [[0.1, 0.26], [0.34, 0.58], [0.66, 0.74], [0.82, 0.98], [1.02, 1.38], [1.5, 2.14], [2.18, 2.34], [2.42, 2.66], [2.7, 2.9], [2.98, 3.24]] },
  // [alarmed] That one is new. [firmly] Shoot the engines, not the paint.
  { id: 'ship', mission: 'skyline', secs: 3.42, text: 'That one is new. Shoot the engines, not the paint.', said: [[0.11, 0.27], [0.35, 0.43], [0.51, 0.59], [0.67, 1.4], [1.47, 1.63], [1.71, 1.79], [1.87, 2.47], [2.51, 2.75], [2.79, 2.83], [2.91, 3.27]] },
  // [serious] That is your train. It will not stop, so do not wait for it.
  { id: 'ride', mission: 'skyline', secs: 4.26, text: 'That is your train. It will not stop, so do not wait for it.', said: [[0.08, 0.32], [0.4, 0.64], [0.76, 0.88], [0.96, 1.56], [1.6, 1.68], [1.8, 1.92], [2.04, 2.16], [2.24, 2.68], [2.72, 2.96], [3.08, 3.2], [3.28, 3.52], [3.64, 3.76], [3.84, 3.92], [4, 4.12]] },
  // [dry] [amused] Caught you. That drone was on its break.
  { id: 'caught', mission: 'skyline', secs: 2.64, text: 'Caught you. That drone was on its break.', said: [[0.34, 0.58], [0.66, 1.18], [1.22, 1.38], [1.42, 1.62], [1.7, 1.78], [1.82, 1.86], [1.94, 2.1], [2.3, 2.63]] },

  // ---- Whiteout
  // [surprised] [quietly] Courier? [warmly] You are on every screen on the avenue.
  { id: 'screens', mission: 'whiteout', secs: 3.68, text: 'Courier? You are on every screen on the avenue.', said: [[0.06, 0.9], [1.34, 1.42], [1.5, 1.66], [1.78, 1.9], [1.98, 2.3], [2.38, 2.7], [2.78, 2.86], [2.9, 2.94], [3.02, 3.66]] },
  // [dry] Orison says it was a drill. Nobody believes them.
  { id: 'drill', mission: 'whiteout', secs: 3.32, text: 'Orison says it was a drill. Nobody believes them.', said: [[0.11, 0.51], [0.59, 0.75], [0.83, 0.91], [0.99, 1.07], [1.11, 1.15], [1.23, 1.87], [2.19, 2.51], [2.59, 2.91], [3.03, 3.31]] },
  // [softly] It is past midnight. District 9 still has its lights.
  { id: 'lights', mission: 'whiteout', secs: 4.06, text: 'It is past midnight. District 9 still has its lights.', said: [[0.06, 0.14], [0.22, 0.3], [0.38, 0.62], [0.7, 1.62], [1.98, 2.3], [2.38, 2.62], [2.78, 3.02], [3.1, 3.18], [3.26, 3.42], [3.66, 3.94]] },

  // ---- Treeline
  // [amazed] Courier. It is all back on. The whole avenue is standing outside.
  { id: 'back', mission: 'treeline', secs: 5.06, text: 'Courier. It is all back on. The whole avenue is standing outside.', said: [[0.17, 1.17], [1.21, 1.25], [1.29, 1.53], [1.61, 1.77], [1.85, 2.09], [2.17, 2.78], [2.84, 2.89], [2.97, 3.29], [3.45, 3.77], [3.85, 3.93], [4.01, 4.4], [4.48, 5.05]] },
  // [softly] [moved] Eleven thousand people, and every one of them left a light on.
  { id: 'lamps', mission: 'treeline', secs: 3.96, text: 'Eleven thousand people, and every one of them left a light on.', said: [[0.05, 0.61], [0.65, 1.01], [1.09, 1.85], [1.89, 2.13], [2.21, 2.53], [2.61, 2.69], [2.77, 2.85], [2.93, 3.01], [3.09, 3.25], [3.33, 3.37], [3.41, 3.57], [3.65, 3.95]] },

  // ---- Proving Ground. The times of the words were measured with speech recognition
  // [serious] This mast feeds every screen in the country.
  { id: 'mast', mission: 'proving-ground', secs: 2.88, text: 'This mast feeds every screen in the country.', said: [[0.06, 0.32], [0.32, 0.74], [0.74, 1.28], [1.28, 1.46], [1.46, 1.74], [1.77, 2.12], [2.12, 2.3], [2.3, 2.8]] },
  // [quietly] Plug in. The rest is waiting.
  { id: 'plug', mission: 'proving-ground', secs: 2.14, text: 'Plug in. The rest is waiting.', said: [[0.05, 0.51], [0.51, 0.8], [1.17, 1.35], [1.35, 1.47], [1.47, 1.71], [1.71, 2.11]] },
  // [grimly] They test their guards here. Tonight they test them on you.
  { id: 'tested', mission: 'proving-ground', secs: 3.76, text: 'They test their guards here. Tonight they test them on you.', said: [[0.06, 0.2], [0.2, 0.44], [0.44, 0.74], [0.74, 1.16], [1.16, 1.42], [1.86, 2.24], [2.24, 2.6], [2.6, 2.78], [2.78, 3.02], [3.02, 3.2], [3.2, 3.56]] },
  // [focused] Watch the lamps over the doors. Amber means three seconds.
  { id: 'amber', mission: 'proving-ground', secs: 3.45, text: 'Watch the lamps over the doors. Amber means three seconds.', said: [[0.06, 0.23], [0.23, 0.53], [0.53, 0.71], [0.71, 0.95], [0.95, 1.07], [1.07, 1.43], [1.62, 2.09], [2.09, 2.39], [2.39, 2.63], [2.63, 3.11]] },
  // [dry] That was one tenth. Nine to go.
  { id: 'tenth', mission: 'proving-ground', secs: 2.27, text: 'That was one tenth. Nine to go.', said: [[0.06, 0.24], [0.24, 0.48], [0.48, 0.6], [0.6, 1.2], [1.2, 1.56], [1.56, 1.8], [1.8, 2.1]] },
  // [cautiously] Fast ones now. They use the stairs.
  { id: 'fast', mission: 'proving-ground', secs: 2.18, text: 'Fast ones now. They use the stairs.', said: [[0.03, 0.2], [0.2, 0.44], [0.44, 0.86], [1.06, 1.16], [1.16, 1.4], [1.4, 1.58], [1.58, 1.82]] },
  // [urgent] Behind you this time.
  { id: 'behind', mission: 'proving-ground', secs: 1.19, text: 'Behind you this time.', said: [[0.07, 0.39], [0.39, 0.51], [0.51, 0.63], [0.63, 0.87]] },
  // [firmly] Heavy armour. Put a shell in the doorway before they spread.
  { id: 'armour', mission: 'proving-ground', secs: 3.03, text: 'Heavy armour. Put a shell in the doorway before they spread.', said: [[0.07, 0.39], [0.39, 0.69], [0.94, 1.11], [1.11, 1.23], [1.23, 1.41], [1.41, 1.59], [1.59, 1.71], [1.71, 1.95], [1.95, 2.13], [2.13, 2.31], [2.31, 2.67]] },
  // [tense] Half of it is out. They have sent drones.
  { id: 'half', mission: 'proving-ground', secs: 2.33, text: 'Half of it is out. They have sent drones.', said: [[0.06, 0.21], [0.21, 0.33], [0.33, 0.45], [0.45, 0.57], [0.57, 0.81], [0.87, 1.17], [1.17, 1.41], [1.41, 1.53], [1.53, 2.13]] },
  // [grimly] Eight doors.
  { id: 'eight', mission: 'proving-ground', secs: 1.07, text: 'Eight doors.', said: [[0.05, 0.15], [0.15, 0.63]] },
  // [dry] [amused] They are running out of doors.
  { id: 'running', mission: 'proving-ground', secs: 1.84, text: 'They are running out of doors.', said: [[0.03, 0.41], [0.41, 0.59], [0.59, 0.77], [0.77, 1.07], [1.07, 1.13], [1.13, 1.43]] },
  // [quietly] One more after this.
  { id: 'one', mission: 'proving-ground', secs: 1.3, text: 'One more after this.', said: [[0.05, 0.18], [0.18, 0.36], [0.36, 0.54], [0.54, 0.78]] },
  // [urgent] All twelve. Do not stand still.
  { id: 'twelve', mission: 'proving-ground', secs: 2.19, text: 'All twelve. Do not stand still.', said: [[0.06, 0.19], [0.19, 0.43], [0.77, 1.03], [1.03, 1.21], [1.21, 1.39], [1.39, 1.75]] },
  // [relieved] It is out. Every screen has it.
  { id: 'out', mission: 'proving-ground', secs: 2.03, text: 'It is out. Every screen has it.', said: [[0.01, 0.11], [0.11, 0.29], [0.29, 0.53], [0.59, 0.95], [0.95, 1.19], [1.19, 1.49], [1.49, 1.73]] },
  // [dry] Orison is reading it too.
  { id: 'reading', mission: 'proving-ground', secs: 1.54, text: 'Orison is reading it too.', said: [[0.06, 0.47], [0.47, 0.65], [0.65, 0.77], [0.77, 0.95], [0.95, 1.19]] },
  // [warmly] Stay up there. A train is coming for you.
  { id: 'stay', mission: 'proving-ground', secs: 2.38, text: 'Stay up there. A train is coming for you.', said: [[0.06, 0.34], [0.34, 0.46], [0.46, 0.7], [0.76, 1.36], [1.36, 1.48], [1.48, 1.6], [1.6, 1.72], [1.72, 1.84], [1.84, 2.02]] },

  // ---- Breakwater
  // [grimly] District 9 is lower than the bay. Do the sum.
  { id: 'low', mission: 'breakwater', secs: 3.67, text: 'District 9 is lower than the bay. Do the sum.', said: [[0.03, 0.43], [0.59, 0.91], [0.99, 1.07], [1.23, 1.47], [1.55, 1.63], [1.71, 1.79], [1.87, 2.27], [2.91, 3.07], [3.11, 3.15], [3.23, 3.63]] },
  // [quietly] That boat belonged to the coast guard. The sea put it there.
  { id: 'boat', mission: 'breakwater', secs: 3.59, text: 'That boat belonged to the coast guard. The sea put it there.', said: [[0.19, 0.23], [0.31, 0.55], [0.63, 0.91], [0.95, 0.99], [1.03, 1.11], [1.19, 1.43], [1.51, 2.15], [2.47, 2.55], [2.71, 2.87], [2.95, 3.11], [3.15, 3.19], [3.27, 3.53]] },
  // [firmly] Its gun still works. Take it. [dry] You will want it.
  { id: 'gun', mission: 'breakwater', secs: 3.5, text: 'Its gun still works. Take it. You will want it.', said: [[0.22, 0.26], [0.38, 0.5], [0.58, 0.82], [0.9, 1.46], [1.62, 1.78], [1.86, 2.26], [2.58, 2.66], [2.74, 2.82], [2.9, 3.06], [3.14, 3.32]] },
  // [softly] Every window in District 9 is still lit.
  { id: 'windows', mission: 'breakwater', secs: 2.56, text: 'Every window in District 9 is still lit.', said: [[0.31, 0.36], [0.44, 0.76], [0.8, 0.84], [0.92, 1.24], [1.32, 1.56], [1.64, 1.72], [1.8, 2.04], [2.12, 2.46]] },
  // [tired] Nobody there will ever know why.
  { id: 'why', mission: 'breakwater', secs: 2.28, text: 'Nobody there will ever know why.', said: [[0.09, 0.49], [0.57, 0.81], [0.89, 1.05], [1.21, 1.37], [1.53, 1.61], [1.77, 2.17]] },
  // [warmly] Come home, courier.
  { id: 'home', mission: 'breakwater', secs: 1.33, text: 'Come home, courier.', said: [[0.09, 0.25], [0.33, 0.65], [0.73, 1.32]] },

  // ---- Longshot
  // [quietly] [dry] Courier. It is me. The train waits here until the line is clear.
  { id: 'clear-line', mission: 'longshot', secs: 4.34, text: 'Courier. It is me. The train waits here until the line is clear.', said: [[0.05, 0.77], [1.01, 1.09], [1.17, 1.25], [1.33, 1.85], [2.13, 2.29], [2.41, 2.53], [2.61, 2.85], [2.93, 3.09], [3.25, 3.41], [3.45, 3.49], [3.57, 3.73], [3.81, 3.89], [3.97, 4.29]] },
  // [low voice] There is a station on the cliff. It hears everything that rolls past.
  { id: 'ears', mission: 'longshot', secs: 4.3, text: 'There is a station on the cliff. It hears everything that rolls past.', said: [[0.05, 0.13], [0.21, 0.29], [0.33, 0.37], [0.45, 0.85], [0.93, 1.01], [1.05, 1.09], [1.17, 2.05], [2.13, 2.29], [2.37, 2.69], [2.77, 3.25], [3.33, 3.41], [3.49, 3.73], [3.81, 4.25]] },
  // [calm] So we make it deaf. [short pause] Take the path up. I can see you from here.
  { id: 'deaf', mission: 'longshot', secs: 4.33, text: 'So we make it deaf. Take the path up. I can see you from here.', said: [[0.23, 0.27], [0.34, 0.42], [0.5, 0.58], [0.66, 0.74], [0.78, 1.46], [2.1, 2.26], [2.3, 2.34], [2.42, 2.58], [2.66, 3.22], [3.3, 3.38], [3.46, 3.54], [3.62, 3.7], [3.78, 3.86], [3.94, 4.02], [4.14, 4.28]] },
  // [whispering] [pleased] Good. The thunder ate it. Nobody looked up.
  { id: 'thunder', mission: 'longshot', secs: 3.41, text: 'Good. The thunder ate it. Nobody looked up.', said: [[0.09, 0.81], [0.89, 1.05], [1.09, 1.37], [1.45, 1.69], [1.77, 2.25], [2.33, 2.65], [2.73, 2.89], [2.97, 3.36]] },
  // [whispering] [tense] They heard that one. [short pause] Wait for the sky next time.
  { id: 'heard', mission: 'longshot', secs: 3.07, text: 'They heard that one. Wait for the sky next time.', said: [[0.16, 0.2], [0.31, 0.43], [0.51, 0.67], [0.75, 1.23], [1.55, 1.71], [1.79, 1.87], [1.91, 1.95], [2.03, 2.27], [2.35, 2.51], [2.59, 3.07]] },
  // [quietly] [focused] Down by the timber. Four of them. [dry] They have no idea.
  { id: 'timber', mission: 'longshot', secs: 4.1, text: 'Down by the timber. Four of them. They have no idea.', said: [[0.05, 0.29], [0.37, 0.45], [0.53, 0.61], [0.69, 1.37], [1.65, 1.81], [1.89, 1.97], [2.05, 2.45], [2.77, 2.85], [2.93, 3.17], [3.25, 3.41], [3.49, 4.05]] },
  // [low voice] [patient] See the lightning? [short pause] Count to three. Thunder covers the shot.
  { id: 'count', mission: 'longshot', secs: 4.15, text: 'See the lightning? Count to three. Thunder covers the shot.', said: [[0.18, 0.26], [0.34, 0.42], [0.54, 1.22], [1.62, 1.78], [1.86, 1.94], [2.1, 2.5], [2.74, 3.06], [3.14, 3.46], [3.54, 3.62], [3.78, 4.1]] },
  // [whispering] [slowly] Hold your breath and the glass goes still.
  { id: 'breath', mission: 'longshot', secs: 3.19, text: 'Hold your breath and the glass goes still.', said: [[0.1, 0.42], [0.5, 0.66], [0.74, 1.38], [1.46, 1.54], [1.62, 1.7], [1.78, 2.18], [2.26, 2.5], [2.58, 3.14]] },
  // [quietly] [firmly] One down. Do not admire it. Work the bolt.
  { id: 'bolt', mission: 'longshot', secs: 3.3, text: 'One down. Do not admire it. Work the bolt.', said: [[0.17, 0.33], [0.41, 1.01], [1.05, 1.21], [1.29, 1.53], [1.65, 1.93], [2.01, 2.45], [2.49, 2.65], [2.73, 2.81], [2.97, 3.25]] },
  // [calm] That is the yard. Follow the path west, up to the rocks.
  { id: 'yard', mission: 'longshot', secs: 3.79, text: 'That is the yard. Follow the path west, up to the rocks.', said: [[0.11, 0.27], [0.35, 0.43], [0.47, 0.51], [0.59, 1.31], [1.39, 1.63], [1.71, 1.79], [1.91, 2.03], [2.19, 2.8], [2.86, 2.91], [2.95, 2.99], [3.07, 3.15], [3.23, 3.79]] },
  // [quietly] [serious] Two towers over there, with a marksman on each. [dry] They shoot as well as you do.
  { id: 'marksmen', mission: 'longshot', secs: 4.74, text: 'Two towers over there, with a marksman on each. They shoot as well as you do.', said: [[0.05, 0.21], [0.29, 0.69], [0.77, 0.93], [1.05, 1.37], [1.57, 1.65], [1.73, 1.77], [1.81, 2.21], [2.29, 2.37], [2.45, 2.93], [3.25, 3.41], [3.53, 3.65], [3.73, 3.81], [3.89, 3.97], [4.05, 4.13], [4.21, 4.29], [4.37, 4.69]] },
  // [urgent] [low voice] If a red line finds you, get behind the rock. You have about two seconds.
  { id: 'red-line', mission: 'longshot', secs: 3.88, text: 'If a red line finds you, get behind the rock. You have about two seconds.', said: [[0.05, 0.13], [0.21, 0.25], [0.29, 0.45], [0.57, 0.69], [0.81, 0.97], [1.01, 1.37], [1.41, 1.49], [1.57, 1.81], [1.85, 1.89], [1.97, 2.53], [2.61, 2.65], [2.69, 2.77], [2.85, 3.09], [3.17, 3.25], [3.33, 3.82]] },
  // [whispering] [relieved] That tower is quiet. [short pause] Now the other one.
  { id: 'one-tower', mission: 'longshot', secs: 2.64, text: 'That tower is quiet. Now the other one.', said: [[0.09, 0.25], [0.41, 0.57], [0.65, 0.73], [0.81, 1.49], [1.85, 1.93], [2.01, 2.09], [2.21, 2.33], [2.45, 2.59]] },
  // [impressed] [dry] Both towers. I would not like to be your enemy.
  { id: 'both', mission: 'longshot', secs: 3.49, text: 'Both towers. I would not like to be your enemy.', said: [[0.13, 0.45], [0.53, 1.57], [1.65, 1.69], [1.73, 1.97], [2.05, 2.21], [2.29, 2.45], [2.49, 2.53], [2.61, 2.69], [2.77, 2.93], [3.13, 3.44]] },
  // [calm] Keep going, to the ledge over the waterfall. Then look up.
  { id: 'ledge', mission: 'longshot', secs: 3.53, text: 'Keep going, to the ledge over the waterfall. Then look up.', said: [[0.09, 0.25], [0.57, 0.93], [0.97, 1.05], [1.13, 1.21], [1.33, 1.45], [1.53, 1.69], [1.73, 1.77], [1.85, 2.81], [2.89, 2.97], [3.05, 3.13], [3.21, 3.53]] },
  // [quietly] [focused] Three blue glasses on the cliff. Those are the ears. [firmly] Break them.
  { id: 'glasses', mission: 'longshot', secs: 4.34, text: 'Three blue glasses on the cliff. Those are the ears. Break them.', said: [[0.05, 0.29], [0.45, 0.61], [0.69, 1.09], [1.13, 1.17], [1.25, 1.33], [1.37, 2.05], [2.37, 2.53], [2.61, 2.69], [2.77, 2.85], [2.93, 3.45], [3.85, 3.89], [3.97, 4.29]] },
  // [low voice] [excited] One. The needle jumped.
  { id: 'needle', mission: 'longshot', secs: 2.01, text: 'One. The needle jumped.', said: [[0.16, 0.72], [0.96, 1.04], [1.12, 1.36], [1.44, 1.96]] },
  // [relieved] That is all three. [short pause] It hears nothing now.
  { id: 'all-three', mission: 'longshot', secs: 2.86, text: 'That is all three. It hears nothing now.', said: [[0.13, 0.29], [0.37, 0.45], [0.53, 0.69], [0.89, 1.37], [1.73, 1.81], [1.85, 2.05], [2.13, 2.45], [2.53, 2.81]] },
  // [tense] Finish the crew, or they call for a new one.
  { id: 'crew', mission: 'longshot', secs: 2.76, text: 'Finish the crew, or they call for a new one.', said: [[0.15, 0.39], [0.47, 0.55], [0.63, 1.11], [1.27, 1.35], [1.43, 1.59], [1.71, 1.83], [1.91, 1.99], [2.03, 2.07], [2.15, 2.31], [2.39, 2.71]] },
  // [tired] [warmly] Now come home. [serious] Six of them are on your path, two and two.
  { id: 'path', mission: 'longshot', secs: 4.41, text: 'Now come home. Six of them are on your path, two and two.', said: [[0.09, 0.25], [0.33, 0.49], [0.57, 1.21], [1.61, 1.77], [1.85, 1.93], [2.01, 2.09], [2.17, 2.25], [2.33, 2.41], [2.49, 2.57], [2.77, 3.29], [3.37, 3.61], [3.77, 3.93], [4.01, 4.41]] },
  // [whispering] [serious] They are close, so put the long one away. Use the pistol.
  { id: 'pistol', mission: 'longshot', secs: 4.02, text: 'They are close, so put the long one away. Use the pistol.', said: [[0.05, 0.13], [0.21, 0.29], [0.37, 1.05], [1.25, 1.41], [1.49, 1.57], [1.65, 1.73], [1.85, 1.97], [2.05, 2.13], [2.21, 2.77], [3.09, 3.25], [3.33, 3.41], [3.45, 3.97]] },
  // [tense] Wait. [short pause] Down the line, on the signal bridge. One more.
  { id: 'signal', mission: 'longshot', secs: 4.47, text: 'Wait. Down the line, on the signal bridge. One more.', said: [[0.1, 0.58], [1.57, 1.62], [1.7, 1.78], [1.94, 2.26], [2.42, 2.5], [2.54, 2.58], [2.66, 2.9], [2.98, 3.58], [3.86, 3.94], [4.02, 4.42]] },
  // [low voice] [worried] He is waiting for the driver to move. [firmly] Do not let him.
  { id: 'driver', mission: 'longshot', secs: 3.5, text: 'He is waiting for the driver to move. Do not let him.', said: [[0.1, 0.14], [0.21, 0.29], [0.37, 0.61], [0.69, 0.77], [0.81, 0.85], [1.01, 1.17], [1.25, 1.33], [1.53, 1.93], [2.21, 2.37], [2.45, 2.69], [2.93, 3.09], [3.25, 3.45]] },
  // [exhales] [relieved] Clear. [dry] That was a hundred and twenty metres, and I am not even surprised.
  { id: 'metres', mission: 'longshot', secs: 4.72, text: 'Clear. That was a hundred and twenty metres, and I am not even surprised.', said: [[0.11, 0.79], [1.15, 1.23], [1.31, 1.39], [1.47, 1.55], [1.63, 1.87], [1.95, 2.03], [2.15, 2.27], [2.35, 3.04], [3.1, 3.15], [3.23, 3.31], [3.39, 3.47], [3.55, 3.63], [3.71, 3.87], [3.95, 4.67]] },
  // [warmly] [quietly] Get in. Nobody hears this train go.
  { id: 'aboard', mission: 'longshot', secs: 2.47, text: 'Get in. Nobody hears this train go.', said: [[0.07, 0.15], [0.23, 0.91], [0.95, 1.27], [1.35, 1.59], [1.67, 1.75], [1.91, 2.07], [2.19, 2.47]] },
];
export const VOICES: readonly Voice[] = LINES.map((l) => ({ ...l, url: FILES[`./${l.id}.mp3`] }));

const BY_TEXT = new Map(VOICES.map((v) => [v.text, v]));
export const voiceOf = (text: string) => BY_TEXT.get(text);
export const voicesOf = (mission: string) => VOICES.filter((v) => v.mission === mission);
/** The breath between two spoken lines. */
export const BREATH = 0.4;
