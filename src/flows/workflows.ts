// Workflows: who does each review. They name no review, so they fit every type and publisher.
import { mainReviews, onlyPerson, type Flow } from './index.js';

export interface Workflow {
  /** `{editor}` is the review of the outside editor, `{others}` the main ones besides it. */
  description: string;
  /** Which reviews an agent does; the publisher may still want a person. */
  agents: 'none' | 'all' | 'all but the outside editor';
  programs: string[];
  /** An outside editor does the closing review on a PDF or Word file. */
  editor?: boolean;
  /** Capabilities of the tool the workflow needs, such as agent stages. */
  needs?: string[];
}

/** Only workflows the installed version can run are listed here; none removes a review. */
// @tg: implements:: [[openspec:book-setup#Workflow choice]]
export const WORKFLOWS: Record<string, Workflow> = {
  manual: { description: 'people do every review', agents: 'none', programs: [] },
  // @tg: implements:: [[openspec:book-setup#Workflows with agents and editors]]
  assisted: { description: 'agents do every review', agents: 'all', programs: ['claude'], needs: ['agent-stages'] },
  editor: { description: 'people do every review, an outside editor the {editor} one', agents: 'none', programs: ['eddie'], editor: true, needs: ['outside-editor'] },
  'assisted-editor': { description: 'agents do the {others} reviews, an outside editor the {editor} one', agents: 'all but the outside editor', programs: ['claude', 'eddie'], editor: true, needs: ['agent-stages', 'outside-editor'] },
};

/** What this version of the tool can run. */
export const CAPABILITIES = new Set<string>(['agent-stages', 'outside-editor']);

export const offeredWorkflows = (flow: Flow): string[] =>
  flow.publisher.workflows.offered.filter((n) => WORKFLOWS[n] && (WORKFLOWS[n].needs ?? []).every((c) => CAPABILITIES.has(c)));

export const workflowReviews = (name: string, flow: Flow): Record<string, 'person' | 'agent'> => {
  const { agents } = WORKFLOWS[name] ?? WORKFLOWS.manual!;
  const agent = (k: string) => agents !== 'none' && !onlyPerson(flow, k) && !(agents !== 'all' && k === flow.type.outsideEditor);
  return Object.fromEntries(mainReviews(flow).map((k) => [k, agent(k) ? 'agent' : 'person']));
};

export function describeWorkflow(name: string, flow: Flow): string {
  const editor = flow.type.outsideEditor;
  const others = mainReviews(flow).filter((k) => k !== editor);
  const text = WORKFLOWS[name]!.description.replace('{editor}', editor).replace('{others}', others.join(' and '));
  const people = WORKFLOWS[name]!.agents === 'none' ? [] : mainReviews(flow).filter((k) => onlyPerson(flow, k) && !(WORKFLOWS[name]!.editor && k === editor));
  return people.length ? `${text}; the publisher wants a person for ${people.join(' and ')}` : text;
}
