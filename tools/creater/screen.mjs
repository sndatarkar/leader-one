// Creater's screens. They come next: until then one plain page says so.
const soon = (el) => { el.innerHTML = `<h2 tabindex="-1">The screens come next</h2><p class="s">Creater doesn't look at any website yet.</p>`; };

export default {
  noJobs: true,
  work: soon,
  views: [{ id: 'websites', name: 'Websites', line: 'What Creater will look after', show: soon }],
};
