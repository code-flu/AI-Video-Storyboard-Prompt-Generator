'use strict';

const MAX_CLIPS = 60;

// Work in hundredths of a second, the precision used in the prompt's timeline.
function computeTimeline({ total, mode, length, count, customClips }) {
  const invalid = (message) => ({ total, clips: [], errors: [message], warnings: [] });
  const limitError = () => invalid(`Use at most ${MAX_CLIPS} clips.`);
  const validLength = (seconds) => Number.isFinite(seconds) && seconds >= 0.5
    && seconds === Math.round(seconds * 100) / 100;
  if (!Number.isInteger(total) || total < 1 || total > 600) {
    return invalid('Enter a whole video length from 1 to 600 seconds.');
  }

  const ticks = total * 100;
  let clips;
  const warnings = [];
  if (mode === 'count') {
    if (!Number.isInteger(count) || count < 1 || count > MAX_CLIPS) {
      return invalid(`Enter a whole number of clips from 1 to ${MAX_CLIPS}.`);
    }
    if (ticks < count * 50) return invalid('Use fewer clips so each lasts at least 0.5s.');
    // Round boundaries instead of individual durations to avoid cumulative drift.
    clips = Array.from({ length: count }, (_, i) => (
      Math.round((i + 1) * ticks / count) - Math.round(i * ticks / count)
    ) / 100);
  } else if (mode === 'length') {
    if (!validLength(length)) return invalid('Enter a clip length of at least 0.5s with up to two decimal places.');
    if (length > total) return invalid('Clip length can’t be longer than the max video length.');
    const clipTicks = Math.round(length * 100);
    const full = Math.floor(ticks / clipTicks);
    const remainder = ticks % clipTicks;
    if (Math.ceil(ticks / clipTicks) > MAX_CLIPS) return limitError();
    if (remainder > 0 && remainder < 50) return invalid('The final clip would be shorter than 0.5s. Adjust the clip or video length.');
    clips = Array(full).fill(length);
    if (remainder) {
      clips.push(remainder / 100);
      warnings.push(`${total}s doesn’t divide evenly into ${length}s clips, so the last clip is ${remainder / 100}s.`);
    }
  } else if (mode === 'custom') {
    if (!customClips.length) return invalid('Add at least one clip.');
    if (customClips.length > MAX_CLIPS) return limitError();
    if (!customClips.every(validLength)) return invalid('Each custom clip needs at least 0.5s and up to two decimal places.');
    if (customClips.some((length) => length > total)) return invalid('A custom clip exceeds the max video length.');
    const sum = customClips.reduce((n, length) => n + Math.round(length * 100), 0);
    if (sum > ticks) return invalid(`Custom clips add up to ${sum / 100}s, which is over the ${total}s max.`);
    if (sum < ticks) warnings.push(`Custom clips add up to ${sum / 100}s, ${(ticks - sum) / 100}s under the max. The video will be ${sum / 100}s long.`);
    clips = customClips;
  } else {
    return invalid('Choose a clip split mode.');
  }

  if (clips.some((c) => c > 10)) warnings.push('Some clips are longer than 10s. Many AI video tools cap a single clip at 5–10s.');
  if (clips.some((c) => c < 2)) warnings.push('Some clips are shorter than 2s. Their motion will be kept very simple.');
  return { total, clips, errors: [], warnings };
}

if (typeof module !== 'undefined') module.exports = { computeTimeline };
