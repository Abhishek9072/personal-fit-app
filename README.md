# Personal Fit

Files:
- index.html - the whole app (calls /api/diet for the AI diet plan)
- functions/api/diet.js - AI diet planner for Cloudflare Pages
- netlify/functions/diet.mjs + netlify.toml - same planner for Netlify

Set GEMINI_API_KEY (free key from aistudio.google.com) as a secret/environment variable on your host.
Login and workout data are saved in each visitor's browser (localStorage).
