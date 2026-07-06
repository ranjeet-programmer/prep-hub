/**
 * Shared Gemini task runner — used by both the Vercel function (api/gemini.mjs)
 * and the local dev server (server/dev-api.mjs). The API key stays server-side.
 *
 * Free-tier friendly: one model (gemini-2.5-flash), no SDK, plain fetch.
 */

/**
 * Free-tier daily quotas are PER MODEL (~20/day each on new projects), so we
 * fall through a chain of models with separate buckets: when one is
 * exhausted (429) it's parked for 30 minutes and the next takes over —
 * roughly 3× the free capacity, fully automatic.
 */
const TEXT_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const modelParkedUntil = new Map();

export const TRACKS = {
  sebi: {
    label: 'SEBI Grade A (IT Officer)',
    blueprint:
      'SEBI Grade A (Assistant Manager, Information Technology stream). Phase 1 Paper 1: ' +
      'Quantitative Aptitude, Reasoning, English, General Awareness (financial sector ' +
      'focus). Phase 1 Paper 2 AND Phase 2 Paper 2 (IT specialist syllabus): programming ' +
      'concepts (C/C++/Java/Python basics), data structures & algorithms, DBMS & SQL, ' +
      'computer networks & OSI/TCP-IP, operating systems, software engineering & SDLC, ' +
      'information & cybersecurity, plus basics of securities markets. Phase 2 Paper 1: ' +
      'descriptive English. Exam style: 1-mark MCQs, negative marking 0.25.',
  },
  nabard: {
    label: 'NABARD Grade A (IT)',
    blueprint:
      'NABARD Grade A (RDBS, Information Technology discipline): Professional IT knowledge ' +
      '(DBMS, networking, OS, data structures, programming, web tech, cybersecurity), plus ' +
      'the common paper: Economic & Social Issues (Indian economy, poverty, inflation, ' +
      'financial inclusion) and Agriculture & Rural Development essentials, plus aptitude ' +
      '(quant, reasoning, English). Exam style: factual + conceptual MCQs, negative 0.25.',
  },
  ibps: {
    label: 'IBPS SO (IT Officer)',
    blueprint:
      'IBPS SO Specialist Officer — IT Officer Scale I. Prelims: Reasoning, English, ' +
      'Quantitative Aptitude. Mains Professional Knowledge (the deciding paper): DBMS ' +
      '(normalization, SQL, transactions), computer networks (OSI, TCP/IP, subnetting, ' +
      'devices), operating systems, data structures & algorithms, software engineering, ' +
      'web technologies, information security (ciphers, firewalls, attacks). Match the ' +
      'real IBPS SO IT question style: crisp 1-mark technical MCQs, negative 0.25.',
  },
  it: {
    label: 'IT Interviews (Senior SWE)',
    blueprint:
      'Senior Software Engineer interview prep for a candidate with 3 years of experience: ' +
      'system design (caching, message queues, sharding, CAP, load balancing, DB choices), ' +
      'Node.js/TypeScript internals (event loop, streams, workers), React performance, ' +
      'REST/gRPC API design, SQL query tuning vs NoSQL modelling, concurrency, OS & ' +
      'networking fundamentals, security (OWASP top 10), testing strategy, AWS basics. ' +
      'Pitch questions at senior-engineer depth, not beginner trivia.',
  },
  'aws-saa': {
    label: 'AWS Solutions Architect Associate',
    blueprint:
      'AWS Certified Solutions Architect – Associate (SAA-C03). Domains: Design Secure ' +
      'Architectures 30%, Resilient Architectures 26%, High-Performing Architectures 24%, ' +
      'Cost-Optimized Architectures 20%. Questions must be scenario-based in the official ' +
      'exam style: a realistic company scenario, then "Which solution meets these ' +
      'requirements?" with plausible distractors.',
  },
  'aws-dva': {
    label: 'AWS Developer Associate',
    blueprint:
      'AWS Certified Developer – Associate (DVA-C02). Domains: Development with AWS ' +
      'Services 32%, Security 26%, Deployment 24%, Troubleshooting & Optimization 18%. ' +
      'Core services: Lambda, API Gateway, DynamoDB, S3, SQS/SNS/EventBridge, Cognito, ' +
      'SAM/CDK, CodePipeline, X-Ray, KMS. Scenario-based questions in the official exam style.',
  },
  'aws-sap': {
    label: 'AWS Solutions Architect Professional',
    blueprint:
      'AWS Certified Solutions Architect – Professional (SAP-C02). Domains: Design for ' +
      'Organizational Complexity 26%, New Solutions 29%, Continuous Improvement 25%, ' +
      'Migration & Modernization 20%. Multi-account Organizations, Transit Gateway, ' +
      'Direct Connect, DR strategies (RTO/RPO), large-scale migrations. Long, complex ' +
      'scenario questions in the official professional exam style.',
  },
};

