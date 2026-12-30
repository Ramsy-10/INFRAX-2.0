import type {
  Competition,
  DocumentRecord,
  FaqKnowledgeEntry,
  RoadmapMilestone,
  SiteContentData,
} from '../types/infrax';
import { SUGGESTED_QUESTIONS } from './faqApi';

export const FALLBACK_ANSWER =
  "I couldn't find an accurate answer to that question in the InfraX information available to me. Please check the official website or contact the InfraX organizing committee for assistance.";

export interface ChatMatchActionLink {
  label: string;
  url: string;
  docId?: string;
}

export interface FaqMatchResult {
  matched: boolean;
  isGreeting?: boolean;
  entry: FaqKnowledgeEntry | null;
  answer: string;
  category: string | null;
  links: ChatMatchActionLink[];
  suggestedQuestions: string[];
  score: number;
}

export interface LiveSiteContext {
  competitions?: Competition[];
  documents?: DocumentRecord[];
  siteContent?: SiteContentData;
  roadmapMilestones?: RoadmapMilestone[];
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'am',
  'was',
  'were',
  'be',
  'been',
  'being',
  'do',
  'does',
  'did',
  'can',
  'could',
  'will',
  'would',
  'should',
  'shall',
  'may',
  'might',
  'have',
  'has',
  'had',
  'i',
  'me',
  'my',
  'we',
  'our',
  'you',
  'your',
  'it',
  'its',
  'this',
  'that',
  'these',
  'those',
  'to',
  'for',
  'of',
  'in',
  'on',
  'at',
  'by',
  'with',
  'from',
  'about',
  'as',
  'into',
  'and',
  'or',
  'but',
  'if',
  'so',
  'then',
  'there',
  'here',
  'please',
  'pls',
  'tell',
  'know',
  'get',
  'give',
  'find',
  'show',
  'any',
  'more',
  'what',
  'which',
  'who',
  'whom',
  'where',
  'when',
  'why',
  'how',
]);

// Canonical intent expansions to handle natural variations in student questions
const PHRASE_EXPANSIONS: readonly [RegExp, string][] = [
  [/\bsign[\s-]?up\b/g, 'register registration signup'],
  [/\benroll(?:ment)?\b/g, 'register registration'],
  [/\bparticipate\b/g, 'participate register'],
  [/\bregistration\s+link\b/g, 'register registration link'],
  [/\bjoin\b/g, 'join participate'],
  [/\binter[\s-]?school\b/g, 'interschool inter school'],
  [/\bother\s+schools?\b/g, 'interschool inter school other schools'],
  [/\binvited\s+schools?\b/g, 'interschool inter school invited schools'],
  [/\bintra[\s-]?school\b/g, 'intraschool intra school'],
  [/\bshort[\s-]?film\b/g, 'short film'],
  [/\bvideo[\s-]?edit(?:ing)?\b/g, 'video editing'],
  [/\bweb[\s-]?design(?:ing)?\b/g, 'web design website'],
  [/\bgraphic[\s-]?design(?:ing)?\b/g, 'graphic design'],
  [/\bpresentation[\s-]?design\b/g, 'presentation design slides'],
  [/\bict[\s-]?quiz\b/g, 'ict quiz'],
  [/\bdeadline(?:s)?\b/g, 'deadline schedule closing date'],
  [/\bcutoff\b/g, 'deadline schedule'],
  [/\blast\s+date\b/g, 'deadline schedule'],
  [/\btimetable\b/g, 'schedule timeline'],
  [/\bcalendar\b/g, 'schedule timeline'],
  [/\broadmap\b/g, 'roadmap schedule timeline'],
  [/\blocation\b/g, 'venue location held where'],
  [/\baddress\b/g, 'venue location held where'],
  [/\bplace\b/g, 'venue location held where'],
  [/\bheld\b/g, 'venue held where'],
  [/\bvote|voting|ballot|poll\b/g, 'vote voting public'],
  [/\bguideline(?:s)?\b/g, 'guidelines rules pdf'],
  [/\brule(?:s)?\b/g, 'rules guidelines'],
  [/\bregulation(?:s)?\b/g, 'rules guidelines'],
  [/\bsyllabus\b/g, 'guidelines rules'],
  [/\bupload\b/g, 'submit submission upload'],
  [/\bsubmit(?:ting|ted)?\b/g, 'submit submission'],
  [/\bdeliverable(?:s)?\b/g, 'submission submit'],
  [/\beligib(?:le|ility)\b/g, 'eligible eligibility grades'],
  [/\bregistration\s+fee(?:s)?\b/g, 'fee cost free registration'],
  [/\bfee(?:s)?\b/g, 'fee cost free'],
  [/\bcost(?:s)?\b/g, 'fee cost free'],
  [/\bsponsor(?:s|ship)?\b/g, 'sponsor sponsors partnership'],
  [/\bpartner(?:s|ship|ships)?\b/g, 'sponsor partner partnership'],
  [/\bcontact\b/g, 'contact organizer email support'],
  [/\bhelp\b/g, 'contact organizer support'],
];

