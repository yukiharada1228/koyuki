/** Token roles adapted from react.dev CodeBlock; MIT attribution in website/licenses/. */
import { HighlightStyle } from '@codemirror/language';
import { tags } from '@lezer/highlight';

export const codeHighlight = HighlightStyle.define([
  { tag: tags.keyword, class: 'token keyword' },
  { tag: [tags.atom, tags.number, tags.bool], class: 'token static' },
  { tag: tags.standard(tags.tagName), class: 'token tag' },
  { tag: tags.variableName, class: 'token plain' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.function(tags.variableName)), tags.tagName, tags.typeName], class: 'token definition' },
  { tag: tags.propertyName, class: 'token property' },
  { tag: [tags.literal, tags.inserted], class: 'token string' },
  { tag: tags.punctuation, class: 'token punctuation' },
  { tag: [tags.comment, tags.quote], class: 'token comment' },
]);
