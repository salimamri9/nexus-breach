// Terminal puzzles, generated per team from the match seed. Every team gets the same 12 puzzle
// TYPES but its own words, numbers, wall clues and letter order, so an answer overheard across the
// room is useless. Generation is deterministic (seed + terminal + team), so a restored match
// rebuilds exactly the same puzzles.
//
// Puzzle kinds:
//   text     a typed answer (most types)
//   pair     two teammates stand at the terminal and its second console at the same time
//   beacons  a timed run: touch BEACONS beacons in order before the clock runs out
import { mulberry32, sectorName, TILE, PX } from '../shared/world.js';

const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..' };
const ORD = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;

// a stable stream of random numbers for (seed, terminal, team)
const rngFor = (seed, i, team) => mulberry32((seed ^ (i * 7919 + 1) * 2654435761 ^ (team + 1) * 40503) >>> 0);
const pickR = (r, arr) => arr[Math.floor(r() * arr.length)];
function shuffleR(r, arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// hand out distinct entries of a pool across teams (wrapping if there are more teams than entries)
const distinct = (r, pool, n) => { const s = shuffleR(r, pool); return Array.from({ length: n }, (_, k) => s[k % s.length]); };

const PORTS = { SSH: 22, DNS: 53, HTTP: 80, HTTPS: 443, SMTP: 25, FTP: 21, RDP: 3389, IMAP: 143 };
const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');
// Vigenère over letters only (spaces kept, and they don't advance the key)
function vigenere(s, key) { let j = 0; return s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 65 + key.charCodeAt(j++ % key.length) - 65) % 26 + 65)); }
export const BEACONS = 4;   // beacons per relay run
const caesar = (s, k) => s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCharCode((c.charCodeAt(0) - 65 + k) % 26 + 65));

// open street tiles at a distance band from a point, reachable on foot (not solid, not a base)
function streetSpots(world, x, y, rMin, rMax) {
  const out = [];
  for (const k of world.roadTiles) {
    const tx = (k % world.W + 0.5) * TILE, ty = (Math.floor(k / world.W) + 0.5) * TILE;
    const d = Math.hypot(tx - x, ty - y);
    if (d >= rMin && d <= rMax) out.push({ x: tx, y: ty });
  }
  return out;
}

