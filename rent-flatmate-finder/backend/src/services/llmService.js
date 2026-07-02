/**
 * Compatibility scoring service.
 *
 * Primary path: call an LLM (Anthropic Claude) with the tenant profile and
 * listing details, and ask it to return a JSON score (0-100) + explanation.
 *
 * Fallback path: if the LLM key is missing, the call fails, times out, or
 * returns unparsable output, we compute a deterministic rule-based score so
 * the feature never breaks the user flow.
 */

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const LLM_TIMEOUT_MS = 8000;

function buildPrompt(tenantProfile, listing) {
  return `Given this room listing: ${JSON.stringify({
    location: listing.location,
    rent: listing.rent,
    available_from: listing.available_from,
    room_type: listing.room_type,
    furnishing_status: listing.furnishing_status,
  })} and this tenant profile: ${JSON.stringify({
    preferred_location: tenantProfile.preferred_location,
    budget_min: tenantProfile.budget_min,
    budget_max: tenantProfile.budget_max,
    move_in_date: tenantProfile.move_in_date,
  })}, compute a compatibility score from 0 to 100 based on budget and location match. Return JSON only, no prose, no markdown fences, in this exact shape: { "score": number, "explanation": string }. The explanation must be one short sentence (max 30 words).`;
}

async function callAnthropic(prompt) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY not configured');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

  try {
    const response = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-20241022',
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Anthropic API error ${response.status}: ${text}`);
    }

    const data = await response.json();
    const textBlock = (data.content || []).find((b) => b.type === 'text');
    if (!textBlock) throw new Error('No text block in LLM response');

    const cleaned = textBlock.text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    if (
      typeof parsed.score !== 'number' ||
      parsed.score < 0 ||
      parsed.score > 100 ||
      typeof parsed.explanation !== 'string'
    ) {
      throw new Error('LLM response failed shape validation');
    }

    return {
      score: Math.round(parsed.score),
      explanation: parsed.explanation.slice(0, 300),
      source: 'llm',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Deterministic rule-based fallback.
 * Budget fit: how well the listing rent sits inside the tenant's range.
 * Location fit: exact / partial (city vs area) / no match on free-text location.
 */
function ruleBasedScore(tenantProfile, listing) {
  const { budget_min, budget_max, preferred_location } = tenantProfile;
  const { rent, location } = listing;

  // Budget component (0-60 points)
  let budgetPoints;
  if (rent >= budget_min && rent <= budget_max) {
    budgetPoints = 60;
  } else {
    const range = Math.max(budget_max - budget_min, 1);
    const distance = rent < budget_min ? budget_min - rent : rent - budget_max;
    const penalty = Math.min(60, (distance / range) * 60);
    budgetPoints = Math.max(0, 60 - penalty);
  }

  // Location component (0-40 points) - simple normalized string comparison
  const norm = (s) => (s || '').toLowerCase().trim();
  const tenantLoc = norm(preferred_location);
  const listingLoc = norm(location);
  let locationPoints;
  if (tenantLoc === listingLoc) {
    locationPoints = 40;
  } else if (tenantLoc && listingLoc && (listingLoc.includes(tenantLoc) || tenantLoc.includes(listingLoc))) {
    locationPoints = 25;
  } else {
    locationPoints = 5;
  }

  const score = Math.round(budgetPoints + locationPoints);
  const budgetNote =
    rent >= budget_min && rent <= budget_max
      ? 'within budget'
      : rent < budget_min
      ? 'below stated budget range'
      : 'above stated budget range';
  const locationNote =
    locationPoints === 40 ? 'exact location match' : locationPoints === 25 ? 'nearby/partial location match' : 'different location';

  return {
    score,
    explanation: `Rule-based fallback: rent is ${budgetNote}; ${locationNote}.`,
    source: 'rule_based',
  };
}

async function computeCompatibility(tenantProfile, listing) {
  const prompt = buildPrompt(tenantProfile, listing);
  try {
    return await callAnthropic(prompt);
  } catch (err) {
    console.warn('[llmService] LLM scoring failed, falling back to rule-based score:', err.message);
    return ruleBasedScore(tenantProfile, listing);
  }
}

module.exports = { computeCompatibility, ruleBasedScore, buildPrompt };
