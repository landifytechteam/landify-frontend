import { Minus, Plus } from "lucide-react";
import { Button } from "../dashboard/ui";

/** − 1 + stepper, capped at the plots still available. */
export function PlotCount({ value, max, onChange }) {
  const top = max ?? 20;
  return (
    <div>
      <p className="text-sm font-medium text-ink" id="plot-count-label">Number of plots</p>
      <div className="mt-2 flex items-center gap-3">
        <Button className="h-11! w-11! px-0!" aria-label="One plot fewer" disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus className="h-4 w-4" aria-hidden /></Button>
        <output aria-labelledby="plot-count-label" className="w-10 text-center text-xl font-semibold tabular-nums text-ink">{value}</output>
        <Button className="h-11! w-11! px-0!" aria-label="One plot more" disabled={value >= top} onClick={() => onChange(value + 1)}><Plus className="h-4 w-4" aria-hidden /></Button>
        {max != null && <span className="text-xs text-body">{max} available</span>}
      </div>
    </div>
  );
}