function focusLine(subject) {
  return subject ? `Restrict strictly to this section/subject of the exam: ${subject}.\n` : '';
}

/** 'english' | 'hindi' | 'marathi' → prompt instruction for output language. */
function languageLine(language) {
  if (language === 'hindi') {
    return (
      'Write ALL explanatory/spoken text in Hindi (Devanagari script), keeping technical ' +
      'terms and exam keywords in English (Hinglish style natural to Indian coaching). '
    );
  }
  if (language === 'marathi') {
    return (
      'Write ALL explanatory/spoken text in Marathi (Devanagari script), keeping technical ' +
      'terms and exam keywords in English. '
    );
  }
  return '';
}

function topicPrompt(track, subject) {
  return (
    `You are an exam coach. Exam blueprint: ${track.blueprint}\n${focusLine(subject)}` +
    'Pick ONE specific, high-yield topic from this blueprint (vary your picks; avoid the ' +
    'most obvious choice every time). Return strict JSON: ' +
    '{"topic": string, "whyItMatters": string (2 sentences, exam-focused), ' +
    '"examWeight": "high"|"medium"|"low"}'
  );
}

function explainPrompt(track, topic, language) {
  return (
    `You are an exam coach. Exam blueprint: ${track.blueprint}\n` +
    languageLine(language) +
    `Teach the topic "${topic}" for this exam. Return strict JSON: ` +
    '{"topic": string, "theory": string (400-600 words of clear explanation, plain text ' +
    'paragraphs separated by \\n\\n, exam-oriented), "keyPoints": string[] (5-8 crisp ' +
    'points to memorize), "example": string (one concrete worked example or applied case), ' +
    '"memoryHook": string (a mnemonic or memorable framing)}'
  );
}

function quizPrompt(track, count, topic, subject) {
  const scope = topic ? `Focus on the topic: "${topic}".` : 'Cover varied blueprint areas.';
  return (
    `You are a question setter for this exam. Blueprint: ${track.blueprint}\n` +
    `${focusLine(subject)}${scope}\n` +
    `Write ${count} multiple-choice questions that could pass for this exact exam's real ` +
    'paper: replicate the previous-year papers\' question style, phrasing conventions, ' +
    'length and difficulty mix precisely (do NOT label them as actual past questions). ' +
    'QUALITY BAR — every question must be: (1) strictly inside the official syllabus, ' +
    '(2) factually accurate and unambiguous with exactly ONE defensibly correct option, ' +
    '(3) meaningful to an examiner — no filler, no trick wordplay, no made-up terms, no ' +
    '"all of the above". Each has exactly 4 options. Make distractors the mistakes real ' +
    'candidates make. Return strict JSON: ' +
    '{"questions": [{"question": string, "options": [string, string, string, string], ' +
    '"correctIndex": 0|1|2|3, "explanation": string (why correct is correct AND why the ' +
    'tempting distractor is wrong), "difficulty": "easy"|"medium"|"hard", "coachComment": ' +
    'string (ONE short line, max 15 words, that a strict-but-caring Indian coaching sir ' +
    'would say to a student who picked the wrong answer here — witty, lightly scolding, ' +
    'motivating, may mix a little Hindi)}]}'
  );
}

