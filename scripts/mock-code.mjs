// The code of the gallery's mock, its code block and its file diff, split into the tokens a code theme colors. A token is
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

const space = [null, ' ']
const compare = (left, sign, right) => [['variable', left], space, ['compare', sign], space, ['variable', right]]
const inOrder = [...compare('day', '>=', 'a'), space, ['logic', '&&'], space, ...compare('day', '<=', 'b')]

// The diff's rows: line number, sign, tokens.
export const MOCK_DIFF = [
  [17, ' ', [
    [null, '  '], ['storage', 'const'], space, ['bracket', '['], ['constant', 'a'], ['separator', ','], space, ['constant', 'b'], ['bracket', ']'],
    space, ['assign', '='], space, ['object', 'range'], ['dot', '.'], ...call('split'), ...string('..'), ['paren', ')'],
  ]],
  [18, '-', [[null, '  '], ['keyword', 'return'], space, ...inOrder]],
  [18, '+', [[null, '  '], ['branch', 'if'], space, ['group', '('], ...compare('a', '<=', 'b'), ['group', ')'], space, ['keyword', 'return'], space, ...inOrder]],
  [19, '+', [[null, '  '], ['keyword', 'return'], space, ...compare('day', '>=', 'a'), space, ['logic', '||'], space, ...compare('day', '<=', 'b')]],
]
