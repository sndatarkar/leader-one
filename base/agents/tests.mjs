// For lane N: fair tests. None can be started yet. Everything here is called at its place already, except side(), which the tool that writes asks.

// Carries out a yes to a proposal of the kind "test". An { error } leaves the proposal open
export function begin(b, proposal, user) { return { error: "Fair tests can't be started yet." }; }
// The side of a customer or a find in the test that runs: 'first' or 'second', or null when there is none
export function side(b, { tool, agent, kind, brandId, customerId, leadKey }) { return null; }
// Once a day, at the first look: ends what is over. agents: [{ id, name, access, agent }]
export function daily(b, agents) {}
