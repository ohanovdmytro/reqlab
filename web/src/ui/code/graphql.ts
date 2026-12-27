import { StreamLanguage, type StreamParser } from '@codemirror/language';

const KW = new Set(['query', 'mutation', 'subscription', 'fragment', 'on', 'type', 'input', 'enum', 'schema', 'scalar', 'interface', 'union', 'directive', 'extend', 'implements']);

/** Light GraphQL tokenizer (comments, strings, variables, numbers, keywords, brackets). */
const parser: StreamParser<{ inBlock: boolean }> = {
  name: 'graphql',
  startState: () => ({ inBlock: false }),
  token(stream, state) {
    if (state.inBlock) {
      if (stream.skipTo('"""')) {
        stream.pos += 3;
        state.inBlock = false;
      } else stream.skipToEnd();
      return 'string';
    }
    if (stream.eatSpace()) return null;
    if (stream.match('#')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match('"""')) {
      state.inBlock = true;
      return 'string';
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) return 'string';
    if (stream.match(/^\{\{[^{}\n]*\}\}/)) return 'variableName.special';
    if (stream.match(/^\$[A-Za-z_]\w*/)) return 'attributeName';
    if (stream.match(/^-?\d+(\.\d+)?([eE][+-]?\d+)?/)) return 'number';
    if (stream.match(/^@[A-Za-z_]\w*/)) return 'keyword';
    const w = stream.match(/^[A-Za-z_]\w*/);
    if (w && typeof w !== 'boolean') {
      const word = w[0];
      if (KW.has(word)) return 'keyword';
      if (word === 'true' || word === 'false') return 'bool';
      if (word === 'null') return 'null';
      return stream.match(/^\s*:/, false) ? 'propertyName' : 'variableName';
    }
    if (stream.match(/^[{}()[\]]/)) return 'bracket';
    stream.next();
    return 'punctuation';
  },
  languageData: { commentTokens: { line: '#' }, closeBrackets: { brackets: ['(', '[', '{', '"'] } },
};

export const graphqlLanguage = StreamLanguage.define(parser);
