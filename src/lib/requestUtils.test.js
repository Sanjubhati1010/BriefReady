import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXAMPLE_REQUESTS, MAX_REQUEST_CHARS } from './constants.js';
import {
  normalizePastedText,
  stripHtmlAndScripts,
  validateClientReply,
  validateClientRequest,
} from './requestUtils.js';

test('validateClientRequest rejects empty, whitespace, <10 chars, and >4000 chars', () => {
  assert.match(validateClientRequest(''), /paste a client project request/i);
  assert.match(validateClientRequest('   \n\t\r\n  '), /paste a client project request/i);
  assert.match(validateClientRequest('hi there'), /at least 10 characters/i);
  assert.match(validateClientRequest('a'.repeat(MAX_REQUEST_CHARS + 1)), /4000 character limit/i);
});

test('validateClientRequest rejects emoji-only and symbol-only inputs', () => {
  assert.match(validateClientRequest('🚀🔥💯🎉✨👍🥳😎'), /not only emojis or symbols/i);
  assert.match(validateClientRequest('??? !!! --- @@@ ### ***'), /not only emojis or symbols/i);
});

test('validateClientRequest rejects script/HTML-only inputs and allows real text wrapped in HTML', () => {
  assert.match(validateClientRequest('<script>alert(1)</script>'), /HTML or script/i);
  assert.match(validateClientRequest('<div><p><b>   </b></p></div>'), /HTML or script/i);
  assert.match(validateClientRequest('<p>hi</p>'), /at least 10 characters/i);
  assert.equal(validateClientRequest('<p>Build a modern website quickly.</p>'), null);
  assert.equal(stripHtmlAndScripts('<script>evil()</script><b>Build site</b>'), 'Build site');
});

test('normalizePastedText cleans strange line breaks without altering normal content', () => {
  const messy = 'Build\r\na\u2028modern\u2029website\n\n\n\n\nquickly.';
  assert.equal(normalizePastedText(messy), 'Build\na\nmodern\nwebsite\n\nquickly.');
  assert.match(validateClientRequest('  \r\n\u2028\u2029\n\n  '), /paste a client project request/i);
  assert.equal(validateClientRequest(messy), null);
});

test('validateClientReply guards against empty, emoji-only, script-only, and oversized replies', () => {
  assert.match(validateClientReply('   '), /paste the client's reply/i);
  assert.match(validateClientReply('👍👍👍!!!'), /not only emojis or symbols/i);
  assert.match(validateClientReply('<script>xss()</script>'), /HTML or script/i);
  assert.match(validateClientReply('x'.repeat(MAX_REQUEST_CHARS + 1)), /4000 character limit/i);
  assert.equal(validateClientReply('₹25k'), null);
});

test('EXAMPLE_REQUESTS provides 3 valid one-click samples (English web, Hinglish poster, writing)', () => {
  assert.equal(EXAMPLE_REQUESTS.length, 3);
  for (const example of EXAMPLE_REQUESTS) {
    assert.ok(example.label);
    assert.equal(validateClientRequest(example.text), null);
  }
});

test('src/ never uses localStorage, sessionStorage, or dangerouslySetInnerHTML', () => {
  const srcDir = path.resolve(process.cwd(), 'src');
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (!entry.name.endsWith('.test.js')) files.push(full);
    }
  }
  walk(srcDir);

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(content.includes('localStorage'), false, `Unexpected localStorage in ${file}`);
    assert.equal(content.includes('sessionStorage'), false, `Unexpected sessionStorage in ${file}`);
    assert.equal(
      content.includes('dangerouslySetInnerHTML'),
      false,
      `Unexpected dangerouslySetInnerHTML in ${file}`
    );
  }
});
