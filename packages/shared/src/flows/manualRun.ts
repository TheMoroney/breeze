/**
 * What a run started by hand can offer a flow's `{{trigger.*}}` references
 * (#16097). Such a run has `kind`, `orgId` and `firedAt`, plus `device` when
 * the person picked one. Everything else comes from an event or a webhook
 * delivery, which a manual run does not have. Browser safe.
 *
 * Only flows that run by hand alone (no trigger) are judged here. A flow with
 * triggers keeps its previous Run now behaviour.
 */
import type { FlowDocument } from '../validators/flows';
import { flowTriggersOf } from '../validators/flows';
import { parseExpr, type ExprNode, type FlowPath } from './expr';
import { extractTemplates } from './templates';

const MANUAL_FIELDS: ReadonlySet<string> = new Set(['kind', 'orgId', 'firedAt']);

export interface ManualRunNeeds {
  /** Some step reads the triggering device. */
  device: boolean;
  /** Event or webhook fields some step reads, which a manual run cannot fill. */
  unavailable: Array<{ stepId: string; field: string }>;
}

/** Paths an expression reads. `exists(x)` only asks whether x is there, so it reads nothing. */
function* readPaths(node: ExprNode): Generator<FlowPath> {
  switch (node.kind) {
    case 'path': yield node.path; return;
    case 'not': yield* readPaths(node.arg); return;
    case 'call':
      if (node.fn !== 'exists') yield* readPaths(node.arg);
      return;
    case 'bin': yield* readPaths(node.left); yield* readPaths(node.right); return;
    case 'lit': return;
  }
}

function expressionPaths(src: string | undefined): FlowPath[] {
  if (src === undefined) return [];
  const parsed = parseExpr(src);
  return parsed.ok ? [...readPaths(parsed.ast)] : [];
}

export function manualRunNeeds(doc: FlowDocument): ManualRunNeeds {
  const needs: ManualRunNeeds = { device: false, unavailable: [] };
  if (flowTriggersOf(doc).length > 0) return needs;
  const seen = new Set<string>();
  for (const step of doc.steps) {
    const paths = [
      ...extractTemplates(step.input).refs.map((r) => r.path),
      ...expressionPaths(step.when),
      ...expressionPaths(step.forEach?.items),
    ];
    for (const path of paths) {
      if (path.root !== 'trigger') continue;
      const [head] = path.segments;
      if (head === 'device') {
        needs.device = true;
        continue;
      }
      if (typeof head === 'string' && MANUAL_FIELDS.has(head)) continue;
      const field = ['trigger', ...path.segments].join('.');
      const key = `${step.id}\n${field}`;
      if (seen.has(key)) continue;
      seen.add(key);
      needs.unavailable.push({ stepId: step.id, field });
    }
  }
  return needs;
}
