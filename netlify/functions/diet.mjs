// Netlify Function: builds a one-day diet plan with the Google Gemini API (free tier available).
// The API key stays on the server (set GEMINI_API_KEY in Netlify env vars).

const CURRENCIES = {
  '₹': 'Indian rupee (INR)',
  '$': 'US dollar (USD)',
  '€': 'Euro (EUR)',
  '£': 'British pound (GBP)'
};
const GOALS = { muscle: 'build muscle', loss: 'lose weight', gain: 'gain weight' };
const PREFS = ['vegetarian', 'non-vegetarian', 'vegan'];

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(500, { error: 'The server is missing GEMINI_API_KEY.' });

  let d;
  try { d = await req.json(); } catch { return json(400, { error: 'Invalid request.' }); }

  const age = +d.age, height = +d.height, weight = +d.weight, budget = +d.budget;
  const goal = d.goal, pref = d.pref, cur = d.currency;

  if (!(age >= 10 && age <= 100) || !(height >= 100 && height <= 250) || !(weight >= 20 && weight <= 300))
    return json(400, { error: 'Check your age, height and weight.' });
  if (!(budget > 0 && budget <= 100000)) return json(400, { error: 'Enter a valid daily budget.' });
  if (!GOALS[goal] || !PREFS.includes(pref) || !CURRENCIES[cur])
    return json(400, { error: 'Invalid goal, preference or currency.' });

  const bmi = weight / Math.pow(height / 100, 2);
  if (goal === 'loss' && (age < 18 || bmi < 18.5))
    return json(400, {
      error: age < 18
        ? 'Weight-loss plans aren’t offered under 18. Please talk to a doctor or dietitian.'
        : 'Your BMI is in the underweight range, so a weight-loss plan isn’t recommended.'
    });

  const prompt =
`You are a nutrition planner. Create a one-day diet plan.
Person: age ${age}, height ${height} cm, weight ${weight} kg, BMI ${bmi.toFixed(1)}.
Goal: ${GOALS[goal]}.
Food preference: ${pref}.
Maximum daily food budget: ${budget} ${cur} (${CURRENCIES[cur]}).
Rules: stay within the budget using affordable, easy-to-find foods with realistic prices for the currency (for ₹ use common Indian foods and rupee prices). Weight loss: a moderate deficit of 300 to 500 kcal, never under 1400 kcal. Weight gain: a surplus of 300 to 500 kcal. Muscle gain: a surplus of 200 to 300 kcal and 1.6 to 2.2 g protein per kg. Give 4 to 6 meals. Every cost is a plain number in ${cur}.
Reply with only JSON in exactly this shape: {"summary":"two sentences on the approach","calories":0,"protein_g":0,"carbs_g":0,"fat_g":0,"meals":[{"name":"Breakfast
