import { requireLearner, requirePrivilegedFamily } from '../_shared/family-access.ts';
import { buildUnifiedFractionTask, parseUnifiedFractionExpression } from '../../../src/features/explanations/unifiedFractionOperations.ts';
import { fractionAdditionArtifactMatchesLookup, parseFractionAdditionLookup } from '../../../src/features/explanations/unifiedFractionAdditionLookup.ts';
import { isCompatibleApprovedAdvancedFractionRow, type ApprovedAdvancedFractionRow } from '../../../src/features/explanations/unifiedAdvancedFractionLookup.ts';
import { isCompatibleApprovedPhase7Row, phase7Compatibility } from '../../../src/features/explanations/unifiedPhase7Artifact.ts';
import { isCompatibleApprovedGeometryRow, geometryArtifactFamilyForTask } from '../../../src/features/explanations/unifiedGeometryArtifact.ts';
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

function phase7FamilyFromObjective(text:string): string | null {
  if(/inéquation|inequality/i.test(text))return 'inequalities';
  if(/système|intersection de deux droites|deux équations/i.test(text))return 'systems';
  if(/coordonnées.*point|coordinates?.*point/i.test(text))return 'coordinates';
  if(/fonction affine|affine.*droite|slope.intercept/i.test(text))return 'linear-functions';
  if(/nuage de points|commenter des graphiques|graph fitting/i.test(text))return 'graph-fitting';
  if(/x²|x\^2|fonction carré|quadratic|square function/i.test(text))return 'quadratic-functions';
  if(/algébri|développer|factoriser|réduire une expression|algebraic/i.test(text))return 'algebra';
  if(/équation.*premier degré|linear equation/i.test(text))return 'equations';
  return null;
}
function geometryFamilyFromObjective(text:string):string|null{
  if(!/(géométr|geometr|triangle|quadrilat|parallél|perpendicul|angle|aire|périmètre|cercle|volume|solide|symétr|transformation|pythag|thales|trigonom|démonstration|construction)/i.test(text))return null;
  if(/pythag|thales|trigonom|démonstration|preuve/i.test(text))return 'geometry-theorems';
  if(/symétr|translation|rotation|homothét|agrandissement|réduction|similitude/i.test(text))return 'geometry-transformations';
  if(/volume|solide|patron|surface latérale/i.test(text))return 'geometry-spatial';
  if(/aire|périmètre|circonférence|disque|mesure.*surface/i.test(text))return 'geometry-measurement';
  return 'geometry-fundamentals';
}
function phase7Grade(value:unknown):string|null {
  const raw=String(value??'').trim().toLowerCase().replace(/ème|eme/g,'e');
  const levels:Record<string,string>={cp:'CP',ce1:'CE1',ce2:'CE2',cm1:'CM1',cm2:'CM2','6e':'6e','5e':'5e','4e':'4e','3e':'3e','2nde':'2nde','1re':'1re',terminale:'terminale'};
  return levels[raw]??null;
}

function reusableExpressionSignature(value: string): string | null {
  const normalized = value.replace(/[×xX]/g, '*').replace(/[÷]/g, '/');
  const pattern = /([+-]?\d+(?:[.,]\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:[.,]\d+)?)/g;
  const matches = [...normalized.matchAll(pattern)];
  if (matches.length !== 1) return null;
  const match = matches[0];
  const before = normalized.slice(0, match.index).trimEnd();
  const after = normalized.slice((match.index || 0) + match[0].length).trimStart();
  if (before.endsWith('(') || after.startsWith(')') || /^[+*/-]/.test(after)) return null;
  const leftNumber = Number(match[1].replace(',', '.'));
  const rightNumber = Number(match[3].replace(',', '.'));
  if (!Number.isFinite(leftNumber) || !Number.isFinite(rightNumber)) return null;
  const left = String(leftNumber);
  const right = String(rightNumber);
  return (match[2] === '*' || match[2] === '+')
    ? [left, right].sort().join(match[2])
    : `${left}${match[2]}${right}`;
}

function reusableExpressionValue(value: string): { operation: string; result: number; signature: string } | null {
  const signature = reusableExpressionSignature(value);
  if (!signature) return null;
  const match = value.replace(/[×xX]/g, '*').replace(/[÷]/g, '/').match(/([+-]?\d+(?:[.,]\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const left = Number(match[1].replace(',', '.'));
  const right = Number(match[3].replace(',', '.'));
  if (!Number.isFinite(left) || !Number.isFinite(right) || (match[2] === '/' && right === 0)) return null;
  const result = match[2] === '+' ? left + right : match[2] === '-' ? left - right : match[2] === '*' ? left * right : left / right;
  return Number.isFinite(result) ? { operation: match[2], result, signature } : null;
}

type ExactNumeric = { n: bigint; d: bigint };
function exactNumeric(value: string): ExactNumeric | null {
  const match=value.trim().replace(/\u202f|\u00a0/g,'').match(/^([+-]?)(\d+)(?:[,.](\d+))?$/);
  if(!match||((match[3]?.length??0)>9))return null;
  const scale=10n**BigInt(match[3]?.length??0);const magnitude=BigInt(match[2])*scale+BigInt(match[3]||'0');
  let n=(match[1]==='-'?-magnitude:magnitude),d=scale;const gcd=(a:bigint,b:bigint):bigint=>b===0n?(a<0n?-a:a):gcd(b,a%b);const common=gcd(n,d);n/=common;d/=common;return {n,d};
}
function exactDecimal(value:ExactNumeric):string|null {
  if(value.d<0n){value={n:-value.n,d:-value.d};}
  const gcd=(a:bigint,b:bigint):bigint=>b===0n?(a<0n?-a:a):gcd(b,a%b);const common=gcd(value.n,value.d);value={n:value.n/common,d:value.d/common};
  let denominator=value.d,twos=0,fives=0;while(denominator%2n===0n){denominator/=2n;twos++;}while(denominator%5n===0n){denominator/=5n;fives++;}if(denominator!==1n)return null;
  const places=Math.max(twos,fives),scale=10n**BigInt(places),scaled=value.n*(scale/value.d),negative=scaled<0n,digits=(negative?-scaled:scaled).toString().padStart(places+1,'0');
  if(!places)return `${negative?'-':''}${digits}`;const whole=digits.slice(0,-places),fraction=digits.slice(-places).replace(/0+$/,'');return `${negative?'-':''}${whole}${fraction?','+fraction:''}`;
}
function numericTask(value:string):{operation:string;values:string[];expression:string;result:string}|null {
  let match=value.trim().match(/^(\d+(?:[,.]\d+)?)\s*\?\s*(\d+(?:[,.]\d+)?)$/);
  if(match){const left=exactNumeric(match[1]),right=exactNumeric(match[2]);if(!left||!right)return null;const comparison=left.n*right.d<right.n*left.d?-1:left.n*right.d>right.n*left.d?1:0;return {operation:'decimal-comparison',values:[match[1],match[2]],expression:`${match[1]} ? ${match[2]}`,result:String(comparison)};}
  match=value.trim().match(/^placer\s+(\d+(?:[,.]\d+)?)\s+sur\s+la\s+droite$/i);
  if(match){const n=exactNumeric(match[1]),result=n&&exactDecimal(n);return result?{operation:'decimal-number-line',values:[match[1]],expression:`Placer ${match[1]} sur la droite`,result}:null;}
  match=value.trim().match(/^(?:décomposer|decomposer|lire)\s+([+-]?\d+(?:[,.]\d+)?)$/i);
  if(match){const n=exactNumeric(match[1]),result=n&&exactDecimal(n);return result?{operation:'decimal-place-value',values:[match[1]],expression:match[1],result}:null;}
  match=value.trim().match(/^(\d+)\s*\/\s*(\d+)\s+en\s+écriture\s+décimale$/i);
  if(match){const a=exactNumeric(match[1]),b=exactNumeric(match[2]);if(!a||!b||b.n===0n)return null;const result=exactDecimal({n:a.n*b.d,d:a.d*b.n});return result?{operation:'fraction-to-decimal',values:[match[1],match[2]],expression:`${match[1]}/${match[2]} en écriture décimale`,result}:null;}
  match=value.trim().match(/^(\d+(?:[,.]\d+)?)\s+après\s+(augmentation|réduction)\s+de\s+(\d+(?:[,.]\d+)?)\s*%$/i);
  if(match){const quantity=exactNumeric(match[1]),percent=exactNumeric(match[3]);if(!quantity||!percent)return null;const delta={n:quantity.n*percent.n,d:quantity.d*percent.d*100n};const result=exactDecimal(match[2].toLowerCase()==='augmentation'?{n:quantity.n*delta.d+delta.n*quantity.d,d:quantity.d*delta.d}:{n:quantity.n*delta.d-delta.n*quantity.d,d:quantity.d*delta.d});return result?{operation:match[2].toLowerCase()==='augmentation'?'percentage-increase':'percentage-decrease',values:[match[3],match[1]],expression:`${match[1]} après ${match[2].toLowerCase()} de ${match[3]} %`,result}:null;}
  match=value.trim().match(/^(\d+(?:[,.]\d+)?)\s*→\s*(\d+(?:[,.]\d+)?)\s*;\s*(\d+(?:[,.]\d+)?)\s*→\s*\?$/);
  if(match){const a=exactNumeric(match[1]),b=exactNumeric(match[2]),c=exactNumeric(match[3]);if(!a||!b||!c||a.n===0n)return null;const result=exactDecimal({n:b.n*c.n*a.d,d:b.d*c.d*a.n});return result?{operation:'proportion-missing',values:[match[1],match[2],match[3]],expression:`${match[1]} → ${match[2]} ; ${match[3]} → ?`,result}:null;}
  match=value.trim().match(/^(\d+(?:[,.]\d+)?)\s+sur\s+(\d+(?:[,.]\d+)?)\s+en\s+pourcentage$/i);
  if(match){const a=exactNumeric(match[1]),b=exactNumeric(match[2]);if(!a||!b||b.n===0n)return null;const result=exactDecimal({n:a.n*b.d*100n,d:a.d*b.n});return result?{operation:'part-to-percentage',values:[match[1],match[2]],expression:`${match[1]} sur ${match[2]} en pourcentage`,result}:null;}
  match=value.trim().match(/^([+-]?\d+(?:[,.]\d+)?)\s*÷\s*([+-]?\d+(?:[,.]\d+)?)\s+pour\s+une\s+unité$/i);
  if(match){const count=exactNumeric(match[2]),total=exactNumeric(match[1]);if(!count||!total||count.n===0n)return null;const result=exactDecimal({n:total.n*count.d,d:total.d*count.n});return result?{operation:'unit-rate',values:[match[2],match[1]],expression:`${match[1]} ÷ ${match[2]} pour une unité`,result}:null;}
  match=value.trim().match(/^([+-]?\d+(?:[,.]\d+)?)\s*([+\-−×xX*÷/])\s*([+-]?\d+(?:[,.]\d+)?)$/);
  if(match){const left=exactNumeric(match[1]),right=exactNumeric(match[3]);if(!left||!right)return null;let result:ExactNumeric;const symbol=match[2];
    if(symbol==='+')result={n:left.n*right.d+right.n*left.d,d:left.d*right.d};else if(symbol==='-'||symbol==='−')result={n:left.n*right.d-right.n*left.d,d:left.d*right.d};else if(symbol==='×'||symbol==='x'||symbol==='X'||symbol==='*')result={n:left.n*right.n,d:left.d*right.d};else{if(right.n===0n)return null;result={n:left.n*right.d,d:left.d*right.n};}
    const formatted=exactDecimal(result);if(!formatted)return null;const operation=symbol==='+'?'decimal-addition':symbol==='-'||symbol==='−'?'decimal-subtraction':symbol==='×'||symbol==='x'||symbol==='X'||symbol==='*'?'decimal-multiplication':'decimal-division';const canonicalOperator=operation==='decimal-addition'?'+':operation==='decimal-subtraction'?'−':operation==='decimal-multiplication'?'×':'÷';return {operation,values:[match[1],match[3]],expression:`${match[1]} ${canonicalOperator} ${match[3]}`,result:formatted};}
  const percent=value.trim().match(/^(\d+(?:[,.]\d+)?)\s*%\s*(?:de|of)\s*(\d+(?:[,.]\d+)?)$/i);if(percent){const p=exactNumeric(percent[1]),q=exactNumeric(percent[2]);if(!p||!q)return null;const result=exactDecimal({n:p.n*q.n,d:p.d*q.d*100n});if(!result)return null;return {operation:'percentage-of',values:[percent[1],percent[2]],expression:`${percent[1]} % de ${percent[2]}`,result};}
  return null;
}

const reusableGenerationLocks = new Map<string, Promise<void>>();

function reusableArtifactIsValid(artifact: any, sourceSignature: string | null): boolean {
  if (!artifact || typeof artifact !== 'object' || typeof artifact.similarProblem !== 'string' || typeof artifact.concept !== 'string' || typeof artifact.method !== 'string' || typeof artifact.retryPrompt !== 'string') return false;
  const signature = reusableExpressionSignature(artifact.similarProblem);
  if (!signature || signature === sourceSignature || !artifact.concept.trim() || !artifact.method.trim() || !artifact.retryPrompt.trim()) return false;
  const sourceValue = sourceSignature ? reusableExpressionValue(sourceSignature) : null;
  const exampleValue = reusableExpressionValue(artifact.similarProblem);
  if (!exampleValue || (sourceValue && Math.abs(sourceValue.result - exampleValue.result) < 1e-12)) return false;
  if (sourceValue) {
    const text = JSON.stringify(sanitizeReusableArtifact(artifact));
    const numericTokens = text.match(/[+-]?\d+(?:[.,]\d+)?/g) || [];
    if (numericTokens.some((token: string) => {
      const value = Number(token.replace(',', '.'));
      return Number.isFinite(value) && Math.abs(value - sourceValue.result) < 1e-12;
    })) return false;
  }
  const steps = Array.isArray(artifact.animationSteps) ? artifact.animationSteps : [];
  if (steps.length < 2 || steps.length > 6 || !steps.every((step: any) => step && typeof step.title === 'string' && typeof step.equation === 'string' && typeof step.explanation === 'string' && step.title.trim() && step.explanation.trim() && (!Array.isArray(step.highlight) || step.highlight.every((item: unknown) => step.equation.includes(String(item)))))) return false;
  const check = artifact.understandingCheck;
  if (!check || !Array.isArray(check.choices) || check.choices.length !== 3 || new Set(check.choices).size !== 3 || !check.choices.includes(check.correctChoice) || typeof check.question !== 'string' || typeof check.explanation !== 'string') return false;
  const checkExpression = reusableExpressionValue(check.question);
  const checkAnswer = Number(String(check.correctChoice).replace(',', '.'));
  if (!checkExpression || checkExpression.operation !== exampleValue.operation || Math.abs(checkExpression.result - checkAnswer) >= 1e-12 ||
      checkExpression.signature === signature || (sourceValue && Math.abs(checkExpression.result - sourceValue.result) < 1e-12)) return false;
  return steps.some((step: any) => {
    const match = String(step.equation).replace(/[×xX]/g, '*').replace(/[÷]/g, '/').match(/^\s*([+-]?\d+(?:[.,]\d+)?)\s*([+\-*/])\s*([+-]?\d+(?:[.,]\d+)?)\s*=\s*([+-]?\d+(?:[.,]\d+)?)\s*$/);
    if (!match) return false;
    const left = Number(match[1].replace(',', '.')); const right = Number(match[3].replace(',', '.')); const expected = Number(match[4].replace(',', '.'));
    if (!Number.isFinite(left) || !Number.isFinite(right) || !Number.isFinite(expected) || (match[2] === '/' && right === 0)) return false;
    const actual = match[2] === '+' ? left + right : match[2] === '-' ? left - right : match[2] === '*' ? left * right : left / right;
    return Math.abs(actual - expected) < 1e-9 && reusableExpressionSignature(step.equation) === signature;
  });
}

function sanitizeReusableArtifact(artifact: any) {
  return {
    concept: artifact.concept,
    teachingStrategy: artifact.teachingStrategy,
    similarProblem: artifact.similarProblem,
    animationSteps: artifact.animationSteps?.map((step: any) => ({ title: step.title, equation: step.equation, explanation: step.explanation, highlight: step.highlight })),
    understandingCheck: artifact.understandingCheck ? { question: artifact.understandingCheck.question, choices: artifact.understandingCheck.choices, correctChoice: artifact.understandingCheck.correctChoice, explanation: artifact.understandingCheck.explanation } : undefined,
    diagram: artifact.diagram,
    learningStyleSupport: artifact.learningStyleSupport,
    method: artifact.method,
    commonMistake: artifact.commonMistake,
    retryPrompt: artifact.retryPrompt,
    parentHelpHint: artifact.parentHelpHint,
  };
}

// Import provider-specific implementations
import { callOpenAI } from './providers/openai.ts';
import { callAnthropic } from './providers/anthropic.ts';
import { callMistral } from './providers/mistral.ts';
import { callGoogle } from './providers/google.ts';
import { callDeepSeek } from './providers/deepseek.ts';
import { callXAI } from './providers/xai.ts';

// Import utility functions
import { 
  detectExercise, 
  getModelConfig, 
  getApiKeyForProvider,
  formatHistoryForProvider,
  formatSystemMessageForProvider
} from './utils.ts';

// Import system prompt utilities
import {
  generateSystemMessage,
  enhanceSystemMessageForMath
} from './utils/systemPrompts.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-family-grant',
};

// Simple in-memory rate limiter
const rateLimiter = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 30; // 30 requests per minute

const checkRateLimit = (identifier: string): boolean => {
  const now = Date.now();
  const limit = rateLimiter.get(identifier);

  if (!limit || now > limit.resetTime) {
    rateLimiter.set(identifier, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return true;
  }

  if (limit.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }

  limit.count++;
  return true;
};

async function requireLessonGenerationAccess(req: Request): Promise<void> {
  await requirePrivilegedFamily(req);

  const authorization = req.headers.get('authorization');
  if (!authorization) throw new Error('Unauthorized');

  const client = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authorization } } },
  );
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) throw new Error('Unauthorized');

  const { data: roles, error: roleError } = await client
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .in('role', ['admin', 'teacher']);

  if (roleError || !roles || roles.length === 0) {
    throw new Error('Admin or teacher role required');
  }
}

