import '@fontsource/chakra-petch/500.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import './ui/style.css';
import { App } from './core/App';

const app = new App(document.getElementById('view')!, document.getElementById('ui')!);
// Console helpers for development; left out of the released build.
if (import.meta.env.DEV) void Promise.all([import('./dev/bot'), import('./dev/look')]).then(([{ makeBot, makeCampaign, unreachable }, { makeLook }]) => { const bot = makeBot(app); Object.assign(window, { app, bot, campaign: makeCampaign(app, bot), look: makeLook(app), unreachable }); });
