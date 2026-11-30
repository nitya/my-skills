// Example pre-render hook: screenshot the demo's static page into .work/shots/, so a post can show it.
// Declared in social.config.json "hooks". Runs in social/ with SOCIAL_ENGINE etc. set by the engine.
const { screenshot } = await import(`${process.env.SOCIAL_ENGINE}/hooks-api.mjs`);
await screenshot({ file: 'site/index.html', out: '.work/shots/site.png', width: 1200, height: 560, scale: 1.5 });