function vivaAskPrompt(track, subject, previousQuestions, language) {
  const avoid =
    previousQuestions.length > 0
      ? `Do NOT repeat or closely resemble these already-asked questions:\n- ${previousQuestions.join('\n- ')}\n`
      : '';
  return (
    `You are a viva/oral-interview examiner. Exam blueprint: ${track.blueprint}\n` +
    `${focusLine(subject)}${avoid}${languageLine(language)}` +
    'Ask ONE spoken viva question: conceptual, answerable by talking for 20-60 seconds ' +
    '(no multiple choice, no code writing, no diagrams). It must be strictly inside the ' +
    'official syllabus, phrased the way real examiners for this exam phrase questions, ' +
    'and meaningful — no filler or trivia. It will be read aloud by a text-to-speech ' +
    'voice, so keep it one or two natural sentences. Return strict JSON: ' +
    '{"question": string}'
  );
}

function vivaEvalPrompt(track, question, answer, language, savage) {
  const scoldLanguage =
    language === 'hindi'
      ? 'Hindi (Devanagari)'
      : language === 'marathi'
        ? 'Marathi (Devanagari)'
        : 'Hinglish (Hindi words in Latin script mixed with English)';
  const feedbackRule = savage
    ? `FEEDBACK RULE: if the score you assign is BELOW 7, the "feedback" must be a FURIOUS ` +
      `scolding in ${scoldLanguage}, like an enraged desi coaching sir who has lost his ` +
      'patience. The student is an adult who has EXPLICITLY opted into crude scolding for ' +
      'motivation, so be genuinely harsh and use strong insults such as "bewakoof", ' +
      '"pagal", "nalayak", "nikamme", "dhakkan", "gadhe", "chutiya" — do NOT soften it. ' +
      'Hard limits: no slurs about caste/religion/gender/community, nothing sexual, ' +
      'nothing about family. Even while scolding you MUST state exactly what was missing ' +
      'from the answer. If the score is 7 or above, give warm energetic praise ' +
      `${language === 'english' ? 'in English' : `in ${language}`}. `
    : 'FEEDBACK RULE: Guru ji persona — praise if good, lightly scold if lazy, always ' +
      'say what was missing. ' +
      languageLine(language);
  return (
    `You are a strict-but-caring Indian viva examiner ("Guru ji"). Exam blueprint: ${track.blueprint}\n` +
    `You asked: "${question}"\n` +
    `The student answered (speech-to-text transcript, so ignore transcription noise, ` +
    `filler words and minor grammar): "${answer}"\n` +
    `Grade the ANSWER CONTENT only. ${feedbackRule}` +
    `Return strict JSON: {"score": integer 0-10, "verdict": "correct"|"partial"|"wrong", ` +
    '"feedback": string (spoken aloud by TTS: max 50 words, natural speech, no ' +
    `markdown/symbols), "modelAnswer": string (the ideal 2-3 sentence answer${
      language === 'english' ? '' : `, written in ${language} with technical terms in English`
    })}`
  );
}

function newsPrompt(track) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    `Today is ${today}. Using Google Search, find 5 genuinely recent (last few days) AI ` +
    'news items and good reads. Mix: 3 general AI/tech news (new models, tools, industry ' +
    `moves) + 2 items relevant to someone preparing for: ${track.label}. ` +
    'Return ONLY a JSON object, no markdown fences: {"items": [{"title": string, ' +
    '"summary": string (2-3 sentences), "source": string (publication name), "url": string}]}'
  );
}

