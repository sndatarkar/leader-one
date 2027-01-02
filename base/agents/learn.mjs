// For lane N: the rules an agent learned. Nothing is learned yet, so a run gets only the owner's own rules. Everything here is called at its place already.

// The learned rules for one run, as texts. Called right before the run starts. agent: the tool's id, or the specialist's
// brandOnly: for a run in a shift, which belongs to one brand. Then a rule without a brand is left out, because it may have been learned from another brand's work
export function rulesFor(b, { tool, agent, kind, brandIds, brandOnly = false }) { return []; }
// Carries out a yes to a proposal of the kind "rule". An { error } leaves the proposal open
export function switchOn(b, proposal, user) { return { error: "Rules can't be switched on yet." }; }
// Once a day, at the first look. agents: [{ id, name, access, agent }]
export function daily(b, agents) {}
