// The groups of business: which group a category of Google belongs to. For Leader, which scores by it, and for the agents.

// Normalized category groups + appointment-fit tier, matched by keyword against
// the raw category. First match wins; order matters (specific → general).
export const CATEGORY_RULES = [
  { group: 'Dental / Ortho', tier: 'VERY_HIGH', kws: ['dental', 'dentist', 'orthodont', 'endodont', 'prosthodont', 'periodont'] },
  { group: 'Beauty & Salon', tier: 'VERY_HIGH', kws: ['beauty', 'salon', 'hairdress', 'hair salon', 'make-up', 'makeup', 'nail', 'spa', 'waxing', 'eyebrow', 'lash', 'barber', 'parlour', 'parlor', 'beautician', 'threading', 'tattoo', 'piercing'] },
  { group: 'Skin / Derma', tier: 'VERY_HIGH', kws: ['skin', 'derma', 'cosmetolog', 'laser', 'aesthet', 'tricholog', 'hair transplant', 'slimming'] },
  { group: 'Physio / Rehab', tier: 'VERY_HIGH', kws: ['physio', 'physical therap', 'rehab', 'chiroprac', 'occupational therap', 'speech therap', 'osteopath'] },
  { group: 'Doctor / Clinic', tier: 'HIGH', kws: ['doctor', 'clinic', 'physician', 'surgeon', 'gynecolog', 'gynaecolog', 'pediatric', 'paediatric', 'orthoped', 'orthopaed', 'ophthalm', 'eye ', 'ent ', 'cardiolog', 'neurolog', 'nephrolog', 'urolog', 'oncolog', 'psychiat', 'psycholog', 'homeopath', 'ayurved', 'unani', 'diabetolog', 'endocrin', 'gastroenter', 'pulmonolog', 'nutrition', 'dietician', 'dietitian', 'veterinar', 'wellness', 'ivf', 'fertility', 'medical', 'hospital', 'diagnostic', 'pathology', 'radiolog', 'dental laborator'] },
  { group: 'Fitness / Sports', tier: 'HIGH', kws: ['gym', 'fitness', 'yoga', 'pilates', 'zumba', 'crossfit', 'aerobic', 'sports club', 'sports complex', 'playground', 'stadium', 'arena', 'academy', 'coaching center', 'coaching centre', 'dance', 'martial', 'karate', 'swim', 'turf', 'badminton', 'cricket', 'basketball court', 'tennis court', 'football', 'skating', 'boxing', 'personal trainer'] },
  { group: 'Accounting / Finance', tier: 'MEDIUM', kws: ['chartered accountant', 'accountant', 'accounting', 'tax consultant', 'tax ', 'cpa', 'certified public', 'audit', 'financial', 'gst', 'bookkeep', 'loan', 'insurance agen', 'investment', 'wealth', 'mutual fund'] },
  { group: 'Legal / Consulting', tier: 'MEDIUM', kws: ['legal', 'lawyer', 'advocate', 'attorney', 'notary', 'consultant', 'consulting', 'immigration', 'architect', 'interior design', 'company secretar'] },
  { group: 'Education / Tutoring', tier: 'HIGH', kws: ['tutor', 'tuition', 'coaching classes', 'education', 'institute', 'training', 'learning', 'music class', 'music school', 'driving school', 'preschool', 'play school'] },
  { group: 'Photography / Events', tier: 'HIGH', kws: ['photograph', 'videograph', 'wedding', 'event', 'catering', 'banquet', 'studio'] },
  { group: 'Repair / Home Services', tier: 'MEDIUM', kws: ['repair', 'service center', 'service centre', 'plumber', 'electrician', 'pest control', 'cleaning', 'car wash', 'auto '] },
  { group: 'Retail / Store', tier: 'LOW', kws: ['store', 'shop', 'mart', 'supermarket', 'grocery', 'wholesale', 'dealer', 'showroom', 'boutique', 'goods'] },
  { group: 'Food & Dining', tier: 'LOW', kws: ['restaurant', 'cafe', 'coffee', 'bakery', 'sweet', 'hotel', 'dhaba', 'fast food', 'bar ', 'pub', 'canteen', 'tiffin'] },
];

// ---------- the kind of business ----------
// The words of grade.mjs, but a word has to begin with them: "spare parts" is no spa. Short ones are whole words
const starts = (w) => { const t = w.trim(); return `\\b${t}${t.length < 5 && (w !== t || t.length < 4) ? 's?\\b' : ''}`; };
const RULES = CATEGORY_RULES.map(r => ({ group: r.group, tier: r.tier, re: new RegExp(r.kws.map(starts).join('|')) }));
// Google's names that those words miss or get wrong
const MORE = [
  { group: 'Other / Unclear', tier: 'UNCLEAR', re: /\blaser (cut|engrav|mark)|\bauditorium/ },
  { group: 'Doctor / Clinic', tier: 'HIGH', re: /massage|optometr|\boptician|counsell?or|otolaryng|patholog|sonolog|x-ray|\bmri\b|blood test|dialysis|diabet|nursing home/ },
  { group: 'Personal appointments', tier: 'HIGH', re: /pet groom|astrolog|numerolog|mehndi|henna|meditation|gymnast/ },
  { group: 'Photography / Events', tier: 'HIGH', re: /\bcaterer/ },
];
const PUBLIC = /\b(playground|(?<!\b(water|amusement|theme|business|technology|software|industrial|it) )park|temple|church|mosque|gurudwara|monument|museum|library|bus (stop|station)|police|post office|government|atm|cemetery)\b|^garden$/;
const SHOP = /\b(stores?|shops?|supplier|wholesaler|dealer|showroom|pharmacy|mart|supermarket|equipment|supplies|dental laborator(y|ies))\b/, SERVICE = /barber|tattoo|piercing|repair|service|salon(?! equipment)/;
export function kindOf(category) {
  const c = String(category ?? '').toLowerCase().trim();
  if (PUBLIC.test(c)) return { group: 'Public place', tier: 'PUBLIC' };
  if (SHOP.test(c) && !SERVICE.test(c)) return { group: 'Retail / Store', tier: 'LOW' };
  return [...MORE, ...RULES].find(r => r.re.test(c)) ?? { group: 'Other / Unclear', tier: 'UNCLEAR' };
}

// One or two words to search on Google for each group, because a group's name finds nothing. kindOf gives each word its own group back.
// A public place and an unclear kind are never searched
export const SEARCH_WORDS = {
  'Dental / Ortho': ['dentist', 'dental clinic'], 'Beauty & Salon': ['beauty parlour', 'hair salon'], 'Skin / Derma': ['dermatologist', 'skin clinic'],
  'Physio / Rehab': ['physiotherapist'], 'Doctor / Clinic': ['doctor', 'clinic'], 'Fitness / Sports': ['gym', 'yoga'],
  'Accounting / Finance': ['chartered accountant', 'tax consultant'], 'Legal / Consulting': ['lawyer', 'architect'], 'Education / Tutoring': ['tuition', 'music class'],
  'Photography / Events': ['photographer', 'event planner'], 'Repair / Home Services': ['plumber', 'electrician'], 'Retail / Store': ['clothing store', 'grocery store'],
  'Food & Dining': ['restaurant', 'cafe'], 'Personal appointments': ['astrologer', 'pet groomer'],
};
