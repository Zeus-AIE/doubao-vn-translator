export const SEGMENT_MARKER = '[[[DB_SEG]]]';
export const SEGMENT_PATTERN = /\[\s*\[\s*\[\s*DB\s*_\s*SEG\s*\]\s*\]\s*\]/iu;

export function stripSegmentMarkers(text) {
  return text.replace(/[^\S\r\n]*\[\s*\[\s*\[\s*DB\s*_?\s*SEG\b(?:[^\S\r\n]*\]){0,3}[^\S\r\n]*/giu, ' ').trim();
}
export const DIRECTIONS = {
  outbound: ['vi', 'zh-CN'],
  inbound: ['zh-CN', 'vi'],
};
