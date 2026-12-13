import fs from 'node:fs/promises';
import path from 'node:path';
import { analyseClientRequest } from '../api/analyse.js';
import {
  detectVagueTerms,
  findQuoteRangeInText,
  mergeVagueTerms,
  validateItems,
} from '../src/lib/analysisUtils.js';
import { BRIEF_SECTIONS, buildDraftBrief } from '../src/lib/briefGenerators.js';

const SAMPLES_PATH = path.resolve(process.cwd(), 'tests', 'samples.json');
const RESULTS_PATH = path.resolve(process.cwd(), 'tests', 'results.md');

/**
 * Verifies that every non-"To be confirmed" bullet in the generated draft brief
 * traces directly to a confirmed review item whose quote appears in the request.
 */
function hasInventedBriefDetails(originalText, mergedItems, draftBrief) {
  const confirmedItems = mergedItems.filter((item) => item.category === 'confirmed');
  const confirmedBullets = new Set(confirmedItems.map((item) => `- ${item.summary}`));
  const sectionSet = new Set(BRIEF_SECTIONS);

  const lines = draftBrief
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (sectionSet.has(line) || line === 'To be confirmed') {
      continue;
    }
    if (!confirmedBullets.has(line)) {
      return true;
    }
  }

  for (const item of confirmedItems) {
    if (!item.quote || !findQuoteRangeInText(originalText, item.quote)) {
      return true;
    }
  }

  return false;
}

function escapeCell(value) {
  return String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

async function evaluateSample(sample) {
  const raw = await analyseClientRequest(sample.text);
  const { items: validatedItems, correctedCount } = validateItems(
    sample.text,
    raw.items
  );
  const vagueMatches = detectVagueTerms(sample.text);
  const mergedItems = mergeVagueTerms(validatedItems, sample.text);
  const draftBrief = buildDraftBrief(mergedItems);

  const confirmedCount = mergedItems.filter((i) => i.category === 'confirmed').length;
  const unclearCount = mergedItems.filter((i) => i.category === 'unclear').length;
  const missingCount = mergedItems.filter((i) => i.category === 'missing').length;
  const invented = hasInventedBriefDetails(sample.text, mergedItems, draftBrief);

  const uniqueVagueWords = Array.from(
    new Set(vagueMatches.map((m) => m.term))
  );

  return {
    id: sample.id,
    request: sample.text,
    confirmedCount,
    unclearCount,
    missingCount,
    vagueWords: uniqueVagueWords,
    correctedCount,
    invented,
  };
}

async function evaluateSampleWithBackoff(sample) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await evaluateSample(sample);
    } catch (error) {
      const retryable = error?.status === 429 || error?.status === 503;
      if (!retryable || attempt === maxAttempts) {
        throw error;
      }
      const waitMs = attempt * 6000;
      process.stdout.write(`(HTTP ${error.status}, retrying in ${waitMs / 1000}s)... `);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}

async function main() {
  if (!process.env.LLM_API_KEY || !process.env.LLM_MODEL) {
    console.error(
      'Missing LLM_API_KEY or LLM_MODEL in environment/.env. Cannot run sample suite.'
    );
    process.exit(1);
  }

  const samplesRaw = await fs.readFile(SAMPLES_PATH, 'utf8');
  const samples = JSON.parse(samplesRaw);

  console.log(`Running ${samples.length} sample requests with model "${process.env.LLM_MODEL}"...\n`);

  const rows = [];
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (i > 0) {
      // Pace requests slightly to stay within free-tier RPM limits
      await new Promise((resolve) => setTimeout(resolve, 4200));
    }
    process.stdout.write(`- Analysing ${sample.id}... `);
    try {
      const result = await evaluateSampleWithBackoff(sample);
      rows.push(result);
      console.log(
        `done (C:${result.confirmedCount} / U:${result.unclearCount} / M:${result.missingCount}, corrected:${result.correctedCount})`
      );
    } catch (error) {
      console.log(`failed (${error.message})`);
      rows.push({
        id: sample.id,
        request: sample.text,
        confirmedCount: 'ERR',
        unclearCount: 'ERR',
        missingCount: 'ERR',
        vagueWords: detectVagueTerms(sample.text).map((m) => m.term),
        correctedCount: 'ERR',
        invented: `Error: ${error.message}`,
      });
    }
  }

  const tableHeader = [
    '| Request | Confirmed | Unclear | Missing | Vague words flagged | Quotes corrected | Invented detail in brief? |',
    '| --- | :---: | :---: | :---: | --- | :---: | :---: |',
  ];

  const tableLines = rows.map((row) => {
    const vagueLabel =
      row.vagueWords.length > 0
        ? `${row.vagueWords.length} (${row.vagueWords.join(', ')})`
        : '0';
    const inventedLabel =
      typeof row.invented === 'boolean' ? (row.invented ? 'Yes' : 'No') : row.invented;

    return `| ${escapeCell(row.request)} | ${row.confirmedCount} | ${row.unclearCount} | ${row.missingCount} | ${escapeCell(vagueLabel)} | ${row.correctedCount} | ${escapeCell(inventedLabel)} |`;
  });

  const markdownTable = [...tableHeader, ...tableLines].join('\n');
  const runDate = new Date().toISOString().slice(0, 10);

  const report = [
    '# BriefReady Sample Evaluation Results',
    '',
    `- **Run date:** ${runDate}`,
    `- **Model:** \`${process.env.LLM_MODEL}\``,
    `- **Samples tested:** ${rows.length}`,
    '',
    markdownTable,
    '',
  ].join('\n');

  await fs.writeFile(RESULTS_PATH, report, 'utf8');

  console.log('\n' + markdownTable + '\n');
  console.log(`Saved results to ${path.relative(process.cwd(), RESULTS_PATH)}`);
}

main();
