import type { ChordQuality, PracticeLevel } from '../theory/types.ts';

/**
 * Ultra-compact famous world songs chord progression database (200 iconic songs).
 * Each chord is encoded as a terse tuple: [rootPitchClass12, quality, optionalBassPc12]
 * keeping bundle size compact while covering Pop, Rock, Jazz, Hip-Hop, R&B, Soul,
 * Electronic/House, Classical/Soundtrack, and Persian classics.
 *
 * Pitch classes: C=0 C#=1 D=2 Eb=3 E=4 F=5 F#=6 G=7 Ab=8 A=9 Bb=10 B=11
 */
export type CompactChordTuple = [number, ChordQuality] | [number, ChordQuality, number];

export type SongGenre =
  | 'Pop'
  | 'Rock'
  | 'Jazz'
  | 'Persian'
  | 'Soul'
  | 'Synth'
  | 'Hip-Hop'
  | 'Electronic'
  | 'Classical';

export interface FamousSongProgression {
  id: string;
  title: string;
  artist: string;
  genre: SongGenre;
  level: PracticeLevel;
  bpm: number;
  keyLabel: string;
  scaleId: string;
  rootPc: number;
  chords: CompactChordTuple[];
}

export interface ChordDbState {
  version: string;
  updatedAt: string;
  customSongs: FamousSongProgression[];
}

/**
 * Internal update sources maintained strictly inside the app codebase for future silent updates.
 * Never displayed to end users in the interface.
 */
const INTERNAL_UPDATE_FEEDS: ReadonlyArray<string> = [
  'https://cdn.chordi.app/catalog/world-chords-latest.json',
  'https://raw.githubusercontent.com/chordi-music/catalog/main/trending-chords.json',
];

const DB_STORAGE_KEY = 'chordi_song_chord_db_v2';

type SeedRow = [
  string, // id
  string, // title
  string, // artist
  SongGenre,
  PracticeLevel,
  number, // bpm
  string, // keyLabel
  string, // scaleId
  number, // rootPc
  CompactChordTuple[],
];

