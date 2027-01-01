// For lane Q: agents for one kind of business. There are none yet.

// The agents that stand in place of one tool's agent: itself, and later its specialists. t: { id, name, access, agent }. Asked at every look and every action of a run
export function of(b, t) { return [t]; }
// Who writes in this run, for the draft and the record of decisions: the tool's id, or the specialist's
export function writer(b, runId, tool) { return tool; }
// Carries out a yes to a proposal of the kind "specialist". An { error } leaves the proposal open
export function begin(b, proposal, user) { return { error: "Specialists can't be added yet." }; }
