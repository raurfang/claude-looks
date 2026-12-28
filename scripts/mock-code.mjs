// The code block of the gallery's mock, split into the tokens a code theme colors. A token is
// [kind, text]; a kind is one color in every theme of code-themes.json, which
// build-code-themes.mjs checks. Text without a kind is spacing.

const call = name => [['call', name], ['paren', '(']]
const string = text => [['quote', "'"], ['string', text], ['quote', "'"]]
const assertion = day => [
  [null, '  '], ['object', 'assert'], ['dot', '.'], ...call('ok'), ...call('inRange'),
  ...string(day), ['comma', ','], [null, ' '], ...string('12-24..01-02'), ['paren', '))'],
]

export const MOCK_CODE = [
  [...call('test'), ...string('a range can wrap the year end'), ['comma', ','], [null, ' '], ['params', '()'], [null, ' '], ['arrow', '=>'], [null, ' '], ['brace', '{']],
  assertion('12-31'),
  assertion('01-01'),
  [['brace', '}'], ['paren', ')']],
]