const GREETING_PATTERN =
  /^(hi|hello|hey|good morning|good afternoon|good evening|greetings|ayubowan|thanks|thank you|ok|okay)[!.? ]*$/i;

export function normalizeInputText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/what's/g, 'what is')
    .replace(/where's/g, 'where is')
    .replace(/when's/g, 'when is')
    .replace(/who's/g, 'who is')
    .replace(/how's/g, 'how is')
    .replace(/can't/g, 'cannot')
    .replace(/won't/g, 'will not')
    .replace(/don't/g, 'do not')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandIntentText(normalized: string): string {
  let expanded = normalized;
  for (const [pattern, replacement] of PHRASE_EXPANSIONS) {
    expanded = expanded.replace(pattern, replacement);
  }
  return expanded.replace(/\s+/g, ' ').trim();
}

function tokenizeContent(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function tokenizeAll(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

// Bounded Levenshtein distance for reasonable spelling mistake tolerance
function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 99;

  const prev = new Array<number>(lb + 1);
  const curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > 2) return 99;
    for (let j = 0; j <= lb; j++) prev[j] = curr[j];
  }
  return prev[lb];
}

function tokenSimilarity(queryToken: string, targetToken: string): number {
  if (queryToken === targetToken) return 1;
  if (queryToken.length >= 4 && targetToken.startsWith(queryToken)) return 0.85;
  if (targetToken.length >= 4 && queryToken.startsWith(targetToken)) return 0.85;
  if (queryToken.length < 4 || targetToken.length < 4) return 0;

  const dist = levenshteinDistance(queryToken, targetToken);
  if (dist === 1 && queryToken.length >= 4) return 0.78;
  if (dist === 2 && queryToken.length >= 7) return 0.58;
  return 0;
}

function bigramDice(aTokens: string[], bTokens: string[]): number {
  if (aTokens.length < 2 || bTokens.length < 2) return 0;
  const aBigrams = new Set<string>();
  for (let i = 0; i < aTokens.length - 1; i++) {
    aBigrams.add(`${aTokens[i]}_${aTokens[i + 1]}`);
  }
  const bBigrams = new Set<string>();
  for (let i = 0; i < bTokens.length - 1; i++) {
    bBigrams.add(`${bTokens[i]}_${bTokens[i + 1]}`);
  }
  let hits = 0;
  aBigrams.forEach((bg) => {
    if (bBigrams.has(bg)) hits += 1;
  });
  return (2 * hits) / (aBigrams.size + bBigrams.size);
}

function scoreEntry(
  rawNormalized: string,
  expandedQuery: string,
  queryContentTokens: string[],
  rawContentTokens: string[],
  entry: FaqKnowledgeEntry
): number {
  const normQuestion = normalizeInputText(entry.question);
  const expQuestion = expandIntentText(normQuestion);
  const questionTokens = tokenizeContent(expQuestion);

  const keywordPhrases = entry.keywords.map((k) => normalizeInputText(k)).filter(Boolean);
  const keywordTokens = Array.from(
    new Set(keywordPhrases.flatMap((kp) => tokenizeContent(expandIntentText(kp))))
  );

  const answerTokens = tokenizeContent(expandIntentText(normalizeInputText(entry.answer)));
  const categoryNorm = normalizeInputText(entry.category);

  let score = 0;
  let strongMatches = 0;
  let maxMatchedPhraseWords = 0;

  // 1. Exact or direct substring match with FAQ question
  if (rawNormalized === normQuestion) {
    return 100;
  }
  if (normQuestion.includes(rawNormalized) && rawNormalized.length >= 8) {
    score += 24;
    strongMatches += 2;
    maxMatchedPhraseWords = Math.max(maxMatchedPhraseWords, rawNormalized.split(' ').length);
  }

  // 2. Keyword phrase matching (high signal)
  for (const kp of keywordPhrases) {
    if (!kp) continue;
    const wordCount = kp.split(' ').length;
    if (rawNormalized === kp) {
      score += 32;
      strongMatches += 2;
      maxMatchedPhraseWords = Math.max(maxMatchedPhraseWords, wordCount);
    } else if (
      kp.length >= 4 &&
      (rawNormalized.includes(kp) || expandedQuery.includes(kp))
    ) {
      // Longer multi-word phrases earn higher specificity
      score += 12 + wordCount * 5;
      strongMatches += 1;
      maxMatchedPhraseWords = Math.max(maxMatchedPhraseWords, wordCount);
    }
  }

  // 3. Token-by-token overlap with typo tolerance across keywords, question, and answer
  for (const qt of queryContentTokens) {
    let bestKeywordSim = 0;
    for (const kt of keywordTokens) {
      const sim = tokenSimilarity(qt, kt);
      if (sim > bestKeywordSim) bestKeywordSim = sim;
    }

    let bestQuestionSim = 0;
    for (const qst of questionTokens) {
      const sim = tokenSimilarity(qt, qst);
      if (sim > bestQuestionSim) bestQuestionSim = sim;
    }

    let bestAnswerSim = 0;
    for (const at of answerTokens) {
      const sim = tokenSimilarity(qt, at);
      if (sim > bestAnswerSim) bestAnswerSim = sim;
    }

    if (bestKeywordSim >= 0.58) {
      score += bestKeywordSim * 7.5;
      strongMatches += 1;
    }
    if (bestQuestionSim >= 0.58) {
      score += bestQuestionSim * 5.5;
      if (bestKeywordSim < 0.58) strongMatches += 1;
    }
    if (bestAnswerSim >= 0.78) {
      score += bestAnswerSim * 1.8;
    }
  }

  // 4. Bigram structural similarity between question phrasing
  const qAll = tokenizeAll(rawNormalized);
  const targetAll = tokenizeAll(normQuestion);
  const dice = bigramDice(qAll, targetAll);
  score += dice * 14;

  // 5. Category alignment boost when query directly references category concepts
  const catTokens = tokenizeContent(categoryNorm);
  for (const ct of catTokens) {
    if (rawContentTokens.some((rt) => tokenSimilarity(rt, ct) >= 0.8)) {
      score += 3;
    }
  }

  // 6. Disambiguation guards so distinct concepts don't steal from one another
  const asksInter = /\binterschool\b|\binter school\b|\bother schools?\b|\binvited schools?\b/.test(expandedQuery);
  const asksIntra = /\bintraschool\b|\bintra school\b/.test(expandedQuery);
  const asksVoting = /\bvoting\b|\bvote\b/.test(expandedQuery);
  const asksShortFilm = /\bshort film\b/.test(expandedQuery);
  const asksVideoEdit = /\bvideo editing\b/.test(expandedQuery);
  const asksSubmit = /\bsubmit\b|\bsubmission\b|\bupload\b/.test(expandedQuery);
  const asksRegister = /\bregister\b|\bregistration\b|\bsignup\b/.test(expandedQuery);
  const asksVenue = /\bvenue\b|\bheld\b|\blocation\b/.test(expandedQuery);
  const asksDeadline = /\bdeadline\b|\bschedule\b|\btimeline\b|\broadmap\b/.test(expandedQuery);

  if (asksInter && !asksIntra) {
    if (entry.id === 'faq-inter-school-competitions' || normQuestion.includes('inter school')) {
      score += 24;
    } else if (entry.id === 'faq-intra-school-competitions') {
      score -= 16;
    }
  }
  if (asksIntra && !asksInter) {
    if (entry.id === 'faq-intra-school-competitions' || normQuestion.includes('intra school')) {
      score += 18;
    } else if (entry.id === 'faq-inter-school-competitions') {
      score -= 14;
    }
  }
  if (asksVoting && asksShortFilm) {
    if (entry.category === 'Voting') score += 16;
  } else if (asksShortFilm && !asksVoting) {
    if (entry.id === 'faq-comp-short-film') score += 14;
  }
  if (asksVideoEdit) {
    if (entry.id === 'faq-comp-video-editing') score += 14;
  }
  if (asksSubmit && !asksRegister) {
    if (entry.category === 'Submissions') score += 10;
  }
  if (asksRegister && !asksSubmit) {
    if (entry.category === 'Registration') score += 8;
  }
  if (asksVenue && entry.category === 'Venue') {
    score += 10;
  }
  if (asksDeadline && entry.category === 'Event Schedule') {
    score += 10;
  }

  // Coverage penalty for multi-word queries that only matched a tiny fraction of query tokens
  if (rawContentTokens.length >= 3 && strongMatches === 0) {
    return 0;
  }

  // Guard against overly generic or single-token overlap on multi-word off-topic questions
  const specificTokens = rawContentTokens.filter(
    (t) => t !== 'infrax' && t !== 'event' && t !== 'right' && t !== 'now' && t !== 'today'
  );
  if (specificTokens.length >= 2) {
    let specificHits = 0;
    const allTarget = [...keywordTokens, ...questionTokens];
    for (const st of specificTokens) {
      const expTokens = tokenizeContent(expandIntentText(st));
      const matched = expTokens.some((et) =>
        allTarget.some((tt) => tokenSimilarity(et, tt) >= 0.72)
      );
      if (matched) specificHits += 1;
    }
    const minRequired = specificTokens.length >= 4 ? 2 : 1;
    if (specificHits < minRequired) {
      return 0;
    }
    // If only 1 specific token matched across a multi-word query, require a genuine 2+ word phrase match
    if (specificHits === 1 && specificTokens.length >= 2 && maxMatchedPhraseWords < 2) {
      return 0;
    }
  }

  return score;
}

function buildActionLinks(
  entry: FaqKnowledgeEntry,
  liveContext?: LiveSiteContext
): ChatMatchActionLink[] {
  const links: ChatMatchActionLink[] = [];
  if (entry.websiteLink) {
    links.push({
      label: entry.websiteLinkLabel || 'Open Website Page',
      url: entry.websiteLink,
    });
  }

  // Attach live uploaded Guidelines PDF button if the FAQ links to a competition page
  if (entry.websiteLink && entry.websiteLink.startsWith('/competitions/') && liveContext?.competitions) {
    const slug = entry.websiteLink.replace('/competitions/', '').split('?')[0].trim();
    const comp = liveContext.competitions.find((c) => c.slug === slug || c.id === slug);
    if (comp) {
      if (comp.guidelinesDocId) {
        links.push({
          label: `Download ${comp.title} Guidelines (PDF)`,
          url: `/competitions/${comp.slug}`,
          docId: comp.guidelinesDocId,
        });
      } else if (comp.guidelinesPdfUrl) {
        links.push({
          label: `Download ${comp.title} Guidelines (PDF)`,
          url: comp.guidelinesPdfUrl,
        });
      }
    }
  }

  return links;
}

function enrichDynamicAnswer(
  entry: FaqKnowledgeEntry,
  liveContext?: LiveSiteContext
): string {
  // Keep admin-configured answer intact, while enriching live website facts where applicable
  if (entry.id === 'faq-venue' && liveContext?.siteContent?.venue) {
    const venue = liveContext.siteContent.venue.trim();
    if (venue && !entry.answer.includes(venue)) {
      return `InfraX will be held at ${venue}, Kegalle, Sri Lanka.`;
    }
  }

  if (entry.id === 'faq-deadlines-schedule' && liveContext?.roadmapMilestones?.length) {
    const published = liveContext.roadmapMilestones.filter((m) => m.published);
    const scheduled = published.filter((m) => !m.isTba && Boolean(m.date));
    if (scheduled.length > 0) {
      const summary = scheduled
        .slice(0, 4)
        .map((m) => `${m.step} ${m.title}: ${m.date}${m.time ? ` (${m.time})` : ''}`)
        .join(' · ');
      return `${entry.answer}\n\nCurrently confirmed milestones: ${summary}.`;
    }
  }

  return entry.answer;
}

export function matchUserQuestion(
  rawQuery: string,
  faqs: FaqKnowledgeEntry[],
  liveContext?: LiveSiteContext
): FaqMatchResult {
  const trimmed = rawQuery.trim();
  const normalized = normalizeInputText(trimmed);

  const publishedFaqs = faqs.filter((f) => f.published);
  const defaultSuggestions = publishedFaqs.length
    ? SUGGESTED_QUESTIONS.filter((sq) =>
        publishedFaqs.some(
          (f) =>
            normalizeInputText(f.question) === normalizeInputText(sq) ||
            scoreEntry(
              normalizeInputText(sq),
              expandIntentText(normalizeInputText(sq)),
              tokenizeContent(expandIntentText(normalizeInputText(sq))),
              tokenizeContent(normalizeInputText(sq)),
              f
            ) >= 12
        )
      )
    : [...SUGGESTED_QUESTIONS];

  const fallbackSuggestions =
    defaultSuggestions.length >= 4
      ? defaultSuggestions.slice(0, 5)
      : publishedFaqs.slice(0, 5).map((f) => f.question);

  if (!normalized) {
    return {
      matched: false,
      entry: null,
      answer: FALLBACK_ANSWER,
      category: null,
      links: [],
      suggestedQuestions: fallbackSuggestions,
      score: 0,
    };
  }

  if (GREETING_PATTERN.test(normalized)) {
    return {
      matched: true,
      isGreeting: true,
      entry: null,
      answer:
        "Hello! I'm Zyra, your friendly AI guide for InfraX 2027 👋 Ask me about InfraX competitions, registration, rules, submission steps, event schedule, venue, or Short Film voting, or pick a suggested question below!",
      category: 'General Information',
      links: [{ label: 'Explore Competitions', url: '/competitions' }],
      suggestedQuestions: fallbackSuggestions.slice(0, 4),
      score: 100,
    };
  }

  if (publishedFaqs.length === 0) {
    return {
      matched: false,
      entry: null,
      answer: FALLBACK_ANSWER,
      category: null,
      links: [],
      suggestedQuestions: [],
      score: 0,
    };
  }

  const expanded = expandIntentText(normalized);
  const rawContentTokens = tokenizeContent(normalized);
  const expandedTokens = Array.from(new Set([...rawContentTokens, ...tokenizeContent(expanded)]));

  if (rawContentTokens.length === 0) {
    return {
      matched: false,
      entry: null,
      answer: FALLBACK_ANSWER,
      category: null,
      links: [],
      suggestedQuestions: fallbackSuggestions,
      score: 0,
    };
  }

  const ranked = publishedFaqs
    .map((entry) => ({
      entry,
      score: scoreEntry(normalized, expanded, expandedTokens, rawContentTokens, entry),
    }))
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  const CONFIDENCE_THRESHOLD = 9.5;

  if (!best || best.score < CONFIDENCE_THRESHOLD) {
    return {
      matched: false,
      entry: null,
      answer: FALLBACK_ANSWER,
      category: null,
      links: [],
      suggestedQuestions: fallbackSuggestions,
      score: best?.score ?? 0,
    };
  }

  // Pick up to 3 related follow-up questions excluding the matched entry
  const relatedSuggestions = ranked
    .slice(1)
    .filter((r) => r.score >= 4)
    .slice(0, 2)
    .map((r) => r.entry.question);

  return {
    matched: true,
    entry: best.entry,
    answer: enrichDynamicAnswer(best.entry, liveContext),
    category: best.entry.category,
    links: buildActionLinks(best.entry, liveContext),
    suggestedQuestions: relatedSuggestions,
    score: best.score,
  };
}
