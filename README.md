# Personal Fit – Netlify deploy

Files:
- index.html – the whole app
- netlify/functions/diet.mjs – AI diet planner (calls the Gemini API)
- netlify.toml – Netlify settings

## Deploy
1. Put this folder in a GitHub repo (or drag the unzipped folder into Netlify's "Deploy manually" box – functions need a Git or CLI deploy, so GitHub is easiest).
2. Netlify > Add new site > Import from Git > pick the repo. No build command; publish directory is ".".
3. Site configuration > Environment variables > add:
   GEMINI_API_KEY = your free key from aistudio.google.com (Get API key)
   (optional) GEMINI_MODEL = a specific Gemini model name
4. Trigger a new deploy. Open the site > Diet tab > Create my diet plan.

## Notes
- Login and workout data are saved in each visitor's browser (localStorage). They don't sync across devices.
- Anyone who opens your site can call the diet function, which uses your free Gemini quota, so heavy use can hit the free limits.
