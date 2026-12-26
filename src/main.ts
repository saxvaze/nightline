import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import './ui/style.css';
import { App } from './core/App';
import { HANDHELD } from './core/device';
import { goLite } from './world/detail';

if (HANDHELD) goLite(); // Before anything is built
// Building the city takes a phone some seconds: let it show "Loading" first
await new Promise<void>((ok) => { requestAnimationFrame(() => setTimeout(ok)); setTimeout(ok, 200); });

const app = new App(document.getElementById('view')!, document.getElementById('ui')!);
document.getElementById('wait')?.remove();
// Console helpers for development; left out of the released build.
if (import.meta.env.DEV) void Promise.all([import('./dev/bot'), import('./dev/look')]).then(([{ makeBot, makeCampaign, unreachable }, { makeLook }]) => { const bot = makeBot(app); Object.assign(window, { app, bot, campaign: makeCampaign(app, bot), look: makeLook(app), unreachable }); });
