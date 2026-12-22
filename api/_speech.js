// How every character answers, whatever they are asked.
export const VOICE = { type: 'string', description: 'Only when the reply is Hindi in English letters: the same reply in Devanagari script, for the voice. Otherwise an empty string.' };

// The player's last line decides the language of the answer.
export const SPEAK = {
  english: '- They spoke English. Reply only in simple English that makes sense to somebody who knows no Hindi. You may add one or two common words such as arre, bhai or beta, never a Hindi sentence or phrase.',
  hindi: '- They spoke Hindi. Reply only in natural, correct, everyday spoken Hindi, written in Devanagari script. Keep shop names in English letters and numbers as 0-9. Say a rating like "5 में से 2".',
  hinglish: '- They wrote Hindi in English letters. Reply only in natural, correct, everyday spoken Hindi written in English letters, the way people text each other. Keep shop names as they are and numbers as 0-9. Say a rating like "5 mein se 2".',
};
