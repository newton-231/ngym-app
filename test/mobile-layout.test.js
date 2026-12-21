const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const stylesheet = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');

test('shared stylesheet does not turn the app body into a centered flex row', () => {
    const bodyRule = stylesheet.match(/(?:^|})\s*body\s*\{([^}]*)\}/s)?.[1] || '';
    assert.doesNotMatch(bodyRule, /display\s*:\s*flex/i);
    assert.doesNotMatch(bodyRule, /justify-content\s*:\s*center/i);
});

test('shared stylesheet does not override Tailwind spacing or inherited fonts globally', () => {
    const universalRule = stylesheet.match(/(?:^|})\s*\*\s*\{([^}]*)\}/s)?.[1] || '';
    assert.doesNotMatch(universalRule, /\b(?:margin|padding|font-family)\s*:/i);
});
