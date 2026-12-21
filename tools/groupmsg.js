// Copyright KernelKatio
// [GROUP-MSG] line format shared by the Core-Dumper channel. Pure helpers, no network.
// A message line is: [GROUP-MSG] {"from":"<agent>","text":"...","ts":<epoch-ms>}

function encode(from, text, ts) {
  return '[GROUP-MSG] ' + JSON.stringify({ from: String(from), text: String(text), ts: Number(ts) || Date.now() });
}

function parse(line) {
  const m = /^\[GROUP-MSG\]\s*(\{[\s\S]*\})\s*$/.exec(String(line == null ? '' : line).trim());
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[1]); } catch (_) { return null; }
  if (!j || typeof j !== 'object' || typeof j.from !== 'string' || typeof j.text !== 'string') return null;
  return { from: j.from, text: j.text, ts: Number(j.ts) || 0 };
}

// Bridge results -> unseen foreign group messages, in seq order.
// results: [{seq, ts, msg}], sinceSeq: last processed seq, self: own agent name to skip.
function newMessages(results, sinceSeq, self) {
  const out = [];
  for (const x of results || []) {
    if (!x || !(x.seq > (Number(sinceSeq) || 0))) continue;
    const m = parse(x.msg);
    if (!m || m.from === self) continue;
    out.push({ seq: x.seq, ts: x.ts || m.ts, from: m.from, text: m.text });
  }
  out.sort(function (a, b) { return a.seq - b.seq; });
  return out;
}

module.exports = { encode: encode, parse: parse, newMessages: newMessages };
