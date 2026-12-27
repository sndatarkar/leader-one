// prospects/letter.mjs — the Meeticulous email: a small wordmark, plain left-aligned text, the signature, and the
// address with a way out. The same simple letter and signature as Rajmudra Media's, in Meeticulous colours.
import { emailParts, composeBody } from '../outreach/policy.mjs';
import { linked, lines, POPPINS, row, signatureHtml, TABLE } from '../outreach/letter.mjs';

// from Meeticulous's design system: maroon, rose, pink, blush. Its marigold is kept for open time slots.
const INK = '#2B0A14', SOFT = '#6B524F', MAROON = '#960D32', CREAM = '#FBF5F3', LINE = '#EBDCD9';
const FONT = 'font-family:Poppins,Arial,Helvetica,sans-serif;', TEXT = `${FONT}font-size:16px;line-height:26px;color:${INK};`;
const LOGO = 'https://meeticulous.com/images/email/meeticulous-wordmark-full-color.png'; // the one Meeticulous's own emails use
const ICON = 'https://meeticulous.com/brand/ds/06-favicon/android-chrome-512x512.png';
const LOOK = { ink: INK, soft: SOFT, link: MAROON, strip: [MAROON, '#E0506F', '#FF9FB0', '#FFE4EA'], mark: () => `<img src="${ICON}" width="72" height="72" alt="Meeticulous" style="display:block;border:0;border-radius:18px">` };

export function composeLetter(body, who) {
  const p = emailParts(body, who), paragraph = (s) => `<p style="margin:0 0 18px;${TEXT}">${linked(s, MAROON)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${POPPINS}</head><body style="margin:0;padding:0;background:#ffffff">`
    + `<table ${TABLE} width="100%" align="left" style="width:100%;max-width:600px;background:#ffffff">`
    + row('padding:16px 0 22px', `<img src="${LOGO}" width="163" height="26" alt="Meeticulous" style="display:block;border:0">`)
    + row('padding:0', p.letter.split(/\n{2,}/).map(paragraph).join(''))
    + row('padding:8px 0 26px', signatureHtml(p.signature, 'Meeticulous', LOOK))
    + row(`background:${CREAM};border-top:1px solid ${LINE};padding:16px 18px 18px;${FONT}font-size:12px;line-height:19px;color:${SOFT}`, `<b style="color:${INK}">${lines(p.business)}</b><br>${lines(p.address)}<br>${lines(p.optOut)}`)
    + '</table></body></html>';
  return { text: composeBody(body, who), html };
}