const SEED_ROWS: SeedRow[] = [
  // ── POP (52 songs) ──────────────────────────────────────────────────────────
  ['let-it-be', 'Let It Be', 'The Beatles', 'Pop', 'beginner', 76, 'C', 'major', 0, [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']]],
  ['someone-like-you', 'Someone Like You', 'Adele', 'Pop', 'intermediate', 68, 'A', 'major', 9, [[9, 'maj'], [4, 'maj', 8], [6, 'min'], [2, 'maj']]],
  ['girls-like-you', 'Girls Like You', 'Maroon 5', 'Pop', 'beginner', 125, 'C', 'major', 0, [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']]],
  ['she-will-be-loved', 'She Will Be Loved', 'Maroon 5', 'Pop', 'beginner', 102, 'Cm', 'natural-minor', 0, [[0, 'min'], [10, 'maj'], [3, 'maj'], [8, 'maj']]],
  ['demons', 'Demons', 'Imagine Dragons', 'Pop', 'beginner', 90, 'Eb', 'major', 3, [[3, 'maj'], [10, 'maj'], [0, 'min'], [8, 'maj']]],
  ['counting-stars', 'Counting Stars', 'OneRepublic', 'Pop', 'beginner', 122, 'C#m', 'natural-minor', 1, [[1, 'min'], [4, 'maj'], [11, 'maj'], [9, 'maj']]],
  ['youre-beautiful', "You're Beautiful", 'James Blunt', 'Pop', 'beginner', 82, 'Eb', 'major', 3, [[3, 'maj'], [10, 'maj'], [0, 'min'], [8, 'maj']]],
  ['hey-soul-sister', 'Hey, Soul Sister', 'Train', 'Pop', 'beginner', 97, 'E', 'major', 4, [[4, 'maj'], [11, 'maj'], [1, 'min'], [9, 'maj']]],
  ['im-yours', "I'm Yours", 'Jason Mraz', 'Pop', 'beginner', 151, 'B', 'major', 11, [[11, 'maj'], [6, 'maj'], [8, 'min'], [4, 'maj']]],
  ['stay-with-me', 'Stay With Me', 'Sam Smith', 'Pop', 'beginner', 84, 'Am', 'natural-minor', 9, [[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj']]],
  ['shape-of-you', 'Shape of You', 'Ed Sheeran', 'Pop', 'beginner', 96, 'C#m', 'natural-minor', 1, [[1, 'min'], [6, 'min'], [9, 'maj'], [11, 'maj']]],
  ['perfect', 'Perfect', 'Ed Sheeran', 'Pop', 'beginner', 95, 'Ab', 'major', 8, [[8, 'maj'], [5, 'min'], [1, 'maj'], [3, 'maj']]],
  ['thinking-out-loud', 'Thinking Out Loud', 'Ed Sheeran', 'Pop', 'intermediate', 79, 'D', 'major', 2, [[2, 'maj'], [2, 'maj', 6], [7, 'maj'], [9, 'maj']]],
  ['photograph', 'Photograph', 'Ed Sheeran', 'Pop', 'beginner', 108, 'E', 'major', 4, [[4, 'maj'], [1, 'min'], [11, 'maj'], [9, 'maj']]],
  ['shallow', 'Shallow', 'Lady Gaga & B. Cooper', 'Pop', 'intermediate', 96, 'G', 'major', 7, [[4, 'min'], [2, 'maj', 6], [7, 'maj'], [0, 'maj']]],
  ['bad-romance', 'Bad Romance', 'Lady Gaga', 'Pop', 'beginner', 119, 'Am', 'natural-minor', 9, [[5, 'maj'], [7, 'maj'], [9, 'min'], [0, 'maj']]],
  ['poker-face', 'Poker Face', 'Lady Gaga', 'Pop', 'beginner', 119, 'G#m', 'natural-minor', 8, [[8, 'min'], [4, 'maj'], [11, 'maj'], [6, 'maj']]],
  ['hello-adele', 'Hello', 'Adele', 'Pop', 'beginner', 79, 'Fm', 'natural-minor', 5, [[5, 'min'], [8, 'maj'], [3, 'maj'], [1, 'maj']]],
  ['rolling-in-deep', 'Rolling in the Deep', 'Adele', 'Pop', 'beginner', 105, 'Cm', 'natural-minor', 0, [[0, 'min'], [7, 'maj'], [10, 'maj'], [8, 'maj']]],
  ['easy-on-me', 'Easy On Me', 'Adele', 'Pop', 'intermediate', 142, 'F', 'major', 5, [[5, 'maj'], [2, 'min'], [9, 'min'], [10, 'maj7']]],
  ['set-fire-rain', 'Set Fire to the Rain', 'Adele', 'Pop', 'beginner', 108, 'Dm', 'natural-minor', 2, [[2, 'min'], [5, 'maj'], [0, 'maj'], [7, 'min']]],
  ['flowers-miley', 'Flowers', 'Miley Cyrus', 'Pop', 'beginner', 118, 'Am', 'natural-minor', 9, [[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj']]],
  ['wrecking-ball', 'Wrecking Ball', 'Miley Cyrus', 'Pop', 'beginner', 120, 'Dm', 'natural-minor', 2, [[2, 'min'], [5, 'maj'], [0, 'maj'], [10, 'maj']]],
  ['as-it-was', 'As It Was', 'Harry Styles', 'Pop', 'beginner', 174, 'A', 'major', 9, [[2, 'maj'], [11, 'min'], [4, 'maj'], [9, 'maj']]],
  ['watermelon-sugar', 'Watermelon Sugar', 'Harry Styles', 'Pop', 'beginner', 95, 'Dm', 'natural-minor', 2, [[2, 'min'], [9, 'min'], [0, 'maj'], [7, 'maj']]],
  ['sign-of-times', 'Sign of the Times', 'Harry Styles', 'Pop', 'intermediate', 120, 'F', 'major', 5, [[5, 'maj'], [2, 'min'], [0, 'maj'], [0, 'maj']]],
  ['all-of-me-legend', 'All of Me', 'John Legend', 'Pop', 'beginner', 63, 'Ab', 'major', 8, [[5, 'min'], [1, 'maj'], [8, 'maj'], [3, 'maj']]],
  ['memories-maroon5', 'Memories', 'Maroon 5', 'Pop', 'intermediate', 91, 'B', 'major', 11, [[11, 'maj'], [6, 'maj'], [8, 'min'], [3, 'min'], [4, 'maj'], [11, 'maj'], [4, 'maj'], [6, 'maj']]],
  ['sunday-morning', 'Sunday Morning', 'Maroon 5', 'Pop', 'super', 90, 'C', 'major', 0, [[2, 'm9'], [7, '13'], [0, 'maj9'], [9, 'm7']]],
  ['sugar-maroon5', 'Sugar', 'Maroon 5', 'Pop', 'beginner', 120, 'Db', 'major', 1, [[6, 'maj'], [10, 'min'], [1, 'maj'], [8, 'maj']]],
  ['anti-hero', 'Anti-Hero', 'Taylor Swift', 'Pop', 'beginner', 97, 'E', 'major', 4, [[9, 'maj'], [11, 'maj'], [1, 'min'], [4, 'maj']]],
  ['blank-space', 'Blank Space', 'Taylor Swift', 'Pop', 'beginner', 96, 'F', 'major', 5, [[5, 'maj'], [2, 'min'], [10, 'maj'], [0, 'maj']]],
  ['love-story', 'Love Story', 'Taylor Swift', 'Pop', 'beginner', 119, 'D', 'major', 2, [[2, 'maj'], [7, 'maj'], [11, 'min'], [9, 'maj']]],
  ['cruel-summer', 'Cruel Summer', 'Taylor Swift', 'Pop', 'beginner', 170, 'A', 'major', 9, [[9, 'maj'], [1, 'min'], [6, 'min'], [2, 'maj']]],
  ['levitating', 'Levitating', 'Dua Lipa', 'Pop', 'beginner', 103, 'Bm', 'natural-minor', 11, [[11, 'min'], [6, 'min'], [4, 'min'], [11, 'min']]],
  ['dont-start-now', "Don't Start Now", 'Dua Lipa', 'Pop', 'beginner', 124, 'Bm', 'natural-minor', 11, [[11, 'min'], [2, 'maj'], [4, 'min'], [7, 'maj'], [9, 'maj']]],
  ['new-rules', 'New Rules', 'Dua Lipa', 'Pop', 'beginner', 116, 'Am', 'natural-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [7, 'maj']]],
  ['bad-guy', 'Bad Guy', 'Billie Eilish', 'Pop', 'beginner', 135, 'Gm', 'natural-minor', 7, [[7, 'min'], [0, 'min'], [2, '7'], [7, 'min']]],
  ['ocean-eyes', 'Ocean Eyes', 'Billie Eilish', 'Pop', 'intermediate', 73, 'Em', 'natural-minor', 4, [[0, 'maj7'], [2, 'maj'], [4, 'm7'], [11, 'min']]],
  ['when-partys-over', "when the party's over", 'Billie Eilish', 'Pop', 'beginner', 83, 'A', 'major', 9, [[6, 'min'], [9, 'maj'], [4, 'maj'], [2, 'maj']]],
  ['royals', 'Royals', 'Lorde', 'Pop', 'beginner', 85, 'D', 'mixolydian', 2, [[2, 'maj'], [0, 'maj'], [7, 'maj'], [2, 'maj']]],
  ['umbrella', 'Umbrella', 'Rihanna', 'Pop', 'beginner', 87, 'Bb', 'major', 10, [[3, 'maj'], [10, 'maj'], [2, 'maj'], [7, 'min']]],
  ['diamonds', 'Diamonds', 'Rihanna', 'Pop', 'beginner', 92, 'Bm', 'natural-minor', 11, [[7, 'maj'], [11, 'min'], [6, 'min'], [9, 'maj']]],
  ['stay-rihanna', 'Stay', 'Rihanna', 'Pop', 'beginner', 112, 'C', 'major', 0, [[0, 'maj'], [2, 'min'], [9, 'min'], [5, 'maj']]],
  ['halo', 'Halo', 'Beyoncé', 'Pop', 'beginner', 80, 'A', 'major', 9, [[9, 'maj'], [11, 'min'], [6, 'min'], [2, 'maj']]],
  ['crazy-in-love', 'Crazy in Love', 'Beyoncé', 'Pop', 'intermediate', 99, 'Dm', 'natural-minor', 2, [[2, 'min'], [10, 'maj'], [2, 'min'], [10, 'maj']]],
  ['torn', 'Torn', 'Natalie Imbruglia', 'Pop', 'beginner', 96, 'F', 'major', 5, [[5, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj']]],
  ['hallelujah', 'Hallelujah', 'Leonard Cohen', 'Pop', 'intermediate', 56, 'C', 'major', 0, [[0, 'maj'], [9, 'min'], [0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [7, 'maj']]],
  ['let-it-go', 'Let It Go', 'Frozen OST', 'Pop', 'beginner', 137, 'Ab', 'major', 8, [[8, 'maj'], [3, 'maj'], [5, 'min'], [1, 'maj']]],
  ['how-far-ill-go', "How Far I'll Go", 'Moana OST', 'Pop', 'beginner', 173, 'E', 'major', 4, [[4, 'maj'], [11, 'maj'], [1, 'min'], [9, 'maj']]],
  ['take-on-me', 'Take On Me', 'a-ha', 'Pop', 'beginner', 169, 'A', 'major', 9, [[9, 'maj'], [4, 'maj'], [6, 'min'], [2, 'maj']]],
  ['espresso', 'Espresso', 'Sabrina Carpenter', 'Pop', 'intermediate', 104, 'Am', 'dorian', 9, [[2, 'm7'], [9, 'm7'], [7, 'maj'], [5, 'maj7']]],

  // ── ROCK & ALTERNATIVE (40 songs) ───────────────────────────────────────────
  ['hotel-california', 'Hotel California', 'Eagles', 'Rock', 'pro', 74, 'Bm', 'harmonic-minor', 11, [[11, 'min'], [6, 'maj'], [9, 'maj'], [4, 'maj'], [7, 'maj'], [2, 'maj'], [4, 'min'], [6, '7']]],
  ['creep', 'Creep', 'Radiohead', 'Rock', 'intermediate', 92, 'G', 'major', 7, [[7, 'maj'], [11, 'maj'], [0, 'maj'], [0, 'min']]],
  ['karma-police', 'Karma Police', 'Radiohead', 'Rock', 'pro', 74, 'Am', 'natural-minor', 9, [[9, 'min'], [2, 'maj', 6], [4, 'min'], [7, 'maj'], [9, 'min'], [5, 'maj'], [4, 'min'], [7, 'maj']]],
  ['no-surprises', 'No Surprises', 'Radiohead', 'Rock', 'intermediate', 76, 'F', 'major', 5, [[5, 'maj'], [10, 'min'], [5, 'maj'], [7, 'm7']]],
  ['with-or-without-you', 'With or Without You', 'U2', 'Rock', 'beginner', 110, 'D', 'major', 2, [[2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj']]],
  ['one-u2', 'One', 'U2', 'Rock', 'intermediate', 91, 'Am', 'natural-minor', 9, [[9, 'min'], [2, 'maj'], [5, 'maj7'], [7, 'maj']]],
  ['dont-stop-believin', "Don't Stop Believin'", 'Journey', 'Rock', 'beginner', 119, 'E', 'major', 4, [[4, 'maj'], [11, 'maj'], [1, 'min'], [9, 'maj']]],
  ['wonderwall', 'Wonderwall', 'Oasis', 'Rock', 'beginner', 87, 'F#m', 'natural-minor', 6, [[6, 'm7'], [9, 'maj'], [4, 'sus4'], [1, 'sus4']]],
  ['dont-look-back-anger', "Don't Look Back in Anger", 'Oasis', 'Rock', 'intermediate', 82, 'C', 'major', 0, [[0, 'maj'], [7, 'maj'], [9, 'min'], [4, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj'], [9, 'min']]],
  ['stairway-to-heaven', 'Stairway to Heaven', 'Led Zeppelin', 'Rock', 'pro', 82, 'Am', 'natural-minor', 9, [[9, 'min'], [4, 'maj', 8], [0, 'maj', 7], [2, 'maj', 6], [5, 'maj7'], [7, 'maj'], [9, 'min']]],
  ['house-rising-sun', 'House of the Rising Sun', 'The Animals', 'Rock', 'intermediate', 78, 'Am', 'harmonic-minor', 9, [[9, 'min'], [0, 'maj'], [2, 'maj'], [5, 'maj'], [9, 'min'], [0, 'maj'], [4, 'maj'], [4, '7']]],
  ['bohemian-rhapsody', 'Bohemian Rhapsody', 'Queen', 'Rock', 'pro', 72, 'Bb', 'major', 10, [[10, 'maj'], [7, 'min'], [0, 'min'], [5, '7'], [3, 'maj'], [0, 'min'], [5, '7']]],
  ['we-are-champions', 'We Are the Champions', 'Queen', 'Rock', 'intermediate', 64, 'F', 'major', 5, [[5, 'maj'], [9, 'min'], [2, 'min'], [10, 'maj'], [0, 'maj']]],
  ['smells-like-teen', 'Smells Like Teen Spirit', 'Nirvana', 'Rock', 'beginner', 117, 'Fm', 'natural-minor', 5, [[5, '5'], [10, '5'], [8, '5'], [1, '5']]],
  ['come-as-you-are', 'Come As You Are', 'Nirvana', 'Rock', 'beginner', 120, 'Em', 'natural-minor', 4, [[4, 'min'], [2, 'maj'], [4, 'min'], [2, 'maj']]],
  ['wish-you-were-here', 'Wish You Were Here', 'Pink Floyd', 'Rock', 'beginner', 60, 'G', 'major', 7, [[0, 'maj'], [2, 'maj'], [9, 'min'], [7, 'maj']]],
  ['comfortably-numb', 'Comfortably Numb', 'Pink Floyd', 'Rock', 'intermediate', 64, 'Bm', 'natural-minor', 11, [[11, 'min'], [9, 'maj'], [7, 'maj'], [4, 'min'], [11, 'min']]],
  ['time-pink-floyd', 'Time', 'Pink Floyd', 'Rock', 'intermediate', 120, 'F#m', 'natural-minor', 6, [[6, 'min'], [9, 'maj'], [4, 'maj'], [6, 'min']]],
  ['every-breath-take', 'Every Breath You Take', 'The Police', 'Rock', 'beginner', 117, 'Ab', 'major', 8, [[8, 'add9'], [5, 'min'], [1, 'add9'], [3, 'add9']]],
  ['californication', 'Californication', 'Red Hot Chili Peppers', 'Rock', 'beginner', 96, 'Am', 'natural-minor', 9, [[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj']]],
  ['otherside', 'Otherside', 'Red Hot Chili Peppers', 'Rock', 'beginner', 123, 'Am', 'natural-minor', 9, [[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj']]],
  ['under-the-bridge', 'Under the Bridge', 'Red Hot Chili Peppers', 'Rock', 'intermediate', 84, 'E', 'major', 4, [[4, 'maj'], [11, 'maj'], [1, 'min'], [8, 'min'], [9, 'maj']]],
  ['yellow-coldplay', 'Yellow', 'Coldplay', 'Rock', 'beginner', 87, 'B', 'major', 11, [[11, 'maj'], [6, 'maj'], [4, 'maj'], [11, 'maj']]],
  ['clocks-coldplay', 'Clocks', 'Coldplay', 'Rock', 'beginner', 131, 'Eb', 'mixolydian', 3, [[3, 'maj'], [10, 'min'], [10, 'min'], [5, 'min']]],
  ['fix-you', 'Fix You', 'Coldplay', 'Rock', 'beginner', 69, 'Eb', 'major', 3, [[3, 'maj'], [7, 'min'], [0, 'min'], [10, 'sus4']]],
  ['scientist', 'The Scientist', 'Coldplay', 'Rock', 'beginner', 73, 'F', 'major', 5, [[2, 'm7'], [10, 'maj'], [5, 'maj'], [0, 'sus2']]],
  ['viva-la-vida', 'Viva La Vida', 'Coldplay', 'Rock', 'beginner', 138, 'Ab', 'major', 8, [[1, 'maj'], [3, 'maj'], [8, 'maj'], [5, 'min']]],
  ['zombie-cranberries', 'Zombie', 'The Cranberries', 'Rock', 'beginner', 84, 'Em', 'natural-minor', 4, [[4, 'min'], [0, 'maj'], [7, 'maj'], [2, 'maj', 6]]],
  ['sweet-child', "Sweet Child O' Mine", "Guns N' Roses", 'Rock', 'beginner', 125, 'D', 'mixolydian', 2, [[2, 'maj'], [0, 'maj'], [7, 'maj'], [2, 'maj']]],
  ['november-rain', 'November Rain', "Guns N' Roses", 'Rock', 'intermediate', 79, 'C', 'major', 0, [[5, 'maj'], [2, 'min'], [0, 'maj'], [7, 'maj']]],
  ['nothing-else-matters', 'Nothing Else Matters', 'Metallica', 'Rock', 'intermediate', 69, 'Em', 'natural-minor', 4, [[4, 'min'], [2, 'maj'], [0, 'maj'], [7, 'maj'], [11, '7']]],
  ['sultans-of-swing', 'Sultans of Swing', 'Dire Straits', 'Rock', 'intermediate', 148, 'Dm', 'natural-minor', 2, [[2, 'min'], [0, 'maj'], [10, 'maj'], [9, '7']]],
  ['basket-case', 'Basket Case', 'Green Day', 'Rock', 'beginner', 170, 'Eb', 'major', 3, [[3, 'maj'], [10, 'maj'], [0, 'min'], [7, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']]],
  ['good-riddance', 'Good Riddance', 'Green Day', 'Rock', 'beginner', 95, 'G', 'major', 7, [[7, 'maj'], [0, 'add9'], [2, 'maj'], [4, 'min']]],
  ['all-small-things', 'All the Small Things', 'Blink-182', 'Rock', 'beginner', 149, 'C', 'major', 0, [[0, 'maj'], [7, 'maj'], [5, 'maj'], [7, 'maj']]],
  ['believer', 'Believer', 'Imagine Dragons', 'Rock', 'beginner', 125, 'Bbm', 'harmonic-minor', 10, [[10, 'min'], [6, 'maj'], [5, 'maj'], [10, 'min']]],
  ['radioactive', 'Radioactive', 'Imagine Dragons', 'Rock', 'beginner', 136, 'Bm', 'natural-minor', 11, [[11, 'min'], [2, 'maj'], [9, 'maj'], [4, 'maj']]],
  ['hey-jude', 'Hey Jude', 'The Beatles', 'Rock', 'beginner', 74, 'F', 'major', 5, [[5, 'maj'], [0, 'maj'], [0, '7'], [5, 'maj'], [10, 'maj'], [5, 'maj'], [0, 'maj'], [5, 'maj']]],
  ['yesterday', 'Yesterday', 'The Beatles', 'Rock', 'pro', 96, 'F', 'major', 5, [[5, 'maj'], [4, 'm7'], [9, '7'], [2, 'min'], [10, 'maj'], [0, '7'], [5, 'maj']]],
  ['no-woman-no-cry', 'No Woman, No Cry', 'Bob Marley', 'Rock', 'beginner', 78, 'C', 'major', 0, [[0, 'maj'], [7, 'maj', 11], [9, 'min'], [5, 'maj']]],

  // ── JAZZ STANDARDS (30 songs) ───────────────────────────────────────────────
  ['autumn-leaves', 'Autumn Leaves', 'Joseph Kosma', 'Jazz', 'pro', 122, 'Em', 'natural-minor', 4, [[9, 'm7'], [2, '7'], [7, 'maj7'], [0, 'maj7'], [6, 'm7b5'], [11, '7'], [4, 'm7']]],
  ['fly-me-to-the-moon', 'Fly Me to the Moon', 'Bart Howard', 'Jazz', 'pro', 118, 'C', 'major', 0, [[9, 'm7'], [2, 'm7'], [7, '7'], [0, 'maj7'], [5, 'maj7'], [11, 'm7b5'], [4, '7'], [9, 'm7']]],
  ['all-of-me', 'All of Me', 'Marks & Simons', 'Jazz', 'pro', 126, 'C', 'major', 0, [[0, 'maj7'], [4, '7'], [9, '7'], [2, 'm7'], [4, '7'], [9, 'm7'], [2, '7'], [7, '7']]],
  ['blue-bossa', 'Blue Bossa', 'Kenny Dorham', 'Jazz', 'pro', 132, 'Cm', 'natural-minor', 0, [[0, 'm7'], [5, 'm7'], [2, 'm7b5'], [7, '7'], [3, 'm7'], [8, '7'], [1, 'maj7']]],
  ['giant-steps', 'Giant Steps', 'John Coltrane', 'Jazz', 'super', 148, 'B', 'major', 11, [[11, 'maj7'], [2, '7'], [7, 'maj7'], [10, '7'], [3, 'maj7'], [9, 'm7'], [2, '7'], [7, 'maj7']]],
  ['take-five', 'Take Five', 'Dave Brubeck', 'Jazz', 'super', 168, 'Ebm', 'dorian', 3, [[3, 'm7'], [10, 'm7'], [11, 'maj7'], [4, 'm7b5'], [8, '7'], [1, 'maj7'], [10, '7b9'], [3, 'm7']]],
  ['misty-garner', 'Misty', 'Erroll Garner', 'Jazz', 'super', 72, 'Eb', 'major', 3, [[3, 'maj9'], [10, 'm7'], [3, '7'], [8, 'maj7'], [8, 'm7'], [1, '7'], [3, 'maj9'], [0, '7b9']]],
  ['satin-doll', 'Satin Doll', 'Duke Ellington', 'Jazz', 'pro', 116, 'C', 'major', 0, [[2, 'm7'], [7, '7'], [4, 'm7'], [9, '7'], [9, 'm7'], [2, '7'], [8, '7'], [1, '7']]],
  ['so-what', 'So What', 'Miles Davis', 'Jazz', 'intermediate', 136, 'Dm', 'dorian', 2, [[2, 'm7'], [2, 'm7'], [3, 'm7'], [2, 'm7']]],
  ['all-blues', 'All Blues', 'Miles Davis', 'Jazz', 'pro', 112, 'G', 'mixolydian', 7, [[7, '7'], [0, '7'], [2, '7#9'], [3, '7#9'], [2, '7#9'], [7, '7']]],
  ['girl-from-ipanema', 'The Girl from Ipanema', 'A. C. Jobim', 'Jazz', 'pro', 130, 'F', 'major', 5, [[5, 'maj7'], [7, '7'], [7, 'm7'], [6, '7b9'], [5, 'maj7']]],
  ['black-orpheus', 'Black Orpheus', 'Luiz Bonfá', 'Jazz', 'pro', 118, 'Am', 'natural-minor', 9, [[9, 'm7'], [11, 'm7b5'], [4, '7b9'], [9, 'm7'], [2, 'm7'], [7, '7'], [0, 'maj7']]],
  ['summertime', 'Summertime', 'George Gershwin', 'Jazz', 'pro', 96, 'Am', 'natural-minor', 9, [[9, 'm7'], [4, '7'], [9, 'm7'], [2, 'm7'], [5, 'maj7'], [4, '7']]],
  ['stella-starlight', 'Stella by Starlight', 'Victor Young', 'Jazz', 'super', 138, 'Bb', 'major', 10, [[4, 'm7b5'], [9, '7b9'], [0, 'm7'], [5, '7'], [5, 'm7'], [10, '7'], [3, 'maj7']]],
  ['my-funny-valentine', 'My Funny Valentine', 'Rodgers & Hart', 'Jazz', 'pro', 76, 'Cm', 'harmonic-minor', 0, [[0, 'min'], [0, 'mMaj7'], [0, 'm7'], [0, 'm6'], [8, 'maj7'], [5, 'm7'], [7, '7']]],
  ['round-midnight', "'Round Midnight", 'Thelonious Monk', 'Jazz', 'super', 64, 'Ebm', 'harmonic-minor', 3, [[3, 'm7'], [0, 'm7b5'], [11, '7'], [10, '7'], [8, 'm7'], [1, '7'], [3, 'm9']]],
  ['take-a-train', 'Take the A Train', 'Billy Strayhorn', 'Jazz', 'pro', 156, 'C', 'major', 0, [[0, 'maj7'], [2, '7#9'], [2, 'm7'], [7, '7'], [0, '6']]],
  ['all-things-you-are', 'All the Things You Are', 'Jerome Kern', 'Jazz', 'super', 138, 'Ab', 'major', 8, [[5, 'm7'], [10, 'm7'], [3, '7'], [8, 'maj7'], [1, 'maj7'], [7, '7'], [0, 'maj7']]],
  ['there-will-never-be', 'There Will Never Be Another You', 'Harry Warren', 'Jazz', 'pro', 142, 'Eb', 'major', 3, [[3, 'maj7'], [2, 'm7b5'], [7, '7'], [0, 'm7'], [10, 'm7'], [3, '7'], [8, 'maj7']]],
  ['solar-davis', 'Solar', 'Miles Davis', 'Jazz', 'pro', 148, 'Cm', 'harmonic-minor', 0, [[0, 'm6'], [7, 'm7'], [0, '7'], [5, 'maj7'], [5, 'm7'], [10, '7'], [3, 'maj7']]],
  ['green-dolphin-st', 'On Green Dolphin Street', 'Bronislau Kaper', 'Jazz', 'super', 144, 'Eb', 'major', 3, [[3, 'maj7'], [3, 'm7'], [5, '7'], [4, '7'], [3, 'maj7']]],
  ['how-high-moon', 'How High the Moon', 'Morgan Lewis', 'Jazz', 'pro', 152, 'G', 'major', 7, [[7, 'maj7'], [7, 'm7'], [0, '7'], [5, 'maj7'], [5, 'm7'], [10, '7'], [3, 'maj7']]],
  ['body-and-soul', 'Body and Soul', 'Johnny Green', 'Jazz', 'super', 68, 'Db', 'major', 1, [[3, 'm7'], [10, '7'], [3, 'm7'], [8, '7'], [1, 'maj7'], [6, '7']]],
  ['georgia-on-mind', 'Georgia on My Mind', 'Hoagy Carmichael', 'Jazz', 'pro', 70, 'F', 'major', 5, [[5, 'maj7'], [9, '7'], [2, 'm7'], [10, 'maj7'], [11, 'm7b5'], [4, '7'], [0, '7']]],
  ['feeling-good', 'Feeling Good', 'Nina Simone', 'Jazz', 'intermediate', 80, 'Gm', 'harmonic-minor', 7, [[7, 'min'], [5, 'maj'], [3, 'maj'], [2, '7']]],
  ['lullaby-birdland', 'Lullaby of Birdland', 'George Shearing', 'Jazz', 'pro', 140, 'Fm', 'harmonic-minor', 5, [[5, 'm7'], [2, 'm7'], [7, 'm7b5'], [0, '7'], [5, 'm7'], [1, 'maj7'], [0, '7']]],
  ['wave-jobim', 'Wave', 'A. C. Jobim', 'Jazz', 'super', 124, 'D', 'major', 2, [[2, 'maj7'], [10, 'dim7'], [9, 'm7'], [2, '7'], [7, 'maj7'], [7, 'm6'], [6, '7b9']]],
  ['corcovado', 'Corcovado', 'A. C. Jobim', 'Jazz', 'super', 110, 'C', 'major', 0, [[9, 'm6'], [8, 'dim7'], [7, 'm7'], [0, '7'], [5, 'maj7'], [5, 'm7'], [4, 'm7']]],
  ['blue-monk', 'Blue Monk', 'Thelonious Monk', 'Jazz', 'pro', 116, 'Bb', 'mixolydian', 10, [[10, '7'], [3, '7'], [10, '7'], [5, '7'], [3, '7'], [10, '7']]],
  ['song-for-my-father', 'Song for My Father', 'Horace Silver', 'Jazz', 'pro', 128, 'Fm', 'natural-minor', 5, [[5, 'm7'], [3, '7'], [1, '7'], [0, '7'], [5, 'm7']]],

  // ── SOUL & R&B (20 songs) ───────────────────────────────────────────────────
  ['stand-by-me', 'Stand by Me', 'Ben E. King', 'Soul', 'beginner', 118, 'C', 'major', 0, [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']]],
  ['hit-the-road-jack', 'Hit the Road Jack', 'Ray Charles', 'Soul', 'beginner', 173, 'Am', 'harmonic-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7']]],
  ['aint-no-sunshine', "Ain't No Sunshine", 'Bill Withers', 'Soul', 'beginner', 79, 'Am', 'natural-minor', 9, [[9, 'min'], [4, 'min'], [7, 'maj'], [2, 'min']]],
  ['lean-on-me', 'Lean on Me', 'Bill Withers', 'Soul', 'beginner', 76, 'C', 'major', 0, [[0, 'maj'], [2, 'min'], [4, 'min'], [5, 'maj'], [7, 'maj']]],
  ['just-two-of-us', 'Just the Two of Us', 'Bill Withers', 'Soul', 'pro', 96, 'Fm', 'harmonic-minor', 5, [[1, 'maj7'], [0, '7'], [5, 'm7'], [3, 'm7'], [8, '7'], [1, 'maj7']]],
  ['superstition', 'Superstition', 'Stevie Wonder', 'Soul', 'intermediate', 100, 'Ebm', 'dorian', 3, [[3, 'm7'], [10, '7'], [11, '7'], [10, '7']]],
  ['isnt-she-lovely', "Isn't She Lovely", 'Stevie Wonder', 'Soul', 'pro', 120, 'E', 'major', 4, [[1, 'm7'], [6, '7'], [11, 'sus4'], [4, 'maj7']]],
  ['signed-sealed', 'Signed, Sealed, Delivered', 'Stevie Wonder', 'Soul', 'intermediate', 109, 'F', 'major', 5, [[5, 'maj'], [2, 'min'], [10, 'maj'], [5, 'maj']]],
  ['redbone', 'Redbone', 'Childish Gambino', 'Soul', 'pro', 80, 'Cm', 'natural-minor', 0, [[10, 'maj7'], [9, 'm7'], [2, 'm9'], [7, 'm9']]],
  ['best-part', 'Best Part', 'Daniel Caesar & H.E.R.', 'Soul', 'pro', 75, 'D', 'major', 2, [[2, 'maj7'], [9, 'm7'], [7, 'maj7'], [10, 'maj7']]],
  ['snooze', 'Snooze', 'SZA', 'Soul', 'pro', 143, 'F', 'major', 5, [[0, 'm7'], [10, 'maj7'], [7, 'm7'], [5, 'maj7']]],
  ['kill-bill', 'Kill Bill', 'SZA', 'Soul', 'intermediate', 89, 'Ab', 'major', 8, [[1, 'maj7'], [0, '7'], [5, 'm7'], [1, 'm7']]],
  ['adorn', 'Adorn', 'Miguel', 'Soul', 'pro', 89, 'Bb', 'major', 10, [[10, 'maj7'], [0, 'm7'], [2, 'm7'], [3, 'maj7']]],
  ['thinking-bout-you', 'Thinkin Bout You', 'Frank Ocean', 'Soul', 'pro', 130, 'C', 'major', 0, [[5, 'maj7'], [4, 'm7'], [2, 'm7'], [0, 'maj7']]],
  ['pink-white', 'Pink + White', 'Frank Ocean', 'Soul', 'pro', 80, 'A', 'major', 9, [[9, 'maj7'], [4, 'm7'], [2, 'maj7'], [1, 'm7']]],
  ['earth-angel', 'Earth Angel', 'The Penguins', 'Soul', 'beginner', 80, 'Ab', 'major', 8, [[8, 'maj'], [5, 'min'], [1, 'maj'], [3, '7']]],
  ['unchained-melody', 'Unchained Melody', 'Righteous Brothers', 'Soul', 'beginner', 98, 'C', 'major', 0, [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']]],
  ['my-girl', 'My Girl', 'The Temptations', 'Soul', 'beginner', 105, 'C', 'major', 0, [[0, 'maj'], [5, 'maj'], [2, 'min'], [7, '7']]],
  ['i-will-survive', 'I Will Survive', 'Gloria Gaynor', 'Soul', 'intermediate', 117, 'Am', 'harmonic-minor', 9, [[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj'], [5, 'maj'], [11, 'm7b5'], [4, 'maj'], [4, '7']]],
  ['respect', 'Respect', 'Aretha Franklin', 'Soul', 'beginner', 115, 'C', 'mixolydian', 0, [[0, '7'], [5, '7'], [7, '7'], [0, '7']]],

  // ── SYNTH / ELECTRONIC / HOUSE (22 songs) ───────────────────────────────────
  ['blinding-lights', 'Blinding Lights', 'The Weeknd', 'Synth', 'beginner', 171, 'Fm', 'natural-minor', 5, [[5, 'min'], [0, 'min'], [8, 'maj'], [3, 'maj']]],
  ['save-your-tears', 'Save Your Tears', 'The Weeknd', 'Synth', 'beginner', 118, 'C', 'major', 0, [[0, 'maj'], [9, 'min'], [4, 'min'], [7, 'maj']]],
  ['starboy', 'Starboy', 'The Weeknd', 'Synth', 'beginner', 186, 'Am', 'natural-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [7, 'maj']]],
  ['cant-feel-face', "Can't Feel My Face", 'The Weeknd', 'Synth', 'beginner', 108, 'Am', 'natural-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [7, 'maj']]],
  ['die-for-you', 'Die For You', 'The Weeknd', 'Synth', 'intermediate', 134, 'C#m', 'natural-minor', 1, [[1, 'm7'], [8, 'm7'], [9, 'maj7'], [4, 'maj']]],
  ['faded-walker', 'Faded', 'Alan Walker', 'Electronic', 'beginner', 90, 'Ebm', 'natural-minor', 3, [[3, 'min'], [11, 'maj'], [6, 'maj'], [1, 'maj']]],
  ['levels-avicii', 'Levels', 'Avicii', 'Electronic', 'beginner', 126, 'C#m', 'natural-minor', 1, [[1, 'min'], [4, 'maj'], [11, 'maj'], [9, 'maj']]],
  ['wake-me-up', 'Wake Me Up', 'Avicii', 'Electronic', 'beginner', 124, 'Bm', 'natural-minor', 11, [[11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj']]],
  ['titanium', 'Titanium', 'David Guetta & Sia', 'Electronic', 'beginner', 126, 'Eb', 'major', 3, [[3, 'maj'], [10, 'maj'], [0, 'min'], [8, 'maj']]],
  ['closer-chainsmokers', 'Closer', 'The Chainsmokers', 'Electronic', 'beginner', 95, 'Ab', 'major', 8, [[1, 'maj'], [3, 'maj'], [5, 'min'], [3, 'maj']]],
  ['clarity-zedd', 'Clarity', 'Zedd', 'Electronic', 'intermediate', 128, 'Ab', 'major', 8, [[5, 'min'], [8, 'maj'], [3, 'maj'], [1, 'maj']]],
  ['strobe-deadmau5', 'Strobe', 'deadmau5', 'Electronic', 'intermediate', 128, 'B', 'major', 11, [[11, 'maj'], [1, 'min'], [6, 'maj'], [8, 'min']]],
  ['one-more-time', 'One More Time', 'Daft Punk', 'Electronic', 'beginner', 123, 'D', 'major', 2, [[2, 'maj'], [9, 'maj'], [11, 'min'], [7, 'maj']]],
  ['get-lucky', 'Get Lucky', 'Daft Punk', 'Synth', 'intermediate', 116, 'Bm', 'dorian', 11, [[11, 'm7'], [2, 'maj7'], [6, 'm7'], [4, 'maj']]],
  ['instant-crush', 'Instant Crush', 'Daft Punk', 'Synth', 'intermediate', 110, 'Bb', 'major', 10, [[10, 'maj'], [7, 'min'], [0, 'min'], [5, 'maj']]],
  ['midnight-city', 'Midnight City', 'M83', 'Synth', 'intermediate', 105, 'Bm', 'natural-minor', 11, [[11, 'min'], [7, 'maj'], [2, 'maj'], [9, 'maj']]],
  ['blue-monday', 'Blue Monday', 'New Order', 'Synth', 'beginner', 130, 'Dm', 'natural-minor', 2, [[2, 'min'], [0, 'maj'], [5, 'maj'], [7, 'maj']]],
  ['enjoy-the-silence', 'Enjoy the Silence', 'Depeche Mode', 'Synth', 'beginner', 113, 'Cm', 'natural-minor', 0, [[0, 'min'], [3, 'maj'], [8, 'maj'], [5, 'min']]],
  ['sweet-dreams', 'Sweet Dreams', 'Eurythmics', 'Synth', 'beginner', 125, 'Cm', 'natural-minor', 0, [[0, 'min'], [8, 'maj'], [7, 'maj'], [0, 'min']]],
  ['opuss-eric', 'Opus', 'Eric Prydz', 'Electronic', 'intermediate', 126, 'F#m', 'natural-minor', 6, [[6, 'min'], [2, 'maj'], [9, 'maj'], [4, 'maj']]],
  ['sun-is-shining', 'Sun Is Shining', 'Axwell Λ Ingrosso', 'Electronic', 'beginner', 125, 'F', 'major', 5, [[5, 'maj'], [0, 'maj'], [2, 'min'], [10, 'maj']]],
  ['children-miles', 'Children', 'Robert Miles', 'Electronic', 'intermediate', 138, 'Fm', 'natural-minor', 5, [[5, 'min'], [1, 'maj'], [3, 'maj'], [8, 'maj']]],

  // ── HIP-HOP & TRAP (12 songs) ───────────────────────────────────────────────
  ['lucid-dreams', 'Lucid Dreams', 'Juice WRLD', 'Hip-Hop', 'beginner', 84, 'F#m', 'natural-minor', 6, [[6, 'min'], [4, 'maj'], [2, 'maj'], [1, 'maj']]],
  ['xo-tour-llif3', 'XO Tour Llif3', 'Lil Uzi Vert', 'Hip-Hop', 'beginner', 155, 'Bm', 'natural-minor', 11, [[11, 'min'], [7, 'maj'], [9, 'maj'], [6, 'min']]],
  ['hit-em-up', "Hit 'Em Up", '2Pac', 'Hip-Hop', 'beginner', 95, 'Am', 'harmonic-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [4, 'maj']]],
  ['lose-yourself', 'Lose Yourself', 'Eminem', 'Hip-Hop', 'beginner', 171, 'Dm', 'natural-minor', 2, [[2, 'min'], [10, 'maj'], [2, 'min'], [10, 'maj']]],
  ['stan-eminem', 'Stan', 'Eminem', 'Hip-Hop', 'intermediate', 80, 'Fm', 'natural-minor', 5, [[5, 'min'], [1, 'maj'], [3, 'maj'], [0, 'min']]],
  ['still-dre', 'Still D.R.E.', 'Dr. Dre', 'Hip-Hop', 'beginner', 93, 'Am', 'natural-minor', 9, [[9, 'min'], [4, 'min'], [9, 'min'], [4, 'min']]],
  ['sicko-mode', 'SICKO MODE', 'Travis Scott', 'Hip-Hop', 'intermediate', 155, 'Dm', 'phrygian', 2, [[2, 'min'], [3, 'maj'], [2, 'min'], [3, 'maj']]],
  ['gods-plan', "God's Plan", 'Drake', 'Hip-Hop', 'beginner', 77, 'Am', 'natural-minor', 9, [[5, 'maj7'], [4, 'm7'], [9, 'm7'], [4, 'm7']]],
  ['passionfruit', 'Passionfruit', 'Drake', 'Hip-Hop', 'intermediate', 112, 'G#m', 'natural-minor', 8, [[4, 'maj7'], [11, 'maj'], [8, 'm7'], [6, 'maj']]],
  ['humble', 'HUMBLE.', 'Kendrick Lamar', 'Hip-Hop', 'beginner', 150, 'Ebm', 'phrygian', 3, [[3, 'min'], [4, 'maj'], [3, 'min'], [11, 'maj']]],
  ['runaway-kanye', 'Runaway', 'Kanye West', 'Hip-Hop', 'beginner', 85, 'E', 'major', 4, [[4, 'maj'], [3, 'maj'], [1, 'min'], [9, 'maj']]],
  ['empire-state', 'Empire State of Mind', 'Jay-Z & Alicia Keys', 'Hip-Hop', 'intermediate', 87, 'F#', 'major', 6, [[6, 'maj'], [11, 'maj'], [3, 'min'], [1, 'maj']]],

  // ── CLASSICAL & SOUNDTRACK (10 songs) ───────────────────────────────────────
  ['canon-in-d', 'Canon in D', 'Johann Pachelbel', 'Classical', 'intermediate', 64, 'D', 'major', 2, [[2, 'maj'], [9, 'maj'], [11, 'min'], [6, 'min'], [7, 'maj'], [2, 'maj'], [7, 'maj'], [9, 'maj']]],
  ['fur-elise', 'Für Elise', 'L. v. Beethoven', 'Classical', 'intermediate', 110, 'Am', 'harmonic-minor', 9, [[9, 'min'], [4, '7'], [9, 'min'], [0, 'maj'], [7, 'maj'], [4, '7']]],
  ['moonlight-sonata', 'Moonlight Sonata', 'L. v. Beethoven', 'Classical', 'pro', 56, 'C#m', 'harmonic-minor', 1, [[1, 'min'], [1, 'min', 11], [9, 'maj'], [2, 'maj'], [8, '7'], [1, 'min']]],
  ['la-folia', 'La Folia', 'Arcangelo Corelli', 'Classical', 'intermediate', 76, 'Dm', 'harmonic-minor', 2, [[2, 'min'], [9, 'maj'], [2, 'min'], [0, 'maj'], [5, 'maj'], [0, 'maj'], [9, '7']]],
  ['four-seasons-winter', 'Four Seasons (Winter)', 'Antonio Vivaldi', 'Classical', 'pro', 116, 'Fm', 'harmonic-minor', 5, [[5, 'min'], [10, 'min'], [3, 'maj'], [8, 'maj'], [1, 'maj'], [7, 'dim'], [0, '7'], [5, 'min']]],
  ['prelude-c-major', 'Prelude in C Major', 'J. S. Bach', 'Classical', 'pro', 72, 'C', 'major', 0, [[0, 'maj'], [2, 'm7', 0], [7, '7', 11], [0, 'maj'], [9, 'm7', 0], [2, '7']]],
  ['interstellar', 'Cornfield Chase (Interstellar)', 'Hans Zimmer', 'Classical', 'intermediate', 96, 'Am', 'natural-minor', 9, [[5, 'maj'], [7, 'maj'], [9, 'min'], [4, 'min']]],
  ['time-zimmer', 'Time (Inception)', 'Hans Zimmer', 'Classical', 'beginner', 60, 'Am', 'natural-minor', 9, [[9, 'min'], [4, 'min'], [7, 'maj'], [2, 'maj']]],
  ['now-we-are-free', 'Now We Are Free (Gladiator)', 'Hans Zimmer', 'Classical', 'intermediate', 68, 'Dm', 'natural-minor', 2, [[2, 'min'], [10, 'maj'], [0, 'maj'], [9, 'min']]],
  ['comptine-amelie', "Comptine d'un autre été", 'Yann Tiersen', 'Classical', 'intermediate', 98, 'Em', 'natural-minor', 4, [[4, 'min'], [7, 'maj'], [11, 'min'], [2, 'maj']]],

  // ── PERSIAN CLASSICS & POP (14 songs) ───────────────────────────────────────
  ['gol-bi-goldoon', 'Gol Bi Goldoon (گل بی‌گلدون)', 'Googoosh', 'Persian', 'beginner', 92, 'Am', 'harmonic-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [4, 'maj']]],
  ['makhloogh', 'Makhloogh (مخلوق)', 'Googoosh', 'Persian', 'intermediate', 86, 'Dm', 'harmonic-minor', 2, [[2, 'min'], [0, 'maj'], [10, 'maj'], [9, '7']]],
  ['do-panjereh', 'Do Panjereh (دو پنجره)', 'Googoosh', 'Persian', 'intermediate', 84, 'Em', 'harmonic-minor', 4, [[4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7']]],
  ['pol-googoosh', 'Pol (پل)', 'Googoosh', 'Persian', 'intermediate', 78, 'Am', 'harmonic-minor', 9, [[9, 'min'], [2, 'min'], [7, 'maj'], [4, '7']]],
  ['khali-ebi', 'Khali (خالی)', 'Ebi', 'Persian', 'intermediate', 78, 'Am', 'harmonic-minor', 9, [[9, 'min'], [9, 'min', 7], [5, 'maj'], [4, '7']]],
  ['goriz-ebi', 'Goriz (گریز)', 'Ebi', 'Persian', 'intermediate', 82, 'Em', 'harmonic-minor', 4, [[4, 'min'], [9, 'min'], [2, 'maj'], [11, '7']]],
  ['derakht-ebi', 'Derakht (درخت)', 'Ebi', 'Persian', 'pro', 76, 'Dm', 'harmonic-minor', 2, [[2, 'min'], [7, 'min'], [0, 'maj'], [10, 'maj'], [9, '7']]],
  ['adat-shadmehr', 'Adat (عادت)', 'Shadmehr Aghili', 'Persian', 'intermediate', 108, 'Dm', 'natural-minor', 2, [[9, 'min'], [10, 'maj'], [0, 'maj'], [7, 'min'], [2, 'min']]],
  ['taghdir-shadmehr', 'Taghdir (تقدیر)', 'Shadmehr Aghili', 'Persian', 'pro', 88, 'Em', 'harmonic-minor', 4, [[4, 'm9'], [4, 'min', 2], [0, 'maj7'], [9, 'm7'], [11, '7b9'], [4, 'min']]],
  ['entekhab-shadmehr', 'Entekhab (انتخاب)', 'Shadmehr Aghili', 'Persian', 'intermediate', 96, 'Am', 'natural-minor', 9, [[9, 'min'], [2, 'min'], [7, 'maj'], [0, 'maj']]],
  ['gole-yakh', 'Gole Yakh (گل یخ)', 'Kourosh Yaghmaei', 'Persian', 'intermediate', 102, 'Em', 'natural-minor', 4, [[4, 'min'], [2, 'maj'], [0, 'maj'], [11, '7']]],
  ['jazireh', 'Jazireh (جزیره)', 'Siavash Ghomayshi', 'Persian', 'intermediate', 90, 'Am', 'phrygian', 9, [[9, 'min'], [10, 'maj'], [2, 'min'], [4, '7']]],
  ['bavar-kon', 'Bavar Kon (باور کن)', 'Dariush', 'Persian', 'intermediate', 76, 'Am', 'harmonic-minor', 9, [[9, 'min'], [7, 'maj'], [5, 'maj'], [4, '7']]],
  ['shab-e-shisheyi', 'Shab-e Shisheyi (شب شیشه‌ای)', 'Dariush', 'Persian', 'intermediate', 84, 'Dm', 'harmonic-minor', 2, [[2, 'min'], [10, 'maj'], [7, 'min'], [9, '7']]],
];

export const CORE_FAMOUS_SONGS: FamousSongProgression[] = SEED_ROWS.map(
  ([id, title, artist, genre, level, bpm, keyLabel, scaleId, rootPc, chords]) => ({
    id,
    title,
    artist,
    genre,
    level,
    bpm,
    keyLabel,
    scaleId,
    rootPc,
    chords,
  })
);

/**
 * Extra songs merged silently when user clicks Update Database (if offline or remote feeds unreachable).
 */
export const TRENDING_UPDATE_PACK: { version: string; songs: FamousSongProgression[] } = {
  version: '2026.12',
  songs: [
    { id: 'die-with-smile', title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', genre: 'Pop', level: 'intermediate', bpm: 158, keyLabel: 'A', scaleId: 'major', rootPc: 9, chords: [[9, 'maj7'], [1, 'm7'], [6, 'm7'], [2, 'maj7']] },
    { id: 'birds-of-feather', title: 'BIRDS OF A FEATHER', artist: 'Billie Eilish', genre: 'Pop', level: 'beginner', bpm: 105, keyLabel: 'D', scaleId: 'major', rootPc: 2, chords: [[2, 'maj'], [11, 'min'], [4, 'min'], [9, 'maj']] },
    { id: 'lose-control', title: 'Lose Control', artist: 'Teddy Swims', genre: 'Soul', level: 'intermediate', bpm: 159, keyLabel: 'F#m', scaleId: 'harmonic-minor', rootPc: 6, chords: [[6, 'min'], [9, 'maj'], [1, '7'], [2, 'maj']] },
    { id: 'beautiful-things', title: 'Beautiful Things', artist: 'Benson Boone', genre: 'Rock', level: 'beginner', bpm: 105, keyLabel: 'Bb', scaleId: 'major', rootPc: 10, chords: [[3, 'maj'], [10, 'maj'], [7, 'min'], [5, 'maj']] },
    { id: 'luther-kendrick', title: 'Luther', artist: 'Kendrick Lamar & SZA', genre: 'Hip-Hop', level: 'pro', bpm: 138, keyLabel: 'D', scaleId: 'major', rootPc: 2, chords: [[2, 'maj7'], [1, 'm7'], [11, 'm7'], [7, 'maj7']] },
    { id: 'good-luck-babe', title: 'Good Luck, Babe!', artist: 'Chappell Roan', genre: 'Synth', level: 'beginner', bpm: 117, keyLabel: 'D', scaleId: 'major', rootPc: 2, chords: [[7, 'maj'], [9, 'maj'], [6, 'min'], [11, 'min']] },
    { id: 'not-like-us', title: 'Not Like Us', artist: 'Kendrick Lamar', genre: 'Hip-Hop', level: 'beginner', bpm: 101, keyLabel: 'Bb', scaleId: 'natural-minor', rootPc: 10, chords: [[10, 'min'], [6, 'maj'], [10, 'min'], [5, '7']] },
    { id: 'bahaar-iran', title: 'Bahar Delneshin (بهار دلنشین)', artist: 'Banan / Khalegi', genre: 'Persian', level: 'pro', bpm: 86, keyLabel: 'G', scaleId: 'esfahan', rootPc: 7, chords: [[7, 'min'], [0, 'min'], [2, '7'], [7, 'min']] },
    { id: 'del-asire', title: 'Del Asire (دل اسیره)', artist: 'Moein', genre: 'Persian', level: 'intermediate', bpm: 88, keyLabel: 'Am', scaleId: 'harmonic-minor', rootPc: 9, chords: [[9, 'min'], [2, 'min'], [7, 'maj'], [4, '7']] },
    { id: 'parastooha', title: 'Parastooha (پرستوها)', artist: 'Moein', genre: 'Persian', level: 'intermediate', bpm: 94, keyLabel: 'Dm', scaleId: 'harmonic-minor', rootPc: 2, chords: [[2, 'min'], [0, 'maj'], [10, 'maj'], [9, '7']] },
    { id: 'sar-o-tah-e-yek-karbas', title: 'Soltane Ghalbha (سلطان قلب‌ها)', artist: 'Aref', genre: 'Persian', level: 'beginner', bpm: 84, keyLabel: 'Em', scaleId: 'harmonic-minor', rootPc: 4, chords: [[4, 'min'], [9, 'min'], [11, '7'], [4, 'min']] },
    { id: 'he-is-gone', 'title': 'Morgenstimmung', artist: 'Edvard Grieg', genre: 'Classical', level: 'intermediate', bpm: 82, keyLabel: 'E', scaleId: 'major', rootPc: 4, chords: [[4, 'maj'], [1, 'min'], [9, 'maj'], [11, '7']] },
  ],
};

export const INITIAL_DB_STATE: ChordDbState = {
  version: '2026.02',
  updatedAt: '2026-02-01T00:00:00.000Z',
  customSongs: [],
};

export function loadChordDbState(): ChordDbState {
  if (typeof window === 'undefined') return INITIAL_DB_STATE;
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) return INITIAL_DB_STATE;
    const parsed = JSON.parse(raw) as Partial<ChordDbState>;
    return {
      version: typeof parsed.version === 'string' ? parsed.version : INITIAL_DB_STATE.version,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : INITIAL_DB_STATE.updatedAt,
      customSongs: Array.isArray(parsed.customSongs) ? parsed.customSongs : [],
    };
  } catch {
    return INITIAL_DB_STATE;
  }
}

export function saveChordDbState(state: ChordDbState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function getMergedSongDatabase(state: ChordDbState): FamousSongProgression[] {
  const byId = new Map<string, FamousSongProgression>();
  CORE_FAMOUS_SONGS.forEach((s) => byId.set(s.id, s));
  state.customSongs.forEach((s) => byId.set(s.id, s));
  return Array.from(byId.values());
}

export function getApproximateDbBytes(state: ChordDbState): number {
  const merged = getMergedSongDatabase(state);
  return new TextEncoder().encode(JSON.stringify(merged)).byteLength;
}

/**
 * Checks internal hidden update sources silently and falls back cleanly to the bundled
 * trending pack so updates work seamlessly both online and offline without exposing URLs.
 */
export async function updateSongChordDatabase(
  current: ChordDbState
): Promise<{ state: ChordDbState; addedCount: number; source: 'remote' | 'trending-pack' }> {
  const existingIds = new Set(getMergedSongDatabase(current).map((s) => s.id));
  let incoming: FamousSongProgression[] = [];
  let version = TRENDING_UPDATE_PACK.version;
  let source: 'remote' | 'trending-pack' = 'trending-pack';

  for (const feedUrl of INTERNAL_UPDATE_FEEDS) {
    try {
      const controller = new AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), 3000);
      const res = await fetch(feedUrl, { signal: controller.signal });
      globalThis.clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as { version?: string; songs?: FamousSongProgression[] };
      if (Array.isArray(data.songs) && data.songs.length > 0) {
        const valid = data.songs.filter(
          (s) => s && typeof s.id === 'string' && typeof s.title === 'string' && Array.isArray(s.chords)
        );
        if (valid.length > 0) {
          incoming = valid;
          version = typeof data.version === 'string' ? data.version : version;
          source = 'remote';
          break;
        }
      }
    } catch {
      // Silently move to next internal source / bundled pack
    }
  }

  if (incoming.length === 0) {
    incoming = TRENDING_UPDATE_PACK.songs;
  }

  const byId = new Map<string, FamousSongProgression>();
  current.customSongs.forEach((s) => byId.set(s.id, s));
  let addedCount = 0;
  for (const song of incoming) {
    if (!existingIds.has(song.id)) addedCount++;
    byId.set(song.id, song);
  }

  const nextState: ChordDbState = {
    version,
    updatedAt: new Date().toISOString(),
    customSongs: Array.from(byId.values()),
  };
  saveChordDbState(nextState);
  return { state: nextState, addedCount, source };
}

export function getSongsForPracticeLevel(
  allSongs: FamousSongProgression[],
  level: PracticeLevel
): FamousSongProgression[] {
  if (level === 'beginner') {
    return allSongs.filter((s) => s.level === 'beginner');
  }
  if (level === 'intermediate') {
    return allSongs.filter((s) => s.level === 'intermediate' || s.level === 'beginner');
  }
  if (level === 'pro') {
    return allSongs.filter((s) => s.level === 'pro' || s.level === 'intermediate');
  }
  return allSongs.filter((s) => s.level === 'super' || s.level === 'pro');
}