serve(async (req) => {
  // Set CORS headers for all responses
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-family-grant',
  };

  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    console.log('✅ CORS preflight request handled');
    return new Response(null, { headers: corsHeaders });
  }

  // Rate limiting based on IP or auth header
  const clientId = req.headers.get('x-forwarded-for') || req.headers.get('authorization') || 'anonymous';
  if (!checkRateLimit(clientId)) {
    console.warn('⚠️ Rate limit exceeded for client:', clientId);
    return new Response(
      JSON.stringify({ error: 'Rate limit exceeded. Please wait before making more requests.' }),
      { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  console.log(`🚀 ${req.method} request to ai-chat function at ${new Date().toISOString()}`);

  let releaseReusableGeneration: (() => void) | null = null;
  let releaseReusableClaim: (() => void) | null = null;
  try {
    // Parse request body with detailed logging
    const requestText = await req.text();
    console.log('📥 Raw request received, length:', requestText.length);
    
    // Validate request size (max 1MB)
    if (requestText.length > 1024 * 1024) {
      console.error('❌ Request too large:', requestText.length);
      return new Response(
        JSON.stringify({ error: 'Request payload too large. Maximum 1MB allowed.' }),
        { status: 413, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    let parsedBody;
    try {
      parsedBody = JSON.parse(requestText);
    } catch (parseError) {
      console.error('❌ JSON parse error:', parseError);
      return new Response(
        JSON.stringify({ error: 'Invalid JSON in request body' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    const { 
      message, 
      modelId, 
      history = [], 
      isGradingRequest = false, 
      isUnified = false,
      requestExplanation = false,
      language: rawLanguage = 'en',
      customPrompt,
      userContext,
      requestMode,
      problemContext,
      reusableExample,
      learnerId,
      originalExpression,
      artifactMetadata,
      topicId,
      objectiveId,
      maxTokens = 800  // Default to 800 for backward compatibility
    } = parsedBody;

    // Normal learner chat requires a learner profile. Lesson generation is
    // initiated by the privileged admin/teacher generator and must use the
    // corresponding privileged contract instead of pretending to be a child.
    let authenticatedLearnerId: string | null = null;
    let authenticatedLearnerClient: any = null;
    if (requestMode === 'lessonGeneration') {
      await requireLessonGenerationAccess(req);
    } else if (requestMode === 'unifiedTeachingArtifactLookup' || requestMode === 'unifiedNumericTeachingArtifactLookup' || requestMode === 'unifiedAdvancedFractionTeachingArtifactLookup' || requestMode === 'unifiedPhase7TeachingArtifactLookup' || requestMode === 'unifiedGeometryTeachingArtifactLookup') {
      try {
        const learnerAccess = await requireLearner(req, typeof learnerId === 'string' ? learnerId : undefined);
        authenticatedLearnerId = learnerAccess.learnerId;
        authenticatedLearnerClient = learnerAccess.client;
      } catch {
        return new Response(JSON.stringify({ error: 'Authenticated learner context required' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    } else {
      await requireLearner(req);
    }
    
    // Normalize language: accept 'fr', 'french', 'French' etc.
    const language = /^fr/i.test(rawLanguage) ? 'fr' : 'en';
    
    console.log('📊 Request analysis:', {
      modelId, 
      messageLength: message?.length,
      historyLength: history?.length,
      isGradingRequest,
      isUnified,
      requestMode,
      language,
      hasCustomPrompt: !!customPrompt,
      hasUserContext: !!userContext
    });

    // Validate required parameters - allow empty message for grading requests
    if (requestMode !== 'unifiedTeachingArtifactLookup' && requestMode !== 'unifiedNumericTeachingArtifactLookup' && requestMode !== 'unifiedAdvancedFractionTeachingArtifactLookup' && requestMode !== 'unifiedPhase7TeachingArtifactLookup' && requestMode !== 'unifiedGeometryTeachingArtifactLookup' && ((!message && !isGradingRequest) || !modelId)) {
      console.error('❌ Missing required parameters', { 
        hasMessage: !!message, 
        hasModelId: !!modelId, 
        isGradingRequest 
      });
      return new Response(
        JSON.stringify({ 
          error: 'Missing required parameters: message or modelId',
          received: { hasMessage: !!message, hasModelId: !!modelId, isGradingRequest }
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    if (requestMode === 'unifiedTeachingArtifactLookup') {
      const unavailable = (reason: string) => new Response(JSON.stringify({ unifiedTeachingArtifactUnavailable: true, reason }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (!authenticatedLearnerId || !authenticatedLearnerClient || typeof originalExpression !== 'string'
        || typeof topicId !== 'string' || !/^[0-9a-f-]{36}$/i.test(topicId)
        || (objectiveId !== undefined && (typeof objectiveId !== 'string' || !/^[0-9a-f-]{36}$/i.test(objectiveId)))
        || !['fr', 'en'].includes(language)) return unavailable('incomplete_curriculum_context');
      const fractionAdditionSource = parseFractionAdditionLookup(originalExpression);
      if (fractionAdditionSource) {
        const { data: profile, error: profileError } = await authenticatedLearnerClient.from('users')
          .select('curriculum_country_code,curriculum_level_code').eq('id', authenticatedLearnerId).maybeSingle();
        if (profileError || !profile?.curriculum_country_code || !profile?.curriculum_level_code) return unavailable('learner_curriculum_unavailable');
        const countryCode = String(profile.curriculum_country_code).toLowerCase();
        const gradeCode = String(profile.curriculum_level_code).toLowerCase();
        if (countryCode !== 'fr') return unavailable('unsupported_curriculum');
        const { data: topic, error: topicError } = await authenticatedLearnerClient.from('topics')
          .select('id,curriculum_country_code,curriculum_level_code,curriculum_subject_id_uuid').eq('id', topicId).maybeSingle();
        if (topicError || !topic || String(topic.curriculum_country_code || '').toLowerCase() !== countryCode
          || String(topic.curriculum_level_code || '').toLowerCase() !== gradeCode) return unavailable('topic_not_compatible');
        const { data: links, error: linkError } = await authenticatedLearnerClient.from('topic_objective_links')
          .select('objective_id,objective_id_uuid').eq('topic_id', topicId);
        if (linkError || !links?.length) return unavailable('objective_not_linked_to_topic');
        const linkedIds = [...new Set(links.map((link: any) => String(link.objective_id_uuid || link.objective_id || '')).filter((value: string) => value.length > 0))];
        const objectiveResults = await Promise.all(linkedIds.map((linkedId) => authenticatedLearnerClient.from('objectives')
          .select('id,id_new,text,level,subject_id_uuid').or(`id.eq.${linkedId},id_new.eq.${linkedId}`).maybeSingle()));
        if (objectiveResults.some((result: any) => result.error)) return unavailable('objective_lookup_failed');
        const compatibleObjectives = objectiveResults.map((result: any) => result.data).filter((candidate: any) => {
          const identifierMatches = !objectiveId || candidate?.id === objectiveId || candidate?.id_new === objectiveId;
          const wording = String(candidate?.text || '');
          return identifierMatches && String(candidate?.level).toLowerCase() === gradeCode
            && Boolean(topic.curriculum_subject_id_uuid) && candidate?.subject_id_uuid === topic.curriculum_subject_id_uuid
            && /fraction/i.test(wording) && /(addition|additionner|somme)/i.test(wording);
        });
        if (compatibleObjectives.length !== 1) return unavailable(compatibleObjectives.length ? 'ambiguous_curriculum_objective' : 'objective_not_compatible_with_fraction_addition');
        const objective = compatibleObjectives[0];
        const { data: subject, error: subjectError } = await authenticatedLearnerClient.from('subjects')
          .select('id,slug,country_code').eq('id', objective.subject_id_uuid).maybeSingle();
        if (subjectError || !subject || !['mathematiques', 'math'].includes(String(subject.slug).toLowerCase())
          || String(subject.country_code || countryCode).toLowerCase() !== countryCode) return unavailable('subject_not_compatible');
        const now = new Date(), schoolYearStart = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
        const schoolYear = `${schoolYearStart}-${schoolYearStart + 1}`, today = now.toISOString().slice(0, 10);
        const { data: applicability, error: applicabilityError } = await authenticatedLearnerClient.from('curriculum_applicability')
          .select('edition_id,valid_from,valid_until').in('level', [...new Set([gradeCode, gradeCode.toUpperCase()])])
          .eq('school_year', schoolYear).eq('status', 'en_vigueur').eq('subject', 'mathematiques').lte('valid_from', today);
        if (applicabilityError || !applicability?.length) return unavailable('no_current_curriculum_applicability');
        const activeApplicability = applicability.filter((row: any) => !row.valid_until || row.valid_until > today);
        const editionIds = [...new Set(activeApplicability.map((row: any) => row.edition_id))];
        if (editionIds.length !== 1) return unavailable('no_unique_current_curriculum_applicability');
        const { data: edition, error: editionError } = await authenticatedLearnerClient.from('curriculum_edition')
          .select('id,cycle,bo_url,status,subject_id').eq('id', editionIds[0]).maybeSingle();
        if (editionError || !edition || edition.status !== 'active' || edition.subject_id !== subject.id) return unavailable('curriculum_edition_unavailable');
        let curriculumVersion = '';
        try { const officialRef = new URL(edition.bo_url || '').pathname.split('/').filter(Boolean).at(-1) || ''; if (/^MENE\d{7}[A-Z]$/i.test(officialRef)) curriculumVersion = officialRef.toUpperCase(); } catch { /* Missing official source version fails closed. */ }
        const cycle = String(edition.cycle).match(/^cycle\s+(\d+)$/i);
        if (!curriculumVersion || !cycle) return unavailable('official_curriculum_version_unavailable');
        const baseMetadata = {
          countryCode, curriculum: `Cycle ${cycle[1]}`, curriculumVersion, schoolLevel: gradeCode.toUpperCase(),
          language, objectiveId: objective.id, learningObjective: String(objective.text).trim(),
        };
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        if (!serviceRoleKey) return unavailable('library_unavailable');
        const library = createClient(Deno.env.get('SUPABASE_URL')!, serviceRoleKey);
        const { data: rows, error: lookupError } = await library.from('pedagogical_example_library')
          .select('id,example_signature,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,teaching_method,mathematical_convention,difficulty_band,artifact_schema_version,artifact_kind,validation_status,artifact,quality_score,usage_count')
          .eq('artifact_kind', 'unified_teaching').eq('artifact_schema_version', 'stuwy.unified-teaching.v2').eq('validation_status', 'approved')
          .eq('country_code', baseMetadata.countryCode).eq('curriculum_key', baseMetadata.curriculum).eq('curriculum_version', baseMetadata.curriculumVersion)
          .eq('grade_level', baseMetadata.schoolLevel).eq('language', baseMetadata.language).eq('learning_objective_id', baseMetadata.objectiveId)
          .eq('learning_objective', baseMetadata.learningObjective).eq('teaching_method', 'fraction-bar-equivalence')
          .eq('mathematical_convention', 'French fraction bars with equal partitions and equivalent fractions')
          .order('quality_score', { ascending: false }).order('usage_count', { ascending: false }).limit(24);
        if (lookupError) { console.error('Unified v2 fraction artifact lookup failed', { code: lookupError.code }); return unavailable('library_unavailable'); }
        const row = (rows || []).find((candidate: any) => fractionAdditionArtifactMatchesLookup(candidate, {
          ...baseMetadata, teachingMethod: candidate.teaching_method, mathematicalConvention: candidate.mathematical_convention,
          difficultyBand: candidate.difficulty_band,
        }, fractionAdditionSource));
        if (!row) return unavailable('no_approved_compatible_artifact');
        return new Response(JSON.stringify({ artifact: row.artifact, metadata: row, resolvedMetadata: {
          ...baseMetadata, teachingMethod: row.teaching_method, mathematicalConvention: row.mathematical_convention, difficultyBand: row.difficulty_band,
        }, id: row.id, qualityScore: row.quality_score, usageCount: row.usage_count, providerCalls: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      if (typeof objectiveId !== 'string' || !/^[0-9a-f-]{36}$/i.test(objectiveId)) return unavailable('incomplete_curriculum_context');
      const expressionMatch = originalExpression.trim().match(/^(\d+)\s*(?:×|\*|[xX])\s*(\d+)$/);
      if (!expressionMatch) return unavailable('unsupported_original_expression');
      const source = reusableExpressionValue(originalExpression);
      if (!source || source.operation !== '*') return unavailable('unsupported_original_expression');
      const left = Number(expressionMatch[1]);
      const right = Number(expressionMatch[2]);
      if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || !Number.isSafeInteger(left * right)) return unavailable('unsupported_original_expression');
      // Resolve curriculum exclusively from the authenticated learner profile and linked curriculum records.
      const { data: learnerProfile, error: profileError } = await authenticatedLearnerClient.from('users')
        .select('curriculum_country_code,curriculum_level_code').eq('id', authenticatedLearnerId).maybeSingle();
      if (profileError || !learnerProfile?.curriculum_country_code || !learnerProfile?.curriculum_level_code) return unavailable('learner_curriculum_unavailable');
      const countryCode = String(learnerProfile.curriculum_country_code).toLowerCase();
      const gradeCode = String(learnerProfile.curriculum_level_code).toLowerCase();
      if (countryCode !== 'fr') return unavailable('unsupported_curriculum');
      const { data: topic, error: topicError } = await authenticatedLearnerClient.from('topics')
        .select('id,curriculum_country_code,curriculum_level_code,curriculum_subject_id_uuid').eq('id', topicId).maybeSingle();
      if (topicError || !topic || String(topic.curriculum_country_code || '').toLowerCase() !== countryCode
        || String(topic.curriculum_level_code || '').toLowerCase() !== gradeCode) return unavailable('topic_not_compatible');
      const { data: link, error: linkError } = await authenticatedLearnerClient.from('topic_objective_links')
        .select('objective_id,objective_id_uuid').eq('topic_id', topicId).or(`objective_id.eq.${objectiveId},objective_id_uuid.eq.${objectiveId}`).maybeSingle();
      if (linkError || !link) return unavailable('objective_not_linked_to_topic');
      const linkedId = link.objective_id_uuid || link.objective_id;
      const { data: objective, error: objectiveError } = await authenticatedLearnerClient.from('objectives')
        .select('id,id_new,text,level,subject_id_uuid').or(`id.eq.${linkedId},id_new.eq.${linkedId}`).maybeSingle();
      if (objectiveError || !objective || String(objective.level).toLowerCase() !== gradeCode
        || !topic.curriculum_subject_id_uuid || objective.subject_id_uuid !== topic.curriculum_subject_id_uuid
        || !/(multipli|produit)/i.test(objective.text || '')) return unavailable('objective_not_compatible');
      const { data: subject, error: subjectError } = await authenticatedLearnerClient.from('subjects')
        .select('id,slug,country_code').eq('id', objective.subject_id_uuid).maybeSingle();
      if (subjectError || !subject || !['mathematiques', 'math'].includes(String(subject.slug).toLowerCase())
        || String(subject.country_code || countryCode).toLowerCase() !== countryCode) return unavailable('subject_not_compatible');
      const now = new Date();
      const schoolYearStart = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
      const schoolYear = `${schoolYearStart}-${schoolYearStart + 1}`;
      const today = now.toISOString().slice(0, 10);
      const { data: applicability, error: applicabilityError } = await authenticatedLearnerClient.from('curriculum_applicability')
        .select('edition_id,status,school_year,valid_from,valid_until,level,subject').eq('level', gradeCode.toUpperCase()).eq('school_year', schoolYear)
        .eq('status', 'en_vigueur').eq('subject', 'mathematiques').lte('valid_from', today);
      if (applicabilityError || !applicability?.length) return unavailable('no_current_curriculum_applicability');
      const currentApplicability = applicability.filter((row: any) => !row.valid_until || row.valid_until > today);
      const editionIds = [...new Set(currentApplicability.map((row: any) => row.edition_id))];
      if (editionIds.length !== 1) return unavailable('no_unique_current_curriculum_applicability');
      const { data: edition, error: editionError } = await authenticatedLearnerClient.from('curriculum_edition')
        .select('id,cycle,bo_url,status,subject_id').eq('id', editionIds[0]).maybeSingle();
      if (editionError || !edition || edition.status !== 'active' || edition.subject_id !== subject.id) return unavailable('curriculum_edition_unavailable');
      let curriculumVersion = '';
      try { const officialRef = new URL(edition.bo_url || '').pathname.split('/').filter(Boolean).at(-1) || ''; if (/^MENE\d{7}[A-Z]$/i.test(officialRef)) curriculumVersion = officialRef.toUpperCase(); } catch { /* Missing official source version fails closed. */ }
      const cycleMatch = String(edition.cycle).match(/^cycle\s+(\d+)$/i);
      if (!curriculumVersion || !cycleMatch) return unavailable('official_curriculum_version_unavailable');
      const leftDigits = String(left).length;
      const rightDigits = String(right).length;
      const digitLabel = (count: number) => ({ 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five' } as Record<number, string>)[count] || String(count);
      const resolvedMetadata = {
        countryCode, curriculum: `Cycle ${cycleMatch[1]}`, curriculumVersion,
        schoolLevel: gradeCode.toUpperCase(), language,
        objectiveId: objective.id, learningObjective: String(objective.text).trim(),
        teachingMethod: 'place-value-column',
        mathematicalConvention: 'French written multiplication with place-value columns and carries',
        difficultyBand: `${digitLabel(Math.max(leftDigits, rightDigits))}-digit-by-${digitLabel(Math.min(leftDigits, rightDigits))}-digit`,
      };
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (!serviceRoleKey) return unavailable('library_unavailable');
      const library = createClient(Deno.env.get('SUPABASE_URL')!, serviceRoleKey);
      const { data: rows, error: lookupError } = await library.from('pedagogical_example_library')
        .select('id, example_signature, country_code, curriculum_key, curriculum_version, grade_level, language, learning_objective_id, learning_objective, teaching_method, mathematical_convention, difficulty_band, artifact_schema_version, artifact_kind, artifact, quality_score, usage_count')
        .eq('artifact_kind', 'unified_teaching')
        .eq('validation_status', 'approved')
        .eq('country_code', resolvedMetadata.countryCode)
        .eq('curriculum_key', resolvedMetadata.curriculum)
        .eq('curriculum_version', resolvedMetadata.curriculumVersion)
        .eq('grade_level', resolvedMetadata.schoolLevel)
        .eq('language', resolvedMetadata.language)
        .eq('learning_objective_id', resolvedMetadata.objectiveId)
        .eq('learning_objective', resolvedMetadata.learningObjective)
        .eq('teaching_method', resolvedMetadata.teachingMethod)
        .eq('mathematical_convention', resolvedMetadata.mathematicalConvention)
        .eq('difficulty_band', resolvedMetadata.difficultyBand)
        .eq('artifact_schema_version', 'stuwy.unified-teaching.v1')
        .order('quality_score', { ascending: false }).order('usage_count', { ascending: false }).limit(24);
      if (lookupError) {
        console.error('Unified teaching artifact lookup failed', { code: lookupError.code });
        return new Response(JSON.stringify({ unifiedTeachingArtifactUnavailable: true, reason: 'library_unavailable' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const artifactRow = (rows || []).find((row: any) => {
        const artifact = row.artifact;
        if (!artifact || artifact.schemaVersion !== row.artifact_schema_version || artifact.authoredWith !== 'ChatGPT'
          || artifact.canonicalExample?.operation !== source.operation || typeof artifact.canonicalExample?.left !== 'number'
          || typeof artifact.canonicalExample?.right !== 'number' || typeof artifact.canonicalExample?.expression !== 'string') return false;
        if (reusableExpressionSignature(artifact.canonicalExample.expression) !== row.example_signature
          || row.example_signature === source.signature) return false;
        if (source.operation === '*' && artifact.canonicalExample.left * artifact.canonicalExample.right === source.result) return false;
        const meta = artifact.metadata;
        return meta?.countryCode === row.country_code && meta?.curriculum === row.curriculum_key
          && meta?.curriculumVersion === row.curriculum_version && meta?.schoolLevel === row.grade_level
          && meta?.language === row.language && (meta?.objectiveId ?? '') === row.learning_objective_id
          && meta?.learningObjective === row.learning_objective && meta?.teachingMethod === row.teaching_method
          && meta?.mathematicalConvention === row.mathematical_convention && meta?.difficultyBand === row.difficulty_band
          && Array.isArray(artifact.events) && artifact.events.length >= 2
          && artifact.events.every((event: any) => typeof event.eventRef === 'string' && typeof event.explanation === 'string' && event.explanation.trim());
      });
      if (!artifactRow) return new Response(JSON.stringify({ unifiedTeachingArtifactUnavailable: true, reason: 'no_approved_compatible_artifact' }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      return new Response(JSON.stringify({
        artifact: artifactRow.artifact,
        metadata: artifactRow,
        resolvedMetadata,
        id: artifactRow.id,
        qualityScore: artifactRow.quality_score,
        usageCount: artifactRow.usage_count,
        providerCalls: 0,
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (requestMode === 'unifiedPhase7TeachingArtifactLookup') {
      const unavailable=(reason:string)=>new Response(JSON.stringify({unifiedTeachingArtifactUnavailable:true,reason,providerCalls:0}),{status:200,headers:{...corsHeaders,'Content-Type':'application/json'}});
      if(!authenticatedLearnerId||!authenticatedLearnerClient||typeof originalExpression!=='string'||typeof topicId!=='string'||!/^[0-9a-f-]{36}$/i.test(topicId)||typeof objectiveId!=='string'||!/^[0-9a-f-]{36}$/i.test(objectiveId)||!['fr','en'].includes(language))return unavailable('incomplete_curriculum_context');
      const {data:profile,error:profileError}=await authenticatedLearnerClient.from('users').select('curriculum_country_code,curriculum_level_code').eq('id',authenticatedLearnerId).maybeSingle();
      if(profileError||!profile?.curriculum_country_code||!profile?.curriculum_level_code)return unavailable('learner_curriculum_unavailable');
      const countryCode=String(profile.curriculum_country_code).toLowerCase(),grade=phase7Grade(profile.curriculum_level_code);if(countryCode!=='fr'||!grade)return unavailable('unsupported_curriculum');
      const {data:topic,error:topicError}=await authenticatedLearnerClient.from('topics').select('id,curriculum_country_code,curriculum_level_code,curriculum_subject_id_uuid').eq('id',topicId).maybeSingle();
      if(topicError||!topic||String(topic.curriculum_country_code||'').toLowerCase()!==countryCode||phase7Grade(topic.curriculum_level_code)!==grade)return unavailable('topic_not_compatible');
      const {data:links,error:linkError}=await authenticatedLearnerClient.from('topic_objective_links').select('objective_id,objective_id_uuid').eq('topic_id',topicId).or(`objective_id.eq.${objectiveId},objective_id_uuid.eq.${objectiveId}`);
      if(linkError||!links?.length)return unavailable('objective_not_linked_to_topic');
      const objectiveLinks=links as Array<{objective_id_uuid?:string|null;objective_id?:string|null}>;
      const linkedIds:string[]=[...new Set(objectiveLinks.map(link=>String(link.objective_id_uuid||link.objective_id||'')).filter(Boolean))];
      const objectiveResults=await Promise.all(linkedIds.map(id=>authenticatedLearnerClient.from('objectives').select('id,id_new,text,level,subject_id_uuid').or(`id.eq.${id},id_new.eq.${id}`).maybeSingle()));
      if(objectiveResults.some((result:any)=>result.error))return unavailable('objective_lookup_failed');
      const objectiveMatches=objectiveResults.map((result:any)=>result.data).filter((row:any)=>row&&String(row.id)===objectiveId||row&&String(row.id_new)===objectiveId);
      if(objectiveMatches.length!==1)return unavailable(objectiveMatches.length?'ambiguous_objective':'objective_not_linked');
      const objective=objectiveMatches[0],family=phase7FamilyFromObjective(String(objective.text||''));
      if(!family||phase7Grade(objective.level)!==grade||!topic.curriculum_subject_id_uuid||objective.subject_id_uuid!==topic.curriculum_subject_id_uuid)return unavailable('objective_not_compatible_with_phase7_task');
      const {data:subject,error:subjectError}=await authenticatedLearnerClient.from('subjects').select('id,slug,country_code').eq('id',objective.subject_id_uuid).maybeSingle();
      if(subjectError||!subject||!['mathematiques','math'].includes(String(subject.slug).toLowerCase())||String(subject.country_code||countryCode).toLowerCase()!==countryCode)return unavailable('subject_not_compatible');
      const now=new Date(),start=now.getUTCMonth()>=8?now.getUTCFullYear():now.getUTCFullYear()-1,schoolYear=`${start}-${start+1}`,today=now.toISOString().slice(0,10);
      const {data:apps,error:appsError}=await authenticatedLearnerClient.from('curriculum_applicability').select('edition_id,valid_from,valid_until').eq('level',grade).eq('school_year',schoolYear).eq('status','en_vigueur').eq('subject','mathematiques').lte('valid_from',today);
      if(appsError||!apps?.length)return unavailable('no_current_curriculum_applicability');const active=apps.filter((row:any)=>!row.valid_until||row.valid_until>today);const editionIds=[...new Set(active.map((row:any)=>row.edition_id))];if(editionIds.length!==1)return unavailable('no_unique_current_curriculum_applicability');
      const {data:edition,error:editionError}=await authenticatedLearnerClient.from('curriculum_edition').select('id,cycle,bo_url,status,subject_id').eq('id',editionIds[0]).maybeSingle();if(editionError||!edition||edition.status!=='active'||edition.subject_id!==subject.id)return unavailable('curriculum_edition_unavailable');
      let curriculumVersion='';try{const ref=new URL(edition.bo_url||'').pathname.split('/').filter(Boolean).at(-1)||'';if(/^MENE\d{7}[A-Z]$/i.test(ref))curriculumVersion=ref.toUpperCase();}catch{/*Fail closed without the official source version.*/}
      const cycle=String(edition.cycle).match(/^cycle\s+(\d+)$/i);const curriculum=cycle?`Cycle ${cycle[1]}`:String(edition.cycle).toLowerCase()==='lycee'?'Lycée':'';if(!curriculumVersion||!curriculum)return unavailable('official_curriculum_version_unavailable');
      // The requested identifier is accepted only after it has been linked to
      // this topic and resolved to the authoritative objective row above. Keep
      // id_new intact when the legacy text id is not the public curriculum ID.
      const resolvedMetadata={countryCode,curriculum,curriculumVersion,schoolLevel:grade,language,objectiveId,learningObjective:String(objective.text).trim()};
      const serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!serviceRoleKey)return unavailable('library_unavailable');const library=createClient(Deno.env.get('SUPABASE_URL')!,serviceRoleKey);
      const {data:rows,error:lookupError}=await library.from('pedagogical_example_library').select('id,example_signature,exercise_family,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,teaching_method,mathematical_convention,difficulty_band,artifact_schema_version,artifact_kind,validation_status,artifact,quality_score,usage_count').eq('artifact_kind','unified_teaching').eq('artifact_schema_version','stuwy.unified-teaching.v5').eq('validation_status','approved').eq('exercise_family',family).eq('country_code',countryCode).eq('curriculum_key',curriculum).eq('curriculum_version',curriculumVersion).eq('grade_level',grade).eq('language',language).eq('learning_objective_id',String(objective.id)).eq('learning_objective',resolvedMetadata.learningObjective).order('quality_score',{ascending:false}).order('usage_count',{ascending:false}).limit(32);
      if(lookupError){console.error('Unified Phase 7 artifact lookup failed',{code:lookupError.code});return unavailable('library_unavailable');}
      const row=(rows||[]).find((candidate:any)=>isCompatibleApprovedPhase7Row(candidate,resolvedMetadata,originalExpression));
      if(!row)return unavailable('no_approved_compatible_artifact');
      const resolvedCompatibility=phase7Compatibility(row.artifact.canonicalExample.activity);
      const completeResolvedMetadata={...resolvedMetadata,...resolvedCompatibility};
      return new Response(JSON.stringify({artifact:row.artifact,metadata:row,resolvedMetadata:completeResolvedMetadata,id:row.id,qualityScore:row.quality_score,usageCount:row.usage_count,providerCalls:0}),{headers:{...corsHeaders,'Content-Type':'application/json'}});
    }

    if(requestMode==='unifiedGeometryTeachingArtifactLookup'){
      const unavailable=(reason:string)=>new Response(JSON.stringify({unifiedTeachingArtifactUnavailable:true,reason,providerCalls:0}),{status:200,headers:{...corsHeaders,'Content-Type':'application/json'}});
      if(!authenticatedLearnerId||!authenticatedLearnerClient||typeof originalExpression!=='string'||!originalExpression.trim()||typeof topicId!=='string'||!/^[0-9a-f-]{36}$/i.test(topicId)||typeof objectiveId!=='string'||!/^[0-9a-f-]{36}$/i.test(objectiveId)||!['fr','en'].includes(language))return unavailable('incomplete_curriculum_context');
      const {data:profile,error:profileError}=await authenticatedLearnerClient.from('users').select('curriculum_country_code,curriculum_level_code').eq('id',authenticatedLearnerId).maybeSingle();
      if(profileError||!profile?.curriculum_country_code||!profile?.curriculum_level_code)return unavailable('learner_curriculum_unavailable');
      const countryCode=String(profile.curriculum_country_code).toLowerCase(),grade=phase7Grade(profile.curriculum_level_code);if(countryCode!=='fr'||!grade)return unavailable('unsupported_curriculum');
      const {data:topic,error:topicError}=await authenticatedLearnerClient.from('topics').select('id,curriculum_country_code,curriculum_level_code,curriculum_subject_id_uuid').eq('id',topicId).maybeSingle();
      if(topicError||!topic||String(topic.curriculum_country_code||'').toLowerCase()!==countryCode||phase7Grade(topic.curriculum_level_code)!==grade)return unavailable('topic_not_compatible');
      const {data:links,error:linkError}=await authenticatedLearnerClient.from('topic_objective_links').select('objective_id,objective_id_uuid').eq('topic_id',topicId).or(`objective_id.eq.${objectiveId},objective_id_uuid.eq.${objectiveId}`);
      if(linkError||!links?.length)return unavailable('objective_not_linked_to_topic');
      const linkedIds=[...new Set((links as Array<{objective_id?:string|null;objective_id_uuid?:string|null}>).map(link=>String(link.objective_id_uuid||link.objective_id||'')).filter(Boolean))];
      const objectiveRows=await Promise.all(linkedIds.map(id=>authenticatedLearnerClient.from('objectives').select('id,id_new,text,level,subject_id_uuid').or(`id.eq.${id},id_new.eq.${id}`).maybeSingle()));
      if(objectiveRows.some((result:any)=>result.error))return unavailable('objective_lookup_failed');
      const matched=objectiveRows.map((result:any)=>result.data).filter((row:any)=>row&&(String(row.id)===objectiveId||String(row.id_new)===objectiveId));
      if(matched.length!==1)return unavailable(matched.length?'ambiguous_objective':'objective_not_linked');
      const objective=matched[0],family=geometryFamilyFromObjective(String(objective.text||''));
      if(!family||phase7Grade(objective.level)!==grade||!topic.curriculum_subject_id_uuid||objective.subject_id_uuid!==topic.curriculum_subject_id_uuid)return unavailable('objective_not_compatible_with_geometry');
      const {data:subject,error:subjectError}=await authenticatedLearnerClient.from('subjects').select('id,slug,country_code').eq('id',objective.subject_id_uuid).maybeSingle();
      if(subjectError||!subject||!['mathematiques','math'].includes(String(subject.slug).toLowerCase())||String(subject.country_code||countryCode).toLowerCase()!==countryCode)return unavailable('subject_not_compatible');
      const now=new Date(),start=now.getUTCMonth()>=8?now.getUTCFullYear():now.getUTCFullYear()-1,schoolYear=`${start}-${start+1}`,today=now.toISOString().slice(0,10);
      const {data:apps,error:appsError}=await authenticatedLearnerClient.from('curriculum_applicability').select('edition_id,valid_from,valid_until').eq('level',grade).eq('school_year',schoolYear).eq('status','en_vigueur').eq('subject','mathematiques').lte('valid_from',today);
      if(appsError||!apps?.length)return unavailable('no_current_curriculum_applicability');const active=apps.filter((row:any)=>!row.valid_until||row.valid_until>today),editionIds=[...new Set(active.map((row:any)=>row.edition_id))];if(editionIds.length!==1)return unavailable('no_unique_current_curriculum_applicability');
      const {data:edition,error:editionError}=await authenticatedLearnerClient.from('curriculum_edition').select('id,cycle,bo_url,status,subject_id').eq('id',editionIds[0]).maybeSingle();if(editionError||!edition||edition.status!=='active'||edition.subject_id!==subject.id)return unavailable('curriculum_edition_unavailable');
      let curriculumVersion='';try{const ref=new URL(edition.bo_url||'').pathname.split('/').filter(Boolean).at(-1)||'';if(/^MENE\d{7}[A-Z]$/i.test(ref))curriculumVersion=ref.toUpperCase();}catch{/*Fail closed without official source version.*/}
      const cycle=String(edition.cycle).match(/^cycle\s+(\d+)$/i),curriculum=cycle?`Cycle ${cycle[1]}`:String(edition.cycle).toLowerCase()==='lycee'?'Lycée':'';if(!curriculumVersion||!curriculum)return unavailable('official_curriculum_version_unavailable');
      const serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!serviceRoleKey)return unavailable('library_unavailable');const library=createClient(Deno.env.get('SUPABASE_URL')!,serviceRoleKey);
      const {data:rows,error:lookupError}=await library.from('pedagogical_example_library').select('id,example_signature,exercise_family,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,teaching_method,mathematical_convention,difficulty_band,artifact_schema_version,artifact_kind,validation_status,artifact,quality_score,usage_count').eq('artifact_kind','unified_teaching').eq('artifact_schema_version','stuwy.unified-teaching.v6').eq('validation_status','approved').eq('exercise_family',family).eq('country_code',countryCode).eq('curriculum_key',curriculum).eq('curriculum_version',curriculumVersion).eq('grade_level',grade).eq('language',language).eq('learning_objective_id',String(objective.id)).eq('learning_objective',String(objective.text).trim()).order('quality_score',{ascending:false}).order('usage_count',{ascending:false}).limit(32);
      if(lookupError){console.error('Unified geometry artifact lookup failed',{code:lookupError.code});return unavailable('library_unavailable');}
      const base={countryCode,curriculum,curriculumVersion,schoolLevel:grade,language,objectiveId:String(objective.id),learningObjective:String(objective.text).trim()};
      const row=(rows||[]).find((candidate:any)=>{
        const artifact=candidate.artifact,activity=artifact?.canonicalExample?.activity;
        const task=String(activity?.task||'');if(geometryArtifactFamilyForTask(task)!==family)return false;
        const resolved={...base,teachingMethod:`geometry-${task}-reasoning`,mathematicalConvention:'exact-coordinates-and-explicit-approximation-tolerance',difficultyBand:`geometry-${family}-${grade.toLowerCase()}`};
        return isCompatibleApprovedGeometryRow(candidate,resolved,originalExpression);
      });
      if(!row)return unavailable('no_approved_compatible_artifact');
      const c=row.artifact.canonicalExample,task=String(c.task),resolvedMetadata={...base,teachingMethod:`geometry-${task}-reasoning`,mathematicalConvention:'exact-coordinates-and-explicit-approximation-tolerance',difficultyBand:`geometry-${family}-${grade.toLowerCase()}`};
      return new Response(JSON.stringify({artifact:row.artifact,metadata:row,id:row.id,resolvedMetadata,qualityScore:row.quality_score,usageCount:row.usage_count,providerCalls:0}),{headers:{...corsHeaders,'Content-Type':'application/json'}});
    }

    if (requestMode === 'unifiedNumericTeachingArtifactLookup') {
      const unavailable=(reason:string)=>new Response(JSON.stringify({unifiedTeachingArtifactUnavailable:true,reason,providerCalls:0}),{status:200,headers:{...corsHeaders,'Content-Type':'application/json'}});
      if(!authenticatedLearnerId||!authenticatedLearnerClient||typeof originalExpression!=='string'||typeof topicId!=='string'||!/^[0-9a-f-]{36}$/i.test(topicId)||(objectiveId!=null&&(!/^[0-9a-f-]{36}$/i.test(String(objectiveId))))||!['fr','en'].includes(language))return unavailable('incomplete_curriculum_context');
      const source=numericTask(originalExpression);if(!source)return unavailable('unsupported_numeric_task');
      const {data:profile,error:profileError}=await authenticatedLearnerClient.from('users').select('curriculum_country_code,curriculum_level_code').eq('id',authenticatedLearnerId).maybeSingle();
      if(profileError||!profile?.curriculum_country_code||!profile?.curriculum_level_code)return unavailable('learner_curriculum_unavailable');
      const countryCode=String(profile.curriculum_country_code).toLowerCase(),grade=String(profile.curriculum_level_code).toUpperCase();if(countryCode!=='fr')return unavailable('unsupported_curriculum');
      const {data:topic,error:topicError}=await authenticatedLearnerClient.from('topics').select('id,curriculum_country_code,curriculum_level_code,curriculum_subject_id_uuid').eq('id',topicId).maybeSingle();
      if(topicError||!topic||String(topic.curriculum_country_code||'').toLowerCase()!==countryCode||String(topic.curriculum_level_code||'').toUpperCase()!==grade)return unavailable('topic_not_compatible');
      const {data:link,error:linkError}=await authenticatedLearnerClient.from('topic_objective_links').select('objective_id,objective_id_uuid').eq('topic_id',topicId).or(`objective_id.eq.${objectiveId},objective_id_uuid.eq.${objectiveId}`).maybeSingle();
      if(linkError||!link)return unavailable('objective_not_linked_to_topic');const linkedId=link.objective_id_uuid||link.objective_id;
      const {data:objective,error:objectiveError}=await authenticatedLearnerClient.from('objectives').select('id,id_new,text,level,subject_id_uuid').or(`id.eq.${linkedId},id_new.eq.${linkedId}`).maybeSingle();
      if(objectiveError||!objective||String(objective.level).toLowerCase()!==String(profile.curriculum_level_code).toLowerCase()||!topic.curriculum_subject_id_uuid||objective.subject_id_uuid!==topic.curriculum_subject_id_uuid)return unavailable('objective_not_compatible');
      const isPercent=['percentage-of','percentage-increase','percentage-decrease','part-to-percentage'].includes(source.operation);const isProportion=['proportion-missing','unit-rate'].includes(source.operation);const objectiveMatches=isPercent?/pourcentage|proportion/i.test(objective.text||''):isProportion?/proportionnalité|proportion/i.test(objective.text||''):/décimal|nombre décimal/i.test(objective.text||'');if(!objectiveMatches)return unavailable('objective_not_compatible_with_numeric_task');
      const {data:subject,error:subjectError}=await authenticatedLearnerClient.from('subjects').select('id,slug,country_code').eq('id',objective.subject_id_uuid).maybeSingle();
      if(subjectError||!subject||!['mathematiques','math'].includes(String(subject.slug).toLowerCase())||String(subject.country_code||countryCode).toLowerCase()!==countryCode)return unavailable('subject_not_compatible');
      const now=new Date(),start=now.getUTCMonth()>=8?now.getUTCFullYear():now.getUTCFullYear()-1,schoolYear=`${start}-${start+1}`,today=now.toISOString().slice(0,10);
      const {data:apps,error:appsError}=await authenticatedLearnerClient.from('curriculum_applicability').select('edition_id,valid_from,valid_until').eq('level',grade).eq('school_year',schoolYear).eq('status','en_vigueur').eq('subject','mathematiques').lte('valid_from',today);
      if(appsError||!apps?.length)return unavailable('no_current_curriculum_applicability');const current=apps.filter((row:any)=>!row.valid_until||row.valid_until>today);const editionIds=[...new Set(current.map((row:any)=>row.edition_id))];if(editionIds.length!==1)return unavailable('no_unique_current_curriculum_applicability');
      const {data:edition,error:editionError}=await authenticatedLearnerClient.from('curriculum_edition').select('id,cycle,bo_url,status,subject_id').eq('id',editionIds[0]).maybeSingle();if(editionError||!edition||edition.status!=='active'||edition.subject_id!==subject.id)return unavailable('curriculum_edition_unavailable');
      let curriculumVersion='';try{const ref=new URL(edition.bo_url||'').pathname.split('/').filter(Boolean).at(-1)||'';if(/^MENE\d{7}[A-Z]$/i.test(ref))curriculumVersion=ref.toUpperCase();}catch{/*Fail closed without official source version.*/}const cycle=String(edition.cycle).match(/^cycle\s+(\d+)$/i);if(!curriculumVersion||!cycle)return unavailable('official_curriculum_version_unavailable');
      const simplePercent=isPercent&&['10','25','50'].includes(source.values[0].replace(',','.'));if(isPercent&&!simplePercent&&!(/appliquer un pourcentage/i.test(objective.text||'')&&grade==='6EME'))return unavailable('percentage_scope_not_supported_for_objective');
      if(['percentage-increase','percentage-decrease'].includes(source.operation)&&grade!=='6EME')return unavailable('percentage_change_not_supported_at_this_grade');
      const teachingMethod=isPercent?'percentage-as-fraction-of-one-hundred':isProportion?'proportionality-return-to-unit':'decimal-place-value-columns';
      const mathematicalConvention=isPercent?'Percentage as a quantity per one hundred with CM2 benchmark fractions':isProportion?'French proportionality table and return-to-unit method':'French decimal comma and place-value column alignment';
      const difficultyBand=isPercent?(simplePercent?'simple-quarter-percentage':'sixth-grade-percent-change'):isProportion?'whole-number-unit-rate':source.operation==='decimal-addition'&&/^\d+$/.test(source.values[1])?'decimal-plus-integer-without-carry':'decimal-exact-operation';
      const resolvedMetadata={countryCode,curriculum:`Cycle ${cycle[1]}`,curriculumVersion,schoolLevel:grade,language,objectiveId:objective.id,learningObjective:String(objective.text).trim(),teachingMethod,mathematicalConvention,difficultyBand};
      const serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!serviceRoleKey)return unavailable('library_unavailable');const library=createClient(Deno.env.get('SUPABASE_URL')!,serviceRoleKey);
      const {data:rows,error:lookupError}=await library.from('pedagogical_example_library').select('id,example_signature,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,teaching_method,mathematical_convention,difficulty_band,artifact_schema_version,artifact_kind,artifact,quality_score,usage_count').eq('artifact_kind','unified_teaching').eq('artifact_schema_version','stuwy.unified-teaching.v3').eq('validation_status','approved').eq('country_code',countryCode).eq('curriculum_key',resolvedMetadata.curriculum).eq('curriculum_version',curriculumVersion).eq('grade_level',grade).eq('language',language).eq('learning_objective_id',objective.id).eq('learning_objective',resolvedMetadata.learningObjective).eq('teaching_method',teachingMethod).eq('mathematical_convention',mathematicalConvention).eq('difficulty_band',difficultyBand).order('quality_score',{ascending:false}).order('usage_count',{ascending:false}).limit(24);
      if(lookupError){console.error('Unified numeric artifact lookup failed',{code:lookupError.code});return unavailable('library_unavailable');}
      const expectedSignature=(canonical:any)=>`numeric-v3:${canonical.operation}:${Array.isArray(canonical.values)?canonical.values.join('|'):''}`;
      const row=(rows||[]).find((candidate:any)=>{const a=candidate.artifact,c=a?.canonicalExample;if(!a||a.schemaVersion!=='stuwy.unified-teaching.v3'||a.authoredWith!=='ChatGPT'||c?.operation!==source.operation||!Array.isArray(c.values)||candidate.example_signature!==expectedSignature(c)||candidate.example_signature===`numeric-v3:${source.operation}:${source.values.join('|')}`||c.expression===source.expression||c.result===source.result)return false;const canonicalTask=numericTask(c.expression);if(!canonicalTask||canonicalTask.operation!==source.operation||canonicalTask.result!==c.result||canonicalTask.values.length!==c.values.length||canonicalTask.values.some((v:string,i:number)=>v!==c.values[i]))return false;const meta=a.metadata;if(meta?.countryCode!==candidate.country_code||meta?.curriculum!==candidate.curriculum_key||meta?.curriculumVersion!==candidate.curriculum_version||meta?.schoolLevel!==candidate.grade_level||meta?.language!==candidate.language||(meta?.objectiveId??'')!==candidate.learning_objective_id||meta?.learningObjective!==candidate.learning_objective||meta?.teachingMethod!==candidate.teaching_method||meta?.mathematicalConvention!==candidate.mathematical_convention||meta?.difficultyBand!==candidate.difficulty_band)return false;const refs=['number:intro','number:checkpoint','number:verify','number:complete'];return Array.isArray(a.events)&&a.events.length===4&&refs.every(ref=>a.events.some((event:any)=>event.eventRef===ref&&typeof event.explanation==='string'&&event.explanation.trim()));});
      if(!row)return unavailable('no_approved_compatible_artifact');
      return new Response(JSON.stringify({artifact:row.artifact,metadata:row,resolvedMetadata,id:row.id,qualityScore:row.quality_score,usageCount:row.usage_count,providerCalls:0}),{headers:{...corsHeaders,'Content-Type':'application/json'}});
    }

    if (requestMode === 'unifiedAdvancedFractionTeachingArtifactLookup') {
      const unavailable=(reason:string)=>new Response(JSON.stringify({unifiedTeachingArtifactUnavailable:true,reason,providerCalls:0}),{status:200,headers:{...corsHeaders,'Content-Type':'application/json'}});
      if(!authenticatedLearnerId||!authenticatedLearnerClient||typeof originalExpression!=='string'||typeof topicId!=='string'||!/^[0-9a-f-]{36}$/i.test(topicId)||typeof objectiveId!=='string'||!/^[0-9a-f-]{36}$/i.test(objectiveId)||!['fr','en'].includes(language))return unavailable('incomplete_curriculum_context');
      const source=parseUnifiedFractionExpression(originalExpression);if(!source)return unavailable('unsupported_fraction_task');
      let sourceTask;try{sourceTask=buildUnifiedFractionTask(source);}catch{return unavailable('unsupported_fraction_task');}
      const {data:profile,error:profileError}=await authenticatedLearnerClient.from('users').select('curriculum_country_code,curriculum_level_code').eq('id',authenticatedLearnerId).maybeSingle();
      if(profileError||!profile?.curriculum_country_code||!profile?.curriculum_level_code)return unavailable('learner_curriculum_unavailable');
      const countryCode=String(profile.curriculum_country_code).toLowerCase(),grade=String(profile.curriculum_level_code).toUpperCase();if(countryCode!=='fr')return unavailable('unsupported_curriculum');
      const {data:topic,error:topicError}=await authenticatedLearnerClient.from('topics').select('id,curriculum_country_code,curriculum_level_code,curriculum_subject_id_uuid').eq('id',topicId).maybeSingle();
      if(topicError||!topic||String(topic.curriculum_country_code||'').toLowerCase()!==countryCode||String(topic.curriculum_level_code||'').toUpperCase()!==grade)return unavailable('topic_not_compatible');
      let linksQuery=authenticatedLearnerClient.from('topic_objective_links').select('objective_id,objective_id_uuid').eq('topic_id',topicId);
      if(objectiveId)linksQuery=linksQuery.or(`objective_id.eq.${objectiveId},objective_id_uuid.eq.${objectiveId}`);
      const {data:links,error:linkError}=await linksQuery;
      if(linkError||!links?.length)return unavailable('objective_not_linked_to_topic');
      const linkedIds=[...new Set(links.map((link:any)=>String(link.objective_id_uuid||link.objective_id||'')).filter(Boolean))];
      const objectiveResults=await Promise.all(linkedIds.map(async(linkedId)=>authenticatedLearnerClient.from('objectives').select('id,id_new,text,level,subject_id_uuid').or(`id.eq.${linkedId},id_new.eq.${linkedId}`).maybeSingle()));
      if(objectiveResults.some(result=>result.error))return unavailable('objective_lookup_failed');
      const objectiveRows=objectiveResults.map(result=>result.data).filter(Boolean);
      const fractionObjectiveMatches=(objectiveText:string)=>{
        const fractionObjective=/fraction|fractions/i.test(objectiveText);
        return fractionObjective&&(
        source.operation==='subtraction'?/soustra|différence/i.test(objectiveText):
        source.operation==='comparison'?/compar|ordon|rang|équivalent/i.test(objectiveText):
        source.operation==='representation'||source.operation==='number-line'?/représent|lire|écri|droite|repér/i.test(objectiveText):
        source.operation==='equivalent'||source.operation==='simplification'?/équivalent|simplifi|rédui/i.test(objectiveText):
        source.operation==='multiplication'?/multipli|produit/i.test(objectiveText):
        source.operation==='division'?/divis|quotient/i.test(objectiveText):
        /mixte|impropre|fraction/i.test(objectiveText));
      };
      const compatibleObjectives=objectiveRows.filter((item:any)=>String(item.level).toUpperCase()===grade&&topic.curriculum_subject_id_uuid&&item.subject_id_uuid===topic.curriculum_subject_id_uuid&&fractionObjectiveMatches(String(item.text||'')));
      if(compatibleObjectives.length!==1)return unavailable(compatibleObjectives.length?'ambiguous_curriculum_objective':'objective_not_compatible_with_fraction_task');
      const objective=compatibleObjectives[0];const objectiveText=String(objective.text||'');
      const {data:subject,error:subjectError}=await authenticatedLearnerClient.from('subjects').select('id,slug,country_code').eq('id',objective.subject_id_uuid).maybeSingle();
      if(subjectError||!subject||!['mathematiques','math'].includes(String(subject.slug).toLowerCase())||String(subject.country_code||countryCode).toLowerCase()!==countryCode)return unavailable('subject_not_compatible');
      const now=new Date(),start=now.getUTCMonth()>=8?now.getUTCFullYear():now.getUTCFullYear()-1,schoolYear=`${start}-${start+1}`,today=now.toISOString().slice(0,10);
      const {data:apps,error:appsError}=await authenticatedLearnerClient.from('curriculum_applicability').select('edition_id,valid_from,valid_until').eq('level',grade).eq('school_year',schoolYear).eq('status','en_vigueur').eq('subject','mathematiques').lte('valid_from',today);
      if(appsError||!apps?.length)return unavailable('no_current_curriculum_applicability');const current=apps.filter((row:any)=>!row.valid_until||row.valid_until>today);const editionIds=[...new Set(current.map((row:any)=>row.edition_id))];if(editionIds.length!==1)return unavailable('no_unique_current_curriculum_applicability');
      const {data:edition,error:editionError}=await authenticatedLearnerClient.from('curriculum_edition').select('id,cycle,bo_url,status,subject_id').eq('id',editionIds[0]).maybeSingle();if(editionError||!edition||edition.status!=='active'||edition.subject_id!==subject.id)return unavailable('curriculum_edition_unavailable');
      let curriculumVersion='';try{const ref=new URL(edition.bo_url||'').pathname.split('/').filter(Boolean).at(-1)||'';if(/^MENE\d{7}[A-Z]$/i.test(ref))curriculumVersion=ref.toUpperCase();}catch{/*Fail closed without official source version.*/}const cycle=String(edition.cycle).match(/^cycle\s+(\d+)$/i);if(!curriculumVersion||!cycle)return unavailable('official_curriculum_version_unavailable');
      const teachingMethod=source.operation==='number-line'?'fraction-number-line':source.operation==='multiplication'?'fraction-area-model':source.operation==='division'?'fraction-reciprocal-division':source.operation==='comparison'?'fraction-common-unit-comparison':source.operation==='equivalent'||source.operation==='simplification'?'fraction-equivalent-partition':source.operation==='mixed-to-improper'||source.operation==='improper-to-mixed'?'fraction-grouping-and-remainders':'fraction-bars-and-equal-parts';
      const convention='French fraction bar with equal partitions and equivalent fractions';
      const difficulty=source.operation==='subtraction'?(source.values[1]===source.values[3]?'same-denominator-fraction-subtraction':'unlike-denominator-fraction-subtraction'):`${source.operation}-fraction-task`;
      const resolvedMetadata={countryCode,curriculum:`Cycle ${cycle[1]}`,curriculumVersion,schoolLevel:grade,language,objectiveId:objective.id,learningObjective:objectiveText.trim(),teachingMethod,mathematicalConvention:convention,difficultyBand:difficulty};
      const serviceRoleKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!serviceRoleKey)return unavailable('library_unavailable');const library=createClient(Deno.env.get('SUPABASE_URL')!,serviceRoleKey);
      const {data:rows,error:lookupError}=await library.from('pedagogical_example_library').select('id,example_signature,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,teaching_method,mathematical_convention,difficulty_band,artifact_schema_version,artifact_kind,validation_status,artifact,quality_score,usage_count').eq('artifact_kind','unified_teaching').eq('artifact_schema_version','stuwy.unified-teaching.v4').eq('validation_status','approved').eq('country_code',countryCode).eq('curriculum_key',resolvedMetadata.curriculum).eq('curriculum_version',curriculumVersion).eq('grade_level',grade).eq('language',language).eq('learning_objective_id',objective.id).eq('learning_objective',resolvedMetadata.learningObjective).eq('teaching_method',teachingMethod).eq('mathematical_convention',convention).eq('difficulty_band',difficulty).order('quality_score',{ascending:false}).order('usage_count',{ascending:false}).limit(24);
      if(lookupError){console.error('Unified fraction artifact lookup failed',{code:lookupError.code});return unavailable('library_unavailable');}
      const row=(rows||[]).find((candidate:ApprovedAdvancedFractionRow)=>isCompatibleApprovedAdvancedFractionRow(candidate,resolvedMetadata,sourceTask));
      if(!row)return unavailable('no_approved_compatible_artifact');
      return new Response(JSON.stringify({artifact:row.artifact,metadata:row,resolvedMetadata,id:row.id,qualityScore:row.quality_score,usageCount:row.usage_count,providerCalls:0}),{headers:{...corsHeaders,'Content-Type':'application/json'}});
    }

    // Shared-library lookup happens inside the existing authenticated edge
    // function, before provider selection and before any paid generation call.
    // The client never receives student-specific data from this table.
    let reusableLibraryClient: ReturnType<typeof createClient> | null = null;
    if (requestMode === 'groupedRetryPractice' && reusableExample?.sourceSignature) {
      const requiredReusableContext = [
        reusableExample.countryCode,
        reusableExample.curriculumKey,
        reusableExample.gradeLevel,
        reusableExample.teachingMethod,
        reusableExample.difficultyBand,
      ];
      if (requiredReusableContext.some((value: unknown) => typeof value !== 'string' || !value.trim() || /^(unknown|local curriculum)$/i.test(value.trim()))) {
        return new Response(JSON.stringify({ error: 'Reusable example requires known curriculum, country, grade, method, and difficulty metadata', reusableExampleUnavailable: true }), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (serviceRoleKey) {
        reusableLibraryClient = createClient(Deno.env.get('SUPABASE_URL')!, serviceRoleKey);
        const reusableLockKey = [reusableExample.exerciseFamily, reusableExample.countryCode, reusableExample.curriculumKey, reusableExample.gradeLevel, reusableExample.language, reusableExample.teachingMethod, reusableExample.difficultyBand].join('|');
        const pendingGeneration = reusableGenerationLocks.get(reusableLockKey);
        if (pendingGeneration) await pendingGeneration;
        let releaseLock!: () => void;
        const lockPromise = new Promise<void>((resolve) => { releaseLock = resolve; });
        reusableGenerationLocks.set(reusableLockKey, lockPromise);
        releaseReusableGeneration = () => {
          releaseLock();
          if (reusableGenerationLocks.get(reusableLockKey) === lockPromise) reusableGenerationLocks.delete(reusableLockKey);
        };
        const { data: candidates, error: candidateError } = await reusableLibraryClient
          .from('pedagogical_example_library')
          .select('id, example_signature, artifact, quality_score, usage_count, validation_status')
          .eq('exercise_family', reusableExample.exerciseFamily)
          .eq('country_code', reusableExample.countryCode)
          .eq('curriculum_key', reusableExample.curriculumKey)
          .eq('grade_level', reusableExample.gradeLevel)
          .eq('language', reusableExample.language)
          .eq('teaching_method', reusableExample.teachingMethod)
          .eq('difficulty_band', reusableExample.difficultyBand)
          .eq('artifact_kind', 'grouped_retry_practice')
          .in('validation_status', ['technical_validated', 'approved'])
          .order('quality_score', { ascending: false })
          .order('usage_count', { ascending: false })
          .limit(24);
        if (candidateError) {
          console.error('❌ Reusable example lookup failed:', candidateError);
          releaseReusableGeneration(); releaseReusableGeneration = null;
          return new Response(JSON.stringify({ error: 'Reusable example library unavailable', reusableExampleUnavailable: true }), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        } else {
          const candidate: any = (candidates || []).find((row: any) =>
            row.example_signature && row.example_signature !== reusableExample.sourceSignature && reusableArtifactIsValid(row.artifact, reusableExample.sourceSignature)
          );
          if (candidate?.artifact) {
            const safeArtifact = sanitizeReusableArtifact(candidate.artifact);
            await reusableLibraryClient
              .from('pedagogical_example_library')
              .update({ usage_count: (candidate.usage_count ?? 0) + 1 })
              .eq('id', candidate.id);
            releaseReusableGeneration(); releaseReusableGeneration = null;
            return new Response(JSON.stringify({
              content: JSON.stringify(safeArtifact),
              retryPractice: safeArtifact,
              reusableExampleReused: true,
              modelId,
              modelUsed: 'reusable-example-library',
              provider: 'stored-example',
              timestamp: new Date().toISOString(),
            }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
          }
        }
        const claimKey = [reusableExample.exerciseFamily, reusableExample.countryCode, reusableExample.curriculumKey, reusableExample.gradeLevel, reusableExample.language, reusableExample.teachingMethod, reusableExample.difficultyBand].join('|');
        const claimExpiresAt = new Date(Date.now() + 120000).toISOString();
        let { error: claimError } = await reusableLibraryClient.from('pedagogical_example_generation_claims').insert({ claim_key: claimKey, expires_at: claimExpiresAt });
        if (claimError) {
          await reusableLibraryClient.from('pedagogical_example_generation_claims').delete().eq('claim_key', claimKey).lt('expires_at', new Date().toISOString());
          ({ error: claimError } = await reusableLibraryClient.from('pedagogical_example_generation_claims').insert({ claim_key: claimKey, expires_at: claimExpiresAt }));
        }
        if (claimError) {
          // Another Edge Function instance owns generation. Wait for its
          // persisted artifact; never spend a second provider call.
          for (let attempt = 0; attempt < 12; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 250));
            const { data: readyRows } = await reusableLibraryClient
              .from('pedagogical_example_library')
              .select('id, example_signature, artifact, quality_score, usage_count, validation_status')
              .eq('exercise_family', reusableExample.exerciseFamily)
              .eq('country_code', reusableExample.countryCode)
              .eq('curriculum_key', reusableExample.curriculumKey)
              .eq('grade_level', reusableExample.gradeLevel)
              .eq('language', reusableExample.language)
              .eq('teaching_method', reusableExample.teachingMethod)
              .eq('difficulty_band', reusableExample.difficultyBand)
              .eq('artifact_kind', 'grouped_retry_practice')
              .in('validation_status', ['technical_validated', 'approved'])
              .limit(24);
            const ready: any = (readyRows || []).find((row: any) => row.example_signature && row.example_signature !== reusableExample.sourceSignature && reusableArtifactIsValid(row.artifact, reusableExample.sourceSignature));
            if (ready?.artifact) {
              const safeArtifact = sanitizeReusableArtifact(ready.artifact);
              releaseReusableGeneration?.(); releaseReusableGeneration = null;
              return new Response(JSON.stringify({ content: JSON.stringify(safeArtifact), retryPractice: safeArtifact, reusableExampleReused: true, modelId, modelUsed: 'reusable-example-library', provider: 'stored-example', timestamp: new Date().toISOString() }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
            }
          }
          releaseReusableGeneration?.(); releaseReusableGeneration = null;
          return new Response(JSON.stringify({ error: 'Reusable example generation already in progress', reusableExampleUnavailable: true }), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
        releaseReusableClaim = () => { void reusableLibraryClient?.from('pedagogical_example_generation_claims').delete().eq('claim_key', claimKey); };
      } else {
        console.warn('⚠️ Shared example library is unavailable: service role key is not configured.');
        return new Response(JSON.stringify({ error: 'Reusable example library unavailable', reusableExampleUnavailable: true }), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
    }

    // Detect if this is an exercise request (only if not using unified approach)
    let isExercise = false;
    if (!isUnified) {
      isExercise = !isGradingRequest && detectExercise(message);
    }
    console.log('🧮 Exercise detection:', { isGradingRequest, isExercise, isUnified });

    // Get model configuration
    const modelConfig = getModelConfig(modelId);
    if (!modelConfig) {
      console.error('❌ Unsupported model:', modelId);
      return new Response(
        JSON.stringify({ 
          error: `Unsupported model: ${modelId}`,
          supportedModels: ['gpt-5', 'gpt-4.1', 'deepseek-chat', 'claude-3-5-sonnet-20241022']
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('⚙️ Model configuration:', modelConfig);

    // Get API key for the provider
    const apiKey = getApiKeyForProvider(modelConfig.provider);
    if (!apiKey) {
      console.error('❌ API key not found for provider:', modelConfig.provider);
      const availableKeys = [
        'OPENAI_API_KEY', 
        'DEEPSEEK_API_KEY', 
        'ANTHROPIC_API_KEY', 
        'GOOGLE_API_KEY'
      ].filter(key => Deno.env.get(key));
      
      console.log('🔑 Available API keys:', availableKeys);
      
      return new Response(
        JSON.stringify({ 
          error: `Missing API key for ${modelConfig.provider}`,
          details: `The model "${modelId}" requires a ${modelConfig.provider} API key to be configured in Supabase Secrets. Please add the ${modelConfig.provider.toUpperCase().replace(' ', '_')}_API_KEY to your project secrets.`,
          provider: modelConfig.provider,
          modelId: modelId,
          availableProviders: availableKeys.map(key => key.replace('_API_KEY', ''))
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('🔑 API key found for provider:', modelConfig.provider);
    
    // Generate system message - use unified template if requested
    let usageType = 'chat';
    if (isUnified) {
      // For unified approach, we look for templates tagged with 'unified'
      usageType = 'chat';
    } else if (isGradingRequest) {
      usageType = 'grading';
    } else if (isExercise) {
      usageType = 'chat';
    }

    // Create variables object with language information
    const variables = {
      ...userContext,
      response_language: language === 'fr' ? 'French' : 'English'
    };

    let systemMessage;
    let effectiveMessage = message;

    if (requestMode === 'problemExtraction') {
      systemMessage = {
        role: 'system',
        content: `You are extracting a complete homework problem for a tutoring app.
Return ONLY valid JSON. Preserve the original grouped structure. Do not split assertions into separate exercises.
Detect grouped answer choices like Vrai/Faux, QCM, yes/no, and repeated row choices. Preserve labels A, B, C, D and shared contexts.
For true/false assertions, keep the student-facing prompts as assertions; do not rewrite them as tasks like "calculate the average".
JSON shape:
{
  "responseType": "grouped_choice_problem",
  "problemId": "string",
  "title": "string",
  "problemStatement": "string",
  "instructions": "string",
  "answerType": "true_false|multiple_choice|yes_no",
  "requiresJustification": true,
  "options": ["Vrai","Faux"],
  "keepGrouped": true,
  "sections": [{"id":"section-1","title":"string","context":"string","rows":[{"id":"row-A","label":"A","prompt":"original assertion text","answerType":"true_false","options":["Vrai","Faux"],"requiresJustification":true}]}]
}`
      };
      effectiveMessage = `Extract this complete homework problem as structured JSON. Preserve the original format and grouping.\n\n${message}`;
    } else if (requestMode === 'groupedProblemGrading') {
      systemMessage = {
        role: 'system',
        content: `You are grading a grouped homework problem.
Return ONLY valid JSON. Use the original problem context and evaluate each row/assertion inside the same parent problem.
Check both the selected answer and the justification when justification is required.
Do not treat rows as unrelated exercises.
For true/false with required justification:
- correct selection plus sufficient justification => status "correct"
- correct selection but missing or weak justification => status "partial"
- wrong selection => status "incorrect"
- missing selection => status "incomplete"
JSON shape:
{
  "status": "evaluated",
  "overallFeedback": "string",
  "missingAnswers": ["A"],
  "recommendedNextAction": "string",
  "sections": [{"id":"section-1","rows":[{"id":"row-A","label":"A","evaluation":{"selectedAnswer":"Vrai","correctAnswer":"Faux","isCorrect":false,"justificationProvided":true,"justificationSufficient":false,"status":"incorrect","feedback":"string","explanation":"string","score":0}}]}]
}`
      };
      effectiveMessage = `Grade this grouped problem using the original context and student answers:\n\n${JSON.stringify(problemContext || message)}`;
    } else if (requestMode === 'groupedRetryPractice') {
      systemMessage = {
        role: 'system',
        content: customPrompt || 'Return only the requested reusable pedagogical example JSON.'
      };
      effectiveMessage = `Create a reusable example for this homework row. Return only the required JSON.\n\n${JSON.stringify(problemContext || message)}`;
    } else {
      systemMessage = await generateSystemMessage(
        isExercise, 
        isGradingRequest, 
        language, 
        customPrompt,
        variables,  // Pass the variables object instead of userContext
        usageType,
        isUnified
      );
    }
    
    // Enhance system message for math problems if needed
    if (!requestMode && !isGradingRequest && modelConfig.provider === 'OpenAI') {
      systemMessage = enhanceSystemMessageForMath(systemMessage, message);
    }
    
    console.log('📝 System message generated, length:', systemMessage.content?.length || 0);
    
    // Format history messages based on provider
    const formattedHistory = formatHistoryForProvider(history, modelConfig.provider);
    const formattedSystemMessage = formatSystemMessageForProvider(systemMessage, modelConfig.provider);
    
    console.log('📚 Formatted history count:', formattedHistory.length);
    
    // Call the appropriate API based on the provider
    console.log(`🔄 Calling ${modelConfig.provider} API with model: ${modelConfig.model}`);
    let responseContent;
    
    const apiStartTime = Date.now();
    try {
      switch (modelConfig.provider) {
        case 'OpenAI':
          responseContent = await callOpenAI(
            formattedSystemMessage, 
            formattedHistory, 
            effectiveMessage, 
            modelConfig.model, 
            isExercise,
            requestExplanation,
            maxTokens,
            requestMode === 'lessonGeneration' ? { type: 'json_object' } : undefined,
            requestMode === 'lessonGeneration' ? 0 : undefined
          );
          break;
        case 'Anthropic':
          responseContent = await callAnthropic(
            formattedSystemMessage, 
            formattedHistory, 
            effectiveMessage, 
            modelConfig.model, 
            isExercise,
            maxTokens
          );
          break;
        case 'Mistral AI':
          responseContent = await callMistral(
            formattedSystemMessage, 
            formattedHistory, 
            effectiveMessage, 
            modelConfig.model, 
            isExercise,
            maxTokens
          );
          break;
        case 'Google':
          responseContent = await callGoogle(
            formattedSystemMessage, 
            formattedHistory, 
            effectiveMessage, 
            modelConfig.model, 
            isExercise,
            maxTokens
          );
          break;
        case 'DeepSeek':
          responseContent = await callDeepSeek(
            formattedSystemMessage, 
            formattedHistory, 
            effectiveMessage, 
            modelConfig.model, 
            isExercise,
            requestExplanation,
            maxTokens,
            requestMode === 'lessonGeneration' ? { type: 'json_object' } : undefined,
            requestMode === 'lessonGeneration' ? 0 : undefined
          );
          break;
        case 'xAI':
          responseContent = await callXAI(
            formattedSystemMessage, 
            formattedHistory, 
            effectiveMessage, 
            modelConfig.model, 
            isExercise,
            maxTokens
          );
          break;
        default:
          throw new Error(`Provider not implemented: ${modelConfig.provider}`);
      }
      
      const apiEndTime = Date.now();
      console.log(`✅ ${modelConfig.provider} API success, response time: ${apiEndTime - apiStartTime}ms`);
      
    } catch (providerError) {
      const apiEndTime = Date.now();
      console.error(`❌ ${modelConfig.provider} API failed after ${apiEndTime - apiStartTime}ms:`, providerError);
      throw providerError;
    }
    
    let providerMetadata: Record<string, unknown> | null = null;
    if (responseContent && typeof responseContent === 'object' && 'content' in responseContent && 'metadata' in responseContent) {
      providerMetadata = (responseContent as { metadata?: Record<string, unknown> }).metadata ?? null;
      responseContent = (responseContent as { content?: unknown }).content ?? '';
    }
    console.log('📤 Returning successful response, content length:', typeof responseContent === 'string' ? responseContent.length : 0);
    
    // Handle tool calling responses (e.g. from DeepSeek/OpenAI with requestExplanation)
    if (responseContent && typeof responseContent === 'object' && responseContent.tool_calls) {
      console.log('🔧 Tool calling response detected, passing through directly');
      return new Response(
        JSON.stringify({
          tool_calls: responseContent.tool_calls,
          content: responseContent.content || null,
          modelId,
          modelUsed: modelConfig.model,
          provider: modelConfig.provider,
          providerMetadata,
          isExercise,
          timestamp: new Date().toISOString()
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
    
    // Extract structured fields from AI response (handles markdown-wrapped JSON)
    let parsedFields: Record<string, any> = {};
    try {
      const jsonMatch = responseContent.match(/```json\s*\n([\s\S]*?)\n\s*```/);
      const jsonStr = jsonMatch ? jsonMatch[1] : responseContent;
      const parsed = JSON.parse(jsonStr);
      if (parsed.isCorrect !== undefined) parsedFields.isCorrect = parsed.isCorrect;
      if (parsed.isMath !== undefined) parsedFields.isMath = parsed.isMath;
      if (parsed.sections) parsedFields.sections = parsed.sections;
      if (requestMode === 'problemExtraction') parsedFields.problemSubmission = parsed;
      if (requestMode === 'groupedProblemGrading') parsedFields.problemEvaluation = parsed;
      if (requestMode === 'groupedRetryPractice' && parsed.similarProblem) parsedFields.retryPractice = parsed;
      console.log('✅ Extracted structured fields from AI response:', Object.keys(parsedFields));
    } catch (e) {
      console.log('ℹ️ AI response is not JSON, using raw content');
    }

    if (requestMode === 'groupedRetryPractice' && reusableExample && parsedFields.retryPractice && !reusableArtifactIsValid(parsedFields.retryPractice, reusableExample.sourceSignature)) {
      console.warn('⚠️ Generated reusable example failed technical validation and was withheld.');
      releaseReusableGeneration?.(); releaseReusableGeneration = null;
      return new Response(JSON.stringify({ error: 'Generated example failed technical validation', reusableExampleRejected: true }), { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (requestMode === 'groupedRetryPractice' && reusableLibraryClient && reusableExample && parsedFields.retryPractice) {
      const artifact = parsedFields.retryPractice;
      const exampleSignature = reusableExpressionSignature(String(artifact.similarProblem || ''));
      if (exampleSignature && exampleSignature !== reusableExample.sourceSignature && reusableArtifactIsValid(artifact, reusableExample.sourceSignature)) {
        const safeArtifact = sanitizeReusableArtifact(artifact);
        const { error: saveError } = await reusableLibraryClient
          .from('pedagogical_example_library')
          .upsert({
            example_signature: exampleSignature,
            exercise_family: reusableExample.exerciseFamily,
            teaching_method: reusableExample.teachingMethod,
            country_code: reusableExample.countryCode,
            curriculum_key: reusableExample.curriculumKey,
            curriculum_version: 'legacy-unknown',
            grade_level: reusableExample.gradeLevel,
            language: reusableExample.language,
            learning_objective_id: '',
            learning_objective: 'legacy-unknown',
            difficulty_band: reusableExample.difficultyBand,
            mathematical_convention: 'legacy-unknown',
            artifact_schema_version: 'grouped-retry-practice.v1',
            artifact_kind: 'grouped_retry_practice',
            artifact: safeArtifact,
            validation_status: 'technical_validated',
            quality_score: 0,
            usage_count: 1,
          }, { onConflict: 'example_signature,artifact_kind,artifact_schema_version,exercise_family,teaching_method,country_code,curriculum_key,curriculum_version,grade_level,language,learning_objective_id,learning_objective,mathematical_convention,difficulty_band', ignoreDuplicates: true });
        if (saveError) console.error('❌ Failed to save reusable pedagogical example:', saveError);
      } else {
        console.warn('⚠️ Generated example was unsupported or collided with the original; it was not saved.');
      }
    }

    releaseReusableGeneration?.(); releaseReusableGeneration = null;
    releaseReusableClaim?.(); releaseReusableClaim = null;
    
    // Return the AI's response
    return new Response(
      JSON.stringify({ 
        content: requestMode === 'groupedRetryPractice' && parsedFields.retryPractice
          ? JSON.stringify(sanitizeReusableArtifact(parsedFields.retryPractice))
          : responseContent,
        ...parsedFields,
        ...(requestMode === 'groupedRetryPractice' && parsedFields.retryPractice
          ? { retryPractice: sanitizeReusableArtifact(parsedFields.retryPractice) }
          : {}),
        modelId: modelId,
        modelUsed: modelConfig.model,
        provider: modelConfig.provider,
        providerMetadata,
        isExercise: isExercise,
        timestamp: new Date().toISOString()
      }),
      { 
        headers: { 
          ...corsHeaders,
          'Content-Type': 'application/json' 
        } 
      }
    );
    
  } catch (error) {
    releaseReusableGeneration?.();
    releaseReusableClaim?.();
    console.error('❌ Error in AI chat function:', {
      error: (error as Error).message || String(error),
      stack: (error as Error).stack,
      name: (error as Error).name,
      timestamp: new Date().toISOString()
    });
    
    // Enhanced error response with more details
    let errorMessage = (error as Error).message || String(error);
    let statusCode = 500;
    
    // Categorize errors for better user experience
    if (errorMessage.includes('API key')) {
      statusCode = 401;
    } else if (errorMessage.includes('model') || errorMessage.includes('Unsupported')) {
      statusCode = 400;
    } else if (errorMessage.includes('timeout') || errorMessage.includes('network')) {
      statusCode = 503;
    }
    
    return new Response(
      JSON.stringify({ 
        error: errorMessage,
        timestamp: new Date().toISOString(),
        statusCode
      }),
      { 
        status: statusCode,
        headers: { 
          ...corsHeaders,
          'Content-Type': 'application/json' 
        } 
      }
    );
  }
});
