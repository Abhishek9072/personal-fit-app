// Cloudflare Worker: serves the app and builds a one-day diet plan with the Google Gemini API.
// Set GEMINI_API_KEY as a secret in the Worker settings (Variables and Secrets).

const CURRENCIES = {
  '\u20b9': 'Indian rupee (INR)',
  '$': 'US dollar (USD)',
  '\u20ac': 'Euro (EUR)',
  '\u00a3': 'British pound (GBP)'
};
const GOALS = { muscle: 'build muscle', loss: 'lose weight', gain: 'gain weight' };
const PREFS = ['vegetarian', 'non-vegetarian', 'vegan'];

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: { 'Content-Type': 'application/json' }
  });
}

async function handle(req, env) {
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });

  const key = env.GEMINI_API_KEY;
  if (!key) return reply(500, { error: 'The server is missing GEMINI_API_KEY.' });

  let d;
  try {
    d = await req.json();
  } catch (e) {
    return reply(400, { error: 'Invalid request.' });
  }

  const age = Number(d.age);
  const height = Number(d.height);
  const weight = Number(d.weight);
  const budget = Number(d.budget);
  const goal = d.goal;
  const pref = d.pref;
  const cur = d.currency;

  if (!(age >= 10 && age <= 100) || !(height >= 100 && height <= 250) || !(weight >= 20 && weight <= 300)) {
    return reply(400, { error: 'Check your age, height and weight.' });
  }
  if (!(budget > 0 && budget <= 100000)) {
    return reply(400, { error: 'Enter a valid daily budget.' });
  }
  if (!GOALS[goal] || PREFS.indexOf(pref) < 0 || !CURRENCIES[cur]) {
    return reply(400, { error: 'Invalid goal, preference or currency.' });
  }

  const bmi = weight / Math.pow(height / 100, 2);
  if (goal === 'loss' && (age < 18 || bmi < 18.5)) {
    return reply(400, {
      error: age < 18
        ? 'Weight-loss plans are not offered under 18. Please talk to a doctor or dietitian.'
        : 'Your BMI is in the underweight range, so a weight-loss plan is not recommended.'
    });
  }

  const shape = JSON.stringify({
    summary: 'two sentences on the approach',
    calories: 0,
    protein_g: 0,
    carbs_g: 0,
    fat_g: 0,
    meals: [{ name: 'Breakfast', items: [{ food: 'text', qty: 'text', cost: 0 }] }],
    tips: ['3 to 4 short tips on saving money and tracking progress']
  });

  const prompt = [
    'You are a nutrition planner. Create a one-day diet plan.',
    'Person: age ' + age + ', height ' + height + ' cm, weight ' + weight + ' kg, BMI ' + bmi.toFixed(1) + '.',
    'Goal: ' + GOALS[goal] + '.',
    'Food preference: ' + pref + '.',
    'Maximum daily food budget: ' + budget + ' ' + cur + ' (' + CURRENCIES[cur] + ').',
    'Rules: stay within the budget using affordable, easy-to-find foods with realistic prices for the currency (for the Indian rupee use common Indian foods and rupee prices).',
    'Weight loss: a moderate deficit of 300 to 500 kcal, never under 1400 kcal.',
    'Weight gain: a surplus of 300 to 500 kcal.',
    'Muscle gain: a surplus of 200 to 300 kcal and 1.6 to 2.2 g protein per kg.',
    'Give 4 to 6 meals. Every cost is a plain number in ' + cur + '.',
    'Reply with only JSON in exactly this shape: ' + shape
  ].join('\n');

  // Try GEMINI_MODEL first, then other models. Move on if a model is missing or its reply cannot be read.
  const models = [env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'].filter(Boolean);
  let lastError = 'The AI service returned an error. Try again.';

  for (const model of models) {
    let res;
    try {
      res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 8000, temperature: 0.6 }
        })
      });
    } catch (e) {
      lastError = 'Could not reach the AI service. Try again.';
      continue;
    }

    if (res.status === 429) return reply(429, { error: 'Free limit reached. Wait a minute and try again.' });
    if (res.status === 401 || res.status === 403) {
      return reply(502, { error: 'The API key is not working. Check GEMINI_API_KEY in Cloudflare.' });
    }
    if (!res.ok) {
      let detail = '';
      try {
        const e = await res.json();
        detail = (e.error && e.error.message) ? String(e.error.message).slice(0, 140) : '';
      } catch (x) {}
      console.log('Gemini error', model, res.status, detail);
      lastError = 'AI error (' + model + ', HTTP ' + res.status + '): ' + detail;
      continue;
    }

    let reason = '';
    let text = '';
    try {
      const data = await res.json();
      const cand = data.candidates && data.candidates[0];
      reason = (cand && cand.finishReason) || (data.promptFeedback && data.promptFeedback.blockReason) || '';
      const parts = (cand && cand.content && cand.content.parts) || [];
      text = parts.filter(function (p) { return !p.thought; }).map(function (p) { return p.text || ''; }).join('');
      text = text.split(String.fromCharCode(96, 96, 96)).join('');
      const plan = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      if (!Array.isArray(plan.meals) || plan.meals.length === 0) throw new Error('bad shape');
      return reply(200, plan);
    } catch (e) {
      console.log('Could not read plan', model, reason, text.slice(0, 300));
      lastError = 'Could not read the plan (' + model + ', ' + (reason || 'no reason') + '). Try again.';
      continue;
    }
  }

  return reply(502, { error: lastError });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/diet') return handle(request, env);
    return env.ASSETS.fetch(request);
  }
};
