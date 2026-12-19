// Splits long text into thread-sized posts for X and Bluesky.
(function (root) {
  const URL_RE = /https?:\/\/\S+/g;
  const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const graphemes = s => seg ? [...seg.segment(s)].length : [...s].length;

  // X counts every link as 23 characters; Bluesky counts graphemes.
  const X = { name: 'X', limit: 280, measure: s => graphemes(s.replace(URL_RE, 'x'.repeat(23))) };
  const BLUESKY = { name: 'Bluesky', limit: 300, measure: graphemes };

  function sentences(par) {
    const parts = par.match(/[^.!?…]+(?:[.!?…]+["')\]”’]*|$)\s*/g) || [par];
    return parts.map(s => s.trim()).filter(Boolean);
  }

  // Break one piece that is too long into word-sized chunks (hard-cut very long words).
  function byWords(text, max, measure) {
    const out = []; let cur = '';
    for (let w of text.split(/\s+/).filter(Boolean)) {
      while (measure(w) > max) {
        if (cur) { out.push(cur); cur = ''; }
        let cut = w.length; while (measure(w.slice(0, cut)) > max) cut--;
        out.push(w.slice(0, cut)); w = w.slice(cut);
      }
      const next = cur ? cur + ' ' + w : w;
      if (measure(next) <= max) cur = next; else { out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out;
  }

  function pack(text, max, measure) {
    const posts = []; let cur = '';
    const pars = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    for (const par of pars) {
      let first = true;
      for (const s of sentences(par)) {
        const pieces = measure(s) > max ? byWords(s, max, measure) : [s];
        for (const piece of pieces) {
          const sep = !cur ? '' : first ? '\n\n' : ' ';
          if (measure(cur + sep + piece) <= max) cur += sep + piece;
          else { posts.push(cur); cur = piece; }
          first = false;
        }
      }
    }
    if (cur) posts.push(cur);
    return posts;
  }

  function split(text, platform, opts = {}) {
    const { url = '', number = true, intro = 'Read the full post:' } = opts;
    const measure = platform.measure, limit = platform.limit;
    if (!text.trim() && !url) return [];
    const linkPost = url ? (intro ? intro + ' ' + url : url) : '';
    // Guess the post count, reserve room for " (i/n)", and retry if the digit count grows.
    let digits = 1, posts;
    for (let i = 0; i < 4; i++) {
      const reserve = number ? (' ' + '9'.repeat(digits) + '/' + '9'.repeat(digits)).length : 0;
      posts = text.trim() ? pack(text, limit - reserve, measure) : [];
      if (linkPost) {
        const last = posts[posts.length - 1];
        if (last !== undefined && measure(last + '\n\n' + linkPost) <= limit - reserve) posts[posts.length - 1] = last + '\n\n' + linkPost;
        else posts.push(linkPost);
      }
      if (String(posts.length).length <= digits) break;
      digits = String(posts.length).length;
    }
    if (number && posts.length > 1) posts = posts.map((p, i) => p + ' ' + (i + 1) + '/' + posts.length);
    return posts;
  }

  const api = { split, X, BLUESKY, measure: (s, p) => p.measure(s) };
  if (typeof module !== 'undefined') module.exports = api; else root.Splitter = api;
})(this);
