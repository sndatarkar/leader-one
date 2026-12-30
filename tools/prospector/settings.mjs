// Who the emails to these people come from.
import { change, log, settings } from '../../base/prospector-tables.mjs';
import { goodTest } from './send.mjs';

export const senderOf = (O) => { const { senderName, business, address, signature, testAddress } = settings(O); return { senderName, business, address, signature, testAddress }; };
export function saveSender(O, b, user) {
  const line = (v) => String(v ?? '').replace(/\s+/g, ' ').trim(), lines = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim(), s = { senderName: line(b.senderName), business: line(b.business), address: lines(b.address), signature: lines(b.signature), testAddress: line(b.testAddress).toLowerCase() };
  if (!s.senderName || !s.business || !s.address) return { error: 'Fill in the sender name, business name and postal address.' }; if (s.senderName.length > 80 || s.business.length > 120 || s.address.length > 300 || s.signature.length > 400) return { error: 'One of these is too long.' };
  const had = settings(O).testAddress; if (s.testAddress !== had && user.role !== 'owner') return { error: 'Only the owner can change the address for test emails.' };
  if (s.testAddress && s.testAddress !== had && !goodTest(O, s.testAddress)) return { error: 'Use an address of your own for test emails, not one of a prospect or someone who said no.' };
  change(O, s); log(O, user, 'settings saved'); return { ok: true };
}
