import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import 'katex/contrib/mhchem';

// Inline $...$ math renders via KaTeX (remark-math + rehype-katex below).
// Figure options/diagrams are stored as bare paths (e.g. /mock-papers/.../q-4-figure-1.webp
// or /question-images/<slug>/q5-option-A.png from the Ollama vision pipeline);
// convert standalone paths to markdown images so they render as pictures, not text.
// Legacy degree-sign repair retained for not-yet-migrated rows ("90o" -> "90°", "100oC" -> "100°C").
// The old "[formula]" -> missing-symbol-box workaround is gone: the vision pipeline
// (scripts/extract_examgoal_ollama.py) transcribes real LaTeX instead of placeholders.
function cleanSource(src: string): string {
  let t = src.replace(/(\d+)oC\b/g, '$1°C');
  t = t.replace(/\b(30|45|60|90|120|135|150|180|270|360)o(?=[\s.,;:?)]|$)/g, '$1°');
  t = t.replace(/(^|\s)(\/[^\s()<>]+?\.(?:webp|png|jpe?g|gif))/gi, '$1![]($2)');
  return t;
}

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-4 leading-relaxed [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:text-sm [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1 [&_td]:border-slate-300 [&_th]:border-slate-300 [&_td]:break-words [&_th]:break-words dark:[&_td]:border-slate-700 dark:[&_th]:border-slate-700">
      <ReactMarkdown
        remarkPlugins={[remarkMath, remarkGfm]}
        rehypePlugins={[rehypeKatex]}
        components={{
          img: (props) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...props} alt={props.alt ?? ''} loading="lazy"
              className="max-h-48 w-auto max-w-full rounded-lg bg-white p-2 shadow-sm" />
          ),
        }}
      >
        {cleanSource(children)}
      </ReactMarkdown>
    </div>
  );
}
