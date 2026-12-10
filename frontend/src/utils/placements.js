// Where an ad runs. The value is what the server reads (backend/metaClient.js matches
// "Instagram Only", "Facebook Only" and "WhatsApp Status Only"); the label is what sellers see.
export const PLACEMENTS = [
  { value: 'Facebook & Instagram', label: 'Facebook & Instagram', hint: 'Recommended: Meta puts your money where it works best.' },
  { value: 'Instagram Only (Reels, Feed & Stories)', label: 'Instagram only', hint: 'Feed, Stories and Reels.' },
  { value: 'Facebook Only (Feeds & Marketplace)', label: 'Facebook only', hint: 'Feed, Marketplace and Stories.' },
];

export const DEFAULT_PLACEMENT = PLACEMENTS[0].value;

/** What a campaign really ran on, also for campaigns saved with older labels. */
export function placementLabel(channel, adType) {
  const c = String(channel || '');
  if (c.includes('Instagram Only')) return 'Instagram';
  if (c.includes('Facebook Only')) return 'Facebook';
  if (c.includes('WhatsApp Status Only') && adType !== 'whatsapp_chat') return 'WhatsApp Status';
  // Older labels said "WhatsApp Status", but those ads ran on Facebook and Instagram
  return 'Facebook & Instagram';
}
