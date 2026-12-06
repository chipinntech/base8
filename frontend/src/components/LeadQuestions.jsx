// The store's own questions, shown on the lead form link and in the store's call-back pop-up.
// A "choice" question shows its answers as buttons; a "text" question shows a box.

export function missingRequired(questions, answers) {
  return (questions || []).find((q) => q.required && !String(answers[q.id] || '').trim()) || null;
}

export default function LeadQuestions({ questions, answers, onChange, accent = '#5B0B21' }) {
  if (!questions?.length) return null;
  return (
    <>
      {questions.map((q) => (
        <div key={q.id}>
          <label
            id={`b8-q-${q.id}-label`}
            htmlFor={q.type === 'choice' ? undefined : `b8-q-${q.id}`}
            className="block text-[11px] font-semibold text-slate-700 mb-1"
          >
            {q.label}
            {!q.required && <span className="font-normal text-slate-400"> (optional)</span>}
          </label>
          {q.type === 'choice' ? (
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby={`b8-q-${q.id}-label`}>
              {q.options.map((o) => {
                const picked = answers[q.id] === o;
                return (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={picked}
                    onClick={() => onChange(q.id, picked ? '' : o)}
                    className="min-h-10 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors"
                    style={picked ? { background: accent, borderColor: accent, color: '#fff' } : { borderColor: '#E2E8F0', color: '#334155' }}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
          ) : (
            <input
              id={`b8-q-${q.id}`}
              value={answers[q.id] || ''}
              onChange={(e) => onChange(q.id, e.target.value)}
              maxLength={200}
              className="w-full text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-slate-500"
            />
          )}
        </div>
      ))}
    </>
  );
}