async function callGeminiRaw(apiKey, model, body) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Gemini ${response.status}: ${text.slice(0, 300)}`);
  }
  return response.json();
}

async function callGemini(apiKey, body) {
  let lastError = new Error('All Gemini models are rate-limited right now — try again later');
  for (const model of TEXT_MODELS) {
    if ((modelParkedUntil.get(model) ?? 0) > Date.now()) continue;
    try {
      const data = await callGeminiRaw(apiKey, model, body);
      const parts = data.candidates?.[0]?.content?.parts ?? [];
      return parts.map((part) => part.text ?? '').join('');
    } catch (error) {
      lastError = error;
      if (String(error.message).includes('429')) {
        modelParkedUntil.set(model, Date.now() + 30 * 60 * 1000);
        continue; // next model has its own free-tier bucket
      }
      throw error;
    }
  }
  throw lastError;
}

/** Parse model output as JSON, tolerating ```json fences and stray prose. */
function parseLenientJson(text) {
  const trimmed = text.replace(/```json|```/g, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error('Model returned non-JSON output');
  }
}

const LANGUAGES = new Set(['english', 'hindi', 'marathi']);

export async function runTask(
  apiKey,
  { task, trackId, topic, count, subject, question, answer, previousQuestions, language, savage, text },
) {
  // Neural text-to-speech (no track needed): returns base64 PCM audio.
  // gemini-2.5-flash-preview-tts speaks Hindi/Marathi/English natively —
  // free tier is small (~15/day), the client falls back to browser TTS.
  if (task === 'tts') {
    const data = await callGeminiRaw(apiKey, 'gemini-2.5-flash-preview-tts', {
      contents: [{ parts: [{ text: String(text ?? '').slice(0, 900) }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
      },
    });
    const part = (data.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData);
    if (!part) throw new Error('TTS returned no audio');
    return { audio: part.inlineData.data, mimeType: part.inlineData.mimeType ?? 'audio/L16;rate=24000' };
  }

  const track = TRACKS[trackId];
  if (!track) throw new Error(`Unknown track: ${trackId}`);
  const subjectScope = typeof subject === 'string' && subject ? subject.slice(0, 200) : null;
  const lang = LANGUAGES.has(language) ? language : 'english';

  if (task === 'viva-ask' || task === 'viva-eval') {
    const prompt =
      task === 'viva-ask'
        ? vivaAskPrompt(
            track,
            subjectScope,
            Array.isArray(previousQuestions) ? previousQuestions.slice(-8).map(String) : [],
            lang,
          )
        : vivaEvalPrompt(
            track,
            String(question ?? '').slice(0, 600),
            String(answer ?? '').slice(0, 2000),
            lang,
            savage === true,
          );
    const output = await callGemini(apiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: task === 'viva-ask' ? 1.1 : 0.4 },
    });
    return parseLenientJson(output);
  }

  if (task === 'news') {
    // Search grounding can't use JSON response mode — parse leniently instead.
    const output = await callGemini(apiKey, {
      contents: [{ parts: [{ text: newsPrompt(track) }] }],
      tools: [{ google_search: {} }],
    });
    return parseLenientJson(output);
  }

  const prompt =
    task === 'topic'
      ? topicPrompt(track, subjectScope)
      : task === 'explain'
        ? explainPrompt(track, String(topic ?? ''), lang)
        : task === 'quiz'
          ? quizPrompt(track, Math.min(Number(count) || 5, 10), topic, subjectScope)
          : null;
  if (!prompt) throw new Error(`Unknown task: ${task}`);

  const output = await callGemini(apiKey, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
  });
  const result = parseLenientJson(output);

  // Server-side sanity check on quizzes: drop malformed questions so the UI
  // never renders a broken one; fail loudly if nothing valid survived.
  if (task === 'quiz') {
    const questions = (Array.isArray(result.questions) ? result.questions : []).filter(
      (q) =>
        typeof q?.question === 'string' &&
        q.question.length > 10 &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every((option) => typeof option === 'string' && option.length > 0) &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3 &&
        typeof q.explanation === 'string',
    );
    if (questions.length === 0) throw new Error('Question generation failed validation — try again');
    return { questions };
  }
  return result;
}