// Builds every terminal's per-team instances. Returns [{ def, kind, inst: [perTeam...] }].
// ctx: { seed, teamCount, world, terminals (positions), story, npcs (hideouts with names) }
export function buildPuzzles(defs, ctx) {
  const { seed, teamCount, world, story } = ctx;
  const out = [];
  defs.forEach((def, i) => {
    const term = ctx.terminals[i];
    const r0 = rngFor(seed, i, 99);
    const inst = [];
    const kind = def.type === 'pair' ? 'pair' : def.type === 'beacons' ? 'beacons' : 'text';
    // per-type shared draws (so teams get different entries from the same pool)
    const words = def.words ? distinct(r0, def.words, teamCount) : [];
    const phrases = def.phrases ? distinct(r0, def.phrases, teamCount) : [];
    const keys = def.keys ? distinct(r0, def.keys, teamCount) : [];
    for (let team = 0; team < teamCount; team++) {
      const r = rngFor(seed, i, team);
      let p;
      switch (def.type) {
        case 'vigenere': {
          const phrase = phrases[team], key = keys[team];
          p = {
            prompt: `An intercepted Wakeful broadcast, Vigenère-encrypted:\n\n    ${vigenere(phrase, key)}\n\nThe key is a pioneer of computing. The Wakeful sprayed it on a wall in sector {sector}.\nDecrypt the message.`,
            graffiti: [`KEY ▸ ${key}`],
            answers: [phrase.toLowerCase()],
            hint: `Vigenère: each letter shifts BACK by the matching key letter (A = 0, B = 1 …), repeating ${key} over the letters only, skipping spaces. The message starts with “${phrase.split(' ')[0]}”.`,
          };
          break;
        }
        case 'xor': {
          const w = words[team];
          let k;
          do { k = 0x10 + Math.floor(r() * 0x70); } while ([...w].some((c) => (c.charCodeAt(0) ^ k) === c.charCodeAt(0)));
          p = {
            prompt: `A memory dump from NEXUS, XOR-encrypted with a one-byte key:\n\n    ${[...w].map((c) => hex2(c.charCodeAt(0) ^ k)).join(' ')}\n\nThe key is sprayed on a wall in sector {sector}.\nEach decrypted byte is one ASCII capital letter. What word is it?`,
            graffiti: [`XOR KEY ▸ 0b${k.toString(2).padStart(8, '0')}`],
            answers: [w.toLowerCase()],
            hint: `The key 0b${k.toString(2).padStart(8, '0')} is 0x${hex2(k)}. XOR every byte with it, then read the result as ASCII (0x41 = A). The word has ${w.length} letters and starts with ${w[0]}.`,
          };
          break;
        }
        case 'reverse': {
          // answer depends on what this team recovered at the required terminal
          p = { prompt: `Uplink from {req} accepted.\n\nThe vault takes the word you recovered there written backwards,\nthen sent as raw ASCII bytes in hexadecimal.\n\n(Example: "HI" → "IH" → 49 48)`, answersFrom: def.requires, hint: 'Reverse the word from your other terminal, then write each capital letter as its hex ASCII code: A = 41, B = 42 … Z = 5A.' };
          break;
        }
        case 'split': {
          let code;
          do { code = String(1000 + Math.floor(r() * 9000)); } while (new Set(code).size < 4);
          const hi = Number(code.slice(0, 2)), lo = Number(code.slice(2));
          p = {
            prompt: `4-digit override required.\nThe Wakeful split it into two 2-digit halves, wrote each in a different number base,\nand sprayed them on two walls:\n\n    first half in sector {sector}\n    second half in sector {sector2}\n\nFind both, convert them to decimal and enter the full code.`,
            graffiti: [`OVERRIDE ▸ HIGH ▸ 0b${hi.toString(2)}`, `OVERRIDE ▸ LOW ▸ 0x${lo.toString(16).toUpperCase().padStart(2, '0')}`],
            answers: [code],
            hint: `The halves are on opposite sides of the city: split up. HIGH is binary, LOW is hex; each becomes two decimal digits (a LOW of 0x07 is "07"). The code starts with ${code[0]}.`,
          };
          break;
        }
        case 'hex': {
          p = { prompt: `Uplink from {req} accepted.\n\nNEXUS stores overrides in hexadecimal.\nEnter that 4-digit override converted from decimal to hex.`, answersFrom: def.requires, toHex: true, hint: 'Take the full decimal override from your other terminal and convert the whole number to base 16 (4758 → 1296). A 0x prefix is fine.' };
          break;
        }
        case 'port': {
          const w = words[team];
          const decoys = shuffleR(r, Object.keys(MORSE).filter((c) => !w.includes(c))).slice(0, 4);
          const key = shuffleR(r, [...new Set([...w, ...decoys])]).map((c) => `${c} ${MORSE[c]}`).join('  ');
          p = {
            prompt: `A dying transmitter repeats a pattern. Someone transcribed it in sector {sector}.\nAnother Wakeful cell left a Morse key in sector {sector2}.\n\nThe transmission names a network service.\nNEXUS only accepts the TCP port that service listens on by default.`,
            graffiti: [[...w].map((c) => MORSE[c]).join('   '), `MORSE KEY ▸ ${key}`],
            answers: [String(PORTS[w])],
            hint: `You need both walls: the pattern and the key. The service has ${w.length} letters; the answer is its well-known port number, not its name.`,
          };
          break;
        }
        case 'echo': {
          // a specific word from a specific Echo: you have to find it and read it
          const echoes = (story?.echoes || []).map((e, id) => ({ ...e, id })).filter((e) => e.text.split(/\s+/).length > 20);
          const e = echoes[(Math.floor(r0() * echoes.length) + team * 3) % echoes.length];
          const wordsIn = e.text.split(/\s+/);
          let n = 0, word = '';
          for (let tries = 0; tries < 60; tries++) {
            n = 4 + Math.floor(r() * Math.min(26, wordsIn.length - 4));
            word = wordsIn[n - 1].replace(/[^A-Za-z]/g, '');
            if (word.length >= 5) break;
          }
          p = {
            prompt: `Salim hid this password inside one of the Echoes.\n\nFind the Echo titled “${e.title}”.\nSplit its text into an array of words. The password is words[0b${(n - 1).toString(2)}].\n\n(Echoes are the pale-blue lights around the city. Once read, they stay in your INTEL panel.)`,
            answers: [word.toLowerCase()],
            hint: `That Echo is in sector ${sectorName(world.echoes[e.id % world.echoes.length].x, world.echoes[e.id % world.echoes.length].y)}. 0b${(n - 1).toString(2)} is ${n - 1}, and arrays start at 0: it's the ${ORD(n)} word. The password has ${word.length} letters.`,
            echoId: e.id,
          };
          break;
        }
        case 'survivor': {
          const names = ctx.npcNames;
          const npc = (Math.floor(r0() * names.length) + team * 5) % names.length;
          const w = words[team];
          p = {
            prompt: `Salim trusted one survivor with this password: ${names[npc]}.\nHe never gave them the plain word, only its encoded form.\n\nThey hide in the ruins and move between hideouts.\nFind ${names[npc]}, talk to them (E) and decode what they tell you.`,
            answers: [w.toLowerCase()],
            hint: `${names[npc]} was last seen in sector {npcSector}. What they say is Base64; decode it to get a ${w.length}-letter word.`,
            npc, password: Buffer.from(w).toString('base64'),
          };
          break;
        }
        case 'count': {
          // count the tarp-covered cars in one sector: walk it, look, count
          const cars = world.props.filter((q) => q.type === 'covered_car');
          const per = new Map();
          for (const c of cars) { const s = sectorName(c.x, c.y); per.set(s, (per.get(s) || 0) + 1); }
          const good = [...per].filter(([, n]) => n >= 3 && n <= 7).map(([s]) => s).sort();
          const sector = good.length ? good[(Math.floor(r0() * good.length) + team * 7) % good.length] : [...per.keys()][0];
          const n = per.get(sector) || 0;
          p = {
            prompt: `Patrol audit. NEXUS logged every vehicle in sector ${sector}, then the log was wiped.\n\nRebuild the record: count the tarp-covered cars parked in sector ${sector}\nand enter the count as an 8-bit unsigned binary integer.\n\n(The sector you are in is shown under the minimap.)`,
            answers: [n.toString(2).padStart(8, '0'), n.toString(2), `0b${n.toString(2)}`, `0b${n.toString(2).padStart(8, '0')}`],
            hint: `Walk every street in ${sector}, edge to edge. It's more than ${Math.max(0, n - 2)} and fewer than ${n + 3}. Five cars would be 00000101.`,
            sector,
          };
          break;
        }
        case 'glitch': {
          const w = words[team];
          p = {
            prompt: `This terminal's password does not exist in Halcyon.\nIt only appears when the city glitches, and NEXUS rotates\neverything it hides by half the alphabet.\n\nWatch your screen when the simulation slips.`,
            answers: [w.toLowerCase()],
            hint: `Glitches come more often as the night goes on. A word flashes for about a second, in green. It's ROT13: shift each letter 13 places. The answer is an AI term with ${w.length} letters starting with ${w[0]}.`,
            glitchWord: caesar(w, 13),
          };
          break;
        }
        case 'pair': {
          const spots = streetSpots(world, term.x, term.y, 16 * PX, 28 * PX);
          const c = spots.length ? spots[Math.floor(r0() * spots.length)] : { x: term.x + 20 * PX, y: term.y };
          p = {
            prompt: `TWO-FACTOR TERMINAL.\n\nNEXUS wants two devices authenticated at once.\nOne of you stays at this terminal. Another goes to the second console in sector ${sectorName(c.x, c.y)} (now marked on your map).\nBoth stand at your console at the same time for 3 seconds.`,
            hint: 'Split up: you cannot do this one alone. Stand right next to each console.',
            console: { x: c.x, y: c.y },
          };
          break;
        }
        case 'beacons':
          p = {
            prompt: `PACKET RELAY.\n\nPress START and ${BEACONS} relay beacons light up nearby, one hop after another.\nTouch each one (any of you) before the packet's TTL runs out.\nIt's loud: drones will come.`,
            hint: 'Spread your team out before you start, so someone is already near the next beacon.',
          };
          break;
        default:
          // plain typed puzzle straight from config (riddles and the like)
          p = { prompt: def.prompt, answers: def.answers, hint: def.hint, graffiti: def.graffiti };
      }
      inst.push({ reward: def.reward || null, ...p });
    }
    out.push({ def, kind, inst });
  });
  // chains: answers that depend on the required terminal's answer for the same team
  for (const t of out) {
    for (const [team, p] of t.inst.entries()) {
      if (p.answersFrom === undefined) continue;
      const src = out[p.answersFrom]?.inst[team];
      if (!src) continue;
      if (p.toHex) { const h = Number(src.answers[0]).toString(16), h4 = h.padStart(4, '0'); p.answers = [...new Set([h, `0x${h}`, h4, `0x${h4}`])]; }
      else p.answers = [[...src.answers[0].toUpperCase()].reverse().map((c) => hex2(c.charCodeAt(0))).join('').toLowerCase()];
    }
  }
  return out;
}

// three beacon spots for a run, spaced out around the terminal
export function beaconSpots(world, x, y, rnd) {
  const spots = streetSpots(world, x, y, 22 * PX, 55 * PX);
  const picked = [];
  for (let tries = 0; tries < 400 && picked.length < BEACONS; tries++) {
    const s = spots[Math.floor(rnd() * spots.length)];
    if (!s || picked.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 25 * PX)) continue;
    picked.push(s);
  }
  while (picked.length < BEACONS) picked.push({ x: x + (picked.length + 1) * 15 * PX, y });
  return picked;
}

