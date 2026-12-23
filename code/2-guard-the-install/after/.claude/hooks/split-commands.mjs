// Splits a shell command line into simple commands, each a list of words.
// A word is unreadable if part of it is only known when the command runs, like $NAME.
export function splitCommands(input) {
  const text = removeHeredocs(input);
  const commands = [];
  const nested = [];
  let words = [];
  let word = null;
  let skipNext = false;

  const add = (chars) => { word ??= { text: '' }; word.text += chars; };
  const endWord = () => {
    if (word && !skipNext) words.push(word);
    if (word) skipNext = false;
    word = null;
  };
  const endCommand = () => {
    endWord();
    skipNext = false;
    if (words.length > 0) commands.push(words);
    words = [];
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if ((c === '\\' || c === '`') && (next === '\n' || next === '\r')) {
      i += next === '\r' && text[i + 2] === '\n' ? 2 : 1; // The command continues on the next line.
    } else if (c === "'") {
      const end = text.indexOf("'", i + 1);
      add(text.slice(i + 1, end === -1 ? undefined : end));
      i = end === -1 ? text.length : end;
    } else if (c === '"') {
      add('');
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === '\\' && '"\\$`'.includes(text[i + 1])) { add(text[++i]); continue; }
        if (text[i] === '$' && /[\w{(]/.test(text[i + 1] ?? '')) word.unreadable = true;
        if (text[i] === '`') word.unreadable = true;
        add(text[i]);
      }
      if (word.unreadable) for (const m of word.text.matchAll(/\$\(([^)]*)\)|`([^`]*)`/g)) nested.push(m[1] ?? m[2]);
    } else if (c === '\\' && /[\s"'$`&|;<>()\\#]/.test(next ?? '')) {
      add(next);
      i++;
    } else if (c === '$' && next === '(' || c === '`') {
      // The output of another command becomes part of this one.
      add('');
      word.unreadable = true;
      const end = c === '`' ? text.indexOf('`', i + 1) : closing(text, i + 1);
      nested.push(text.slice(i + (c === '`' ? 1 : 2), end === -1 ? undefined : end));
      i = end === -1 ? text.length : end;
    } else if (c === '$' && /[\w{]/.test(next ?? '')) {
      add(c);
      word.unreadable = true;
    } else if (c === '>' || c === '<') {
      if (word && /^\d*$/.test(word.text)) word = null;
      endWord();
      while (/[<>&]/.test(text[i + 1] ?? '')) i++;
      skipNext = true;
    } else if (c === '&' && next === '>') {
      endWord();
    } else if (/[;&|()\n\r]/.test(c)) {
      endCommand();
    } else if (/\s/.test(c)) {
      endWord();
    } else if (c === '#' && !word) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
    } else {
      add(c);
    }
  }
  endCommand();
  return [...commands, ...nested.flatMap(splitCommands)];
}

function closing(text, open) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') depth++;
    if (text[i] === ')' && --depth === 0) return i;
  }
  return -1;
}

// Text in a heredoc is data, unless a shell reads it.
function removeHeredocs(text) {
  return text.replace(/^([^\n]*?)<<-?[ \t]*(['"]?)(\w+)\2([^\n]*)\n([\s\S]*?)^[ \t]*\3[ \t]*$/gm,
    (all, start, quote, tag, end, body) =>
      /\b(ba|z|da)?sh\b/.test(start + end) ? `${start} ${end}\n${body}` : `${start} ${end}`);
}
