"use client";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { runPipeline } from "@/engine/run";
import { defaultParams, type BlockDef, type Params, type Recipe, type Step } from "@/engine/types";
import { encodeRecipe } from "@/engine/recipe";
import { canUseOutput } from "@/lib/output";
import { CopyBtn, DownloadBtn, ErrorNote, FileDrop } from "./kit";
import { ParamControls } from "./ParamControls";

/**
 * A tool built on the Sandbox engine: one input, a fixed recipe of blocks, live output.
 * "Take it apart" opens the same recipe, with current input and settings, in the Sandbox.
 */
export function BlockTool({
  recipe, blocks, inputLabel = "Input", inputHint, outputLabel = "Result", outputName = "result.txt", acceptFile, inputRows = 10, hideInput = false, renderOutput, extra, regenerateLabel, help,
}: { help?: ReactNode; regenerateLabel?: string; renderOutput?: (out: string) => ReactNode; extra?: (out: string, canExport: boolean) => ReactNode; recipe: Recipe; blocks: BlockDef[]; inputLabel?: string; inputHint?: string; outputLabel?: string; outputName?: string; acceptFile?: string; inputRows?: number; /** Generator tools ignore their input; omit the panel (the block keeps working in Sandbox). */ hideInput?: boolean }) {
  const hintId = useId();
  const lookup = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);
  const [input, setInput] = useState(recipe.input);
  const [steps, setSteps] = useState<Step[]>(() => recipe.steps.map((s) => ({ b: s.b, p: { ...defaultParams(lookup.get(s.b)!), ...s.p } })));
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [runs, setRuns] = useState(0);
  const [ms, setMs] = useState<number | null>(null);
  const [href, setHref] = useState("/sandbox");
  const [pending, setPending] = useState(true);
  const seq = useRef(0);
  const canExport = canUseOutput({ output, error, pending });

  useEffect(() => {
    const id = ++seq.current;
    const t0 = performance.now();
    setPending(true);
    runPipeline(input, steps, (b) => lookup.get(b)).then((r) => {
      if (id !== seq.current) return;
      setOutput(r.error ? "" : r.output);
      setError(r.error?.message ?? null);
      setInvalid(!!r.error);
      setMs(performance.now() - t0);
      setPending(false);
    });
  }, [input, steps, lookup, runs]);

  useEffect(() => {
    let live = true;
    encodeRecipe({ name: "", input, steps }).then((s) => live && setHref(`/sandbox#r=${s}`));
    return () => { live = false; };
  }, [input, steps]);

  return (
    <div className="stack">
      {!hideInput && <section className="panel">
        <header className="panel-head">
          <h2>{inputLabel}</h2>
          <div className="panel-actions">
            <label className="btn">
              Load file
              <input type="file" hidden accept={acceptFile ?? ".txt,.csv,.json,.md,.sql,.tsv,text/*"} onChange={async (e) => {
                const f = e.target.files?.[0]; if (f) setInput(await f.text()); e.target.value = "";
              }} />
            </label>
            <button type="button" className="btn" onClick={async () => { try { setInput(await navigator.clipboard.readText()); } catch { setError("Clipboard access was blocked. Paste with Ctrl+V or Cmd+V instead."); } }}>Paste</button>
            <button type="button" className="btn" onClick={() => setInput("")}>Clear</button>
          </div>
        </header>
        <textarea
          className="mono text-in" rows={inputRows} spellCheck={false} aria-label={inputLabel} aria-describedby={inputHint ? hintId : undefined}
          value={input} onChange={(e) => setInput(e.target.value)}
        />
        {inputHint && <p id={hintId} className="input-hint">{inputHint}</p>}
      </section>}

      {steps.some((s) => lookup.get(s.b)!.params.length) && (
        <section className="panel">
          <header className="panel-head"><h2>Settings</h2></header>
          {steps.map((s, i) => {
            const d = lookup.get(s.b)!;
            if (!d.params.length) return null;
            return (
              <div key={i} className="ledger-row settings-row">
                {steps.length > 1 && <span className="step-name">{d.name}</span>}
                <ParamControls idPrefix={`s${i}`} defs={d.params} values={s.p} onChange={(p: Params) => setSteps(steps.map((x, j) => (j === i ? { ...x, p } : x)))} />
              </div>
            );
          })}
        </section>
      )}

      <section className="panel">
        <header className="panel-head">
          <h2>{outputLabel}</h2>
          <div className="panel-actions">
            {regenerateLabel && (
              <button type="button" className="btn" aria-disabled={invalid || undefined} onClick={() => { if (!invalid) setRuns((n) => n + 1); }}>{regenerateLabel}</button>
            )}
            <CopyBtn text={output} disabled={!canExport} />
            <DownloadBtn data={output} name={outputName} type="text/plain" disabled={!canExport} />
            {extra?.(output, canExport)}
            <Link className="btn" href={href} prefetch={false}>Take it apart</Link>
          </div>
        </header>
        <ErrorNote error={error} />
        {renderOutput && !error && output ? <div className="rendered" data-testid="rendered">{renderOutput(output)}</div> : null}
        <pre className={`mono text-out ${renderOutput && output ? "sr-only" : ""}`} data-testid="output" aria-live="polite" tabIndex={0}>{output}</pre>
        <p className="meter">{ms !== null ? `${ms < 1 ? "<1" : Math.round(ms)} ms` : ""}</p>
      </section>

      {help}
    </div>
  );
}

export { FileDrop };
