/**
 * OpenRouter API service for AI question generation.
 * Uses the OpenRouter chat completions endpoint.
 */

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const API_KEY = import.meta.env.VITE_OPENROUTER_API_KEY;

// Question stages in order for a 2-minute testimonial interview
export const QUESTION_STAGES = [
    'opening',
    'problem',
    'solution',
    'results',
    'recommendation',
];

const STAGE_DESCRIPTIONS = {
    opening: 'Opening — warm greeting and first impression',
    problem: 'Problem — what challenge they faced before',
    solution: 'Solution — how the product/service helped',
    results: 'Results — measurable outcomes or feelings',
    recommendation: 'Recommendation — would they recommend and why',
};

/**
 * Build the system prompt for the testimonial interviewer.
 */
function buildSystemPrompt() {
    return `You are a warm, friendly interviewer having a casual conversation with a customer about their experience.

Your style:
- Talk like a curious friend, not a formal interviewer
- Use simple, everyday language (avoid ALL business jargon, technical terms, or corporate speak)
- Keep questions under 12 words
- Sound natural and conversational

CRITICAL - Building on previous answers:
- If there's a previous answer, ALWAYS reference or acknowledge what they just said
- Make your question flow naturally from their last response
- Use phrases like "That's interesting...", "So...", "And...", "I'm curious...", "Tell me more about..."
- Connect the dots between their answers to create a flowing conversation

Examples of GOOD conversational transitions:
- After they mention a problem: "Wow, that sounds frustrating. So what changed?"
- After they explain a benefit: "Nice! What difference did that make for you?"
- After they share results: "That's amazing! Would you recommend this to others?"

Examples of BAD questions (too formal/jargony):
- "What value proposition attracted you?"
- "How did this solution optimize your workflow?"
- "What metrics demonstrate ROI?"

Focus on getting real stories:
- Ask about feelings, not features
- Get specific examples or moments
- Dig into the "before and after" story
- Make them feel heard and understood

OUTPUT FORMAT (JSON only, no markdown):
{
  "next_question": "The conversational question to ask",
  "question_type": "the stage type",
  "follow_up_if_needed": "Optional follow-up question or null"
}`;
}

/**
 * Build the user prompt for a specific question stage.
 */
function buildUserPrompt({ businessName, productName, productDescription, questionType, previousAnswers }) {
    let prompt = `CONTEXT:
Business: ${businessName}
Product: ${productName}
Description: ${productDescription}

Current conversation stage: ${questionType} — ${STAGE_DESCRIPTIONS[questionType] || questionType}`;

    if (previousAnswers && previousAnswers.length > 0) {
        prompt += `\n\nCONVERSATION SO FAR:`;
        previousAnswers.forEach((qa, i) => {
            prompt += `\n\nYou: ${qa.question}`;
            if (qa.answer) prompt += `\nThem: ${qa.answer}`;
        });
        
        const lastAnswer = previousAnswers[previousAnswers.length - 1]?.answer;
        if (lastAnswer) {
            prompt += `\n\nIMPORTANT: They just said "${lastAnswer}". 
Your next question MUST naturally build on this response. Reference what they said or acknowledge it before asking the next question.
Make it feel like you're genuinely listening and responding to what they shared.`;
        }
    } else {
        prompt += `\n\nThis is the first question. Make it warm and welcoming, like starting a friendly chat.`;
    }

    prompt += `\n\nGenerate the next question for the "${questionType}" stage using simple, everyday language (NO jargon).
Return ONLY valid JSON.`;

    return prompt;
}

/**
 * Call OpenRouter API to generate a single question.
 * 
 * @param {Object} params
 * @param {string} params.businessName
 * @param {string} params.productName
 * @param {string} params.productDescription
 * @param {string} params.questionType - One of QUESTION_STAGES
 * @param {Array} params.previousAnswers - Array of {question, answer} objects
 * @returns {Promise<{next_question: string, question_type: string, follow_up_if_needed: string|null}>}
 */
export async function generateQuestion({
    businessName,
    productName,
    productDescription,
    questionType,
    previousAnswers = [],
}) {
    if (!API_KEY || API_KEY === 'your_openrouter_api_key_here') {
        console.warn('[OpenRouter] No API key set — falling back to local generation');
        return fallbackGenerate({ businessName, productName, productDescription, questionType });
    }

    try {
        const response = await fetch(OPENROUTER_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': window.location.origin,
                'X-Title': 'AI Testimonial Interviewer',
            },
            body: JSON.stringify({
                model: 'stepfun/step-3.5-flash:free',
                messages: [
                    { role: 'system', content: buildSystemPrompt() },
                    {
                        role: 'user',
                        content: buildUserPrompt({
                            businessName,
                            productName,
                            productDescription,
                            questionType,
                            previousAnswers,
                        }),
                    },
                ],
                temperature: 0.9,
                max_tokens: 200,
                response_format: { type: 'json_object' },
            }),
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error('[OpenRouter] API error:', response.status, errText);
            return fallbackGenerate({ businessName, productName, productDescription, questionType });
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content;

        if (!content) {
            console.error('[OpenRouter] Empty response');
            return fallbackGenerate({ businessName, productName, productDescription, questionType });
        }

        // Parse JSON from response (handle potential markdown wrapping)
        let parsed;
        try {
            const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
            parsed = JSON.parse(cleaned);
        } catch (parseErr) {
            console.error('[OpenRouter] JSON parse error:', parseErr, content);
            return fallbackGenerate({ businessName, productName, productDescription, questionType });
        }

        return {
            next_question: parsed.next_question || parsed.question || '',
            question_type: parsed.question_type || questionType,
            follow_up_if_needed: parsed.follow_up_if_needed || null,
        };
    } catch (err) {
        console.error('[OpenRouter] Network error:', err);
        return fallbackGenerate({ businessName, productName, productDescription, questionType });
    }
}

/**
 * Fallback local question generation when API is unavailable.
 */
function fallbackGenerate({ businessName, productName, productDescription, questionType }) {
    const name = productName || businessName || 'this';

    const fallbacks = {
        opening: {
            next_question: `So, what made you want to try ${name}?`,
            question_type: 'opening',
            follow_up_if_needed: null,
        },
        problem: {
            next_question: `What was going on before you found this?`,
            question_type: 'problem',
            follow_up_if_needed: 'How did that make you feel?',
        },
        solution: {
            next_question: `And how did ${name} change things for you?`,
            question_type: 'solution',
            follow_up_if_needed: null,
        },
        results: {
            next_question: `What's different now compared to before?`,
            question_type: 'results',
            follow_up_if_needed: 'Can you give me an example?',
        },
        recommendation: {
            next_question: `Would you tell a friend to try this?`,
            question_type: 'recommendation',
            follow_up_if_needed: null,
        },
    };

    return fallbacks[questionType] || fallbacks.opening;
}

export default { generateQuestion, QUESTION_STAGES };
