Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
// packages/core/src/platform/crypto.ts
var K = new Uint32Array([
	0x428a2f98,
	0x71374491,
	0xb5c0fbcf,
	0xe9b5dba5,
	961987163,
	0x59f111f1,
	0x923f82a4,
	0xab1c5ed5,
	0xd807aa98,
	310598401,
	607225278,
	0x550c7dc3,
	0x72be5d74,
	0x80deb1fe,
	0x9bdc06a7,
	0xc19bf174,
	0xe49b69c1,
	0xefbe4786,
	0xfc19dc6,
	604807628,
	770255983,
	0x4a7484aa,
	0x5cb0a9dc,
	0x76f988da,
	0x983e5152,
	0xa831c66d,
	0xb00327c8,
	0xbf597fc7,
	0xc6e00bf3,
	0xd5a79147,
	0x6ca6351,
	338241895,
	666307205,
	773529912,
	0x4d2c6dfc,
	0x53380d13,
	0x650a7354,
	0x766a0abb,
	0x81c2c92e,
	0x92722c85,
	0xa2bfe8a1,
	0xa81a664b,
	0xc24b8b70,
	0xc76c51a3,
	0xd192e819,
	0xd6990624,
	0xf40e3585,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	0x4ed8aa4a,
	0x5b9cca4f,
	0x682e6ff3,
	0x748f82ee,
	0x78a5636f,
	0x84c87814,
	0x8cc70208,
	0x90befffa,
	0xa4506ceb,
	0xbef9a3f7,
	0xc67178f2
]);
var rotr = (x, n) => x >>> n | x << 32 - n;
/** Pure-JS FIPS 180-4 SHA-256 digest of `data`, returning 32 bytes. */
function sha256(data) {
	const len = data.length;
	const bitLenHi = Math.floor(len / 536870912);
	const bitLenLo = len << 3 >>> 0;
	const paddedLen = Math.ceil((len + 9) / 64) * 64;
	const padded = new Uint8Array(paddedLen);
	padded.set(data);
	padded[len] = 128;
	const view = new DataView(padded.buffer);
	view.setUint32(paddedLen - 8, bitLenHi, false);
	view.setUint32(paddedLen - 4, bitLenLo, false);
	let h0 = 0x6a09e667;
	let h1 = 0xbb67ae85;
	let h2 = 0x3c6ef372;
	let h3 = 0xa54ff53a;
	let h4 = 0x510e527f;
	let h5 = 0x9b05688c;
	let h6 = 528734635;
	let h7 = 0x5be0cd19;
	const w = /* @__PURE__ */ new Uint32Array(64);
	for (let offset = 0; offset < paddedLen; offset += 64) {
		for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
		for (let i = 16; i < 64; i++) {
			const w15 = w[i - 15];
			const w2 = w[i - 2];
			const s0 = rotr(w15, 7) ^ rotr(w15, 18) ^ w15 >>> 3;
			const s1 = rotr(w2, 17) ^ rotr(w2, 19) ^ w2 >>> 10;
			w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
		}
		let a = h0;
		let b = h1;
		let c = h2;
		let d = h3;
		let e = h4;
		let f = h5;
		let g = h6;
		let h = h7;
		for (let i = 0; i < 64; i++) {
			const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
			const ch = e & f ^ ~e & g;
			const temp1 = h + S1 + ch + K[i] + w[i] >>> 0;
			const temp2 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + (a & b ^ a & c ^ b & c) >>> 0;
			h = g;
			g = f;
			f = e;
			e = d + temp1 >>> 0;
			d = c;
			c = b;
			b = a;
			a = temp1 + temp2 >>> 0;
		}
		h0 = h0 + a >>> 0;
		h1 = h1 + b >>> 0;
		h2 = h2 + c >>> 0;
		h3 = h3 + d >>> 0;
		h4 = h4 + e >>> 0;
		h5 = h5 + f >>> 0;
		h6 = h6 + g >>> 0;
		h7 = h7 + h >>> 0;
	}
	const out = /* @__PURE__ */ new Uint8Array(32);
	const outView = new DataView(out.buffer);
	outView.setUint32(0, h0, false);
	outView.setUint32(4, h1, false);
	outView.setUint32(8, h2, false);
	outView.setUint32(12, h3, false);
	outView.setUint32(16, h4, false);
	outView.setUint32(20, h5, false);
	outView.setUint32(24, h6, false);
	outView.setUint32(28, h7, false);
	return out;
}
var fallbackCounter = 0;
/**
* Returns `length` random bytes. Uses `globalThis.crypto.getRandomValues` when available
* (browsers, Node, modern runtimes), and falls back to a SHA-256-mixed PRNG on runtimes
* such as older WeChat Mini Program environments that omit `globalThis.crypto`.
*/
function randomBytes(length) {
	var _g$crypto;
	const out = new Uint8Array(length);
	const g = globalThis;
	if ((_g$crypto = g.crypto) === null || _g$crypto === void 0 ? void 0 : _g$crypto.getRandomValues) {
		g.crypto.getRandomValues(out);
		return out;
	}
	let offset = 0;
	while (offset < length) {
		fallbackCounter++;
		const seed = `${Date.now()}:${fallbackCounter}:${Math.random()}:${Math.random()}`;
		const seedBytes = new Uint8Array(seed.length);
		for (let i = 0; i < seed.length; i++) seedBytes[i] = seed.charCodeAt(i) & 255;
		const block = sha256(seedBytes);
		const take = Math.min(block.length, length - offset);
		out.set(block.subarray(0, take), offset);
		offset += take;
	}
	return out;
}
// packages/core/src/platform/encoding.ts
/** WHATWG Windows-1252 mapping for bytes 0x80..0x9F. All other bytes map 1:1 to Unicode scalar values. */
var CP1252_80_9F = [
	8364,
	129,
	8218,
	402,
	8222,
	8230,
	8224,
	8225,
	710,
	8240,
	352,
	8249,
	338,
	141,
	381,
	143,
	144,
	8216,
	8217,
	8220,
	8221,
	8226,
	8211,
	8212,
	732,
	8482,
	353,
	8250,
	339,
	157,
	382,
	376
];
/** Encodes a JavaScript string to UTF-8 bytes, matching WHATWG `TextEncoder.encode`. */
function encodeUtf8(text) {
	const out = [];
	for (let i = 0; i < text.length; i++) {
		let cp = text.charCodeAt(i);
		if (cp >= 55296 && cp <= 56319) {
			const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
			if (next >= 56320 && next <= 57343) {
				cp = 65536 + (cp - 55296 << 10) + (next - 56320);
				i++;
			} else cp = 65533;
		} else if (cp >= 56320 && cp <= 57343) cp = 65533;
		if (cp < 128) out.push(cp);
		else if (cp < 2048) out.push(192 | cp >> 6, 128 | cp & 63);
		else if (cp < 65536) out.push(224 | cp >> 12, 128 | cp >> 6 & 63, 128 | cp & 63);
		else out.push(240 | cp >> 18, 128 | cp >> 12 & 63, 128 | cp >> 6 & 63, 128 | cp & 63);
	}
	return new Uint8Array(out);
}
/**
* Decodes strict UTF-8 bytes without stripping a BOM, matching
* `new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)`.
* Throws a TypeError on any invalid byte sequence.
*/
function decodeUtf8Fatal(bytes) {
	const chunks = [];
	let cur = "";
	const flush = () => {
		if (cur.length > 0) {
			chunks.push(cur);
			cur = "";
		}
	};
	for (let i = 0; i < bytes.length;) {
		const b0 = bytes[i++];
		if (b0 < 128) cur += String.fromCharCode(b0);
		else if (b0 >= 194 && b0 <= 223) {
			if (i >= bytes.length) throw new TypeError("Truncated 2-byte UTF-8 sequence");
			const b1 = bytes[i++];
			if ((b1 & 192) !== 128) throw new TypeError("Invalid UTF-8 continuation byte");
			cur += String.fromCharCode((b0 & 31) << 6 | b1 & 63);
		} else if (b0 >= 224 && b0 <= 239) {
			if (i + 1 >= bytes.length) throw new TypeError("Truncated 3-byte UTF-8 sequence");
			const b1 = bytes[i++];
			const b2 = bytes[i++];
			if (b1 < (b0 === 224 ? 160 : 128) || b1 > (b0 === 237 ? 159 : 191) || (b2 & 192) !== 128) throw new TypeError("Invalid 3-byte UTF-8 sequence");
			cur += String.fromCharCode((b0 & 15) << 12 | (b1 & 63) << 6 | b2 & 63);
		} else if (b0 >= 240 && b0 <= 244) {
			if (i + 2 >= bytes.length) throw new TypeError("Truncated 4-byte UTF-8 sequence");
			const b1 = bytes[i++];
			const b2 = bytes[i++];
			const b3 = bytes[i++];
			if (b1 < (b0 === 240 ? 144 : 128) || b1 > (b0 === 244 ? 143 : 191) || (b2 & 192) !== 128 || (b3 & 192) !== 128) throw new TypeError("Invalid 4-byte UTF-8 sequence");
			const cp = ((b0 & 7) << 18 | (b1 & 63) << 12 | (b2 & 63) << 6 | b3 & 63) - 65536;
			cur += String.fromCharCode(55296 + (cp >> 10), 56320 + (cp & 1023));
		} else throw new TypeError(`Invalid UTF-8 lead byte 0x${b0.toString(16)}`);
		if (cur.length >= 4096) flush();
	}
	flush();
	return chunks.join("");
}
/** Decodes Windows-1252 bytes, matching `new TextDecoder('windows-1252').decode(bytes)`. */
function decodeWindows1252(bytes) {
	const chunks = [];
	let cur = "";
	for (let i = 0; i < bytes.length; i++) {
		const b = bytes[i];
		const cp = b >= 128 && b <= 159 ? CP1252_80_9F[b - 128] : b;
		cur += String.fromCharCode(cp);
		if (cur.length >= 4096) {
			chunks.push(cur);
			cur = "";
		}
	}
	if (cur.length > 0) chunks.push(cur);
	return chunks.join("");
}
// packages/core/src/domain/ids.ts
var CROCKFORD = "0123456789abcdefghjkmnpqrstvwxyz";
/** Random lowercase Crockford base32 string of `length` characters. */
function randomBase32(length) {
	const bytes = randomBytes(length);
	let out = "";
	for (const b of bytes) out += CROCKFORD[b & 31];
	return out;
}
/** Encodes bytes as lowercase Crockford base32, 5 bits per character. */
function base32(bytes) {
	let out = "";
	let buffer = 0;
	let bits = 0;
	for (const b of bytes) {
		buffer = buffer << 8 | b;
		bits += 8;
		while (bits >= 5) {
			bits -= 5;
			out += CROCKFORD[buffer >> bits & 31];
		}
	}
	if (bits > 0) out += CROCKFORD[buffer << 5 - bits & 31];
	return out;
}
var newEntryId = () => `e${randomBase32(12)}`;
var newRevisionId = () => `r${randomBase32(16)}`;
var newDeviceId = () => `d${randomBase32(10)}`;
var newRoutineId = () => `rt${randomBase32(10)}`;
/**
* An EntryId derived from `text` with 64-bit FNV-1a. Two devices that import the same
* spreadsheet row derive the same id, so the row becomes one Entry.
* Uses 32-bit arithmetic (no BigInt) so older mobile JS engines compute the exact same id.
*/
function entryIdFromText(text) {
	let hi = 0xcbf29ce4;
	let lo = 0x84222325;
	for (const byte of encodeUtf8(text)) {
		lo = (lo ^ byte) >>> 0;
		const loProd = lo * 435;
		const carry = Math.floor(loProd / 4294967296);
		hi = Math.imul(hi, 435) + carry + (lo << 8 >>> 0) >>> 0;
		lo = loProd >>> 0;
	}
	const bytes = /* @__PURE__ */ new Uint8Array(8);
	bytes[0] = hi >>> 24 & 255;
	bytes[1] = hi >>> 16 & 255;
	bytes[2] = hi >>> 8 & 255;
	bytes[3] = hi & 255;
	bytes[4] = lo >>> 24 & 255;
	bytes[5] = lo >>> 16 & 255;
	bytes[6] = lo >>> 8 & 255;
	bytes[7] = lo & 255;
	return `e${base32(bytes).slice(0, 12)}`;
}
var isEntryId = (s) => /^e[0-9a-hjkmnp-tv-z]{12}$/.test(s);
var isRevisionId = (s) => /^r[0-9a-hjkmnp-tv-z]{16}$/.test(s);
var isDeviceId = (s) => /^d[0-9a-hjkmnp-tv-z]{10}$/.test(s);
function measureKey(practiceId, measureId, stepId) {
	return stepId ? `${practiceId}/${stepId}/${measureId}` : `${practiceId}/${measureId}`;
}
// packages/core/src/domain/catalog.ts
var count = (id, unit, def, extra = {}) => ({
	kind: "count",
	id,
	unit,
	default: def,
	...extra.allowed ? { allowed: extra.allowed } : {},
	...extra.multiplies ? { multiplies: extra.multiplies } : {}
});
var done = () => ({
	kind: "done",
	id: "done",
	default: 1
});
var step = (id, name, measures, hint) => ({
	id,
	name,
	measures,
	...hint ? { hint } : {}
});
var practice = (id, groupId, name, measures, steps = []) => ({
	id,
	groupId,
	name,
	measures,
	steps
});
var HATHA = "hatha-yoga";
var KRIYAS = "kriyas-and-meditations";
var practices = [
	practice("upa-yoga", HATHA, "Upa Yoga", [count("minutes", "minutes", 5)]),
	practice("yoga-namaskar", HATHA, "Yoga Namaskar", [count("cycles", "cycles", 3)]),
	practice("surya-kriya", HATHA, "Surya Kriya", [count("cycles", "cycles", 1)]),
	practice("surya-shakti", HATHA, "Surya Shakti", [], [step("slow", "Slow", [count("cycles", "cycles", 3)], "Warm-up: 3 slow Cycles, or 1 Surya Kriya first"), step("fast", "Fast", [count("cycles", "cycles", 0)])]),
	practice("angamardana", HATHA, "Angamardana", [count("minutes", "minutes", 30)]),
	practice("yogasanas", HATHA, "Yogasanas", [count("postures", "postures", 65), count("seconds", "seconds", 15, { multiplies: "postures" })]),
	practice("bhuta-shuddhi", HATHA, "Bhuta Shuddhi", [count("times", "times", 1)]),
	practice("shambhavi", KRIYAS, "Shambhavi Mahamudra Kriya", [count("times", "times", 1)]),
	practice("sck", KRIYAS, "Shakti Chalana Kriya", [], [
		step("nadha", "Nadha Kriya", [done()]),
		step("mudra", "Mudra Kriya", [done()]),
		step("sukha-pranayama", "Sukha Pranayama", [done()]),
		step("mahath-prana", "Mahath Prana Kriya", [count("repetitions", "repetitions", 15)], "Always 3 Cycles"),
		step("swana", "Swana Kriya", [count("repetitions", "repetitions", 15)]),
		step("kaka", "Kaka Kriya", [count("repetitions", "repetitions", 15)]),
		step("naga", "Naga Kriya", [count("repetitions", "repetitions", 8, { allowed: [
			4,
			6,
			8
		] })], "1 Cycle"),
		step("pancha-sahitha", "Pancha Sahitha Kriya", [done()])
	]),
	practice("shoonya", KRIYAS, "Shoonya Meditation", [count("minutes", "minutes", 15)]),
	practice("isha-kriya", KRIYAS, "Isha Kriya", [count("times", "times", 1)])
];
/** Every MeasureKey of a Practice, Steps in order, as the Log CSV names its columns. */
function practiceMeasureKeys(p) {
	return [...p.measures.map((m) => measureKey(p.id, m.id)), ...p.steps.flatMap((s) => s.measures.map((m) => measureKey(p.id, m.id, s.id)))];
}
var SEED_CATALOG = {
	groups: [{
		id: HATHA,
		name: "Hatha Yoga"
	}, {
		id: KRIYAS,
		name: "Kriyas and meditations"
	}],
	practices,
	measureKeys: practices.flatMap(practiceMeasureKeys)
};
var SEED_CONFIG = {
	v: 1,
	catalog: SEED_CATALOG,
	routines: []
};
function findPractice(catalog, id) {
	return catalog.practices.find((p) => p.id === id);
}
/** The Default values that pre-fill a new Entry for a Practice. Hidden Steps are left out. */
function defaultValues(p) {
	const values = {};
	for (const m of p.measures) values[measureKey(p.id, m.id)] = m.default;
	for (const s of p.steps) {
		if (s.hidden) continue;
		for (const m of s.measures) values[measureKey(p.id, m.id, s.id)] = m.default;
	}
	return values;
}
/**
* Total minutes of one Entry, or null when its Practice records no time.
* Minutes measures add up. A seconds measure that `multiplies` another measure
* counts once per unit of it, so Yogasanas is postures x seconds. When the measure it
* multiplies was not recorded, the hold time adds nothing: a missing value is not 0.
*/
function entryMinutes(entry, catalog) {
	const p = findPractice(catalog, entry.practiceId);
	if (!p) return null;
	let minutes = null;
	const add = (n) => {
		var _minutes;
		return minutes = ((_minutes = minutes) !== null && _minutes !== void 0 ? _minutes : 0) + n;
	};
	const visit = (measures, stepId) => {
		for (const m of measures) {
			if (m.kind !== "count") continue;
			const value = entry.values[measureKey(p.id, m.id, stepId)];
			if (value === void 0) continue;
			if (m.unit === "minutes") add(value);
			if (m.unit === "seconds") {
				const times = m.multiplies ? entry.values[measureKey(p.id, m.multiplies, stepId)] : 1;
				if (times !== void 0) add(value * times / 60);
			}
		}
	};
	visit(p.measures);
	for (const s of p.steps) visit(s.measures, s.id);
	return minutes;
}
/**
* Practices offered for a new Entry or Routine: neither the Practice nor its Group is hidden.
* `keep`, the Practice the Entry or Routine already has, stays in the list even when hidden.
*/
function pickablePractices(catalog, keep) {
	const hiddenGroups = new Set(catalog.groups.filter((g) => g.hidden).map((g) => g.id));
	return catalog.practices.filter((p) => p.id === keep || !p.hidden && !hiddenGroups.has(p.groupId));
}
// packages/core/src/domain/entries.ts
/**
* The one stored form of a note: Unicode NFC with LF line ends. Every write and every parse
* uses it, so each device holds the same bytes for a Revision whatever keyboard typed it.
*/
function normalizeNote(note) {
	return note.normalize("NFC").replace(/\r\n?/g, "\n");
}
function sameValues(a, b) {
	const aKeys = Object.keys(a);
	if (aKeys.length !== Object.keys(b).length) return false;
	return aKeys.every((k) => k in b && a[k] === b[k]);
}
/** True when two Revisions show the Practitioner the same Entry. All deletes are equal. */
function sameContent(a, b) {
	if (a.deleted && b.deleted) return true;
	return a.deleted === b.deleted && a.practiceId === b.practiceId && a.performedAt === b.performedAt && normalizeNote(a.note) === normalizeNote(b.note) && sameValues(a.values, b.values);
}
/**
* ADR 0001 merge step 2: for each Entry, the Revision with the latest
* `recordedAt` wins, and a tie goes to the larger `revisionId`.
* Returns the winning Revision of every Entry, deleted ones included.
*/
function winningRevisions(revisions) {
	const winners = /* @__PURE__ */ new Map();
	for (const r of revisions) {
		const current = winners.get(r.entryId);
		if (!current || beats(r, current)) winners.set(r.entryId, r);
	}
	return winners;
}
/** True when `a` sorts after `b` in Revision order. */
function beats(a, b) {
	if (a.recordedAt !== b.recordedAt) return a.recordedAt > b.recordedAt;
	return a.revisionId > b.revisionId;
}
/** Extracts and sorts live Entries from an already-computed map of winning Revisions. */
function entriesFromWinners(winners) {
	const out = [];
	for (const r of winners.values()) if (!r.deleted) out.push(r);
	return out.sort((a, b) => instant(a.performedAt) - instant(b.performedAt));
}
/** The live Entries: winning Revisions that are not deletes, sorted by `performedAt`. */
function currentEntries(revisions) {
	return entriesFromWinners(winningRevisions(revisions));
}
/**
* Entries grouped by the local date each counts toward, newest date first, and newest
* first within a date. Entries in different offsets can sort by instant across a date,
* so the grouping never depends on neighbours.
*/
function entriesByDay(entries) {
	const byDay = /* @__PURE__ */ new Map();
	for (const entry of entries) {
		var _byDay$get;
		const day = localDate(entry.performedAt);
		byDay.set(day, [...(_byDay$get = byDay.get(day)) !== null && _byDay$get !== void 0 ? _byDay$get : [], entry]);
	}
	return [...byDay].sort(([a], [b]) => a < b ? 1 : a > b ? -1 : 0).map(([day, list]) => ({
		day,
		entries: list.sort((a, b) => instant(b.performedAt) - instant(a.performedAt))
	}));
}
/** The calendar date an Entry counts toward: the date in its own recorded offset. */
function localDate(t) {
	return t.slice(0, 10);
}
/** Milliseconds since the epoch for a local time with offset. */
function instant(t) {
	return Date.parse(t);
}
/** Formats `d` as a LocalDateTime in the runtime's current offset, to the second. */
function toLocalDateTime(d) {
	const pad = (n) => String(Math.abs(n)).padStart(2, "0");
	const offsetMin = -d.getTimezoneOffset();
	const sign = offsetMin >= 0 ? "+" : "-";
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.trunc(offsetMin / 60))}:${pad(offsetMin % 60)}`;
}
/** Today's date in the runtime's current offset. */
function today(now = /* @__PURE__ */ new Date()) {
	return localDate(toLocalDateTime(now));
}
/** ISO 8601 week of a date, such as `2026-W50`. Weeks start on Monday. */
function isoWeek(day) {
	const [y, m, d] = day.split("-").map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	const weekday = date.getUTCDay() || 7;
	date.setUTCDate(date.getUTCDate() + 4 - weekday);
	const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
	const week = Math.ceil(((date.getTime() - yearStart) / 864e5 + 1) / 7);
	return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}
// packages/core/src/domain/routines.ts
/** True when the Routine counts on `day`: since <= day and, if it has ended, day <= until. */
var isCurrentOn = (routine, day) => routine.since <= day && (routine.until === void 0 || day <= routine.until);
/**
* Ends the Routine `id` on `today`, the last day it counts. A Routine that starts after today
* has counted nothing and cannot end before it starts, so it is removed.
*/
function endRoutine(routines, id, today) {
	return routines.flatMap((r) => {
		if (r.id !== id) return [r];
		if (r.until !== void 0 && r.until <= today) return [r];
		return r.since > today ? [] : [{
			...r,
			until: today
		}];
	});
}
/**
* False while another Routine of the same Practice runs today or later, so turning an ended
* Routine back on never makes two Routines count the same days.
*/
function canTurnBackOn(routines, id, today) {
	const ended = routines.find((r) => r.id === id);
	if (!ended || ended.until === void 0) return false;
	return !routines.some((r) => r.id !== id && r.practiceId === ended.practiceId && (r.until === void 0 || r.until >= today));
}
/**
* Turns the ended Routine `id` back on from `today`. When it still counts today, it loses `until`,
* so today is not counted twice. Otherwise it stays as it is and a new Routine with the same
* Practice, timesPerDay, and Mandala starts today.
*/
function turnRoutineBackOn(routines, id, today) {
	const ended = routines.find((r) => r.id === id);
	if (!ended || ended.until === void 0 || !canTurnBackOn(routines, id, today)) return [...routines];
	if (ended.until >= today) return routines.map((r) => {
		if (r.id !== id) return r;
		const { until: _, ...running } = r;
		return running;
	});
	const { practiceId, timesPerDay, mandala } = ended;
	return [...routines, {
		id: newRoutineId(),
		practiceId,
		timesPerDay,
		since: today,
		...mandala ? { mandala } : {}
	}];
}
// packages/core/src/i18n/en.ts
var WEEKDAYS_SHORT$1 = [
	"Sun",
	"Mon",
	"Tue",
	"Wed",
	"Thu",
	"Fri",
	"Sat"
];
var WEEKDAYS_LONG$1 = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday"
];
var MONTHS_SHORT$1 = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec"
];
var MONTHS_LONG$1 = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December"
];
var UNIT_WORDS$1 = {
	cycles: ["cycle", "cycles"],
	repetitions: ["repetition", "repetitions"],
	times: ["time", "times"],
	minutes: ["min", "min"],
	seconds: ["s", "s"],
	postures: ["posture", "postures"]
};
var pluralEn = (n, word, pluralWord = `${word}s`) => `${n} ${n === 1 ? word : pluralWord}`;
var TAB_LABELS$1 = {
	today: "Today",
	history: "History",
	stats: "Stats",
	sync: "Sync",
	settings: "Settings"
};
var EN_MESSAGES = {
	locale: "en",
	localeName: "English",
	appName: "Practice tracking",
	appShortName: "Practice",
	tabs: TAB_LABELS$1,
	nav: {
		screensLabel: "Screens",
		alertsToReview: (count) => `${count} to review`,
		logAPracticeTitle: "Log a Practice",
		pageTitle: (tab) => `${TAB_LABELS$1[tab]} · Practice tracking`
	},
	common: {
		back: "Back",
		cancel: "Cancel",
		close: "Close",
		save: "Save",
		delete: "Delete",
		edit: "Edit",
		remove: "Remove",
		undo: "Undo",
		dismiss: "Dismiss",
		reload: "Reload",
		newTag: "New",
		hiddenTag: "Hidden",
		currentTag: "Current",
		done: "Done",
		notDone: "not done",
		deleted: "Deleted",
		live: "live",
		restored: "Restored",
		anyPlaceholder: "any",
		couldNotAction: (label) => `Could not ${label.toLowerCase()}`,
		couldNotSave: "Could not save",
		exportFailed: "Export failed",
		language: "Language",
		languageDescription: "Applies only on this device. Your Log and Config stay compatible across languages.",
		english: "English",
		chinese: "中文",
		theme: "Theme",
		themeSystem: "System",
		themeLight: "Light",
		themeDark: "Dark",
		clear: "Clear",
		showAllCount: (count) => `Show all ${count}`,
		showLess: "Show less"
	},
	boot: {
		openingLog: "Opening your Log",
		couldNotOpenTitle: "Could not open your Log",
		couldNotOpenHint: "This app keeps your Log in this browser's storage. Private browsing or blocked site data can stop it from opening.",
		somethingWrongTitle: "Something went wrong",
		somethingWrongHint: "Your Log is safe in this browser. Reload to try again."
	},
	nameDevice: {
		title: "Name this device",
		lede: "Every Entry you log records which device wrote it. When you import a Log from your other devices, the name tells phone from laptop.",
		deviceNameLabel: "Device name",
		placeholder: "phone",
		startLogging: "Start logging",
		rename: "Rename",
		renamedToast: "Device renamed",
		saveFailedToast: "Could not save the device name",
		footerWeb: "Your Log stays in this browser. Nothing is sent anywhere.",
		footerMini: "Your Log stays on this device in WeChat local storage. Nothing is sent to any server.",
		suggestions: [
			"phone",
			"laptop",
			"tablet"
		]
	},
	today: {
		conflictBadge: (count) => pluralEn(count, "Conflict"),
		duplicateBadge: (count) => pluralEn(count, "likely duplicate"),
		exportPromptBodyWeb: "Only an exported file protects your Log if this browser's data is cleared.",
		exportPromptBodyMini: "Only an exported file protects your Log if WeChat mini-program data is cleared.",
		exportLogCsv: "Export Log CSV",
		routinesSection: "Routines",
		noRoutinesBefore: "No Routines yet. ",
		addRoutineLink: "Add a Routine",
		noRoutinesAfter: " to see what is left today.",
		noRoutineTodayBefore: "No Routine runs today. ",
		turnBackOnOrAddLink: "Turn one back on or add one",
		noRoutineTodayAfter: " in Settings.",
		routineProgress: (done, target) => `${done} of ${target}`,
		routineOpenFormAria: (name, done, target) => `${name}, ${done} of ${target}. Open the form`,
		routineQuickLogAria: (name) => `Log ${name} now with Defaults`,
		logAction: "Log",
		logAPracticeSection: "Log a Practice",
		loggedToast: (name) => `Logged ${name}`,
		couldNotLogToast: (name) => `Could not log ${name}`,
		syncLink: "Sync",
		prevDayAria: "Previous day",
		nextDayAria: "Next day",
		pickDateAria: "Jump to date",
		backToToday: "Back to Today",
		viewingPastBanner: (dayLabel) => `Logging for ${dayLabel}`,
		loggedTodaySection: "Logged today",
		loggedOnDaySection: (dayLabel) => `Logged on ${dayLabel}`,
		logPastEntriesLink: "Log past Entries",
		summaryEntries: (count) => pluralEn(count, "Entry", "Entries"),
		summaryRoutines: (done, total) => `${done} of ${total} Routines`,
		loggedOnDayToast: (name, dayLabel) => `Logged ${name} for ${dayLabel}`,
		viewHistoryLink: "History"
	},
	entryForm: {
		entryTitle: "Entry",
		newEntryTitle: "New Entry",
		editEntryTitle: "Edit Entry",
		missingEntry: "This Entry was deleted or is not on this device.",
		missingPractice: "This Practice is not in your Catalog.",
		unknownPracticeNotice: (practiceId) => `The Practice "${practiceId}" is not in this device's Catalog. Import the Config from the device that added it to edit this Entry.`,
		practiceLabel: "Practice",
		doneAtLabel: "Done at",
		dateLabel: "Date",
		timeLabel: "Time",
		hourLabel: "Hour",
		minuteLabel: "Minute",
		noteLabel: "Note",
		notePlaceholder: "Optional note",
		totalLabel: (formattedMinutes) => `Total ${formattedMinutes}`,
		saveEntry: "Save Entry",
		saveChanges: "Save changes",
		savedToast: (name) => `Saved ${name}`,
		loggedToast: (name) => `Logged ${name}`,
		deletedToast: (name) => `Deleted ${name}`,
		invalidDateError: "Enter the date and time you did the Practice.",
		outsideAllowedHint: (value, allowed) => `${value} is not one of the allowed values now (${allowed.join(", ")}).`,
		stepperOneLess: (label) => `${label}: one less`,
		stepperOneMore: (label) => `${label}: one more`,
		warmupWarning: (slowCycles) => `Do ${slowCycles} slow Cycles or 1 Surya Kriya before fast Surya Shakti.`,
		logPastTitle: "Log past Entries",
		modeSingle: "Single Entry",
		modeBatch: "Multiple days",
		quickToday: "Today",
		quickYesterday: "Yesterday",
		quickDaysAgo: (n) => `${n} days ago`,
		timeMorning: "Morning",
		timeNoon: "Noon",
		timeEvening: "Evening",
		timeNow: "Now",
		pastDateBadge: (rel) => `Backdating: ${rel}`,
		futureDateNotice: "This date is in the future.",
		saveAndAddAnother: "Save & add another",
		sessionsPerDayLabel: "Sessions per day",
		sessionTimeLabel: (n) => n === 1 ? "Session 1" : `Session ${n}`,
		selectDatesLabel: "Select dates",
		prevMonthAria: "Previous month",
		nextMonthAria: "Next month",
		weekdaysNarrow: [
			"M",
			"T",
			"W",
			"T",
			"F",
			"S",
			"S"
		],
		quickLast7: "Last 7 days",
		quickMissed7: "Missed (7d)",
		quickLast30: "Last 30 days",
		rangeFromLabel: "From",
		rangeToLabel: "To",
		selectRangeButton: "Select range",
		batchSummary: (entryCount, dayCount, rangeText) => `Will add ${pluralEn(entryCount, "Entry", "Entries")} across ${pluralEn(dayCount, "day")} (${rangeText})`,
		batchExistingOverlap: (dayCount) => `${pluralEn(dayCount, "selected day")} already ${dayCount === 1 ? "has" : "have"} this Practice logged.`,
		batchSubmit: (entryCount) => entryCount > 0 ? `Add ${pluralEn(entryCount, "Entry", "Entries")}` : "Select dates",
		batchEmptyHint: "Tap dates on the calendar or pick a quick range above.",
		batchInvalidTimesError: (count, sample) => count === 1 ? `${sample} does not exist on that day due to a clock change. Pick another time.` : `${count} chosen times do not exist on those days (such as ${sample}). Pick another time.`,
		batchAddedToast: (entryCount, name) => `Added ${pluralEn(entryCount, "Entry", "Entries")} of ${name}`,
		calendarLegendExisting: "Already logged",
		calendarLegendSelected: "Selected",
		loggedMeta: (device, time) => `Recorded on ${device} · ${time}`
	},
	history: {
		title: "History",
		entryCount: (count) => pluralEn(count, "Entry", "Entries"),
		empty: "Entries you log appear here, newest first.",
		today: "Today",
		yesterday: "Yesterday",
		logPastButton: "Log past",
		addOnDayAria: (dayLabel) => `Log an Entry on ${dayLabel}`,
		searchPlaceholder: "Search Practices, notes, or dates...",
		filterAll: "All",
		showingFiltered: (shown, total) => `Showing ${shown} of ${total}`,
		noFilterMatches: "No Entries match your search or filter.",
		clearFilters: "Clear filters",
		daysCount: (count) => pluralEn(count, "day")
	},
	stats: {
		title: "Stats",
		mandalasSection: "Mandalas",
		mandalaProgressAria: (name) => `${name} Mandala, days met`,
		mandalaSub: (met, startDate, timesPerDay) => `${pluralEn(met, "day")} met since ${startDate}, ${timesPerDay} a day`,
		streaksSection: "Streaks",
		streaksEmpty: "A Streak counts the days in a row, ending today, with at least one Entry of a Practice.",
		streakDayUnit: (days) => days === 1 ? "day" : "days",
		lastWeeksSection: (weeks) => `Last ${weeks} weeks`,
		heatmapWeekdays: [
			"Mon",
			"",
			"Wed",
			"",
			"Fri",
			"",
			""
		],
		heatmapAria: (weeks, activeDays, hasRoutines, fullDays) => `Last ${weeks} weeks: ${pluralEn(activeDays, "day")} with Entries${hasRoutines ? `, ${pluralEn(fullDays, "day")} with every Routine met` : ""}.`,
		heatmapCellNoRoutines: (day, entryCount) => `${day}: ${pluralEn(entryCount, "Entry", "Entries")}, no Routines`,
		heatmapCellAllMet: (day, entryCount) => `${day}: all Routines met, ${pluralEn(entryCount, "Entry", "Entries")}`,
		heatmapCellPartial: (day, pct, entryCount) => `${day}: ${pct}% of Routines met, ${pluralEn(entryCount, "Entry", "Entries")}`,
		heatmapLess: "Less",
		heatmapMore: "More",
		heatmapFootnoteWithRoutines: "Color shows the share of Routines met each day. Days without a Routine show how many Entries you logged.",
		heatmapFootnoteWithoutRoutines: "Color shows how many Entries you logged each day. Add a Routine to see the share met instead.",
		totalsSection: "Totals",
		totalsByAria: "Totals by",
		week: "Week",
		month: "Month",
		prevPeriod: (by) => `Previous ${by}`,
		nextPeriod: (by) => `Next ${by}`,
		totalsEmptyPeriod: (period) => `No Entries in ${period}.`,
		totalsEmptyAll: "Totals appear once you log Entries.",
		totalEntries: (count) => pluralEn(count, "Entry", "Entries"),
		totalMinutesShort: (minutes) => `${Math.round(minutes)} min`,
		doneCount: (sum) => `${sum} done`,
		overviewEntries: "Entries",
		overviewActiveDays: "Active days",
		overviewTime: "Total time",
		overviewPractices: "Practices",
		heatmapLogForDay: (dayLabel) => `Log for ${dayLabel}`
	},
	sync: {
		title: "Sync",
		subtitle: "Move your Log and Config between devices as files.",
		exportSection: "Export",
		exportLogCsv: "Export Log CSV",
		exportConfigJson: "Export Config JSON",
		exportedLogToast: "Exported Log CSV",
		exportedConfigToast: "Exported Config JSON",
		copiedToClipboardToast: "Copied to clipboard",
		fileTooLarge: (maxMb, actualMb) => `File is too large (${actualMb} MB). The limit is ${maxMb} MB.`,
		exportHintWeb: "Open the files on your other device and import them there. Config holds your Catalog, Defaults, and Routines. The device name stays here.",
		exportHintMini: "Send the exported file to File Transfer Assistant or another chat to sync with your other devices. Config holds your Catalog, Defaults, and Routines.",
		importSection: "Import",
		importLogCsv: "Import Log CSV",
		importConfigJson: "Import Config JSON",
		pasteLogCsv: "Paste Log CSV",
		pasteConfigJson: "Paste Config JSON",
		pastePlaceholderCsv: "Paste CSV text here...",
		pastePlaceholderJson: "Paste Config JSON text here...",
		parsePasteButton: "Preview import",
		couldNotReadFile: (fileName, reason) => `Could not read ${fileName}: ${reason}`,
		replannedWarning: "Your Log changed while this preview was open. Check the changes again, then import.",
		windows1252Warning: (count, sampleLines) => `${pluralEn(count, "line")} of this file ${count === 1 ? "is" : "are"} not UTF-8 and ${count === 1 ? "was" : "were"} read as Windows-1252${sampleLines ? ` (${sampleLines})` : ""}. Check names and notes on those lines for letters turned into "?" or into other letters.`,
		checkTheseHeading: "Check these",
		skippedRowsHeading: "Rows that will be skipped",
		lineNumber: (line) => `Line ${line}`,
		nothingToImport: "Nothing to import",
		importRevisionsButton: (count) => `Import ${pluralEn(count, "Revision")}`,
		importedRevisionsToast: (count) => `Imported ${pluralEn(count, "Revision")}`,
		countIncoming: "New Revisions from other devices",
		countSpreadsheetEdits: "Spreadsheet edits to save",
		countAlreadyPresent: "Rows already on this device",
		countUnchangedEdited: "Edited rows that match this device",
		countSkippedEdited: "Edited rows skipped, original missing",
		countRowErrors: "Rows with errors",
		noEntryChanges: "No Entry on this device changes.",
		entriesChangeHeading: (count) => `${pluralEn(count, "Entry", "Entries")} change`,
		configImportHint: "Importing replaces this device's Catalog, Defaults, and Routines. Your Log and device name stay as they are.",
		configMatchesLocal: "This Config matches the one on this device.",
		replaceConfigButton: "Replace Config",
		configReplacedToast: "Config replaced",
		configCannotImport: "This file cannot be imported:",
		conflictsSection: "Conflicts",
		noOpenConflicts: "No open Conflicts. A Conflict appears when two devices change one Entry without seeing each other's change.",
		resolvedConflictsSummary: (count) => `Resolved Conflicts (${count})`,
		conflictOpenHint: (deviceCount) => `Changed on ${pluralEn(deviceCount, "device")} without seeing each other. The current version is the one saved last.`,
		conflictResolvedHint: "Resolved: the current version settles these.",
		savedAt: (time) => `Saved ${time}`,
		keepThis: "Keep this",
		restore: "Restore",
		keptVersionToast: (device) => `Kept the version from ${device}`,
		restoredVersionToast: (device) => `Restored the version from ${device}`,
		duplicatesSection: "Likely duplicates",
		noDuplicates: "No likely duplicates. Two Entries of one Practice within 30 minutes, first logged on different devices, show up here.",
		duplicateHint: "Logged on two devices within 30 minutes. Is this one session?",
		differentSessions: "Different sessions",
		sameSession: "Same session",
		duplicateFootnote: "Same session keeps one of the two Entries and deletes the other on every device.",
		keptOneToast: "Kept one Entry",
		keptBothToast: "Kept both Entries",
		staleDuplicateError: "One of these Entries was deleted since this list was shown, so nothing was saved.",
		needsReviewHint: "Items needing your review are shown first."
	},
	settings: {
		title: "Settings",
		thisDeviceSection: "This device",
		deviceHint: "The name labels every Revision this device writes. A rename keeps the device's id, so its earlier Entries stay its own. Neither travels in the Config.",
		routinesSection: "Routines",
		addRoutine: "Add Routine",
		saveRoutine: "Save Routine",
		routinesEmpty: "A Routine is a commitment to do a Practice a number of times a day, such as Shambhavi twice a day.",
		routineAddedToast: "Routine added",
		routineSavedToast: "Routine saved",
		routineRemovedToast: "Routine removed",
		routineDeactivatedToast: "Routine deactivated",
		routineDeactivatedDetail: "It still counts today and every day before.",
		routineBackOnToast: "Routine back on",
		deactivate: "Deactivate",
		turnBackOn: "Turn back on",
		choosePractice: "Choose a Practice",
		timesPerDayLabel: "Times per day",
		sinceLabel: "Since",
		keepMandalaLabel: "Keep a Mandala",
		mandalaStartsLabel: "Mandala starts",
		daysLabel: "Days",
		routineSummary: ({ timesPerDay, since, mandala, until }) => `${timesPerDay === 1 ? "Once" : pluralEn(timesPerDay, "time")} a day since ${since}${mandala ? `, Mandala of ${mandala.days} days from ${mandala.startDate}` : ""}${until ? until.future ? `, ends ${until.date}` : `, ended ${until.date}` : ""}`,
		catalogSection: "Catalog",
		catalogHint: "Rename, hide, and set Defaults. Hidden items stay in your Log and come back when you show them.",
		catalogSavedToast: "Catalog saved",
		catalogStaleWarning: "The Catalog on this device changed after you began these edits. Save Catalog replaces it with what you see here.",
		unsavedChangesRegion: "Unsaved Catalog changes",
		unsavedChanges: "Unsaved changes",
		discard: "Discard",
		saveCatalog: "Save Catalog",
		groupNameLabel: "Group name",
		practiceNameLabel: "Practice name",
		stepNameLabel: "Step name",
		firstStepNameLabel: "First Step name",
		groupLabel: "Group",
		hideLabel: "Hide",
		doneByDefaultLabel: "Done by default",
		defaultLabel: "Default",
		allowedValuesLabel: "Allowed values",
		recordsLabel: "Records",
		doneOrNotOption: "Done or not",
		stepsOption: "Steps",
		addAStep: "Add a Step",
		addStep: "Add Step",
		addAPractice: "Add a Practice",
		addPractice: "Add Practice",
		resetDefaultName: "Reset default",
		appearanceSection: "Appearance",
		appearanceDescription: "Follows your system appearance or locks light stone or dark brahma muhurta.",
		activeTag: "Active",
		endedTag: "Ended",
		stepsCount: (count) => pluralEn(count, "Step")
	},
	format: {
		weekdaysShort: WEEKDAYS_SHORT$1,
		weekdaysLong: WEEKDAYS_LONG$1,
		monthsShort: MONTHS_SHORT$1,
		monthsLong: MONTHS_LONG$1,
		formatDay: (w, d, m) => `${WEEKDAYS_SHORT$1[w]} ${d} ${MONTHS_SHORT$1[m]}`,
		formatLongDay: (w, d, m) => {
			var _WEEKDAYS_LONG$w;
			return {
				weekday: (_WEEKDAYS_LONG$w = WEEKDAYS_LONG$1[w]) !== null && _WEEKDAYS_LONG$w !== void 0 ? _WEEKDAYS_LONG$w : "",
				date: `${d} ${MONTHS_LONG$1[m]}`
			};
		},
		formatDate: (y, m, d) => `${d} ${MONTHS_SHORT$1[m]} ${y}`,
		formatWeekPeriod: (year, week) => `Week ${week}, ${year}`,
		formatMonthPeriod: (year, m) => {
			var _MONTHS_LONG$m;
			return `${(_MONTHS_LONG$m = MONTHS_LONG$1[m]) !== null && _MONTHS_LONG$m !== void 0 ? _MONTHS_LONG$m : String(m + 1)} ${year}`;
		},
		neverExported: "Never exported",
		lastExportedToday: "Last exported today",
		lastExportedDaysAgo: (days) => `Last exported ${pluralEn(days, "day")} ago`,
		unitLabels: {
			cycles: "Cycles",
			repetitions: "Repetitions",
			times: "Times",
			minutes: "Minutes",
			seconds: "Seconds",
			postures: "Postures"
		},
		unitAmount: (n, unit) => {
			const [one, many] = UNIT_WORDS$1[unit];
			return `${n} ${n === 1 ? one : many}`;
		},
		unitEach: (amount) => `${amount} each`,
		stepsDoneSummary: (done, total) => `${done} of ${total} Steps done`,
		formatMinutes: (whole, seconds) => seconds > 0 ? `${whole} min ${seconds} s` : `${whole} min`,
		fieldTime: "Time",
		fieldNote: "Note",
		fieldPractice: "Practice",
		noteAdded: (text) => `Note added: "${text}"`,
		noteUnchanged: "Note unchanged",
		noteRemoved: "Note removed",
		fieldCleared: (label) => `${label} cleared`,
		fieldRemoved: (label) => `${label} removed`,
		mandalaStarts: (date) => `Starts ${date}`,
		mandalaComplete: (days) => `Complete, ${days} of ${days}`,
		mandalaDayOf: (day, days, restarts) => `Day ${day} of ${days}${restarts > 0 ? `, restarted ${pluralEn(restarts, "time")}` : ""}`,
		mandalaPassed: (days, met, left, restarts) => `All ${days} days have passed, ${met} met. ${pluralEn(left, "more met day")} complete${left === 1 ? "s" : ""} it${restarts > 0 ? `, restarted ${pluralEn(restarts, "time")}` : ""}`,
		daysAgo: (n) => pluralEn(n, "day") + " ago",
		inDays: (n) => `in ${pluralEn(n, "day")}`,
		dateRange: (from, to) => from === to ? from : `${from} – ${to}`,
		formatDurationShort: (minutes) => {
			const total = Math.round(minutes);
			const h = Math.floor(total / 60);
			const m = total % 60;
			if (h === 0) return `${total} min`;
			return m > 0 ? `${h} h ${m} min` : `${h} h`;
		}
	},
	validation: {
		allowedValuesInvalid: "Allowed values are whole numbers separated by commas, such as 4, 6, 8.",
		groupNeedsName: (id) => `Group ${id} needs a name.`,
		practiceNeedsName: (id) => `Practice ${id} needs a name.`,
		defaultNonNegative: (where) => `${where}: the Default must be 0 or more.`,
		defaultOutsideAllowed: (where, def, allowed) => `${where}: the Default ${def} is not one of the allowed values ${allowed.join(", ")}.`,
		stepNeedsName: (practiceLabel) => `A Step of ${practiceLabel} needs a name.`,
		routineSinceAfterUntil: (until) => `Start date must be on or before ${until}.`
	},
	configDiff: {
		hide: (kind, name) => `Hide ${kind} ${name}`,
		show: (kind, name) => `Show ${kind} ${name}`,
		addGroup: (name) => `Add Group ${name}`,
		renameGroup: (id, before, after) => `Rename Group ${id}: ${before} → ${after}`,
		removeGroup: (name) => `Remove Group ${name}`,
		addPractice: (name) => `Add Practice ${name}`,
		renamePractice: (id, before, after) => `Rename Practice ${id}: ${before} → ${after}`,
		movePracticeGroup: (practiceName, beforeGroup, afterGroup) => `Move Practice ${practiceName}: ${beforeGroup} → ${afterGroup}`,
		removePractice: (name) => `Remove Practice ${name}`,
		addStep: (stepName, practiceName) => `Add Step ${stepName} to ${practiceName}`,
		renameStep: (practiceId, stepId, before, after) => `Rename Step ${practiceId}/${stepId}: ${before} → ${after}`,
		changeStepHint: (stepName, practiceName, before, after) => `${practiceName} ${stepName} hint: ${before} → ${after}`,
		stepInPractice: (stepName, practiceName) => `${stepName} in ${practiceName}`,
		removeStep: (stepName, practiceName) => `Remove Step ${stepName} from ${practiceName}`,
		addMeasure: (measureId, owner) => `Add measure ${measureId} to ${owner}`,
		changeMeasureField: (owner, measureId, field, before, after) => `${owner} ${measureId}: ${field} ${before} → ${after}`,
		measureFields: {
			kind: "kind",
			unit: "unit",
			default: "default",
			allowed: "allowed",
			multiplies: "multiplies"
		},
		measureAbsent: {
			none: "none",
			any: "any",
			nothing: "nothing"
		},
		removeMeasure: (measureId, owner) => `Remove measure ${measureId} from ${owner}`,
		addRoutine: (desc) => `Add Routine ${desc}`,
		changeRoutine: (practiceName, changes) => `Change Routine ${practiceName}: ${changes}`,
		endedRoutine: (practiceName, until) => `Ended Routine ${practiceName} on ${until}`,
		turnedRoutineBackOn: (practiceName) => `Turned Routine ${practiceName} back on`,
		removeRoutine: (desc) => `Remove Routine ${desc}`,
		timesPerDay: (n) => n === 1 ? "once a day" : `${n} times a day`,
		mandalaDesc: (days, startDate) => `${days}-day Mandala from ${startDate}`,
		noMandala: "no Mandala",
		describeRoutine: (practiceName, times, since, mandala, until) => `${practiceName} ${times} since ${since}${mandala ? `, ${mandala}` : ""}${until !== void 0 ? `, ended ${until}` : ""}`,
		routinePracticeChange: (before, after) => `Practice ${before} → ${after}`,
		routineSinceChange: (before, after) => `since ${before} → ${after}`
	},
	logImport: {
		headerMissingPerformedAt: "The header has no performedAt column.",
		unterminatedQuote: "A quoted field has no closing quote.",
		performedAtBlank: "performedAt is blank.",
		performedAtInvalid: (text) => `performedAt "${text}" is not a time like 2026-12-08T06:10:00+08:00.`,
		measureNotNumber: (column, raw) => `${column} is "${raw}", which is not a number.`,
		entryMissingRevisionId: (entryId) => `The row has entryId ${entryId} but no revisionId.`,
		revisionWithoutEntryId: (revisionId) => `The row has revisionId ${revisionId} but no entryId.`,
		practiceIdBlank: "practiceId is blank.",
		recordedAtInvalid: (text) => `recordedAt "${text}" is not a time like 2026-12-07T22:10:04.120Z.`,
		unsupportedVersion: (version) => `Row format version v=${version} is not supported.`,
		invalidFlag: (column, raw) => `${column} is "${raw}". Use 1 or 0.`,
		invalidEntryId: (column, text) => `${column} "${text}" is not an Entry id.`,
		deviceIdBlank: "deviceId is blank.",
		invalidDeviceId: (text) => `deviceId "${text}" is not a device id.`,
		invalidRevisionId: (column, text) => `${column} "${text}" is not a Revision id.`,
		newRowMissingPractice: "The new row has neither a practiceId nor a practice name.",
		unknownCatalogPractice: (nameOrId) => `The Catalog has no Practice "${nameOrId}".`,
		unknownPracticeWarning: (practiceId) => `Unknown practice "${practiceId}".`,
		measureOutsideAllowed: (key, value, allowed) => `${key} is ${value}, which is not one of ${allowed.join(", ")}.`,
		noteLostNonAscii: (after, before) => `The note "${after}" has "?" where it had "${before}". The spreadsheet may have lost non-ASCII text.`,
		noteGarbledWindows1252: (after, before) => `The note "${after}" was "${before}". The file was read as Windows-1252, which garbled the text.`,
		performedAtOffsetChanged: (before, after) => `performedAt changed offset from ${before} to ${after} with the same clock time.`,
		revisionDiffersLocal: (revisionId) => `Revision ${revisionId} differs from the copy on this device. Kept this device's copy.`,
		revisionDuplicateInFile: (revisionId, firstLine) => `Revision ${revisionId} appears on line ${firstLine} with different content. Skipped both.`,
		revisionOwnAncestor: (revisionId) => `Revision ${revisionId} is its own ancestor: following parentRevisionId from it leads back to it.`,
		parentWrongEntry: (revisionId, parentRevisionId) => `Revision ${revisionId} names parentRevisionId ${parentRevisionId}, which belongs to another Entry.`,
		practiceNotInCatalogHint: (practiceId) => `Practice "${practiceId}" is not in this device's Catalog. Import the Config from the device that added it, or its Entries show only their id.`,
		editedFromUnknownVersion: (entryId) => `Row was edited from a version of Entry ${entryId} that this device does not have, so the changed cells are unknown. Skipped it. Import the file on the device that exported it, or import that device's Log here first.`,
		editedFromOlderVersion: (entryId) => `Row was edited from an older version of Entry ${entryId}. The cells you changed were applied to the current version.`,
		newRowMarkedDeleted: "New row is marked deleted. Nothing to delete, so it was skipped."
	},
	configImport: {
		nothing: "nothing",
		kindLabel: (kind) => kind,
		invalidJson: (reason) => `The file is not valid JSON: ${reason}`,
		expectedRootObject: "The file is not a Config: expected a JSON object",
		unsupportedVersion: (version) => `Config version ${version} is not supported: this app reads version 1`,
		missingCatalog: "The Config has no catalog object",
		duplicateGroup: (id) => `Group "${id}" appears more than once`,
		duplicatePractice: (id) => `Practice "${id}" appears more than once`,
		duplicateRoutine: (id) => `Routine "${id}" appears more than once`,
		invalidMeasureKey: (index, got) => `catalog.measureKeys item ${index}: expected a key such as "sck/naga/repetitions", got ${got}`,
		mustBeList: (where, got) => `${where} must be a list, got ${got}`,
		invalidIdNoSlash: (where, got) => `${where}: id must be a non-empty text without "/", got ${got}`,
		invalidName: (where, got) => `${where}: name must be a non-empty text, got ${got}`,
		invalidHidden: (where, got) => `${where}: hidden must be true or false, got ${got}`,
		expectedObject: (where, got) => `${where}: expected an object, got ${got}`,
		unknownGroup: (where, got) => `${where}: Group ${got} is not in the Catalog`,
		stepsListLabel: (where) => `${where} steps`,
		duplicateStep: (where, id) => `${where} Step "${id}" appears more than once`,
		invalidHint: (where, got) => `${where}: hint must be text, got ${got}`,
		measuresMustBeList: (where, got) => `${where}: measures must be a list, got ${got}`,
		duplicateMeasureId: (where, id) => `${where}: measure id "${id}" appears more than once`,
		multipliesNotInOwner: (where, target, ownerKind) => `${where}: multiplies "${target}", which is not a measure of the same ${ownerKind}`,
		multipliesSelf: (where, id) => `${where}: measure "${id}" cannot multiply itself`,
		practiceBothMeasuresAndSteps: (where) => `${where}: a Practice cannot have both measures and Steps`,
		measureMustBeObject: (where, got) => `${where}: measure must be an object, got ${got}`,
		invalidMeasureId: (where, got) => `${where}: measure id must be a non-empty text without "/", got ${got}`,
		invalidDoneDefault: (where, got) => `${where}: a done measure's default must be 0 or 1, got ${got}`,
		invalidMeasureKind: (where, got) => `${where}: kind must be "count" or "done", got ${got}`,
		invalidUnit: (where, units, got) => `${where}: unit must be one of ${units.join(", ")}, got ${got}`,
		invalidCountDefault: (where, got) => `${where}: a count measure needs a finite default, got ${got}`,
		invalidAllowed: (where, got) => `${where}: allowed must be a non-empty list of numbers, got ${got}`,
		defaultOutsideAllowed: (where, def, allowed) => `${where}: default ${def} is not one of ${allowed.join(", ")}`,
		invalidMultiplies: (where, got) => `${where}: multiplies must name a measure id, got ${got}`,
		invalidRoutineId: (where, got) => `${where}: id must be a non-empty text, got ${got}`,
		unknownPractice: (where, got) => `${where}: Practice ${got} is not in the Catalog`,
		invalidTimesPerDay: (where, got) => `${where}: timesPerDay must be a whole number of at least 1, got ${got}`,
		invalidSince: (where, got) => `${where}: since must be a date such as "2026-12-08", got ${got}`,
		invalidUntil: (where, got) => `${where}: until must be a date such as "2026-12-08", got ${got}`,
		untilBeforeSince: (where, until, since) => `${where}: until ${until} is before since ${since}`,
		invalidMandalaObject: (where, got) => `${where}: mandala must be an object, got ${got}`,
		invalidMandalaStartDate: (where, got) => `${where}: mandala startDate must be a date such as "2026-12-08", got ${got}`,
		invalidMandalaDays: (where, got) => `${where}: mandala days must be a whole number of at least 1, got ${got}`
	}
};
// packages/core/src/i18n/zh-CN.ts
var WEEKDAYS_SHORT = [
	"周日",
	"周一",
	"周二",
	"周三",
	"周四",
	"周五",
	"周六"
];
var WEEKDAYS_LONG = [
	"星期日",
	"星期一",
	"星期二",
	"星期三",
	"星期四",
	"星期五",
	"星期六"
];
var MONTHS_SHORT = [
	"1月",
	"2月",
	"3月",
	"4月",
	"5月",
	"6月",
	"7月",
	"8月",
	"9月",
	"10月",
	"11月",
	"12月"
];
var MONTHS_LONG = [
	"1月",
	"2月",
	"3月",
	"4月",
	"5月",
	"6月",
	"7月",
	"8月",
	"9月",
	"10月",
	"11月",
	"12月"
];
var UNIT_WORDS = {
	cycles: "轮",
	repetitions: "次",
	times: "次",
	minutes: "分钟",
	seconds: "秒",
	postures: "个体式"
};
var KIND_ZH = {
	Group: "分组",
	Practice: "练习",
	Step: "步骤"
};
var TAB_LABELS = {
	today: "今日",
	history: "历史",
	stats: "统计",
	sync: "同步",
	settings: "设置"
};
var ZH_CN_MESSAGES = {
	locale: "zh-CN",
	localeName: "简体中文",
	appName: "练习记录",
	appShortName: "练习",
	tabs: TAB_LABELS,
	nav: {
		screensLabel: "导航",
		alertsToReview: (count) => `${count} 项待处理`,
		logAPracticeTitle: "记录练习",
		pageTitle: (tab) => `${TAB_LABELS[tab]} · 练习记录`
	},
	common: {
		back: "返回",
		cancel: "取消",
		close: "关闭",
		save: "保存",
		delete: "删除",
		edit: "编辑",
		remove: "移除",
		undo: "撤销",
		dismiss: "关闭",
		reload: "重新加载",
		newTag: "新增",
		hiddenTag: "已隐藏",
		currentTag: "当前版本",
		done: "已完成",
		notDone: "未完成",
		deleted: "已删除",
		live: "有效",
		restored: "已恢复",
		anyPlaceholder: "任意值",
		couldNotAction: (label) => `无法${label}`,
		couldNotSave: "保存失败",
		exportFailed: "导出失败",
		language: "语言",
		languageDescription: "仅对当前设备生效。日志与配置文件在不同语言间完全通用。",
		english: "English",
		chinese: "中文",
		theme: "外观主题",
		themeSystem: "跟随系统",
		themeLight: "浅色",
		themeDark: "深色",
		clear: "清空",
		showAllCount: (count) => `展开全部 ${count} 条`,
		showLess: "收起"
	},
	boot: {
		openingLog: "正在打开日志",
		couldNotOpenTitle: "无法打开日志",
		couldNotOpenHint: "本应用将日志保存在当前浏览器的本地存储中。隐私浏览或禁用站点数据可能会阻止打开。",
		somethingWrongTitle: "出了点问题",
		somethingWrongHint: "你的日志仍安全保存在本地。请重新加载重试。"
	},
	nameDevice: {
		title: "为这台设备命名",
		lede: "每条记录都会标注写入设备。从其他设备导入日志时，设备名称可以区分手机、电脑或微信。",
		deviceNameLabel: "设备名称",
		placeholder: "例如：手机",
		startLogging: "开始记录",
		rename: "重命名",
		renamedToast: "设备已重命名",
		saveFailedToast: "无法保存设备名称",
		footerWeb: "日志仅保存在此浏览器中，不会上传到任何服务器。",
		footerMini: "日志仅保存在本机微信本地存储中，不会上传到任何服务器。",
		suggestions: [
			"手机",
			"电脑",
			"平板"
		]
	},
	today: {
		conflictBadge: (count) => `${count} 项冲突`,
		duplicateBadge: (count) => `${count} 项疑似重复`,
		exportPromptBodyWeb: "如果清理了浏览器数据，只有导出的文件能保留你的日志。",
		exportPromptBodyMini: "如果清理了小程序缓存，只有导出的文件能保留你的日志。",
		exportLogCsv: "导出日志 CSV",
		routinesSection: "每日计划",
		noRoutinesBefore: "还没有每日计划。",
		addRoutineLink: "添加每日计划",
		noRoutinesAfter: "，即可查看今日待完成的练习。",
		noRoutineTodayBefore: "今天没有进行中的每日计划。",
		turnBackOnOrAddLink: "前往设置重新开启或添加",
		noRoutineTodayAfter: "。",
		routineProgress: (done, target) => `${done} / ${target}`,
		routineOpenFormAria: (name, done, target) => `${name}，已完成 ${done} / ${target}。打开记录表单`,
		routineQuickLogAria: (name) => `按默认值快速记录 ${name}`,
		logAction: "打卡",
		logAPracticeSection: "记录练习",
		loggedToast: (name) => `已记录 ${name}`,
		couldNotLogToast: (name) => `无法记录 ${name}`,
		syncLink: "同步",
		prevDayAria: "前一天",
		nextDayAria: "后一天",
		pickDateAria: "跳转到日期",
		backToToday: "回到今天",
		viewingPastBanner: (dayLabel) => `正在补录 ${dayLabel} 的练习`,
		loggedTodaySection: "今日已记录",
		loggedOnDaySection: (dayLabel) => `${dayLabel} 的记录`,
		logPastEntriesLink: "补录过往记录",
		summaryEntries: (count) => `${count} 条记录`,
		summaryRoutines: (done, total) => `计划 ${done}/${total}`,
		loggedOnDayToast: (name, dayLabel) => `已为 ${dayLabel} 记录 ${name}`,
		viewHistoryLink: "历史"
	},
	entryForm: {
		entryTitle: "记录",
		newEntryTitle: "新建记录",
		editEntryTitle: "编辑记录",
		missingEntry: "此记录已被删除，或不在当前设备上。",
		missingPractice: "当前目录中没有此练习。",
		unknownPracticeNotice: (practiceId) => `当前设备目录中没有练习“${practiceId}”。请从添加该练习的设备导入配置后再编辑此记录。`,
		practiceLabel: "练习",
		doneAtLabel: "练习时间",
		dateLabel: "日期",
		timeLabel: "时间",
		hourLabel: "小时",
		minuteLabel: "分钟",
		noteLabel: "备注",
		notePlaceholder: "可选备注",
		totalLabel: (formattedMinutes) => `总时长 ${formattedMinutes}`,
		saveEntry: "保存记录",
		saveChanges: "保存修改",
		savedToast: (name) => `已保存 ${name}`,
		loggedToast: (name) => `已记录 ${name}`,
		deletedToast: (name) => `已删除 ${name}`,
		invalidDateError: "请填写练习的日期和时间。",
		outsideAllowedHint: (value, allowed) => `${value} 不在当前允许的选项内（${allowed.join("、")}）。`,
		stepperOneLess: (label) => `${label}减 1`,
		stepperOneMore: (label) => `${label}加 1`,
		warmupWarning: (slowCycles) => `快速苏利亚夏克提前请先做 ${slowCycles} 轮慢速，或先做 1 轮苏利亚克里亚。`,
		logPastTitle: "补录过往记录",
		modeSingle: "单条记录",
		modeBatch: "批量补录多天",
		quickToday: "今天",
		quickYesterday: "昨天",
		quickDaysAgo: (n) => `${n} 天前`,
		timeMorning: "清晨",
		timeNoon: "中午",
		timeEvening: "傍晚",
		timeNow: "此刻",
		pastDateBadge: (rel) => `补录日期：${rel}`,
		futureDateNotice: "所选日期在未来。",
		saveAndAddAnother: "保存并再记一条",
		sessionsPerDayLabel: "每天次数",
		sessionTimeLabel: (n) => `第 ${n} 次时间`,
		selectDatesLabel: "选择日期",
		prevMonthAria: "上个月",
		nextMonthAria: "下个月",
		weekdaysNarrow: [
			"一",
			"二",
			"三",
			"四",
			"五",
			"六",
			"日"
		],
		quickLast7: "近 7 天",
		quickMissed7: "近 7 天未打卡",
		quickLast30: "近 30 天",
		rangeFromLabel: "从",
		rangeToLabel: "至",
		selectRangeButton: "选中区间",
		batchSummary: (entryCount, dayCount, rangeText) => `将在 ${dayCount} 天（${rangeText}）共补录 ${entryCount} 条记录`,
		batchExistingOverlap: (dayCount) => `有 ${dayCount} 个已选日期当天已有该练习的记录。`,
		batchSubmit: (entryCount) => entryCount > 0 ? `补录 ${entryCount} 条记录` : "请选择日期",
		batchEmptyHint: "点选日历日期，或使用上方快捷范围。",
		batchInvalidTimesError: (count, sample) => count === 1 ? `${sample} 在该日因时区切换不存在，请更换时间。` : `有 ${count} 个所选时间在该日不存在（例如 ${sample}），请更换时间。`,
		batchAddedToast: (entryCount, name) => `已补录 ${entryCount} 条 ${name}`,
		calendarLegendExisting: "已有记录",
		calendarLegendSelected: "已选中",
		loggedMeta: (device, time) => `记录于 ${device} · ${time}`
	},
	history: {
		title: "历史",
		entryCount: (count) => `共 ${count} 条记录`,
		empty: "记录的练习会按时间倒序显示在这里。",
		today: "今天",
		yesterday: "昨天",
		logPastButton: "补录往日",
		addOnDayAria: (dayLabel) => `在 ${dayLabel} 补录一条记录`,
		searchPlaceholder: "搜索练习名称、备注或日期...",
		filterAll: "全部",
		showingFiltered: (shown, total) => `显示 ${shown} / ${total} 条`,
		noFilterMatches: "没有符合搜索或筛选条件的记录。",
		clearFilters: "清除筛选",
		daysCount: (count) => `${count} 天`
	},
	stats: {
		title: "统计",
		mandalasSection: "曼陀罗",
		mandalaProgressAria: (name) => `${name} 曼陀罗达标进度`,
		mandalaSub: (met, startDate, timesPerDay) => `自 ${startDate} 起已达标 ${met} 天，每日 ${timesPerDay} 次`,
		streaksSection: "连续天数",
		streaksEmpty: "连续天数统计截至今天为止，每天至少记录一次该练习的连续天数。",
		streakDayUnit: () => "天",
		lastWeeksSection: (weeks) => `近 ${weeks} 周`,
		heatmapWeekdays: [
			"一",
			"",
			"三",
			"",
			"五",
			"",
			""
		],
		heatmapAria: (weeks, activeDays, hasRoutines, fullDays) => `近 ${weeks} 周：${activeDays} 天有记录${hasRoutines ? `，${fullDays} 天全部每日计划达标` : ""}。`,
		heatmapCellNoRoutines: (day, entryCount) => `${day}：${entryCount} 条记录，无每日计划`,
		heatmapCellAllMet: (day, entryCount) => `${day}：全部每日计划达标，${entryCount} 条记录`,
		heatmapCellPartial: (day, pct, entryCount) => `${day}：每日计划达标 ${pct}%，${entryCount} 条记录`,
		heatmapLess: "少",
		heatmapMore: "多",
		heatmapFootnoteWithRoutines: "颜色深浅表示当天每日计划的达标比例；没有每日计划的日期按记录条数着色。",
		heatmapFootnoteWithoutRoutines: "颜色深浅表示当天记录的条数；添加每日计划后将按达标比例着色。",
		totalsSection: "汇总",
		totalsByAria: "按周期汇总",
		week: "按周",
		month: "按月",
		prevPeriod: (by) => by === "week" ? "上一周" : "上一月",
		nextPeriod: (by) => by === "week" ? "下一周" : "下一月",
		totalsEmptyPeriod: (period) => `${period} 暂无记录。`,
		totalsEmptyAll: "开始记录练习后，汇总会显示在这里。",
		totalEntries: (count) => `${count} 次记录`,
		totalMinutesShort: (minutes) => `${Math.round(minutes)} 分钟`,
		doneCount: (sum) => `完成 ${sum} 次`,
		overviewEntries: "总记录",
		overviewActiveDays: "练习天数",
		overviewTime: "累计时长",
		overviewPractices: "练习种类",
		heatmapLogForDay: (dayLabel) => `补录 ${dayLabel}`
	},
	sync: {
		title: "同步",
		subtitle: "通过导出和导入文件，在不同设备间同步日志与配置。",
		exportSection: "导出",
		exportLogCsv: "导出日志 CSV",
		exportConfigJson: "导出配置 JSON",
		exportedLogToast: "已导出日志 CSV",
		exportedConfigToast: "已导出配置 JSON",
		copiedToClipboardToast: "已复制到剪贴板",
		fileTooLarge: (maxMb, actualMb) => `文件过大（${actualMb} MB），最大支持 ${maxMb} MB。`,
		exportHintWeb: "在另一台设备上打开并导入这些文件。配置包含目录、默认值和每日计划，设备名称仅保留在当前设备。",
		exportHintMini: "可将导出的文件发送到「文件传输助手」或微信聊天，以便在电脑或其他设备导入。配置包含目录、默认值和每日计划。",
		importSection: "导入",
		importLogCsv: "导入日志 CSV",
		importConfigJson: "导入配置 JSON",
		pasteLogCsv: "粘贴日志 CSV",
		pasteConfigJson: "粘贴配置 JSON",
		pastePlaceholderCsv: "在此粘贴 CSV 文本...",
		pastePlaceholderJson: "在此粘贴配置 JSON 文本...",
		parsePasteButton: "预览导入",
		couldNotReadFile: (fileName, reason) => `无法读取 ${fileName}：${reason}`,
		replannedWarning: "打开预览期间日志已发生变化，请重新确认变更后再导入。",
		windows1252Warning: (count, sampleLines) => `文件中有 ${count} 行不是 UTF-8 编码，已按 Windows-1252 读取${sampleLines ? `（第 ${sampleLines} 行）` : ""}。请检查这些行的名称与备注是否出现“?”或乱码。`,
		checkTheseHeading: "请注意",
		skippedRowsHeading: "将跳过的行",
		lineNumber: (line) => `第 ${line} 行`,
		nothingToImport: "无需导入",
		importRevisionsButton: (count) => `导入 ${count} 条修订`,
		importedRevisionsToast: (count) => `已导入 ${count} 条修订`,
		countIncoming: "来自其他设备的新修订",
		countSpreadsheetEdits: "待保存的表格修改",
		countAlreadyPresent: "本设备已有的行",
		countUnchangedEdited: "与本设备一致的修改行",
		countSkippedEdited: "已跳过（缺少原版本）的修改行",
		countRowErrors: "存在错误的行",
		noEntryChanges: "本设备上的记录没有任何变化。",
		entriesChangeHeading: (count) => `共 ${count} 条记录有变更`,
		configImportHint: "导入将替换本设备的目录、默认值和每日计划；你的日志和设备名称保持不变。",
		configMatchesLocal: "该配置与当前设备完全一致。",
		replaceConfigButton: "替换配置",
		configReplacedToast: "配置已替换",
		configCannotImport: "无法导入该文件：",
		conflictsSection: "冲突",
		noOpenConflicts: "没有未解决的冲突。当两台设备在未同步前同时修改同一条记录时，会出现冲突。",
		resolvedConflictsSummary: (count) => `已解决的冲突（${count}）`,
		conflictOpenHint: (deviceCount) => `在 ${deviceCount} 台设备上各自修改。当前显示的是最后保存的版本。`,
		conflictResolvedHint: "已解决：当前版本已整合这些修改。",
		savedAt: (time) => `保存于 ${time}`,
		keepThis: "保留此版",
		restore: "恢复此版",
		keptVersionToast: (device) => `已保留来自 ${device} 的版本`,
		restoredVersionToast: (device) => `已恢复来自 ${device} 的版本`,
		duplicatesSection: "疑似重复",
		noDuplicates: "没有疑似重复。两台设备在 30 分钟内各自记录的同一练习会显示在这里。",
		duplicateHint: "两台设备在 30 分钟内分别记录了此练习，是同一次练习吗？",
		differentSessions: "不同次练习",
		sameSession: "同一次练习",
		duplicateFootnote: "选择「同一次练习」会保留其中一条记录，并在所有设备上删除另一条。",
		keptOneToast: "已合并为一条记录",
		keptBothToast: "已保留两条记录",
		staleDuplicateError: "列表显示后其中一条记录已被删除，因此未保存任何修改。",
		needsReviewHint: "待处理的项目优先显示在上方。"
	},
	settings: {
		title: "设置",
		thisDeviceSection: "当前设备",
		deviceHint: "每条记录都会附带设备名称。重命名不会改变设备 ID，此前的记录仍归属本设备；设备信息不会随配置导出。",
		routinesSection: "每日计划",
		addRoutine: "添加计划",
		saveRoutine: "保存计划",
		routinesEmpty: "每日计划是每天完成指定次数的承诺，例如每天 2 次香巴维大手印。",
		routineAddedToast: "已添加每日计划",
		routineSavedToast: "已保存每日计划",
		routineRemovedToast: "已移除每日计划",
		routineDeactivatedToast: "已停用每日计划",
		routineDeactivatedDetail: "今天及之前日期的统计仍会保留。",
		routineBackOnToast: "已重新开启每日计划",
		deactivate: "停用",
		turnBackOn: "重新开启",
		choosePractice: "请选择练习",
		timesPerDayLabel: "每日次数",
		sinceLabel: "开始日期",
		keepMandalaLabel: "开启曼陀罗计数",
		mandalaStartsLabel: "曼陀罗开始日期",
		daysLabel: "天数",
		routineSummary: ({ timesPerDay, since, mandala, until }) => `自 ${since} 起每日 ${timesPerDay} 次${mandala ? `，${mandala.days} 天曼陀罗（自 ${mandala.startDate} 起）` : ""}${until ? until.future ? `，将于 ${until.date} 结束` : `，已于 ${until.date} 停用` : ""}`,
		catalogSection: "练习目录",
		catalogHint: "可重命名、隐藏项目并修改默认值。隐藏的项目会保留历史记录，重新显示后即可恢复。",
		catalogSavedToast: "目录已保存",
		catalogStaleWarning: "在你开始编辑后，本设备的目录已发生变化。点击“保存目录”将用当前内容覆盖。",
		unsavedChangesRegion: "未保存的目录修改",
		unsavedChanges: "有未保存的修改",
		discard: "放弃",
		saveCatalog: "保存目录",
		groupNameLabel: "分组名称",
		practiceNameLabel: "练习名称",
		stepNameLabel: "步骤名称",
		firstStepNameLabel: "首个步骤名称",
		groupLabel: "所属分组",
		hideLabel: "隐藏",
		doneByDefaultLabel: "默认已完成",
		defaultLabel: "默认值",
		allowedValuesLabel: "允许的值",
		recordsLabel: "计量方式",
		doneOrNotOption: "完成 / 未完成",
		stepsOption: "按步骤记录",
		addAStep: "添加步骤",
		addStep: "添加步骤",
		addAPractice: "添加练习",
		addPractice: "添加练习",
		resetDefaultName: "恢复默认",
		appearanceSection: "外观主题",
		appearanceDescription: "可跟随系统深浅色，或固定为浅色石韵或深色黎明。",
		activeTag: "进行中",
		endedTag: "已停用",
		stepsCount: (count) => `${count} 个步骤`
	},
	format: {
		weekdaysShort: WEEKDAYS_SHORT,
		weekdaysLong: WEEKDAYS_LONG,
		monthsShort: MONTHS_SHORT,
		monthsLong: MONTHS_LONG,
		formatDay: (w, d, m) => `${MONTHS_SHORT[m]}${d}日 ${WEEKDAYS_SHORT[w]}`,
		formatLongDay: (w, d, m) => {
			var _WEEKDAYS_LONG$w;
			return {
				weekday: (_WEEKDAYS_LONG$w = WEEKDAYS_LONG[w]) !== null && _WEEKDAYS_LONG$w !== void 0 ? _WEEKDAYS_LONG$w : "",
				date: `${MONTHS_LONG[m]}${d}日`
			};
		},
		formatDate: (y, m, d) => `${y}年${m + 1}月${d}日`,
		formatWeekPeriod: (year, week) => `${year}年 第 ${week} 周`,
		formatMonthPeriod: (year, m) => `${year}年${m + 1}月`,
		neverExported: "尚未导出",
		lastExportedToday: "上次导出：今天",
		lastExportedDaysAgo: (days) => `上次导出：${days} 天前`,
		unitLabels: {
			cycles: "轮数",
			repetitions: "次数",
			times: "次数",
			minutes: "分钟",
			seconds: "秒",
			postures: "体式数"
		},
		unitAmount: (n, unit) => `${n} ${UNIT_WORDS[unit]}`,
		unitEach: (amount) => `每个 ${amount}`,
		stepsDoneSummary: (done, total) => `完成 ${done}/${total} 个步骤`,
		formatMinutes: (whole, seconds) => seconds > 0 ? `${whole} 分 ${seconds} 秒` : `${whole} 分钟`,
		fieldTime: "时间",
		fieldNote: "备注",
		fieldPractice: "练习",
		noteAdded: (text) => `新增备注：“${text}”`,
		noteUnchanged: "备注未变",
		noteRemoved: "删除了备注",
		fieldCleared: (label) => `已清空 ${label}`,
		fieldRemoved: (label) => `已移除 ${label}`,
		mandalaStarts: (date) => `${date} 开始`,
		mandalaComplete: (days) => `已完成，${days} / ${days} 天`,
		mandalaDayOf: (day, days, restarts) => `第 ${day} / ${days} 天${restarts > 0 ? `，已重启 ${restarts} 次` : ""}`,
		mandalaPassed: (days, met, left, restarts) => `${days} 天已过，已达标 ${met} 天，还差 ${left} 天完成${restarts > 0 ? `，已重启 ${restarts} 次` : ""}`,
		daysAgo: (n) => `${n} 天前`,
		inDays: (n) => `${n} 天后`,
		dateRange: (from, to) => from === to ? from : `${from} 至 ${to}`,
		formatDurationShort: (minutes) => {
			const total = Math.round(minutes);
			const h = Math.floor(total / 60);
			const m = total % 60;
			if (h === 0) return `${total} 分钟`;
			return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
		}
	},
	validation: {
		allowedValuesInvalid: "允许的值必须是用逗号分隔的非负整数，例如 4, 6, 8。",
		groupNeedsName: (id) => `分组 ${id} 需要填写名称。`,
		practiceNeedsName: (id) => `练习 ${id} 需要填写名称。`,
		defaultNonNegative: (where) => `${where}：默认值必须大于或等于 0。`,
		defaultOutsideAllowed: (where, def, allowed) => `${where}：默认值 ${def} 不在允许的值（${allowed.join("、")}）中。`,
		stepNeedsName: (practiceLabel) => `${practiceLabel} 中有步骤未填写名称。`,
		routineSinceAfterUntil: (until) => `开始日期不能晚于结束日期（${until}）。`
	},
	configDiff: {
		hide: (kind, name) => `隐藏${KIND_ZH[kind]} ${name}`,
		show: (kind, name) => `显示${KIND_ZH[kind]} ${name}`,
		addGroup: (name) => `新增分组 ${name}`,
		renameGroup: (id, before, after) => `重命名分组 ${id}：${before} → ${after}`,
		removeGroup: (name) => `移除分组 ${name}`,
		addPractice: (name) => `新增练习 ${name}`,
		renamePractice: (id, before, after) => `重命名练习 ${id}：${before} → ${after}`,
		movePracticeGroup: (practiceName, beforeGroup, afterGroup) => `移动练习 ${practiceName} 所属分组：${beforeGroup} → ${afterGroup}`,
		removePractice: (name) => `移除练习 ${name}`,
		addStep: (stepName, practiceName) => `为 ${practiceName} 新增步骤 ${stepName}`,
		renameStep: (practiceId, stepId, before, after) => `重命名步骤 ${practiceId}/${stepId}：${before} → ${after}`,
		changeStepHint: (stepName, practiceName, before, after) => `${practiceName} ${stepName} 提示：${before} → ${after}`,
		stepInPractice: (stepName, practiceName) => `${practiceName} 的 ${stepName}`,
		removeStep: (stepName, practiceName) => `从 ${practiceName} 移除步骤 ${stepName}`,
		addMeasure: (measureId, owner) => `为 ${owner} 新增计量项 ${measureId}`,
		changeMeasureField: (owner, measureId, field, before, after) => `${owner} ${measureId}：${field} ${before} → ${after}`,
		measureFields: {
			kind: "类型",
			unit: "单位",
			default: "默认值",
			allowed: "允许值",
			multiplies: "乘以"
		},
		measureAbsent: {
			none: "无",
			any: "不限",
			nothing: "无"
		},
		removeMeasure: (measureId, owner) => `从 ${owner} 移除计量项 ${measureId}`,
		addRoutine: (desc) => `新增每日计划 ${desc}`,
		changeRoutine: (practiceName, changes) => `修改每日计划 ${practiceName}：${changes}`,
		endedRoutine: (practiceName, until) => `每日计划 ${practiceName} 于 ${until} 停用`,
		turnedRoutineBackOn: (practiceName) => `重新开启每日计划 ${practiceName}`,
		removeRoutine: (desc) => `移除每日计划 ${desc}`,
		timesPerDay: (n) => `每日 ${n} 次`,
		mandalaDesc: (days, startDate) => `自 ${startDate} 起 ${days} 天曼陀罗`,
		noMandala: "无曼陀罗",
		describeRoutine: (practiceName, times, since, mandala, until) => `${practiceName} 自 ${since} 起 ${times}${mandala ? `，${mandala}` : ""}${until !== void 0 ? `，已于 ${until} 停用` : ""}`,
		routinePracticeChange: (before, after) => `练习 ${before} → ${after}`,
		routineSinceChange: (before, after) => `开始日期 ${before} → ${after}`
	},
	logImport: {
		headerMissingPerformedAt: "表头缺少 performedAt 列。",
		unterminatedQuote: "带引号的字段缺少结束引号。",
		performedAtBlank: "performedAt 为空。",
		performedAtInvalid: (text) => `performedAt “${text}” 不是有效的时间格式（例如 2026-12-08T06:10:00+08:00）。`,
		measureNotNumber: (column, raw) => `${column} 的值 “${raw}” 不是有效数字。`,
		entryMissingRevisionId: (entryId) => `该行包含 entryId ${entryId}，但缺少 revisionId。`,
		revisionWithoutEntryId: (revisionId) => `该行包含 revisionId ${revisionId}，但缺少 entryId。`,
		practiceIdBlank: "practiceId 为空。",
		recordedAtInvalid: (text) => `recordedAt “${text}” 不是有效的时间格式（例如 2026-12-07T22:10:04.120Z）。`,
		unsupportedVersion: (version) => `不支持行格式版本 v=${version}。`,
		invalidFlag: (column, raw) => `${column} 的值为 “${raw}”，请使用 1 或 0。`,
		invalidEntryId: (column, text) => `${column} “${text}” 不是有效的记录 ID。`,
		deviceIdBlank: "deviceId 为空。",
		invalidDeviceId: (text) => `deviceId “${text}” 不是有效的设备 ID。`,
		invalidRevisionId: (column, text) => `${column} “${text}” 不是有效的版本 ID。`,
		newRowMissingPractice: "新增行既没有 practiceId，也没有练习名称。",
		unknownCatalogPractice: (nameOrId) => `练习目录中不存在练习 “${nameOrId}”。`,
		unknownPracticeWarning: (practiceId) => `未知练习 “${practiceId}”。`,
		measureOutsideAllowed: (key, value, allowed) => `${key} 的值为 ${value}，不在允许值（${allowed.join("、")}）范围内。`,
		noteLostNonAscii: (after, before) => `备注 “${after}” 中出现了 “?”，原内容为 “${before}”，表格软件可能丢失了非 ASCII 字符。`,
		noteGarbledWindows1252: (after, before) => `备注 “${after}” 原内容为 “${before}”，文件按 Windows-1252 解码导致文本乱码。`,
		performedAtOffsetChanged: (before, after) => `performedAt 的时区偏移从 ${before} 变为 ${after}，但本地钟表时间未变。`,
		revisionDiffersLocal: (revisionId) => `版本 ${revisionId} 与本设备已有副本内容不同，已保留本设备副本。`,
		revisionDuplicateInFile: (revisionId, firstLine) => `版本 ${revisionId} 与第 ${firstLine} 行重复且内容不同，两条均已跳过。`,
		revisionOwnAncestor: (revisionId) => `版本 ${revisionId} 形成了循环引用：沿 parentRevisionId 追溯会回到自身。`,
		parentWrongEntry: (revisionId, parentRevisionId) => `版本 ${revisionId} 的 parentRevisionId ${parentRevisionId} 属于另一条记录。`,
		practiceNotInCatalogHint: (practiceId) => `本设备练习目录中没有 “${practiceId}”。请先从添加该练习的设备导入配置，否则对应记录仅显示 ID。`,
		editedFromUnknownVersion: (entryId) => `该行基于本设备尚未拥有的记录 ${entryId} 版本编辑，无法判断修改了哪些单元格，已跳过。请先在导出该文件的设备上导入，或先导入该设备的日志。`,
		editedFromOlderVersion: (entryId) => `该行基于记录 ${entryId} 的旧版本编辑，已将您修改的单元格应用到当前版本。`,
		newRowMarkedDeleted: "新增行被标记为已删除，没有可删除的记录，已跳过。"
	},
	configImport: {
		nothing: "空",
		kindLabel: (kind) => ({
			Group: "分组",
			Practice: "练习",
			Step: "步骤",
			measure: "计量项",
			Routine: "每日计划"
		})[kind],
		invalidJson: (reason) => `文件不是有效的 JSON：${reason}`,
		expectedRootObject: "文件不是有效的配置：顶层必须是 JSON 对象",
		unsupportedVersion: (version) => `不支持配置版本 ${version}：本应用仅支持版本 1`,
		missingCatalog: "配置缺少 catalog 对象",
		duplicateGroup: (id) => `分组 “${id}” 重复出现`,
		duplicatePractice: (id) => `练习 “${id}” 重复出现`,
		duplicateRoutine: (id) => `每日计划 “${id}” 重复出现`,
		invalidMeasureKey: (index, got) => `catalog.measureKeys 第 ${index} 项：需要类似 "sck/naga/repetitions" 的键，实际为 ${got}`,
		mustBeList: (where, got) => `${where} 必须是数组，实际为 ${got}`,
		invalidIdNoSlash: (where, got) => `${where}：id 必须是不含 "/" 的非空文本，实际为 ${got}`,
		invalidName: (where, got) => `${where}：name 必须是非空文本，实际为 ${got}`,
		invalidHidden: (where, got) => `${where}：hidden 必须是 true 或 false，实际为 ${got}`,
		expectedObject: (where, got) => `${where}：需要对象，实际为 ${got}`,
		unknownGroup: (where, got) => `${where}：分组 ${got} 不在练习目录中`,
		stepsListLabel: (where) => `${where} 的步骤列表`,
		duplicateStep: (where, id) => `${where} 的步骤 “${id}” 重复出现`,
		invalidHint: (where, got) => `${where}：hint 必须是文本，实际为 ${got}`,
		measuresMustBeList: (where, got) => `${where}：measures 必须是数组，实际为 ${got}`,
		duplicateMeasureId: (where, id) => `${where}：计量项 id “${id}” 重复出现`,
		multipliesNotInOwner: (where, target, ownerKind) => `${where}：multiplies 指向 “${target}”，它不是同一${ownerKind === "Practice" ? "练习" : "步骤"}的计量项`,
		multipliesSelf: (where, id) => `${where}：计量项 “${id}” 不能乘以自身`,
		practiceBothMeasuresAndSteps: (where) => `${where}：练习不能同时包含计量项和步骤`,
		measureMustBeObject: (where, got) => `${where}：计量项必须是对象，实际为 ${got}`,
		invalidMeasureId: (where, got) => `${where}：计量项 id 必须是不含 "/" 的非空文本，实际为 ${got}`,
		invalidDoneDefault: (where, got) => `${where}：完成类计量项的默认值必须是 0 或 1，实际为 ${got}`,
		invalidMeasureKind: (where, got) => `${where}：kind 必须是 "count" 或 "done"，实际为 ${got}`,
		invalidUnit: (where, units, got) => `${where}：unit 必须是 ${units.join(", ")} 之一，实际为 ${got}`,
		invalidCountDefault: (where, got) => `${where}：计数类计量项需要有限数字作为默认值，实际为 ${got}`,
		invalidAllowed: (where, got) => `${where}：allowed 必须是非空数字数组，实际为 ${got}`,
		defaultOutsideAllowed: (where, def, allowed) => `${where}：默认值 ${def} 不在允许值（${allowed.join("、")}）中`,
		invalidMultiplies: (where, got) => `${where}：multiplies 必须是计量项 id，实际为 ${got}`,
		invalidRoutineId: (where, got) => `${where}：id 必须是非空文本，实际为 ${got}`,
		unknownPractice: (where, got) => `${where}：练习 ${got} 不在练习目录中`,
		invalidTimesPerDay: (where, got) => `${where}：timesPerDay 必须是至少为 1 的整数，实际为 ${got}`,
		invalidSince: (where, got) => `${where}：since 必须是类似 "2026-12-08" 的日期，实际为 ${got}`,
		invalidUntil: (where, got) => `${where}：until 必须是类似 "2026-12-08" 的日期，实际为 ${got}`,
		untilBeforeSince: (where, until, since) => `${where}：结束日期 ${until} 早于开始日期 ${since}`,
		invalidMandalaObject: (where, got) => `${where}：mandala 必须是对象，实际为 ${got}`,
		invalidMandalaStartDate: (where, got) => `${where}：mandala startDate 必须是类似 "2026-12-08" 的日期，实际为 ${got}`,
		invalidMandalaDays: (where, got) => `${where}：mandala days 必须是至少为 1 的整数，实际为 ${got}`
	}
};
// packages/core/src/i18n/types.ts
var SUPPORTED_LOCALES = ["en", "zh-CN"];
function isLocale(value) {
	return value === "en" || value === "zh-CN";
}
// packages/core/src/i18n/catalog-names.ts
var ZH_GROUPS = {
	"hatha-yoga": "哈他瑜伽",
	"kriyas-and-meditations": "克里亚与冥想"
};
var ZH_PRACTICES = {
	"upa-yoga": "乌帕瑜伽",
	"yoga-namaskar": "瑜伽合十礼",
	"surya-kriya": "苏利亚克里亚",
	"surya-shakti": "苏利亚夏克提",
	angamardana: "安伽玛达那",
	yogasanas: "瑜伽体式",
	"bhuta-shuddhi": "五大元素净化",
	shambhavi: "香巴维大手印",
	sck: "夏克提查拉纳克里亚",
	shoonya: "苏尼亚冥想",
	"isha-kriya": "Isha 克里亚"
};
var ZH_STEPS = {
	"surya-shakti/slow": {
		name: "慢速",
		hint: "热身：先做 3 轮慢速，或先做 1 轮苏利亚克里亚"
	},
	"surya-shakti/fast": { name: "快速" },
	"sck/nadha": { name: "纳达克里亚" },
	"sck/mudra": { name: "手印克里亚" },
	"sck/sukha-pranayama": { name: "苏卡调息" },
	"sck/mahath-prana": {
		name: "马哈特生命能量克里亚",
		hint: "固定 3 轮"
	},
	"sck/swana": { name: "斯瓦纳克里亚" },
	"sck/kaka": { name: "卡卡克里亚" },
	"sck/naga": {
		name: "纳加克里亚",
		hint: "1 轮"
	},
	"sck/pancha-sahitha": { name: "五合一克里亚" }
};
var SEED_GROUPS = new Map(SEED_CATALOG.groups.map((g) => [g.id, g.name]));
var SEED_PRACTICES = new Map(SEED_CATALOG.practices.map((p) => [p.id, p.name]));
var SEED_STEPS = /* @__PURE__ */ new Map();
for (const p of SEED_CATALOG.practices) for (const s of p.steps) SEED_STEPS.set(`${p.id}/${s.id}`, {
	name: s.name,
	...s.hint !== void 0 ? { hint: s.hint } : {}
});
function isUnmodifiedSeedText(stored, seedEn, seedZh) {
	const trimmed = stored.trim();
	if (trimmed === "") return false;
	if (seedEn !== void 0 && trimmed === seedEn) return true;
	if (seedZh !== void 0 && trimmed === seedZh) return true;
	return false;
}
/** Display name of a Group: uses the seed translation when not renamed by the Practitioner. */
function displayGroupName(group, locale = "en") {
	const seedEn = SEED_GROUPS.get(group.id);
	const seedZh = ZH_GROUPS[group.id];
	if (isUnmodifiedSeedText(group.name, seedEn, seedZh)) return locale === "zh-CN" ? seedZh !== null && seedZh !== void 0 ? seedZh : group.name : seedEn !== null && seedEn !== void 0 ? seedEn : group.name;
	return group.name;
}
/** Display name of a Practice: uses the seed translation when not renamed by the Practitioner. */
function displayPracticeName(practice, locale = "en") {
	const seedEn = SEED_PRACTICES.get(practice.id);
	const seedZh = ZH_PRACTICES[practice.id];
	if (isUnmodifiedSeedText(practice.name, seedEn, seedZh)) return locale === "zh-CN" ? seedZh !== null && seedZh !== void 0 ? seedZh : practice.name : seedEn !== null && seedEn !== void 0 ? seedEn : practice.name;
	return practice.name;
}
/** Display name of a Practice looked up by id in `catalog`, falling back to the raw id. */
function displayPracticeNameById(catalog, practiceId, locale = "en") {
	const p = findPractice(catalog, practiceId);
	return p ? displayPracticeName(p, locale) : practiceId;
}
/** Display name of a Step: uses the seed translation when not renamed by the Practitioner. */
function displayStepName(practiceId, step, locale = "en") {
	var _SEED_STEPS$get, _ZH_STEPS$key;
	const key = `${practiceId}/${step.id}`;
	const seedEn = (_SEED_STEPS$get = SEED_STEPS.get(key)) === null || _SEED_STEPS$get === void 0 ? void 0 : _SEED_STEPS$get.name;
	const seedZh = (_ZH_STEPS$key = ZH_STEPS[key]) === null || _ZH_STEPS$key === void 0 ? void 0 : _ZH_STEPS$key.name;
	if (isUnmodifiedSeedText(step.name, seedEn, seedZh)) return locale === "zh-CN" ? seedZh !== null && seedZh !== void 0 ? seedZh : step.name : seedEn !== null && seedEn !== void 0 ? seedEn : step.name;
	return step.name;
}
/** Display hint of a Step: uses the seed translation when not customized. */
function displayStepHint(practiceId, step, locale = "en") {
	var _SEED_STEPS$get2, _ZH_STEPS$key2;
	if (step.hint === void 0) return void 0;
	const key = `${practiceId}/${step.id}`;
	const seedEn = (_SEED_STEPS$get2 = SEED_STEPS.get(key)) === null || _SEED_STEPS$get2 === void 0 ? void 0 : _SEED_STEPS$get2.hint;
	const seedZh = (_ZH_STEPS$key2 = ZH_STEPS[key]) === null || _ZH_STEPS$key2 === void 0 ? void 0 : _ZH_STEPS$key2.hint;
	if (isUnmodifiedSeedText(step.hint, seedEn, seedZh)) return locale === "zh-CN" ? seedZh !== null && seedZh !== void 0 ? seedZh : step.hint : seedEn !== null && seedEn !== void 0 ? seedEn : step.hint;
	return step.hint;
}
/** True when a built-in seed Group has been given a custom name that overrides automatic translation. */
function isCustomizedSeedGroup(group) {
	const seedEn = SEED_GROUPS.get(group.id);
	return seedEn !== void 0 && !isUnmodifiedSeedText(group.name, seedEn, ZH_GROUPS[group.id]);
}
/** True when a built-in seed Practice has been given a custom name that overrides automatic translation. */
function isCustomizedSeedPractice(practice) {
	const seedEn = SEED_PRACTICES.get(practice.id);
	return seedEn !== void 0 && !isUnmodifiedSeedText(practice.name, seedEn, ZH_PRACTICES[practice.id]);
}
/** True when a built-in seed Step has been given a custom name that overrides automatic translation. */
function isCustomizedSeedStep(practiceId, step) {
	var _SEED_STEPS$get3, _ZH_STEPS$key3;
	const key = `${practiceId}/${step.id}`;
	const seedEn = (_SEED_STEPS$get3 = SEED_STEPS.get(key)) === null || _SEED_STEPS$get3 === void 0 ? void 0 : _SEED_STEPS$get3.name;
	return seedEn !== void 0 && !isUnmodifiedSeedText(step.name, seedEn, (_ZH_STEPS$key3 = ZH_STEPS[key]) === null || _ZH_STEPS$key3 === void 0 ? void 0 : _ZH_STEPS$key3.name);
}
/** Canonical seed name for a Group, Practice, or Step (used to reset a custom rename back to bilingual default). */
function seedGroupDefaultName(id, locale = "en") {
	var _ZH_GROUPS$id;
	const seedEn = SEED_GROUPS.get(id);
	if (seedEn === void 0) return void 0;
	return locale === "zh-CN" ? (_ZH_GROUPS$id = ZH_GROUPS[id]) !== null && _ZH_GROUPS$id !== void 0 ? _ZH_GROUPS$id : seedEn : seedEn;
}
function seedPracticeDefaultName(id, locale = "en") {
	var _ZH_PRACTICES$id;
	const seedEn = SEED_PRACTICES.get(id);
	if (seedEn === void 0) return void 0;
	return locale === "zh-CN" ? (_ZH_PRACTICES$id = ZH_PRACTICES[id]) !== null && _ZH_PRACTICES$id !== void 0 ? _ZH_PRACTICES$id : seedEn : seedEn;
}
function seedStepDefaultName(practiceId, stepId, locale = "en") {
	var _SEED_STEPS$get4, _ZH_STEPS$key$name, _ZH_STEPS$key4;
	const key = `${practiceId}/${stepId}`;
	const seedEn = (_SEED_STEPS$get4 = SEED_STEPS.get(key)) === null || _SEED_STEPS$get4 === void 0 ? void 0 : _SEED_STEPS$get4.name;
	if (seedEn === void 0) return void 0;
	return locale === "zh-CN" ? (_ZH_STEPS$key$name = (_ZH_STEPS$key4 = ZH_STEPS[key]) === null || _ZH_STEPS$key4 === void 0 ? void 0 : _ZH_STEPS$key4.name) !== null && _ZH_STEPS$key$name !== void 0 ? _ZH_STEPS$key$name : seedEn : seedEn;
}
/** Returns a view of `catalog` with every unmodified seed Group, Practice, Step, and hint localized to `locale`. */
function localizeCatalog(catalog, locale = "en") {
	return {
		...catalog,
		groups: catalog.groups.map((g) => ({
			...g,
			name: displayGroupName(g, locale)
		})),
		practices: catalog.practices.map((p) => ({
			...p,
			name: displayPracticeName(p, locale),
			steps: p.steps.map((s) => {
				const hint = displayStepHint(p.id, s, locale);
				return {
					...s,
					name: displayStepName(p.id, s, locale),
					...hint !== void 0 ? { hint } : {}
				};
			})
		}))
	};
}
/** Resolves a Practice name in either English or Chinese to its PracticeId, when it exists in `catalog`. */
function matchSeedPracticeByName(nameText, catalog) {
	const target = nameText.trim().toLowerCase();
	if (!target) return void 0;
	for (const p of catalog.practices) {
		const enName = displayPracticeName(p, "en").toLowerCase();
		const zhName = displayPracticeName(p, "zh-CN").toLowerCase();
		if (p.name.toLowerCase() === target || enName === target || zhName === target) return p.id;
	}
}
function stepSeedKey(practiceId, stepId) {
	return `${practiceId}/${stepId}`;
}
// packages/core/src/i18n/index.ts
var BUNDLES = {
	en: EN_MESSAGES,
	"zh-CN": ZH_CN_MESSAGES
};
function getMessages(locale = "en") {
	var _BUNDLES$locale;
	return (_BUNDLES$locale = BUNDLES[locale]) !== null && _BUNDLES$locale !== void 0 ? _BUNDLES$locale : EN_MESSAGES;
}
// packages/core/src/domain/stats.ts
var DAY_MS$1 = 864e5;
/** Calendar arithmetic in UTC, so offsets and DST never shift a day. */
function dayNumber(day) {
	const [y, m, d] = day.split("-").map(Number);
	return Date.UTC(y, m - 1, d) / DAY_MS$1;
}
function fromDayNumber(n) {
	return (/* @__PURE__ */ new Date(n * DAY_MS$1)).toISOString().slice(0, 10);
}
function addDays$1(day, n) {
	return fromDayNumber(dayNumber(day) + n);
}
/** Number of Entries of the Practice on each day. */
function countsByDay(entries, practiceId) {
	const counts = /* @__PURE__ */ new Map();
	for (const e of entries) {
		var _counts$get;
		if (e.practiceId !== practiceId) continue;
		const day = localDate(e.performedAt);
		counts.set(day, ((_counts$get = counts.get(day)) !== null && _counts$get !== void 0 ? _counts$get : 0) + 1);
	}
	return counts;
}
/** Consecutive days, counted back from today, with at least one Entry of the Practice. Today without an Entry does not break it if yesterday had one. */
function streak(entries, practiceId, today) {
	const counts = countsByDay(entries, practiceId);
	let day = counts.has(today) ? today : addDays$1(today, -1);
	let n = 0;
	while (counts.has(day)) {
		n++;
		day = addDays$1(day, -1);
	}
	return n;
}
/** How far each Routine current on `day` is, such as Shambhavi 1 of 2. */
function routinesOnDay(entries, routines, day) {
	const counts = /* @__PURE__ */ new Map();
	for (const e of entries) {
		var _counts$get2;
		if (localDate(e.performedAt) === day) counts.set(e.practiceId, ((_counts$get2 = counts.get(e.practiceId)) !== null && _counts$get2 !== void 0 ? _counts$get2 : 0) + 1);
	}
	return routines.filter((r) => isCurrentOn(r, day)).map((routine) => {
		var _counts$get3;
		return {
			routine,
			done: (_counts$get3 = counts.get(routine.practiceId)) !== null && _counts$get3 !== void 0 ? _counts$get3 : 0,
			target: routine.timesPerDay
		};
	});
}
/** One cell per day from `from` to `to`, inclusive. */
function heatmap(entries, routines, from, to) {
	const byDay = /* @__PURE__ */ new Map();
	for (const e of entries) {
		const day = localDate(e.performedAt);
		const list = byDay.get(day);
		if (list) list.push(e);
		else byDay.set(day, [e]);
	}
	const cells = [];
	for (let n = dayNumber(from); n <= dayNumber(to); n++) {
		var _byDay$get;
		const day = fromDayNumber(n);
		const dayEntries = (_byDay$get = byDay.get(day)) !== null && _byDay$get !== void 0 ? _byDay$get : [];
		const progress = routinesOnDay(dayEntries, routines, day);
		const met = progress.filter((p) => p.done >= p.target).length;
		cells.push({
			day,
			routineShare: progress.length === 0 ? null : met / progress.length,
			entryCount: dayEntries.length
		});
	}
	return cells;
}
function totals(entries, catalog, by) {
	const kinds = /* @__PURE__ */ new Map();
	const order = /* @__PURE__ */ new Map();
	const summed = (m) => !(m.kind === "count" && m.multiplies);
	catalog.practices.forEach((p, i) => {
		order.set(p.id, i);
		const own = /* @__PURE__ */ new Map();
		for (const m of p.measures) if (summed(m)) own.set(measureKey(p.id, m.id), m.kind);
		for (const s of p.steps) for (const m of s.measures) if (summed(m)) own.set(measureKey(p.id, m.id, s.id), m.kind);
		kinds.set(p.id, own);
	});
	const groups = /* @__PURE__ */ new Map();
	for (const e of entries) {
		var _g$minutes;
		const day = localDate(e.performedAt);
		const period = by === "week" ? isoWeek(day) : day.slice(0, 7);
		const id = `${period} ${e.practiceId}`;
		let g = groups.get(id);
		if (!g) {
			g = {
				period,
				practiceId: e.practiceId,
				entries: 0,
				sums: {},
				minutes: null
			};
			groups.set(id, g);
		}
		g.entries++;
		const own = kinds.get(e.practiceId);
		for (const [key, value] of Object.entries(e.values)) {
			var _g$sums$key, _g$sums$key2;
			const kind = own === null || own === void 0 ? void 0 : own.get(key);
			if (kind === "count") g.sums[key] = ((_g$sums$key = g.sums[key]) !== null && _g$sums$key !== void 0 ? _g$sums$key : 0) + value;
			else if (kind === "done") g.sums[key] = ((_g$sums$key2 = g.sums[key]) !== null && _g$sums$key2 !== void 0 ? _g$sums$key2 : 0) + (value !== 0 ? 1 : 0);
		}
		const minutes = entryMinutes(e, catalog);
		if (minutes !== null) g.minutes = ((_g$minutes = g.minutes) !== null && _g$minutes !== void 0 ? _g$minutes : 0) + minutes;
	}
	const rank = (id) => {
		var _order$get;
		return (_order$get = order.get(id)) !== null && _order$get !== void 0 ? _order$get : Number.MAX_SAFE_INTEGER;
	};
	return [...groups.values()].sort((a, b) => {
		if (a.period !== b.period) return a.period < b.period ? -1 : 1;
		const diff = rank(a.practiceId) - rank(b.practiceId);
		if (diff !== 0) return diff;
		return a.practiceId < b.practiceId ? -1 : a.practiceId > b.practiceId ? 1 : 0;
	});
}
var MISSES_TO_RESTART = 5;
/**
* A day is met when it has at least `routine.timesPerDay` Entries of the Practice.
* 5 missed days in a row restart the Mandala on the next day.
* Null when the Routine has no Mandala.
*/
function mandalaProgress(entries, routine, today) {
	const mandala = routine.mandala;
	if (!mandala) return null;
	const counts = countsByDay(entries, routine.practiceId);
	const todayDay = dayNumber(today);
	const last = routine.until !== void 0 ? Math.min(todayDay, dayNumber(routine.until)) : todayDay;
	let attemptStart = dayNumber(mandala.startDate);
	let met = 0;
	let missedInRow = 0;
	let restarts = 0;
	for (let n = attemptStart; n <= last && met < mandala.days; n++) {
		var _counts$get4;
		if (((_counts$get4 = counts.get(fromDayNumber(n))) !== null && _counts$get4 !== void 0 ? _counts$get4 : 0) >= routine.timesPerDay) {
			met++;
			missedInRow = 0;
		} else if (n < todayDay) {
			missedInRow++;
			if (missedInRow === MISSES_TO_RESTART) {
				restarts++;
				attemptStart = n + 1;
				met = 0;
				missedInRow = 0;
			}
		}
	}
	return {
		day: Math.max(0, last - attemptStart + 1),
		days: mandala.days,
		met,
		attemptStart: fromDayNumber(attemptStart),
		restarts,
		complete: met >= mandala.days
	};
}
var SURYA_SHAKTI = "surya-shakti";
var SURYA_KRIYA = "surya-kriya";
var SLOW_CYCLES = "surya-shakti/slow/cycles";
var FAST_CYCLES = "surya-shakti/fast/cycles";
var SURYA_KRIYA_CYCLES = "surya-kriya/cycles";
var WARMUP_SLOW_CYCLES = 3;
/**
* The Warm-up warning, or null. Warns when a Surya Shakti draft has fast Cycles,
* fewer than 3 slow Cycles, and no Surya Kriya Entry of at least 1 Cycle earlier the same day.
* A measure that was not recorded counts as 0.
*/
function warmupWarning(draft, entries, locale = "en") {
	var _draft$values$FAST_CY, _draft$values$SLOW_CY;
	if (draft.practiceId !== SURYA_SHAKTI) return null;
	const fast = (_draft$values$FAST_CY = draft.values[FAST_CYCLES]) !== null && _draft$values$FAST_CY !== void 0 ? _draft$values$FAST_CY : 0;
	const slow = (_draft$values$SLOW_CY = draft.values[SLOW_CYCLES]) !== null && _draft$values$SLOW_CY !== void 0 ? _draft$values$SLOW_CY : 0;
	if (fast <= 0 || slow >= WARMUP_SLOW_CYCLES) return null;
	const day = localDate(draft.performedAt);
	const at = instant(draft.performedAt);
	if (entries.some((e) => {
		var _e$values$SURYA_KRIYA;
		return e.practiceId === SURYA_KRIYA && ((_e$values$SURYA_KRIYA = e.values[SURYA_KRIYA_CYCLES]) !== null && _e$values$SURYA_KRIYA !== void 0 ? _e$values$SURYA_KRIYA : 0) >= 1 && localDate(e.performedAt) === day && instant(e.performedAt) <= at;
	})) return null;
	return getMessages(locale).entryForm.warmupWarning(WARMUP_SLOW_CYCLES);
}
// packages/core/src/log/csv.ts
var READING_COLUMNS = [
	"live",
	"day",
	"week",
	"month",
	"practice",
	"totalMinutes"
];
var TRAILING_COLUMNS = [
	"note",
	"deleted",
	"device",
	"deviceId",
	"entryId",
	"revisionId",
	"parentRevisionId",
	"recordedAt",
	"pairedWith",
	"v",
	"sum"
];
var MEASURE_PREFIX = "m:";
var BOM = "﻿";
var UNIT_SEPARATOR = "";
/**
* A text cell a person names (note, device, practice, practiceId) starting with one of these gets one
* leading apostrophe, so a spreadsheet never runs it as a formula. Import removes it.
*/
var FORMULA_START = /^[=+\-@']/;
/**
* Writes the whole Log as CSV text: UTF-8 byte-order mark, CRLF record ends,
* RFC 4180 quoting, one row per Revision sorted by performedAt then recordedAt.
* Reading columns (`live`, `day`, `week`, `month`, `practice`, `totalMinutes`) are derived here.
* Measure columns follow `catalog.measureKeys`, then any unknown keys found in Revisions, sorted.
*/
async function encodeLogCsv(revisions, catalog, locale = "en") {
	const known = new Set(catalog.measureKeys);
	const unknown = /* @__PURE__ */ new Set();
	for (const r of revisions) for (const key of Object.keys(r.values)) if (!known.has(key)) unknown.add(key);
	const measureKeys = [...catalog.measureKeys, ...[...unknown].sort()];
	const winners = winningRevisions(revisions);
	const sorted = [...revisions].sort((a, b) => instant(a.performedAt) - instant(b.performedAt) || compareText(a.recordedAt, b.recordedAt) || compareText(a.revisionId, b.revisionId));
	const lines = [[
		...READING_COLUMNS,
		"performedAt",
		"practiceId",
		...measureKeys.map((k) => MEASURE_PREFIX + k),
		...TRAILING_COLUMNS
	].map(quoteField).join(",")];
	for (const r of sorted) {
		var _winners$get, _r$parentRevisionId, _r$pairedWith;
		const day = localDate(r.performedAt);
		const live = !r.deleted && ((_winners$get = winners.get(r.entryId)) === null || _winners$get === void 0 ? void 0 : _winners$get.revisionId) === r.revisionId;
		const minutes = entryMinutes(r, catalog);
		const practiceDef = findPractice(catalog, r.practiceId);
		const cells = [
			live ? "1" : "0",
			day,
			isoWeek(day),
			day.slice(0, 7),
			guardText(practiceDef ? displayPracticeName(practiceDef, locale) : ""),
			minutes === null ? "" : String(Math.round(minutes * 100) / 100),
			r.performedAt,
			guardText(r.practiceId),
			...measureKeys.map((k) => {
				const value = r.values[k];
				return value === void 0 ? "" : String(value);
			}),
			guardText(normalizeNote(r.note)),
			r.deleted ? "1" : "0",
			guardText(r.device),
			r.deviceId,
			r.entryId,
			r.revisionId,
			(_r$parentRevisionId = r.parentRevisionId) !== null && _r$parentRevisionId !== void 0 ? _r$parentRevisionId : "",
			r.recordedAt,
			(_r$pairedWith = r.pairedWith) !== null && _r$pairedWith !== void 0 ? _r$pairedWith : "",
			String(r.v),
			await revisionChecksum(r)
		];
		lines.push(cells.map(quoteField).join(","));
	}
	return BOM + lines.map((l) => l + "\r\n").join("");
}
function compareText(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
function quoteField(value) {
	return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, "\"\"")}"` : value;
}
function guardText(text) {
	return FORMULA_START.test(text) ? `'${text}` : text;
}
function unguardText(cell) {
	return cell.startsWith("'") && FORMULA_START.test(cell.slice(1)) ? cell.slice(1) : cell;
}
/**
* The `sum` column: `s` plus 12 Crockford base32 characters of SHA-256 over the
* Revision's canonical parsed values, so reformatting that keeps a value's meaning
* keeps the checksum.
*/
async function revisionChecksum(revision) {
	return "s" + base32(sha256(encodeUtf8(canonicalForm(revision)))).slice(0, 12);
}
function canonicalForm(r) {
	var _r$parentRevisionId2, _parseRecordedAt, _parsePerformedAt, _r$pairedWith2;
	const measures = Object.entries(r.values).map(([key, value]) => [key, value]).sort(([a], [b]) => compareText(a, b)).map(([key, value]) => `${key}=${String(Number(value))}`);
	return [
		String(r.v),
		r.revisionId,
		r.entryId,
		(_r$parentRevisionId2 = r.parentRevisionId) !== null && _r$parentRevisionId2 !== void 0 ? _r$parentRevisionId2 : "",
		(_parseRecordedAt = parseRecordedAt(r.recordedAt)) !== null && _parseRecordedAt !== void 0 ? _parseRecordedAt : r.recordedAt,
		r.device,
		r.deviceId,
		r.deleted ? "1" : "0",
		r.practiceId,
		(_parsePerformedAt = parsePerformedAt(r.performedAt)) !== null && _parsePerformedAt !== void 0 ? _parsePerformedAt : r.performedAt,
		normalizeNote(r.note),
		(_r$pairedWith2 = r.pairedWith) !== null && _r$pairedWith2 !== void 0 ? _r$pairedWith2 : "",
		...measures
	].join(UNIT_SEPARATOR);
}
var TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
/** Reads `YYYY-MM-DDTHH:MM[:SS[.sss]]` with `T` or a space, and `Z`, `±HH:MM`, `±HHMM`, `±HH`, or no offset. */
function parseTimestamp(text) {
	const m = TIMESTAMP.exec(text.trim());
	if (!m) return null;
	const [, y, mo, d, h, mi, s, frac, zone] = m;
	const parts = {
		year: Number(y),
		month: Number(mo),
		day: Number(d),
		hour: Number(h),
		minute: Number(mi),
		second: Number(s !== null && s !== void 0 ? s : 0),
		millisecond: Number((frac !== null && frac !== void 0 ? frac : "").padEnd(3, "0").slice(0, 3)),
		offsetMinutes: parseOffset(zone)
	};
	if (parts.offsetMinutes === void 0) return null;
	const check = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second));
	return check.getUTCFullYear() === parts.year && check.getUTCMonth() === parts.month - 1 && check.getUTCDate() === parts.day && check.getUTCHours() === parts.hour && check.getUTCMinutes() === parts.minute && check.getUTCSeconds() === parts.second ? {
		...parts,
		offsetMinutes: parts.offsetMinutes
	} : null;
}
/** Minutes east of UTC; null when absent; undefined when out of range. */
function parseOffset(zone) {
	if (zone === void 0) return null;
	if (zone.toUpperCase() === "Z") return 0;
	const digits = zone.slice(1).replace(":", "");
	const hours = Number(digits.slice(0, 2));
	const minutes = Number(digits.slice(2) || 0);
	if (hours > 14 || minutes > 59) return void 0;
	return (zone.startsWith("-") ? -1 : 1) * (hours * 60 + minutes);
}
var pad2 = (n) => String(n).padStart(2, "0");
/** Canonical LocalDateTime `YYYY-MM-DDTHH:MM:SS±HH:MM`. No offset means the runtime's offset at that time. */
function parsePerformedAt(text) {
	const p = parseTimestamp(text);
	if (!p) return null;
	if (p.offsetMinutes === null) {
		const d = new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
		if (d.getFullYear() !== p.year || d.getMonth() !== p.month - 1 || d.getDate() !== p.day || d.getHours() !== p.hour || d.getMinutes() !== p.minute || d.getSeconds() !== p.second) return null;
		return toLocalDateTime(d);
	}
	const abs = Math.abs(p.offsetMinutes);
	const sign = p.offsetMinutes < 0 ? "-" : "+";
	return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}${sign}${pad2(Math.trunc(abs / 60))}:${pad2(abs % 60)}`;
}
/** Canonical UtcDateTime `YYYY-MM-DDTHH:MM:SS.sssZ`. No offset means the runtime's offset at that time. */
function parseRecordedAt(text) {
	const p = parseTimestamp(text);
	if (!p) return null;
	const ms = p.offsetMinutes === null ? new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond).getTime() : Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond) - p.offsetMinutes * 6e4;
	return new Date(ms).toISOString();
}
/** A problem that turns one row into a RowError. */
var RowProblem = class extends Error {};
/**
* Parses Log CSV text. Accepts a byte-order mark or none, CRLF or LF, columns in any order,
* and unknown extra columns (ignored). A bad row becomes a RowError and does not stop the rest.
* `catalog` resolves a Practice name to its id in `new` rows.
*/
async function parseLogCsv(text, catalog, locale = "en") {
	const msg = getMessages(locale).logImport;
	const body = text.startsWith(BOM) ? text.slice(1) : text;
	const delimiter = detectDelimiter(body);
	const [header, ...data] = splitRecords(body, delimiter).filter((r) => r.fields.some((f) => f.trim() !== ""));
	if (!header) return {
		rows: [],
		errors: []
	};
	const columns = /* @__PURE__ */ new Map();
	header.fields.forEach((name, i) => {
		const trimmed = name.trim();
		if (!columns.has(trimmed)) columns.set(trimmed, i);
	});
	if (!columns.has("performedAt")) return {
		rows: [],
		errors: [{
			line: header.line,
			message: msg.headerMissingPerformedAt
		}]
	};
	const measureColumns = [...columns].filter(([name]) => name.startsWith(MEASURE_PREFIX) && name.length > 2);
	const rows = [];
	const errors = [];
	for (const record of data) {
		const cell = (name) => {
			var _record$fields$i;
			const i = columns.get(name);
			return i === void 0 ? "" : (_record$fields$i = record.fields[i]) !== null && _record$fields$i !== void 0 ? _record$fields$i : "";
		};
		try {
			if (record.unterminated) throw new RowProblem(msg.unterminatedQuote);
			rows.push(await parseRow(record.line, cell, measureColumns, delimiter, catalog, msg));
		} catch (e) {
			if (!(e instanceof RowProblem)) throw e;
			errors.push({
				line: record.line,
				message: e.message
			});
		}
	}
	return {
		rows,
		errors
	};
}
async function parseRow(line, cell, measureColumns, delimiter, catalog, msg) {
	const performedAtText = cell("performedAt").trim();
	if (performedAtText === "") throw new RowProblem(msg.performedAtBlank);
	const performedAt = parsePerformedAt(performedAtText);
	if (!performedAt) throw new RowProblem(msg.performedAtInvalid(performedAtText));
	const values = {};
	for (const [name] of measureColumns) {
		const raw = cell(name).trim();
		if (raw === "") continue;
		const value = parseMeasure$1(raw, delimiter);
		if (value === null) throw new RowProblem(msg.measureNotNumber(name, raw));
		values[name.slice(2)] = value;
	}
	const note = normalizeNote(unguardText(cell("note")));
	const deleted = parseFlag(cell("deleted"), "deleted", msg);
	const practiceIdText = unguardText(cell("practiceId").trim());
	const entryIdText = cell("entryId").trim();
	const revisionIdText = cell("revisionId").trim();
	if (entryIdText === "") {
		if (revisionIdText !== "") throw new RowProblem(msg.revisionWithoutEntryId(revisionIdText));
		return {
			kind: "new",
			line,
			draft: {
				practiceId: resolvePractice(practiceIdText, unguardText(cell("practice").trim()), catalog, msg),
				performedAt,
				values,
				note
			},
			deleted
		};
	}
	if (revisionIdText === "") throw new RowProblem(msg.entryMissingRevisionId(entryIdText));
	if (practiceIdText === "") throw new RowProblem(msg.practiceIdBlank);
	const recordedAtText = cell("recordedAt").trim();
	const recordedAt = parseRecordedAt(recordedAtText);
	if (!recordedAt) throw new RowProblem(msg.recordedAtInvalid(recordedAtText));
	const vText = cell("v").trim();
	if (vText !== "" && Number(vText) !== 1) throw new RowProblem(msg.unsupportedVersion(vText));
	const revision = {
		v: 1,
		revisionId: parseRevisionId(revisionIdText, "revisionId", msg),
		entryId: parseEntryId(entryIdText, "entryId", msg),
		parentRevisionId: optional(cell("parentRevisionId"), (s) => parseRevisionId(s, "parentRevisionId", msg)),
		recordedAt,
		device: unguardText(cell("device")),
		deviceId: parseDeviceId(cell("deviceId").trim(), msg),
		deleted,
		practiceId: practiceIdText,
		performedAt,
		values,
		note,
		pairedWith: optional(cell("pairedWith"), (s) => parseEntryId(s, "pairedWith", msg))
	};
	const sum = cell("sum").trim().toLowerCase();
	return sum !== "" && sum === await revisionChecksum(revision) ? {
		kind: "intact",
		line,
		revision
	} : {
		kind: "edited",
		line,
		found: revision
	};
}
var NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
/** A measure cell: a decimal number, TRUE or FALSE for a done Step, or `15,5` in a semicolon file. */
function parseMeasure$1(raw, delimiter) {
	const upper = raw.toUpperCase();
	if (upper === "TRUE") return 1;
	if (upper === "FALSE") return 0;
	const text = delimiter === ";" && /^[+-]?\d+,\d+$/.test(raw) ? raw.replace(",", ".") : raw;
	if (!NUMBER.test(text)) return null;
	const n = Number(text);
	return Number.isFinite(n) ? n : null;
}
function parseFlag(raw, column, msg) {
	const text = raw.trim().toUpperCase();
	if (text === "" || text === "0" || text === "FALSE") return false;
	if (text === "1" || text === "TRUE") return true;
	throw new RowProblem(msg.invalidFlag(column, raw.trim()));
}
function parseEntryId(text, column, msg) {
	if (!isEntryId(text)) throw new RowProblem(msg.invalidEntryId(column, text));
	return text;
}
function parseDeviceId(text, msg) {
	if (text === "") throw new RowProblem(msg.deviceIdBlank);
	if (!isDeviceId(text)) throw new RowProblem(msg.invalidDeviceId(text));
	return text;
}
function parseRevisionId(text, column, msg) {
	if (!isRevisionId(text)) throw new RowProblem(msg.invalidRevisionId(column, text));
	return text;
}
function optional(raw, parse) {
	const text = raw.trim();
	return text === "" ? null : parse(text);
}
/** A `new` row names its Practice by id or by Catalog name (English or Chinese), case-insensitively. */
function resolvePractice(practiceIdText, nameText, catalog, msg) {
	const byId = practiceIdText === "" ? void 0 : findPractice(catalog, practiceIdText);
	if (byId) return byId.id;
	const byName = matchSeedPracticeByName(nameText, catalog);
	if (byName) return byName;
	if (practiceIdText === "" && nameText.trim() === "") throw new RowProblem(msg.newRowMissingPractice);
	throw new RowProblem(msg.unknownCatalogPractice(practiceIdText || nameText.trim()));
}
/**
* Comma, or semicolon when the header record has more semicolons than commas outside quotes, as Excel writes in some
* locales. A quoted column name can hold either character and a line break, so only unquoted characters count.
*/
function detectDelimiter(text) {
	let commas = 0;
	let semicolons = 0;
	let quoted = false;
	for (const c of text) if (c === "\"") quoted = !quoted;
	else if (quoted) continue;
	else if (c === ",") commas++;
	else if (c === ";") semicolons++;
	else if (c === "\r" || c === "\n") break;
	return semicolons > commas ? ";" : ",";
}
/** RFC 4180 records with the 1-based line each starts on. Accepts CRLF, LF, or CR record ends. */
function splitRecords(text, delimiter) {
	const records = [];
	let fields = [];
	let field = "";
	let fieldStart = true;
	let quoted = false;
	let line = 1;
	let recordLine = 1;
	const endRecord = (unterminated) => {
		fields.push(field);
		records.push({
			line: recordLine,
			fields,
			unterminated
		});
		fields = [];
		field = "";
		fieldStart = true;
	};
	for (let i = 0; i < text.length; i++) {
		const c = text.charAt(i);
		if (quoted) {
			if (c === "\"") {
				if (text.charAt(i + 1) === "\"") {
					field += "\"";
					i++;
				} else quoted = false;
				continue;
			}
			if (c === "\n" || c === "\r" && text.charAt(i + 1) !== "\n") line++;
			field += c;
			continue;
		}
		if (c === "\"" && fieldStart) {
			quoted = true;
			fieldStart = false;
		} else if (c === delimiter) {
			fields.push(field);
			field = "";
			fieldStart = true;
		} else if (c === "\r" || c === "\n") {
			if (c === "\r" && text.charAt(i + 1) === "\n") i++;
			endRecord(false);
			line++;
			recordLine = line;
		} else {
			field += c;
			fieldStart = false;
		}
	}
	if (quoted) endRecord(true);
	else if (field !== "" || fields.length > 0) endRecord(false);
	return records;
}
/**
* Decodes an imported file's bytes line by line. Each line is strict UTF-8 when it can be,
* and Windows-1252 otherwise, which Excel's plain "CSV (Comma delimited)" save produces.
* Decoding per line keeps the UTF-8 rows of a file that an editor appended a Windows-1252 row to.
* A leading byte-order mark is dropped. `windows1252Lines` lists the 1-based lines that needed the fallback.
*/
function decodeFileBytes(bytes) {
	const body = bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191 ? bytes.subarray(3) : bytes;
	const parts = [];
	const windows1252Lines = [];
	for (let start = 0, line = 1; start < body.length; line++) {
		let stop = body.length;
		for (let i = start; i < body.length; i++) {
			const b = body[i];
			if (b === 10) {
				stop = i + 1;
				break;
			}
			if (b === 13) {
				stop = body[i + 1] === 10 ? i + 2 : i + 1;
				break;
			}
		}
		const chunk = body.subarray(start, stop);
		try {
			parts.push(decodeUtf8Fatal(chunk));
		} catch {
			parts.push(decodeWindows1252(chunk));
			windows1252Lines.push(line);
		}
		start = stop;
	}
	return {
		text: parts.join(""),
		encoding: windows1252Lines.length > 0 ? "windows-1252" : "utf-8",
		windows1252Lines
	};
}
// packages/core/src/log/revise.ts
/**
* `recordedAt` for a new Revision of an Entry: the later of `now` and 1 ms after
* the Entry's latest Revision, so an edit always sorts after what it edits.
*/
function nextRecordedAt(existing, ctx) {
	let t = ctx.now.getTime();
	for (const r of existing) t = Math.max(t, Date.parse(r.recordedAt) + 1);
	return new Date(t).toISOString();
}
/** The first Revision of a new Entry. */
function createEntry(draft, ctx) {
	return {
		v: 1,
		revisionId: newRevisionId(),
		entryId: newEntryId(),
		parentRevisionId: null,
		recordedAt: nextRecordedAt([], ctx),
		device: ctx.device,
		deviceId: ctx.deviceId,
		deleted: false,
		practiceId: draft.practiceId,
		performedAt: draft.performedAt,
		values: { ...draft.values },
		note: normalizeNote(draft.note),
		pairedWith: null
	};
}
/** The current winner of one Entry's history. Throws on an empty history. */
function winnerOf(history) {
	const [winner] = winningRevisions(history).values();
	if (!winner) throw new Error("Entry has no Revisions");
	return winner;
}
/** A new Revision of `history`'s Entry that replaces `parent`. */
function childOf(history, parent, content, ctx) {
	return {
		v: 1,
		revisionId: newRevisionId(),
		entryId: parent.entryId,
		parentRevisionId: parent.revisionId,
		recordedAt: nextRecordedAt(history, ctx),
		device: ctx.device,
		deviceId: ctx.deviceId,
		deleted: content.deleted,
		practiceId: content.practiceId,
		performedAt: content.performedAt,
		values: { ...content.values },
		note: normalizeNote(content.note),
		pairedWith: content.pairedWith
	};
}
/** A new Revision that replaces the current winner of `history`. */
function successor(history, content, ctx) {
	return childOf(history, winnerOf(history), content, ctx);
}
/**
* A Revision that changes an existing Entry. `history` is every Revision of that Entry.
* The parent is the current winner.
*/
function editEntry(history, draft, ctx) {
	return successor(history, {
		...draft,
		deleted: false,
		pairedWith: null
	}, ctx);
}
/** A delete Revision. Copies practiceId and performedAt from the winner, empties values and note. */
function deleteEntry(history, ctx) {
	return deleteWithPair(history, null, ctx);
}
function deleteWithPair(history, pairedWith, ctx) {
	const winner = winnerOf(history);
	return successor(history, {
		deleted: true,
		practiceId: winner.practiceId,
		performedAt: winner.performedAt,
		values: {},
		note: "",
		pairedWith
	}, ctx);
}
/**
* Makes the content of `revisionId` current and settles every Conflict of the Entry.
* Writes one Revision with that content on each leaf (a Revision no other Revision names
* as its parent) whose content differs, the current winner last. In a history without
* Conflicts that is one Revision whose parent is the winner. Restoring the winner's own
* content writes only on the losing leaves, which is how "Keep this" settles a Conflict.
*/
function restoreRevision(history, revisionId, ctx) {
	const target = history.find((r) => r.revisionId === revisionId);
	if (!target) throw new Error(`Revision ${revisionId} is not in this Entry's history`);
	const winner = winnerOf(history);
	const parents = new Set(history.map((r) => r.parentRevisionId));
	const leaves = history.filter((r) => !parents.has(r.revisionId) && r !== winner);
	const written = [];
	for (const leaf of [...leaves, winner]) {
		if (sameContent(leaf, target)) continue;
		written.push(childOf([...history, ...written], leaf, {
			...target,
			pairedWith: null
		}, ctx));
	}
	return written;
}
/** A likely-duplicate answer about a pair whose Entries are no longer both live. */
var StaleDuplicateError = class extends Error {
	constructor() {
		super("One of these Entries was deleted since this list was shown, so nothing was saved.");
		this.name = "StaleDuplicateError";
	}
};
/**
* Answers a likely-duplicate flag about Entries `a` and `b`.
* `same-session`: deletes the Entry that is not the survivor, with pairedWith = survivor.
* The survivor is the Entry with the smaller entryId. An entryId never changes, so two devices
* that answer separately delete the same side even when one of them edited a side first.
* `different-sessions`: appends a copy of `a`'s winner with pairedWith = b.
* Throws StaleDuplicateError when either Entry is deleted, so a stale answer never deletes the other.
*/
function answerDuplicate(historyA, historyB, answer, ctx) {
	const a = winnerOf(historyA);
	const b = winnerOf(historyB);
	if (a.deleted || b.deleted) throw new StaleDuplicateError();
	if (answer === "different-sessions") return successor(historyA, {
		...a,
		pairedWith: b.entryId
	}, ctx);
	return a.entryId < b.entryId ? deleteWithPair(historyB, a.entryId, ctx) : deleteWithPair(historyA, b.entryId, ctx);
}
// packages/core/src/log/merge.ts
/** True when two copies of a Revision are equal as the checksum sees them. */
function sameRevision(a, b) {
	return a.v === b.v && a.revisionId === b.revisionId && a.entryId === b.entryId && a.parentRevisionId === b.parentRevisionId && a.recordedAt === b.recordedAt && a.device === b.device && a.deviceId === b.deviceId && a.deleted === b.deleted && a.pairedWith === b.pairedWith && sameContent({
		...a,
		deleted: false
	}, {
		...b,
		deleted: false
	});
}
var contentOf = (r) => r.deleted ? {
	deleted: true,
	practiceId: r.practiceId,
	performedAt: r.performedAt,
	values: {},
	note: ""
} : {
	deleted: false,
	practiceId: r.practiceId,
	performedAt: r.performedAt,
	values: r.values,
	note: r.note
};
/**
* Applies the cells a spreadsheet changed in a superseded row (`from` became `to`)
* to the current version `base`, so cells the Practitioner did not touch keep the newer values.
*/
function applyRowEdits(base, from, to) {
	if (to.deleted) return to;
	if (from.deleted || base.deleted) return to;
	const pick = (field) => to[field] !== from[field] ? to[field] : base[field];
	const values = { ...base.values };
	for (const key of /* @__PURE__ */ new Set([...Object.keys(from.values), ...Object.keys(to.values)])) {
		if (from.values[key] === to.values[key]) continue;
		const value = to.values[key];
		if (value === void 0) delete values[key];
		else values[key] = value;
	}
	return {
		deleted: false,
		practiceId: pick("practiceId"),
		performedAt: pick("performedAt"),
		note: pick("note"),
		values
	};
}
/**
* The id a `new` row's Entry gets, the same on every device that imports the row.
* It hashes performedAt's clock time without the offset: a cell written without an offset
* gets the importing device's offset, which differs between devices in different zones.
*/
function newRowEntryId(draft) {
	const values = Object.entries(draft.values).sort(([a], [b]) => compareStrings(a, b)).map(([k, v]) => `${k}=${v}`);
	const clockTime = draft.performedAt.slice(0, 19);
	return entryIdFromText([
		draft.practiceId,
		clockTime,
		normalizeNote(draft.note),
		...values
	].join(""));
}
/**
* `start`, its parent, that Revision's parent, and so on. Stops at a parent missing from `byId`
* or at a Revision already listed, so a parentRevisionId loop in stored data cannot hang a walk.
*/
function* lineage(start, byId) {
	const seen = /* @__PURE__ */ new Set();
	for (let cur = start; cur && !seen.has(cur.revisionId);) {
		seen.add(cur.revisionId);
		yield cur;
		if (cur.parentRevisionId === null) break;
		const parent = byId.get(cur.parentRevisionId);
		if (!parent || parent.entryId !== start.entryId) break;
		cur = parent;
	}
}
/** True when following parentRevisionId from `r` leads back to `r`. */
function ownAncestor(r, byId) {
	let last = r;
	for (const x of lineage(r, byId)) last = x;
	return last.parentRevisionId === r.revisionId;
}
/** True when `after` is `before`'s UTF-8 bytes read as Windows-1252, such as "நல்லது" turned into "à®¨à®²à¯...". */
function noteMisdecoded(before, after) {
	return /[\u0080-\u{10ffff}]/u.test(before) && decodeWindows1252(encodeUtf8(before)) === after;
}
/** True when `after` has "?" where `before` had a non-ASCII character, as a lossy spreadsheet save leaves it. */
function noteLostText(before, after) {
	const b = Array.from(before);
	const a = Array.from(after);
	const nonAscii = (c) => {
		var _c$codePointAt;
		return c !== void 0 && ((_c$codePointAt = c.codePointAt(0)) !== null && _c$codePointAt !== void 0 ? _c$codePointAt : 0) > 127;
	};
	if (a.some((c, i) => c === "?" && nonAscii(b[i]))) return true;
	const questionMarks = (cs) => cs.filter((c) => c === "?").length;
	return questionMarks(a) > questionMarks(b) && b.some(nonAscii) && !a.some(nonAscii);
}
function measureDef(catalog, key) {
	for (const p of catalog.practices) {
		for (const m of p.measures) if (measureKey(p.id, m.id) === key) return m;
		for (const s of p.steps) for (const m of s.measures) if (measureKey(p.id, m.id, s.id) === key) return m;
	}
}
/** Warnings about the content a spreadsheet row asks this device to write. */
function contentWarnings(line, content, catalog, msg) {
	if (content.deleted) return [];
	const out = [];
	if (!findPractice(catalog, content.practiceId)) out.push({
		line,
		message: msg.unknownPracticeWarning(content.practiceId)
	});
	for (const [key, value] of Object.entries(content.values)) {
		const def = measureDef(catalog, key);
		if ((def === null || def === void 0 ? void 0 : def.kind) === "count" && def.allowed && !def.allowed.includes(value)) out.push({
			line,
			message: msg.measureOutsideAllowed(key, value, def.allowed)
		});
	}
	return out;
}
/** Warnings that compare a spreadsheet-edited row with the Revision it was exported from. */
function damageWarnings(line, before, after, msg) {
	const out = [];
	if (noteLostText(before.note, after.note)) out.push({
		line,
		message: msg.noteLostNonAscii(after.note, before.note)
	});
	if (noteMisdecoded(before.note, after.note)) out.push({
		line,
		message: msg.noteGarbledWindows1252(after.note, before.note)
	});
	if (before.performedAt !== after.performedAt && before.performedAt.slice(0, 19) === after.performedAt.slice(0, 19)) out.push({
		line,
		message: msg.performedAtOffsetChanged(before.performedAt, after.performedAt)
	});
	return out;
}
function fieldOrder(catalog) {
	const position = new Map(catalog.measureKeys.map((k, i) => [k, i]));
	return (a, b) => {
		var _position$get, _position$get2;
		const pa = (_position$get = position.get(a)) !== null && _position$get !== void 0 ? _position$get : 1e400;
		const pb = (_position$get2 = position.get(b)) !== null && _position$get2 !== void 0 ? _position$get2 : 1e400;
		if (pa !== pb) return pa - pb;
		return a < b ? -1 : a > b ? 1 : 0;
	};
}
/**
* Field changes between an Entry's winner before and after the import.
* `lastLive` is the content the Entry showed before it was deleted, when `before` is a delete.
*/
function diffWinners(before, after, catalog, lastLive) {
	var _live$values;
	const live = before && !before.deleted ? before : lastLive;
	if (!before && after.deleted) return [];
	if ((before === null || before === void 0 ? void 0 : before.deleted) && after.deleted) return [];
	const change = (field, b, a) => ({
		entryId: after.entryId,
		practiceId: after.practiceId,
		field,
		before: b,
		after: a
	});
	if (live && after.deleted) return [change("deleted", false, true)];
	const out = [];
	if (before === null || before === void 0 ? void 0 : before.deleted) out.push(change("deleted", true, false));
	const from = (field) => live ? live[field] : null;
	for (const field of [
		"practiceId",
		"performedAt",
		"note"
	]) if (from(field) !== after[field]) out.push(change(field, from(field), after[field]));
	const beforeValues = (_live$values = live === null || live === void 0 ? void 0 : live.values) !== null && _live$values !== void 0 ? _live$values : {};
	const keys = [.../* @__PURE__ */ new Set([...Object.keys(beforeValues), ...Object.keys(after.values)])].sort(fieldOrder(catalog));
	for (const key of keys) {
		var _beforeValues$key, _after$values$key;
		const b = (_beforeValues$key = beforeValues[key]) !== null && _beforeValues$key !== void 0 ? _beforeValues$key : null;
		const a = (_after$values$key = after.values[key]) !== null && _after$values$key !== void 0 ? _after$values$key : null;
		if (b !== a) out.push(change(key, b, a));
	}
	return out;
}
/**
* Plans the import of `parsed` into a device holding `local`.
* An `edited` row becomes a new Revision whose parent is the row's revisionId, written by this device.
* A `new` row becomes a new Entry. Importing the same file twice plans nothing the second time.
*/
function planImport(local, parsed, catalog, ctx, locale = "en") {
	const msg = getMessages(locale).logImport;
	const warnings = [];
	const localById = new Map(local.map((r) => [r.revisionId, r]));
	let alreadyPresent = 0;
	let unchangedEditedRows = 0;
	let skippedEditedRows = 0;
	const fromFile = /* @__PURE__ */ new Map();
	const disputed = /* @__PURE__ */ new Set();
	for (const row of parsed.rows) {
		if (row.kind !== "intact") continue;
		const r = row.revision;
		const held = localById.get(r.revisionId);
		if (held) {
			alreadyPresent++;
			if (!sameRevision(held, r)) warnings.push({
				line: row.line,
				message: msg.revisionDiffersLocal(r.revisionId)
			});
			continue;
		}
		const seen = fromFile.get(r.revisionId);
		if (!seen) fromFile.set(r.revisionId, {
			line: row.line,
			revision: r
		});
		else if (!sameRevision(seen.revision, r)) {
			disputed.add(r.revisionId);
			warnings.push({
				line: row.line,
				message: msg.revisionDuplicateInFile(r.revisionId, seen.line)
			});
		}
	}
	const candidates = [...fromFile.values()].filter((x) => !disputed.has(x.revision.revisionId));
	const ancestry = new Map([...local, ...candidates.map((x) => x.revision)].map((r) => [r.revisionId, r]));
	const errors = [];
	const incomingRows = candidates.filter(({ line, revision }) => {
		if (revision.parentRevisionId !== null) {
			const parent = ancestry.get(revision.parentRevisionId);
			if (parent && parent.entryId !== revision.entryId) {
				errors.push({
					line,
					message: msg.parentWrongEntry(revision.revisionId, revision.parentRevisionId)
				});
				return false;
			}
		}
		if (!ownAncestor(revision, ancestry)) return true;
		errors.push({
			line,
			message: msg.revisionOwnAncestor(revision.revisionId)
		});
		return false;
	});
	const incoming = incomingRows.map((x) => x.revision);
	const unknownPractices = /* @__PURE__ */ new Map();
	for (const { line, revision } of incomingRows) if (!revision.deleted && !findPractice(catalog, revision.practiceId) && !unknownPractices.has(revision.practiceId)) unknownPractices.set(revision.practiceId, line);
	for (const [practiceId, line] of unknownPractices) warnings.push({
		line,
		message: msg.practiceNotInCatalogHint(practiceId)
	});
	const byId = /* @__PURE__ */ new Map();
	const histories = /* @__PURE__ */ new Map();
	const winnersByEntry = /* @__PURE__ */ new Map();
	const add = (r) => {
		byId.set(r.revisionId, r);
		const h = histories.get(r.entryId);
		if (h) h.push(r);
		else histories.set(r.entryId, [r]);
		const cur = winnersByEntry.get(r.entryId);
		if (!cur || beats(r, cur)) winnersByEntry.set(r.entryId, r);
	};
	for (const r of local) add(r);
	for (const r of incoming) add(r);
	const spreadsheetEdits = [];
	const write = (r) => {
		spreadsheetEdits.push(r);
		add(r);
	};
	const exportedFrom = (row) => {
		var _byId$get;
		return (_byId$get = byId.get(row.found.revisionId)) !== null && _byId$get !== void 0 ? _byId$get : row.found;
	};
	const editedRows = parsed.rows.filter((row) => row.kind === "edited").sort((x, y) => beats(exportedFrom(x), exportedFrom(y)) ? 1 : beats(exportedFrom(y), exportedFrom(x)) ? -1 : 0);
	const newRows = parsed.rows.filter((row) => row.kind === "new");
	for (const row of [...editedRows, ...newRows]) if (row.kind === "edited") {
		var _histories$get;
		const found = row.found;
		const edited = contentOf(found);
		const history = (_histories$get = histories.get(found.entryId)) !== null && _histories$get !== void 0 ? _histories$get : [];
		const winner = winnersByEntry.get(found.entryId);
		const original = byId.get(found.revisionId);
		if (!original || !winner) {
			warnings.push({
				line: row.line,
				message: msg.editedFromUnknownVersion(found.entryId)
			});
			skippedEditedRows++;
			continue;
		}
		const superseded = original.revisionId !== winner.revisionId;
		const content = superseded ? applyRowEdits(winner, original, edited) : edited;
		if ([...lineage(winner, byId)].some((r) => {
			if (r.parentRevisionId === found.revisionId && sameContent(r, edited)) return true;
			if (!superseded || r.parentRevisionId === null || !beats(r, original)) return false;
			const parent = byId.get(r.parentRevisionId);
			if (!parent || sameContent(parent, r)) return false;
			return sameContent(r, applyRowEdits(parent, original, edited));
		}) || sameContent(original, edited) || sameContent(winner, content)) {
			unchangedEditedRows++;
			continue;
		}
		if (superseded) warnings.push({
			line: row.line,
			message: msg.editedFromOlderVersion(found.entryId)
		});
		warnings.push(...damageWarnings(row.line, original, edited, msg));
		warnings.push(...contentWarnings(row.line, content, catalog, msg));
		write({
			v: 1,
			revisionId: newRevisionId(),
			entryId: found.entryId,
			parentRevisionId: superseded ? winner.revisionId : found.revisionId,
			recordedAt: nextRecordedAt(history, ctx),
			device: ctx.device,
			deviceId: ctx.deviceId,
			deleted: content.deleted,
			practiceId: content.practiceId,
			performedAt: content.performedAt,
			values: { ...content.values },
			note: content.note,
			pairedWith: found.pairedWith
		});
	} else if (row.kind === "new") {
		if (row.deleted) {
			warnings.push({
				line: row.line,
				message: msg.newRowMarkedDeleted
			});
			continue;
		}
		const draft = row.draft;
		const asContent = {
			practiceId: draft.practiceId,
			performedAt: draft.performedAt,
			values: draft.values,
			note: draft.note,
			deleted: false
		};
		const entryId = newRowEntryId(asContent);
		if (histories.has(entryId) || [...winnersByEntry.values()].some((w) => sameContent(w, asContent))) {
			alreadyPresent++;
			continue;
		}
		warnings.push(...contentWarnings(row.line, asContent, catalog, msg));
		write({
			...createEntry(draft, ctx),
			entryId
		});
	}
	const before = winningRevisions(local);
	const changedWinners = [...winnersByEntry.values()].filter((w) => {
		var _before$get;
		return ((_before$get = before.get(w.entryId)) === null || _before$get === void 0 ? void 0 : _before$get.revisionId) !== w.revisionId;
	}).sort((a, b) => instant(a.performedAt) - instant(b.performedAt) || (a.entryId < b.entryId ? -1 : 1));
	const lastLive = (r) => {
		if (r) {
			for (const x of lineage(r, byId)) if (!x.deleted) return x;
		}
	};
	const changes = changedWinners.flatMap((w) => {
		const was = before.get(w.entryId);
		return diffWinners(was, w, catalog, lastLive(was));
	});
	warnings.sort((a, b) => a.line - b.line);
	return {
		incoming,
		spreadsheetEdits,
		changes,
		unchangedEditedRows,
		skippedEditedRows,
		alreadyPresent,
		warnings,
		errors
	};
}
var byOrder = (a, b) => beats(a, b) ? -1 : beats(b, a) ? 1 : 0;
/**
* Every Conflict in the Log (ADR 0001 merge step 3). A group of sides with the same content,
* such as one answer given on two devices, is not a Conflict unless a branch below it still differs.
*/
function findConflicts(revisions) {
	const histories = /* @__PURE__ */ new Map();
	for (const r of revisions) {
		const h = histories.get(r.entryId);
		if (h) h.push(r);
		else histories.set(r.entryId, [r]);
	}
	const out = [];
	for (const [entryId, history] of histories) {
		var _children$get;
		const winner = winningRevisions(history).get(entryId);
		if (!winner) continue;
		const byId = new Map(history.map((r) => [r.revisionId, r]));
		const children = /* @__PURE__ */ new Map();
		for (const r of history) children.set(r.parentRevisionId, [...(_children$get = children.get(r.parentRevisionId)) !== null && _children$get !== void 0 ? _children$get : [], r]);
		const winnerLine = new Set([...lineage(winner, byId)].map((r) => r.revisionId));
		const losingAt = /* @__PURE__ */ new Map();
		for (const leaf of history) {
			var _children$get2, _losingAt$get;
			if (children.has(leaf.revisionId) || leaf === winner || sameContent(leaf, winner)) continue;
			if (((_children$get2 = children.get(leaf.parentRevisionId)) !== null && _children$get2 !== void 0 ? _children$get2 : []).some((s) => s !== leaf && winnerLine.has(s.revisionId) && sameContent(s, leaf))) continue;
			let cur = leaf;
			for (const r of lineage(leaf, byId)) {
				if (winnerLine.has(r.revisionId)) break;
				cur = r;
			}
			losingAt.set(cur.parentRevisionId, [...(_losingAt$get = losingAt.get(cur.parentRevisionId)) !== null && _losingAt$get !== void 0 ? _losingAt$get : [], leaf]);
		}
		for (const [parentRevisionId, sides] of children) {
			var _losingAt$get2;
			if (sides.length < 2) continue;
			const losing = ((_losingAt$get2 = losingAt.get(parentRevisionId)) !== null && _losingAt$get2 !== void 0 ? _losingAt$get2 : []).sort(byOrder);
			const [head, ...rest] = sides;
			if (losing.length === 0 && head && rest.every((r) => sameContent(r, head))) continue;
			out.push({
				entryId,
				parentRevisionId,
				revisions: [...sides].sort(byOrder),
				losing
			});
		}
	}
	return out.sort((a, b) => {
		var _a$parentRevisionId, _b$parentRevisionId;
		return compareStrings(a.entryId, b.entryId) || compareStrings((_a$parentRevisionId = a.parentRevisionId) !== null && _a$parentRevisionId !== void 0 ? _a$parentRevisionId : "", (_b$parentRevisionId = b.parentRevisionId) !== null && _b$parentRevisionId !== void 0 ? _b$parentRevisionId : "");
	});
}
var DUPLICATE_WINDOW_MS = 18e5;
/**
* Live Entries of the same Practice whose performedAt are within 30 minutes and whose
* first Revisions came from different devices, minus pairs already answered through pairedWith.
* Devices differ by deviceId, so a renamed device never pairs with itself.
* When `precomputedLive` is provided, it must contain the exact live Entries of `revisions`
* sorted ascending by `instant(performedAt)`, as returned by `currentEntries` or `entriesFromWinners`.
*/
function findDuplicates(revisions, precomputedLive) {
	const firstDevice = /* @__PURE__ */ new Map();
	const answered = /* @__PURE__ */ new Set();
	const pairKey = (x, y) => x < y ? `${x} ${y}` : `${y} ${x}`;
	for (const r of revisions) {
		const earliest = firstDevice.get(r.entryId);
		if (!earliest || beats(earliest, r)) firstDevice.set(r.entryId, r);
		if (r.pairedWith !== null) answered.add(pairKey(r.entryId, r.pairedWith));
	}
	const live = precomputedLive !== null && precomputedLive !== void 0 ? precomputedLive : currentEntries(revisions);
	const out = [];
	for (let i = 0; i < live.length; i++) {
		const a = live[i];
		if (!a) continue;
		for (let j = i + 1; j < live.length; j++) {
			var _firstDevice$get, _firstDevice$get2;
			const b = live[j];
			if (!b) continue;
			if (instant(b.performedAt) - instant(a.performedAt) > DUPLICATE_WINDOW_MS) break;
			if (a.practiceId !== b.practiceId) continue;
			if (((_firstDevice$get = firstDevice.get(a.entryId)) === null || _firstDevice$get === void 0 ? void 0 : _firstDevice$get.deviceId) === ((_firstDevice$get2 = firstDevice.get(b.entryId)) === null || _firstDevice$get2 === void 0 ? void 0 : _firstDevice$get2.deviceId)) continue;
			if (answered.has(pairKey(a.entryId, b.entryId))) continue;
			const aFirst = instant(a.performedAt) < instant(b.performedAt) || instant(a.performedAt) === instant(b.performedAt) && a.entryId < b.entryId;
			out.push(aFirst ? {
				a,
				b
			} : {
				a: b,
				b: a
			});
		}
	}
	return out;
}
function compareStrings(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
// packages/core/src/store/config-file.ts
/** Pretty-printed JSON, stable key order. */
function encodeConfigJson(config) {
	return `${JSON.stringify(configJson(config), null, 2)}\n`;
}
var configJson = (c) => ({
	v: c.v,
	catalog: catalogJson(c.catalog),
	routines: c.routines.map(routineJson)
});
var catalogJson = (c) => ({
	groups: c.groups.map((g) => ({
		id: g.id,
		name: g.name,
		...g.hidden ? { hidden: true } : {}
	})),
	practices: c.practices.map(practiceJson),
	measureKeys: [...c.measureKeys]
});
var practiceJson = (p) => ({
	id: p.id,
	groupId: p.groupId,
	name: p.name,
	...p.hidden ? { hidden: true } : {},
	measures: p.measures.map(measureJson),
	steps: p.steps.map(stepJson)
});
var stepJson = (s) => ({
	id: s.id,
	name: s.name,
	...s.hint !== void 0 ? { hint: s.hint } : {},
	...s.hidden ? { hidden: true } : {},
	measures: s.measures.map(measureJson)
});
var measureJson = (m) => m.kind === "done" ? {
	kind: m.kind,
	id: m.id,
	default: m.default
} : {
	kind: m.kind,
	id: m.id,
	unit: m.unit,
	default: m.default,
	...m.allowed ? { allowed: [...m.allowed] } : {},
	...m.multiplies !== void 0 ? { multiplies: m.multiplies } : {}
};
var routineJson = (r) => ({
	id: r.id,
	practiceId: r.practiceId,
	timesPerDay: r.timesPerDay,
	since: r.since,
	...r.until !== void 0 ? { until: r.until } : {},
	...r.mandala ? { mandala: {
		startDate: r.mandala.startDate,
		days: r.mandala.days
	} } : {}
});
/**
* Parses and validates Config JSON from a file. Rejects unknown `v`, duplicate ids,
* Routines that name unknown Practices, and a Routine `until` before its `since`.
* `measureKeys` is append only, so the result keeps every key the current Config has, in its
* position, even when the file lacks it. Then come new keys from the file, then keys of
* Practices the file's list lacks.
*/
function parseConfigJson(text, current, locale = "en") {
	const msg = getMessages(locale).configImport;
	const show = (x) => x === void 0 ? msg.nothing : JSON.stringify(x);
	const fail = (errors) => ({
		ok: false,
		errors
	});
	let raw;
	try {
		raw = JSON.parse(text);
	} catch (e) {
		return fail([msg.invalidJson(e instanceof Error ? e.message : String(e))]);
	}
	if (!isObj(raw)) return fail([msg.expectedRootObject]);
	if (raw.v !== 1) return fail([msg.unsupportedVersion(show(raw.v))]);
	if (!isObj(raw.catalog)) return fail([msg.missingCatalog]);
	const errors = [];
	const groups = parseList(raw.catalog.groups, "catalog.groups", errors, msg, (g, i) => parseGroup(g, i, errors, msg));
	uniqueIds(groups, (id) => msg.duplicateGroup(id), errors);
	const groupIds = new Set(groups.map((g) => g.id));
	const practices = parseList(raw.catalog.practices, "catalog.practices", errors, msg, (p, i) => parsePractice(p, i, groupIds, errors, msg));
	uniqueIds(practices, (id) => msg.duplicatePractice(id), errors);
	const practiceIds = new Set(practices.map((p) => p.id));
	const importedKeys = parseList(raw.catalog.measureKeys, "catalog.measureKeys", errors, msg, (k, i) => {
		if (typeof k === "string" && k.trim() !== "" && k === k.trim()) return k;
		errors.push(msg.invalidMeasureKey(i + 1, show(k)));
	});
	const routines = parseList(raw.routines, "routines", errors, msg, (r, i) => parseRoutine(r, i, practiceIds, errors, msg));
	uniqueIds(routines, (id) => msg.duplicateRoutine(id), errors);
	if (errors.length > 0) return fail(errors);
	const measureKeys = [...current.catalog.measureKeys];
	const seen = new Set(measureKeys);
	for (const key of [...importedKeys, ...practices.flatMap(practiceMeasureKeys)]) {
		if (seen.has(key)) continue;
		seen.add(key);
		measureKeys.push(key);
	}
	return {
		ok: true,
		config: {
			v: 1,
			catalog: {
				groups,
				practices,
				measureKeys
			},
			routines
		}
	};
}
var isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
var showVal = (x, msg) => x === void 0 ? msg.nothing : JSON.stringify(x);
var isFiniteNumber = (x) => typeof x === "number" && Number.isFinite(x);
var isNonNegativeNumber = (x) => isFiniteNumber(x) && x >= 0;
var isPositiveInteger = (x) => Number.isInteger(x) && x >= 1;
var UNITS = [
	"cycles",
	"repetitions",
	"times",
	"minutes",
	"seconds",
	"postures"
];
/** Parses each item of a list, keeping the ones that parse. */
function parseList(x, where, errors, msg, item) {
	if (!Array.isArray(x)) {
		errors.push(msg.mustBeList(where, showVal(x, msg)));
		return [];
	}
	const out = [];
	x.forEach((value, i) => {
		const parsed = item(value, i);
		if (parsed !== void 0) out.push(parsed);
	});
	return out;
}
function uniqueIds(items, message, errors) {
	const seen = /* @__PURE__ */ new Set();
	const reported = /* @__PURE__ */ new Set();
	for (const { id } of items) {
		if (seen.has(id) && !reported.has(id)) {
			errors.push(message(id));
			reported.add(id);
		}
		seen.add(id);
	}
}
/** `Practice "sck"` when the item has a usable id, else `Practice 3`. */
function itemLabel(kind, x, i, msg) {
	const label = msg.kindLabel(kind);
	return isObj(x) && typeof x.id === "string" && x.id !== "" ? `${label} "${x.id}"` : `${label} ${i + 1}`;
}
/** Reads an object item's id and name. Ids may not contain `/`, which separates MeasureKey parts. */
function readIdAndName(o, where, errors, msg) {
	let ok = true;
	if (typeof o.id !== "string" || o.id.trim() === "" || o.id !== o.id.trim() || o.id.includes("/")) {
		errors.push(msg.invalidIdNoSlash(where, showVal(o.id, msg)));
		ok = false;
	}
	if (typeof o.name !== "string" || o.name.trim() === "") {
		errors.push(msg.invalidName(where, showVal(o.name, msg)));
		ok = false;
	}
	return ok ? {
		id: o.id,
		name: o.name
	} : void 0;
}
/** Returns `{ hidden: true }`, `{}`, or undefined after reporting a bad value. */
function readHidden(o, where, errors, msg) {
	if (o.hidden === void 0 || o.hidden === false) return {};
	if (o.hidden === true) return { hidden: true };
	errors.push(msg.invalidHidden(where, showVal(o.hidden, msg)));
}
function parseGroup(x, i, errors, msg) {
	const where = itemLabel("Group", x, i, msg);
	if (!isObj(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
	const idName = readIdAndName(x, where, errors, msg);
	const hidden = readHidden(x, where, errors, msg);
	if (!idName || !hidden) return void 0;
	return {
		id: idName.id,
		name: idName.name,
		...hidden
	};
}
function parsePractice(x, i, groupIds, errors, msg) {
	const where = itemLabel("Practice", x, i, msg);
	if (!isObj(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
	const idName = readIdAndName(x, where, errors, msg);
	const hidden = readHidden(x, where, errors, msg);
	let groupOk = true;
	if (typeof x.groupId !== "string" || !groupIds.has(x.groupId)) {
		errors.push(msg.unknownGroup(where, showVal(x.groupId, msg)));
		groupOk = false;
	}
	const measures = parseMeasures(x.measures, where, "Practice", errors, msg);
	const steps = parseList(x.steps, msg.stepsListLabel(where), errors, msg, (s, j) => parseStep(s, j, where, errors, msg));
	uniqueIds(steps, (id) => msg.duplicateStep(where, id), errors);
	if (measures && measures.length > 0 && steps.length > 0) {
		errors.push(msg.practiceBothMeasuresAndSteps(where));
		return;
	}
	if (!idName || !hidden || !groupOk || !measures) return void 0;
	return {
		id: idName.id,
		groupId: x.groupId,
		name: idName.name,
		...hidden,
		measures,
		steps
	};
}
function parseStep(x, i, practiceWhere, errors, msg) {
	const where = `${practiceWhere} ${itemLabel("Step", x, i, msg)}`;
	if (!isObj(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
	const idName = readIdAndName(x, where, errors, msg);
	const hidden = readHidden(x, where, errors, msg);
	let hintOk = true;
	if (x.hint !== void 0 && typeof x.hint !== "string") {
		errors.push(msg.invalidHint(where, showVal(x.hint, msg)));
		hintOk = false;
	}
	const measures = parseMeasures(x.measures, where, "Step", errors, msg);
	if (!idName || !hidden || !hintOk || !measures) return void 0;
	return {
		id: idName.id,
		name: idName.name,
		...typeof x.hint === "string" ? { hint: x.hint } : {},
		...hidden,
		measures
	};
}
/** Parses the measures of one Practice or Step. Names a measure in errors only when the owner has several. */
function parseMeasures(x, ownerWhere, ownerKind, errors, msg) {
	if (!Array.isArray(x)) return void errors.push(msg.measuresMustBeList(ownerWhere, showVal(x, msg)));
	const before = errors.length;
	const label = (m, i) => x.length > 1 ? `${ownerWhere} ${itemLabel("measure", m, i, msg)}` : ownerWhere;
	const ok = x.map((m, i) => parseMeasure(m, label(m, i), errors, msg)).filter((m) => m !== void 0);
	uniqueIds(ok, (id) => msg.duplicateMeasureId(ownerWhere, id), errors);
	const ids = new Set(ok.map((m) => m.id));
	ok.forEach((m, i) => {
		if (m.kind === "count" && m.multiplies !== void 0) {
			if (m.multiplies === m.id) errors.push(msg.multipliesSelf(label(m, i), m.id));
			else if (!ids.has(m.multiplies)) errors.push(msg.multipliesNotInOwner(label(m, i), m.multiplies, ownerKind));
		}
	});
	return errors.length === before ? ok : void 0;
}
function parseMeasure(x, where, errors, msg) {
	if (!isObj(x)) return void errors.push(msg.measureMustBeObject(where, showVal(x, msg)));
	if (typeof x.id !== "string" || x.id.trim() === "" || x.id !== x.id.trim() || x.id.includes("/")) {
		errors.push(msg.invalidMeasureId(where, showVal(x.id, msg)));
		return;
	}
	const id = x.id;
	if (x.kind === "done") {
		if (x.default !== 0 && x.default !== 1) return void errors.push(msg.invalidDoneDefault(where, showVal(x.default, msg)));
		return {
			kind: "done",
			id,
			default: x.default
		};
	}
	if (x.kind !== "count") return void errors.push(msg.invalidMeasureKind(where, showVal(x.kind, msg)));
	const before = errors.length;
	if (!UNITS.includes(x.unit)) errors.push(msg.invalidUnit(where, UNITS, showVal(x.unit, msg)));
	if (!isNonNegativeNumber(x.default)) errors.push(msg.invalidCountDefault(where, showVal(x.default, msg)));
	let allowed;
	if (x.allowed !== void 0) {
		if (!Array.isArray(x.allowed) || x.allowed.length === 0 || !x.allowed.every(isNonNegativeNumber)) errors.push(msg.invalidAllowed(where, showVal(x.allowed, msg)));
		else {
			allowed = x.allowed;
			if (isNonNegativeNumber(x.default) && !allowed.includes(x.default)) errors.push(msg.defaultOutsideAllowed(where, x.default, allowed));
		}
	}
	if (x.multiplies !== void 0 && typeof x.multiplies !== "string") errors.push(msg.invalidMultiplies(where, showVal(x.multiplies, msg)));
	if (errors.length > before) return void 0;
	return {
		kind: "count",
		id,
		unit: x.unit,
		default: x.default,
		...allowed ? { allowed } : {},
		...typeof x.multiplies === "string" ? { multiplies: x.multiplies } : {}
	};
}
var isLocalDate = (x) => {
	if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
	const [y, m, d] = x.split("-").map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};
function parseRoutine(x, i, practiceIds, errors, msg) {
	const where = itemLabel("Routine", x, i, msg);
	if (!isObj(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
	const before = errors.length;
	if (typeof x.id !== "string" || x.id.trim() === "" || x.id !== x.id.trim()) errors.push(msg.invalidRoutineId(where, showVal(x.id, msg)));
	if (typeof x.practiceId !== "string" || !practiceIds.has(x.practiceId)) errors.push(msg.unknownPractice(where, showVal(x.practiceId, msg)));
	if (!isPositiveInteger(x.timesPerDay)) errors.push(msg.invalidTimesPerDay(where, showVal(x.timesPerDay, msg)));
	if (!isLocalDate(x.since)) errors.push(msg.invalidSince(where, showVal(x.since, msg)));
	if (x.until !== void 0) {
		if (!isLocalDate(x.until)) errors.push(msg.invalidUntil(where, showVal(x.until, msg)));
		else if (isLocalDate(x.since) && x.until < x.since) errors.push(msg.untilBeforeSince(where, x.until, x.since));
	}
	let mandala;
	if (x.mandala !== void 0) {
		if (!isObj(x.mandala)) errors.push(msg.invalidMandalaObject(where, showVal(x.mandala, msg)));
		else {
			const { startDate, days } = x.mandala;
			if (!isLocalDate(startDate)) errors.push(msg.invalidMandalaStartDate(where, showVal(startDate, msg)));
			if (!isPositiveInteger(days)) errors.push(msg.invalidMandalaDays(where, showVal(days, msg)));
			if (isLocalDate(startDate) && isPositiveInteger(days)) mandala = {
				startDate,
				days
			};
		}
	}
	if (errors.length > before) return void 0;
	return {
		id: x.id,
		practiceId: x.practiceId,
		timesPerDay: x.timesPerDay,
		since: x.since,
		...x.until !== void 0 ? { until: x.until } : {},
		...mandala ? { mandala } : {}
	};
}
/** Human-readable lines for the import preview, such as "Rename Practice sck: X → Y". */
function diffConfig(before, after, locale = "en") {
	const d = getMessages(locale).configDiff;
	const lines = [];
	const byId = (items) => new Map(items.map((item) => [item.id, item]));
	const visibility = (kind, name, was, now) => {
		if (!was && now) lines.push(d.hide(kind, name));
		if (was && !now) lines.push(d.show(kind, name));
	};
	const oldGroups = byId(before.catalog.groups);
	for (const g of after.catalog.groups) {
		const old = oldGroups.get(g.id);
		const gName = displayGroupName(g, locale);
		if (!old) {
			lines.push(d.addGroup(gName));
			continue;
		}
		const oldName = displayGroupName(old, locale);
		if (oldName !== gName) lines.push(d.renameGroup(g.id, oldName, gName));
		visibility("Group", gName, old.hidden, g.hidden);
	}
	const newGroups = byId(after.catalog.groups);
	for (const g of before.catalog.groups) if (!newGroups.has(g.id)) lines.push(d.removeGroup(displayGroupName(g, locale)));
	const groupName = (id) => {
		var _newGroups$get;
		const found = (_newGroups$get = newGroups.get(id)) !== null && _newGroups$get !== void 0 ? _newGroups$get : oldGroups.get(id);
		return found ? displayGroupName(found, locale) : id;
	};
	const oldPractices = byId(before.catalog.practices);
	for (const p of after.catalog.practices) {
		const old = oldPractices.get(p.id);
		const pName = displayPracticeName(p, locale);
		if (!old) {
			lines.push(d.addPractice(pName));
			continue;
		}
		const oldName = displayPracticeName(old, locale);
		if (oldName !== pName) lines.push(d.renamePractice(p.id, oldName, pName));
		if (old.groupId !== p.groupId) lines.push(d.movePracticeGroup(pName, groupName(old.groupId), groupName(p.groupId)));
		visibility("Practice", pName, old.hidden, p.hidden);
		diffMeasures(old.measures, p.measures, pName, lines, locale);
		const oldSteps = byId(old.steps);
		for (const s of p.steps) {
			const oldStep = oldSteps.get(s.id);
			const sName = displayStepName(p.id, s, locale);
			if (!oldStep) {
				lines.push(d.addStep(sName, pName));
				continue;
			}
			const oldStepName = displayStepName(p.id, oldStep, locale);
			if (oldStepName !== sName) lines.push(d.renameStep(p.id, s.id, oldStepName, sName));
			const oldHint = displayStepHint(p.id, oldStep, locale);
			const newHint = displayStepHint(p.id, s, locale);
			if (oldHint !== newHint) lines.push(d.changeStepHint(sName, pName, oldHint !== null && oldHint !== void 0 ? oldHint : d.measureAbsent.none, newHint !== null && newHint !== void 0 ? newHint : d.measureAbsent.none));
			visibility("Step", d.stepInPractice(sName, pName), oldStep.hidden, s.hidden);
			diffMeasures(oldStep.measures, s.measures, `${pName} ${sName}`, lines, locale);
		}
		const newSteps = byId(p.steps);
		for (const s of old.steps) if (!newSteps.has(s.id)) lines.push(d.removeStep(displayStepName(p.id, s, locale), pName));
	}
	const newPractices = byId(after.catalog.practices);
	for (const p of before.catalog.practices) if (!newPractices.has(p.id)) lines.push(d.removePractice(displayPracticeName(p, locale)));
	const practiceName = (id) => {
		var _newPractices$get;
		const found = (_newPractices$get = newPractices.get(id)) !== null && _newPractices$get !== void 0 ? _newPractices$get : oldPractices.get(id);
		return found ? displayPracticeName(found, locale) : id;
	};
	const oldRoutines = byId(before.routines);
	for (const r of after.routines) {
		const old = oldRoutines.get(r.id);
		if (!old) {
			lines.push(d.addRoutine(describeRoutine(r, practiceName(r.practiceId), locale)));
			continue;
		}
		const changes = routineChanges(old, r, practiceName, locale);
		if (changes.length > 0) lines.push(d.changeRoutine(practiceName(r.practiceId), changes.join(", ")));
		if (r.until !== void 0 && r.until !== old.until) lines.push(d.endedRoutine(practiceName(r.practiceId), r.until));
		if (r.until === void 0 && old.until !== void 0) lines.push(d.turnedRoutineBackOn(practiceName(r.practiceId)));
	}
	const newRoutines = byId(after.routines);
	for (const r of before.routines) if (!newRoutines.has(r.id)) lines.push(d.removeRoutine(describeRoutine(r, practiceName(r.practiceId), locale)));
	return lines;
}
var MEASURE_FIELDS = [
	[
		"kind",
		(m) => m.kind,
		""
	],
	[
		"unit",
		(m) => m.kind === "count" ? m.unit : void 0,
		"none"
	],
	[
		"default",
		(m) => String(m.default),
		""
	],
	[
		"allowed",
		(m) => {
			var _m$allowed;
			return m.kind === "count" ? (_m$allowed = m.allowed) === null || _m$allowed === void 0 ? void 0 : _m$allowed.join(", ") : void 0;
		},
		"any"
	],
	[
		"multiplies",
		(m) => m.kind === "count" && m.multiplies !== void 0 ? `"${m.multiplies}"` : void 0,
		"nothing"
	]
];
function diffMeasures(before, after, owner, lines, locale) {
	const d = getMessages(locale).configDiff;
	const old = new Map(before.map((m) => [m.id, m]));
	for (const m of after) {
		const was = old.get(m.id);
		if (!was) {
			lines.push(d.addMeasure(m.id, owner));
			continue;
		}
		for (const [key, value, absentKey] of MEASURE_FIELDS) {
			const from = value(was);
			const to = value(m);
			const absent = absentKey === "" ? "" : d.measureAbsent[absentKey];
			if (from !== to) lines.push(d.changeMeasureField(owner, m.id, d.measureFields[key], from !== null && from !== void 0 ? from : absent, to !== null && to !== void 0 ? to : absent));
		}
	}
	const kept = new Set(after.map((m) => m.id));
	for (const m of before) if (!kept.has(m.id)) lines.push(d.removeMeasure(m.id, owner));
}
function mandalaDesc(m, locale) {
	const d = getMessages(locale).configDiff;
	return m ? d.mandalaDesc(m.days, m.startDate) : d.noMandala;
}
function describeRoutine(r, name, locale) {
	const d = getMessages(locale).configDiff;
	return d.describeRoutine(name, d.timesPerDay(r.timesPerDay), r.since, r.mandala ? d.mandalaDesc(r.mandala.days, r.mandala.startDate) : void 0, r.until);
}
function routineChanges(old, now, practiceName, locale) {
	const d = getMessages(locale).configDiff;
	const changes = [];
	if (old.practiceId !== now.practiceId) changes.push(d.routinePracticeChange(practiceName(old.practiceId), practiceName(now.practiceId)));
	if (old.timesPerDay !== now.timesPerDay) changes.push(`${d.timesPerDay(old.timesPerDay)} → ${d.timesPerDay(now.timesPerDay)}`);
	if (old.since !== now.since) changes.push(d.routineSinceChange(old.since, now.since));
	if (mandalaDesc(old.mandala, locale) !== mandalaDesc(now.mandala, locale)) changes.push(`${mandalaDesc(old.mandala, locale)} → ${mandalaDesc(now.mandala, locale)}`);
	return changes;
}
// packages/core/src/app/catalog-edit.ts
/**
* A lowercase id made from a name, unique among `taken`: "Kapalbhati" becomes "kapalbhati",
* then "kapalbhati-2". Letters of any script stay, so "ஜல நேதி" becomes "ஜல-நேதி". `taken` holds
* only this device's ids, so a name with no letters or digits gets a random id that another
* device cannot also pick.
*/
function uniqueId(name, taken) {
	const used = new Set(taken);
	const base = name.toLowerCase().normalize("NFKD").replace(/([a-z])\p{M}+/gu, "$1").normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || `item-${randomBase32(8)}`;
	if (!used.has(base)) return base;
	let n = 2;
	while (used.has(`${base}-${n}`)) n++;
	return `${base}-${n}`;
}
function makeMeasure(m) {
	return m.kind === "done" ? {
		kind: "done",
		id: "done",
		default: 1
	} : {
		kind: "count",
		id: m.unit,
		unit: m.unit,
		default: m.default
	};
}
/** Practice ids taken by the Catalog or named by a MeasureKey. */
function takenPracticeIds(catalog) {
	return [...catalog.practices.map((p) => p.id), ...catalog.measureKeys.map((k) => {
		var _k$split$;
		return (_k$split$ = k.split("/")[0]) !== null && _k$split$ !== void 0 ? _k$split$ : "";
	})];
}
/** Step ids of a Practice taken by its Steps or named by a MeasureKey `<practiceId>/<stepId>/<measureId>`. */
function takenStepIds(catalog, practice) {
	const inKeys = catalog.measureKeys.flatMap((k) => {
		const [practiceId, stepId, measureId] = k.split("/");
		return practiceId === practice.id && stepId !== void 0 && measureId !== void 0 ? [stepId] : [];
	});
	return [...practice.steps.map((s) => s.id), ...inKeys];
}
function appendKeys(existing, keys) {
	const out = [...existing];
	const seen = new Set(existing);
	for (const k of keys) {
		if (seen.has(k)) continue;
		seen.add(k);
		out.push(k);
	}
	return out;
}
function updateGroup(catalog, id, patch) {
	return {
		...catalog,
		groups: catalog.groups.map((g) => g.id === id ? {
			...g,
			...patch
		} : g)
	};
}
function updatePractice(catalog, id, patch) {
	return {
		...catalog,
		practices: catalog.practices.map((p) => p.id === id ? {
			...p,
			...patch
		} : p)
	};
}
function updateStep(catalog, practiceId, stepId, patch) {
	return {
		...catalog,
		practices: catalog.practices.map((p) => p.id === practiceId ? {
			...p,
			steps: p.steps.map((s) => s.id === stepId ? {
				...s,
				...patch
			} : s)
		} : p)
	};
}
/** Changes a measure's Default or allowed values. `allowed: null` removes the allowed set. */
function updateMeasure(catalog, practiceId, stepId, measureId, patch) {
	const apply = (m) => {
		if (m.id !== measureId) return m;
		if (m.kind === "done") return patch.default === void 0 ? m : {
			...m,
			default: patch.default ? 1 : 0
		};
		const next = { ...m };
		if (patch.default !== void 0) next.default = patch.default;
		if (patch.allowed === null) delete next.allowed;
		else if (patch.allowed !== void 0) next.allowed = patch.allowed;
		return next;
	};
	return {
		...catalog,
		practices: catalog.practices.map((p) => {
			if (p.id !== practiceId) return p;
			if (stepId === void 0) return {
				...p,
				measures: p.measures.map(apply)
			};
			return {
				...p,
				steps: p.steps.map((s) => s.id === stepId ? {
					...s,
					measures: s.measures.map(apply)
				} : s)
			};
		})
	};
}
/** Adds a Practice at the end of its Group's list and appends its MeasureKeys. */
function addPractice(catalog, input) {
	const id = uniqueId(input.name, takenPracticeIds(catalog));
	const base = {
		id,
		groupId: input.groupId,
		name: input.name.trim()
	};
	const practice = "measure" in input ? {
		...base,
		measures: [makeMeasure(input.measure)],
		steps: []
	} : {
		...base,
		measures: [],
		steps: [{
			id: uniqueId(input.firstStep.name, []),
			name: input.firstStep.name.trim(),
			measures: [makeMeasure(input.firstStep.measure)]
		}]
	};
	let lastInGroup = -1;
	catalog.practices.forEach((p, i) => {
		if (p.groupId === input.groupId) lastInGroup = i;
	});
	const practices = [...catalog.practices];
	practices.splice(lastInGroup === -1 ? practices.length : lastInGroup + 1, 0, practice);
	return {
		catalog: {
			...catalog,
			practices,
			measureKeys: appendKeys(catalog.measureKeys, practiceMeasureKeys(practice))
		},
		practiceId: id
	};
}
/** True when a Step can be added: the Practice records its values in Steps, not on itself. */
function canAddStep(practice) {
	return practice.measures.length === 0;
}
/** Adds a Step at the end of a Practice and appends its MeasureKey. */
function addStep(catalog, practiceId, name, measure) {
	let added = [];
	const practices = catalog.practices.map((p) => {
		if (p.id !== practiceId || !canAddStep(p)) return p;
		const stepId = uniqueId(name, takenStepIds(catalog, p));
		const def = makeMeasure(measure);
		added = [measureKey(p.id, def.id, stepId)];
		return {
			...p,
			steps: [...p.steps, {
				id: stepId,
				name: name.trim(),
				measures: [def]
			}]
		};
	});
	return {
		...catalog,
		practices,
		measureKeys: appendKeys(catalog.measureKeys, added)
	};
}
/** Parses "4, 6, 8" into allowed values. Blank means no allowed set. */
function parseAllowed(text, locale = "en") {
	const parts = text.split(/[\s,，]+/).map((s) => s.trim()).filter(Boolean);
	if (parts.length === 0) return {
		ok: true,
		allowed: null
	};
	const numbers = parts.map(Number);
	if (numbers.some((n) => !Number.isInteger(n) || n < 0)) return {
		ok: false,
		message: getMessages(locale).validation.allowedValuesInvalid
	};
	return {
		ok: true,
		allowed: [...new Set(numbers)].sort((a, b) => a - b)
	};
}
/** Problems that block saving the Catalog, in words. */
function catalogProblems(catalog, locale = "en") {
	const v = getMessages(locale).validation;
	const problems = [];
	for (const g of catalog.groups) if (!g.name.trim()) problems.push(v.groupNeedsName(g.id));
	for (const p of catalog.practices) {
		if (!p.name.trim()) problems.push(v.practiceNeedsName(p.id));
		const pLabel = p.name.trim() ? displayPracticeName(p, locale) : p.id;
		const check = (m, where) => {
			if (m.kind !== "count") return;
			if (!Number.isFinite(m.default) || m.default < 0) problems.push(v.defaultNonNegative(where));
			if (m.allowed && m.allowed.length > 0 && !m.allowed.includes(m.default)) problems.push(v.defaultOutsideAllowed(where, m.default, m.allowed));
		};
		for (const m of p.measures) check(m, pLabel);
		for (const s of p.steps) {
			if (!s.name.trim()) problems.push(v.stepNeedsName(pLabel));
			const sLabel = s.name.trim() ? displayStepName(p.id, s, locale) : s.id;
			for (const m of s.measures) check(m, `${pLabel}, ${sLabel}`);
		}
	}
	return problems;
}
// packages/core/src/app/format.ts
var DAY_MS = 864e5;
function utcDate(day) {
	const [y, m, d] = day.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d));
}
function fromUtcDate(date) {
	return date.toISOString().slice(0, 10);
}
function addDays(day, n) {
	return fromUtcDate(new Date(utcDate(day).getTime() + n * DAY_MS));
}
/** Whole calendar days from `a` to `b`. Positive when `b` is later. */
function daysBetween(a, b) {
	return Math.round((utcDate(b).getTime() - utcDate(a).getTime()) / DAY_MS);
}
/** 0 for Monday through 6 for Sunday. */
function weekdayIndex(day) {
	return (utcDate(day).getUTCDay() + 6) % 7;
}
/** The Monday on or before `day`. */
function weekStart(day) {
	return addDays(day, -weekdayIndex(day));
}
/** True when `value` is a valid `YYYY-MM-DD` calendar date. */
function isValidLocalDate(value) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!m) return false;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const dt = new Date(Date.UTC(y, mo - 1, d));
	return !Number.isNaN(dt.getTime()) && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
/** Shifts `(year, monthIndex0)` by `delta` months across year boundaries. */
function monthShift(year, monthIndex0, delta) {
	const dt = new Date(Date.UTC(year, monthIndex0 + delta, 1));
	return {
		year: dt.getUTCFullYear(),
		monthIndex0: dt.getUTCMonth()
	};
}
/** Formats a month and year, such as "December 2026" or "2026年12月". */
function formatMonthYear(year, monthIndex0, locale = "en") {
	return getMessages(locale).format.formatMonthPeriod(String(year), monthIndex0);
}
/** Relative label compared to `nowDay`, or null when `day === nowDay`. */
function relativeDayLabel(day, nowDay, locale = "en") {
	const diff = daysBetween(day, nowDay);
	const m = getMessages(locale);
	if (diff === 0) return null;
	if (diff === 1) return m.history.yesterday;
	if (diff > 1) return m.format.daysAgo(diff);
	return m.format.inDays(-diff);
}
function formatMinutesHHMM(totalMinutes) {
	const clamped = Math.max(0, Math.min(1439, totalMinutes));
	return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}
/** First wall-clock minute on `day` at or after `startMinutes` that exists in local time (skipping DST spring-forward gaps), or earlier on `day` if none follow. */
function firstValidTimeOnDay(day, startMinutes) {
	const clamped = Math.max(0, Math.min(1439, startMinutes));
	for (let m = clamped; m <= 1439; m++) {
		const dt = fromDateAndTime(day, formatMinutesHHMM(m));
		if (dt) return dt;
	}
	for (let m = clamped - 1; m >= 0; m--) {
		const dt = fromDateAndTime(day, formatMinutesHHMM(m));
		if (dt) return dt;
	}
	return null;
}
/**
* Sensible time pre-fill when logging on `day`: now when `day` is today,
* `07:00` when the day has no Entries yet, or 5 minutes after the day's latest Entry.
* Always stays on `day`, skipping non-existent DST spring-forward local times.
*/
function suggestedTimeForDay(day, existingEntries, now = /* @__PURE__ */ new Date()) {
	var _firstValidTimeOnDay;
	if (day === today(now)) return toLocalDateTime(now);
	let maxMinutes = -1;
	for (const e of existingEntries) {
		if (localDate(e.performedAt) !== day) continue;
		const parts = e.performedAt.slice(11, 16).split(":");
		const hh = Number(parts[0]);
		const mm = Number(parts[1]);
		if (Number.isFinite(hh) && Number.isFinite(mm)) maxMinutes = Math.max(maxMinutes, hh * 60 + mm);
	}
	return (_firstValidTimeOnDay = firstValidTimeOnDay(day, maxMinutes < 0 ? 420 : Math.min(1439, maxMinutes + 5))) !== null && _firstValidTimeOnDay !== void 0 ? _firstValidTimeOnDay : toLocalDateTime(now);
}
/** Shifts a `YYYY-MM-DDTHH:MM` input string's time by `deltaMinutes`, clamped to that date (`00:00`–`23:59`). */
function bumpInputTime(value, deltaMinutes) {
	const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
	if (!m) return value;
	const h = Number(m[2]);
	const mi = Number(m[3]);
	if (h < 0 || h > 23 || mi < 0 || mi > 59) return value;
	const total = Math.max(0, Math.min(1439, h * 60 + mi + deltaMinutes));
	return `${m[1]}T${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
/** Total timed minutes across a list of Entries, or null when none record time. */
function dayTotalMinutes(entries, catalog) {
	let total = null;
	for (const e of entries) {
		var _total;
		const min = entryMinutes(e, catalog);
		if (min !== null) total = ((_total = total) !== null && _total !== void 0 ? _total : 0) + min;
	}
	return total;
}
/** Short summary of a Practice's Defaults for Settings summaries. */
function practiceDefaultSummary(practice, locale = "en") {
	const visibleSteps = practice.steps.filter((s) => !s.hidden);
	if (visibleSteps.length > 0) return getMessages(locale).settings.stepsCount(visibleSteps.length);
	return summarizeValues(practice, defaultValues(practice), locale);
}
/** "Tue 8 Dec" (en) or "12月8日 周二" (zh-CN). */
function formatDay(day, locale = "en") {
	const d = utcDate(day);
	return getMessages(locale).format.formatDay(d.getUTCDay(), d.getUTCDate(), d.getUTCMonth());
}
/** "Tuesday" and "8 December" (en), or "星期二" and "12月8日" (zh-CN). */
function formatLongDay(day, locale = "en") {
	const d = utcDate(day);
	return getMessages(locale).format.formatLongDay(d.getUTCDay(), d.getUTCDate(), d.getUTCMonth());
}
/** "8 Dec 2026" (en) or "2026年12月8日" (zh-CN). */
function formatDate(day, locale = "en") {
	const d = utcDate(day);
	return getMessages(locale).format.formatDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}
/** "Today", "Yesterday", or formatted day for History headings. */
function dayLabel(day, now, locale = "en") {
	const m = getMessages(locale);
	if (day === now) return m.history.today;
	if (day === addDays(now, -1)) return m.history.yesterday;
	return formatDay(day, locale);
}
/** "06:10", the wall-clock time the Entry recorded. */
function formatTime(t) {
	return t.slice(11, 16);
}
/** "Tue 8 Dec 06:10" (en) or "12月8日 周二 06:10" (zh-CN). */
function formatDateTime(t, locale = "en") {
	return `${formatDay(localDate(t), locale)} ${formatTime(t)}`;
}
/** A UTC time shown in this device's offset, to the second. */
function formatRecordedAt(t, locale = "en") {
	const local = toLocalDateTime(new Date(t));
	return `${formatDay(localDate(local), locale)} ${local.slice(11, 19)}`;
}
/** "2026-W50" as "Week 50, 2026" / "2026年 第 50 周"; "2026-12" as "December 2026" / "2026年12月". */
function formatPeriod(period, locale = "en") {
	const f = getMessages(locale).format;
	const week = /^(\d{4})-W(\d{2})$/.exec(period);
	if (week) return f.formatWeekPeriod(week[1], Number(week[2]));
	const month = /^(\d{4})-(\d{2})$/.exec(period);
	if (month) return f.formatMonthPeriod(month[1], Number(month[2]) - 1);
	return period;
}
/** Formats total minutes for the EntryForm summary, such as "16 min 15 s" or "16 分 15 秒". */
function formatMinutes(minutes, locale = "en") {
	const totalSeconds = Math.round(minutes * 60);
	const sign = totalSeconds < 0 ? "-" : "";
	const abs = Math.abs(totalSeconds);
	const whole = Math.floor(abs / 60);
	const seconds = abs % 60;
	return `${sign}${getMessages(locale).format.formatMinutes(whole, seconds)}`;
}
/** The value for an `<input type="datetime-local">`: the Entry's own wall-clock time. */
function toInputValue(t) {
	return t.slice(0, 16);
}
/** Splits a LocalDateTime into date (`YYYY-MM-DD`) and time (`HH:MM`) for Mini Program pickers. */
function toDateAndTime(t) {
	return {
		date: t.slice(0, 10),
		time: t.slice(11, 16)
	};
}
/** Combines `YYYY-MM-DD` and `HH:MM` into a LocalDateTime in the runtime's local offset. */
function fromDateAndTime(date, time) {
	return fromInputValue(`${date}T${time}`);
}
/** Reads an `<input type="datetime-local">` value as this device's local time. Null when blank or invalid. */
function fromInputValue(value) {
	var _m$;
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
	if (!m) return null;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const h = Number(m[4]);
	const mi = Number(m[5]);
	const s = Number((_m$ = m[6]) !== null && _m$ !== void 0 ? _m$ : 0);
	const date = new Date(y, mo - 1, d, h, mi, s);
	if (Number.isNaN(date.getTime()) || date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d || date.getHours() !== h || date.getMinutes() !== mi) return null;
	return toLocalDateTime(date);
}
var EXPORT_DUE_DAYS = 7;
function exportStatus(lastExportedAt, entryCount, now, locale = "en") {
	const f = getMessages(locale).format;
	if (lastExportedAt === null) return {
		text: f.neverExported,
		due: entryCount > 0
	};
	const days = Math.max(0, daysBetween(localDate(toLocalDateTime(new Date(lastExportedAt))), localDate(toLocalDateTime(now))));
	return {
		text: days === 0 ? f.lastExportedToday : f.lastExportedDaysAgo(days),
		due: days >= 7
	};
}
/** A device name made safe for a file name: "Anu's Phone" becomes "anu-s-phone". */
function fileSlug(name) {
	return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "device";
}
function logFileName(deviceName, day) {
	return `practice-log-${fileSlug(deviceName)}-${day}.csv`;
}
function configFileName(day) {
	return `practice-config-${day}.json`;
}
function plural(n, word, pluralWord = `${word}s`) {
	return `${n} ${n === 1 ? word : pluralWord}`;
}
var UNIT_LABELS = getMessages("en").format.unitLabels;
var ALL_UNITS = [
	"cycles",
	"repetitions",
	"times",
	"minutes",
	"seconds",
	"postures"
];
function unitLabel(unit, locale = "en") {
	return getMessages(locale).format.unitLabels[unit];
}
function unitAmount(n, unit, locale = "en") {
	return getMessages(locale).format.unitAmount(n, unit);
}
/** Finds the Catalog definitions a MeasureKey names. Undefined for a key the Catalog lacks. */
function resolveMeasure(catalog, key) {
	const parts = key.split("/");
	const practice = findPractice(catalog, parts[0]);
	if (!practice) return void 0;
	if (parts.length === 2) {
		const measure = practice.measures.find((m) => m.id === parts[1]);
		return measure && {
			practice,
			step: void 0,
			measure
		};
	}
	if (parts.length === 3) {
		const step = practice.steps.find((s) => s.id === parts[1]);
		const measure = step === null || step === void 0 ? void 0 : step.measures.find((m) => m.id === parts[2]);
		return measure && {
			practice,
			step,
			measure
		};
	}
}
/** What a measure is called in words: "Naga Kriya", "Surya Kriya cycles", "Yogasanas seconds". */
function measureLabel(catalog, key, locale = "en") {
	const ref = resolveMeasure(catalog, key);
	if (!ref) return key;
	const { practice, step, measure } = ref;
	const m = getMessages(locale);
	const what = measure.kind === "done" ? m.common.done.toLowerCase() : unitLabel(measure.unit, locale).toLowerCase();
	if (step) {
		const stepName = displayStepName(practice.id, step, locale);
		return step.measures.length > 1 ? `${stepName} ${what}` : stepName;
	}
	return `${displayPracticeName(practice, locale)} ${what}`;
}
/** A one-line summary of an Entry's values, such as "Slow 3 · Fast 6" or "65 postures · 15 s each". */
function summarizeValues(practice, values, locale = "en") {
	const m = getMessages(locale);
	const parts = [];
	for (const def of practice.measures) {
		const v = values[measureKey(practice.id, def.id)];
		if (v === void 0) continue;
		if (def.kind === "done") parts.push(v ? m.common.done.toLowerCase() : m.common.notDone);
		else {
			const amt = unitAmount(v, def.unit, locale);
			parts.push(def.multiplies ? m.format.unitEach(amt) : amt);
		}
	}
	let doneCount = 0;
	let doneTotal = 0;
	for (const s of practice.steps) {
		const stepName = displayStepName(practice.id, s, locale);
		for (const def of s.measures) {
			const v = values[measureKey(practice.id, def.id, s.id)];
			if (v === void 0) continue;
			if (def.kind === "done") {
				doneTotal++;
				if (v) doneCount++;
			} else parts.push(s.measures.length > 1 ? `${stepName} ${unitAmount(v, def.unit, locale)}` : `${stepName} ${v}`);
		}
	}
	if (doneTotal > 0) parts.push(m.format.stepsDoneSummary(doneCount, doneTotal));
	return parts.join(" · ");
}
/**
* `summarizeValues` for a Practice in the Catalog. A Practice this device's Catalog lacks
* shows each value under its MeasureKey, so its Entries never look empty.
*/
function summarizeEntry(catalog, practiceId, values, locale = "en") {
	const practice = findPractice(catalog, practiceId);
	if (practice) return summarizeValues(practice, values, locale);
	return Object.entries(values).map(([key, value]) => `${key} ${value}`).join(" · ");
}
function formatValue(catalog, field, value, locale) {
	const m = getMessages(locale);
	if (field === "practiceId") return displayPracticeNameById(catalog, value, locale);
	if (field === "performedAt") return formatDateTime(value, locale);
	if (field === "note") return `"${String(value)}"`;
	if (field === "deleted") return value ? m.common.deleted.toLowerCase() : m.common.live;
	const ref = resolveMeasure(catalog, field);
	if ((ref === null || ref === void 0 ? void 0 : ref.measure.kind) === "done") return value ? m.common.done.toLowerCase() : m.common.notDone;
	return String(value);
}
/** One FieldChange in words, using Catalog names: "Naga Kriya 8 → 6". */
function describeChange(change, catalog, locale = "en") {
	const m = getMessages(locale);
	const { field, before, after } = change;
	if (field === "deleted") return after ? m.common.deleted : m.common.restored;
	const label = field === "performedAt" ? m.format.fieldTime : field === "note" ? m.format.fieldNote : field === "practiceId" ? m.format.fieldPractice : measureLabel(catalog, field, locale);
	if (field === "note") {
		if (!before) return after ? m.format.noteAdded(String(after)) : m.format.noteUnchanged;
		if (!after) return m.format.noteRemoved;
	}
	if (before === null) return after === null ? m.format.fieldCleared(label) : `${label} ${formatValue(catalog, field, after, locale)}`;
	if (after === null) return m.format.fieldRemoved(label);
	return `${label} ${formatValue(catalog, field, before, locale)} → ${formatValue(catalog, field, after, locale)}`;
}
/**
* The Mandala line on Stats, such as "Day 12 of 40" or "第 12 / 40 天". The day count never passes the
* Mandala's length: an attempt that ran out of days with fewer met days says how many are left.
*/
function mandalaText(progress, locale = "en") {
	const f = getMessages(locale).format;
	if (progress.day === 0) return f.mandalaStarts(formatDate(progress.attemptStart, locale));
	if (progress.complete) return f.mandalaComplete(progress.days);
	if (progress.day <= progress.days) return f.mandalaDayOf(progress.day, progress.days, progress.restarts);
	const left = progress.days - progress.met;
	return f.mandalaPassed(progress.days, progress.met, left, progress.restarts);
}
// packages/core/src/app/ui-helpers.ts
var HEATMAP_WEEKS = 26;
/** Decimal places of `n` as written, such as 2 for 15.25 and 7 for 1e-7. */
function decimalPlaces(n) {
	var _mantissa$split$;
	const [mantissa = "", exponent = "0"] = String(n).split("e");
	return Math.max(0, ((_mantissa$split$ = mantissa.split(".")[1]) !== null && _mantissa$split$ !== void 0 ? _mantissa$split$ : "").length - Number(exponent));
}
/** `value` plus a whole `delta`, kept to the decimal places of `value`: 2.3 - 1 is 1.3, not 1.2999999999999998. */
function stepBy(value, delta) {
	return Number((value + delta).toFixed(Math.min(100, decimalPlaces(value))));
}
/** 0 for nothing, then 1 to 4. A full day of Routines is always the darkest step. */
function heatmapLevel(cell, maxEntries) {
	var _cell$routineShare;
	const share = (_cell$routineShare = cell.routineShare) !== null && _cell$routineShare !== void 0 ? _cell$routineShare : cell.entryCount > 0 ? Math.min(1, cell.entryCount / Math.max(1, maxEntries)) : 0;
	if (share <= 0) return 0;
	if (share >= 1) return 4;
	return Math.min(3, Math.ceil(share * 3));
}
/** Month header positions for a 26-week heatmap starting on `start` (a Monday). */
function buildHeatmapMonthLabels(start, columns, locale = "en") {
	const months = getMessages(locale).format.monthsShort;
	const out = [];
	for (let col = 0; col < columns; col++) {
		const monday = addDays(start, col * 7);
		const month = Number(monday.slice(5, 7));
		if ((col === 0 ? null : Number(addDays(monday, -7).slice(5, 7))) !== month && (col > 0 || Number(monday.slice(8, 10)) <= 7)) {
			var _months;
			out.push({
				col,
				text: (_months = months[month - 1]) !== null && _months !== void 0 ? _months : ""
			});
		}
	}
	return out;
}
function describeHeatmapCell(cell, locale = "en") {
	const s = getMessages(locale).stats;
	const day = formatDay(cell.day, locale);
	if (cell.routineShare === null) return s.heatmapCellNoRoutines(day, cell.entryCount);
	if (cell.routineShare >= 1) return s.heatmapCellAllMet(day, cell.entryCount);
	return s.heatmapCellPartial(day, Math.round(cell.routineShare * 100), cell.entryCount);
}
function measureTotalName(catalog, key, locale = "en") {
	const ref = resolveMeasure(catalog, key);
	if (!ref) return key;
	const m = getMessages(locale);
	const unit = ref.measure.kind === "done" ? m.common.done : unitLabel(ref.measure.unit, locale);
	if (!ref.step) return unit;
	const stepName = displayStepName(ref.practice.id, ref.step, locale);
	return ref.step.measures.length > 1 ? `${stepName}, ${unit.toLowerCase()}` : stepName;
}
function measureTotalAmount(catalog, key, sum, locale = "en") {
	const ref = resolveMeasure(catalog, key);
	if (!ref) return String(sum);
	if (ref.measure.kind === "done") return getMessages(locale).stats.doneCount(sum);
	return unitAmount(sum, ref.measure.unit, locale);
}
/** Builds a Monday-first calendar grid covering the full weeks of `(year, monthIndex0)`. */
function buildMonthCalendar(year, monthIndex0, todayDay, practiceEntries) {
	const counts = /* @__PURE__ */ new Map();
	for (const e of practiceEntries) {
		var _counts$get;
		const d = localDate(e.performedAt);
		counts.set(d, ((_counts$get = counts.get(d)) !== null && _counts$get !== void 0 ? _counts$get : 0) + 1);
	}
	const pad2 = (n) => String(n).padStart(2, "0");
	const firstOfMonth = `${year}-${pad2(monthIndex0 + 1)}-01`;
	const nextMonth = new Date(Date.UTC(year, monthIndex0 + 1, 1));
	const lastOfMonth = addDays(`${nextMonth.getUTCFullYear()}-${pad2(nextMonth.getUTCMonth() + 1)}-01`, -1);
	const gridStart = weekStart(firstOfMonth);
	const totalDays = daysBetween(gridStart, addDays(weekStart(lastOfMonth), 6)) + 1;
	const out = [];
	for (let i = 0; i < totalDays; i++) {
		var _counts$get2;
		const day = addDays(gridStart, i);
		const cellYear = Number(day.slice(0, 4));
		const cellMonth = Number(day.slice(5, 7));
		out.push({
			day,
			dayOfMonth: Number(day.slice(8, 10)),
			inMonth: cellYear === year && cellMonth === monthIndex0 + 1,
			isToday: day === todayDay,
			isFuture: day > todayDay,
			existingCount: (_counts$get2 = counts.get(day)) !== null && _counts$get2 !== void 0 ? _counts$get2 : 0
		});
	}
	return out;
}
/** Inclusive list of days from `from` through `to`, capped at `maxDays`. Empty when `from > to` or invalid. */
function daysInRange(from, to, maxDays = 366) {
	if (!isValidLocalDate(from) || !isValidLocalDate(to) || from > to) return [];
	const count = Math.min(maxDays, daysBetween(from, to) + 1);
	const out = [];
	for (let i = 0; i < count; i++) out.push(addDays(from, i));
	return out;
}
/** Days in `[from, to]` where `practiceId` has fewer than `targetPerDay` Entries. */
function missedDaysInRange(from, to, practiceId, entries, targetPerDay = 1) {
	const target = Math.max(1, targetPerDay);
	const counts = /* @__PURE__ */ new Map();
	for (const e of entries) {
		var _counts$get3;
		if (e.practiceId !== practiceId) continue;
		const d = localDate(e.performedAt);
		counts.set(d, ((_counts$get3 = counts.get(d)) !== null && _counts$get3 !== void 0 ? _counts$get3 : 0) + 1);
	}
	return daysInRange(from, to).filter((d) => {
		var _counts$get4;
		return ((_counts$get4 = counts.get(d)) !== null && _counts$get4 !== void 0 ? _counts$get4 : 0) < target;
	});
}
/** Builds sorted EntryDrafts across every chosen day and session time, reporting any pairs that do not exist in local time (e.g. DST gaps). */
function planBackfillDrafts(params) {
	const uniqueDays = [...new Set(params.days)].filter(isValidLocalDate).sort();
	const validTimes = [...params.times].filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)).sort();
	const cleanNote = params.note.trim();
	const drafts = [];
	const invalid = [];
	for (const day of uniqueDays) for (const time of validTimes) {
		const performedAt = fromDateAndTime(day, time);
		if (performedAt) drafts.push({
			practiceId: params.practiceId,
			performedAt,
			values: { ...params.values },
			note: cleanNote
		});
		else invalid.push({
			day,
			time
		});
	}
	return {
		drafts,
		invalid
	};
}
/** First Warm-up warning across a list of candidate drafts, or null when every draft satisfies the warm-up rule. */
function firstWarmupWarning(drafts, existing, locale = "en") {
	for (const draft of drafts) {
		const warning = warmupWarning(draft, existing, locale);
		if (warning) return warning;
	}
	return null;
}
// packages/core/src/app/controller.ts
async function loadSnapshot(store, defaultLocale) {
	const [revisions, config, device, storedLocale] = await Promise.all([
		store.allRevisions(),
		store.getConfig(),
		store.getDevice(),
		store.getLocale()
	]);
	return {
		store,
		revisions,
		config,
		device,
		locale: storedLocale !== null && storedLocale !== void 0 ? storedLocale : defaultLocale
	};
}
function createPracticeController(data, set, io) {
	const { store, revisions, config, device, locale } = data;
	const ctxFor = (d) => {
		if (!d) throw new Error("Name this device before logging.");
		return {
			now: /* @__PURE__ */ new Date(),
			device: d.deviceName,
			deviceId: d.deviceId
		};
	};
	const history = (entryId) => revisions.filter((r) => r.entryId === entryId);
	const winners = winningRevisions(revisions);
	const liveEntries = entriesFromWinners(winners);
	const conflicts = findConflicts(revisions);
	const reviseEntries = async (entryIds, build) => {
		var _await$store$getDevic;
		const latestDevice = (_await$store$getDevic = await store.getDevice()) !== null && _await$store$getDevic !== void 0 ? _await$store$getDevic : device;
		const writeCtx = ctxFor(latestDevice);
		let result;
		try {
			result = await store.reviseEntries(entryIds, (historyOf) => build(historyOf, writeCtx));
		} catch (err) {
			try {
				set({ revisions: await store.allRevisions() });
			} catch {}
			throw err;
		}
		set({
			revisions: await store.allRevisions(),
			...latestDevice && latestDevice !== device ? { device: latestDevice } : {}
		});
		return result;
	};
	const reviseEntry = async (entryIds, build) => (await reviseEntries(entryIds, (historyOf, writeCtx) => [build(historyOf, writeCtx)]))[0];
	const saveConfig = async (next) => {
		await store.setConfig(next);
		set({ config: next });
	};
	const setDevice = async (next) => {
		await store.setDevice(next);
		set({ device: next });
	};
	const setLocale = async (next) => {
		await store.setLocale(next);
		set({ locale: next });
	};
	return {
		revisions,
		config,
		device,
		locale,
		currentEntries: liveEntries,
		winners,
		conflicts,
		openConflicts: conflicts.filter((c) => c.losing.length > 0),
		duplicates: findDuplicates(revisions, liveEntries),
		history,
		logEntry: (draft) => reviseEntry([], (_historyOf, writeCtx) => createEntry(draft, writeCtx)),
		logEntries: async (drafts) => {
			if (drafts.length === 0) return [];
			return reviseEntries([], (_historyOf, base) => drafts.map((draft, i) => createEntry(draft, {
				...base,
				now: new Date(base.now.getTime() + i)
			})));
		},
		editEntry: (entryId, draft) => reviseEntry([entryId], (historyOf, writeCtx) => editEntry(historyOf(entryId), draft, writeCtx)),
		deleteEntry: (entryId) => reviseEntry([entryId], (historyOf, writeCtx) => deleteEntry(historyOf(entryId), writeCtx)),
		deleteEntries: async (entryIds) => {
			const uniqueIds = [...new Set(entryIds)];
			if (uniqueIds.length === 0) return [];
			return reviseEntries(uniqueIds, (historyOf, base) => {
				const out = [];
				for (const id of uniqueIds) {
					const hist = historyOf(id);
					const winner = [...winningRevisions(hist).values()][0];
					if (!winner || winner.deleted) continue;
					out.push(deleteEntry(hist, {
						...base,
						now: new Date(base.now.getTime() + out.length)
					}));
				}
				return out;
			});
		},
		restoreRevision: (entryId, revisionId) => reviseEntries([entryId], (historyOf, writeCtx) => restoreRevision(historyOf(entryId), revisionId, writeCtx)),
		answerDuplicate: (pair, answer) => reviseEntry([pair.a.entryId, pair.b.entryId], (historyOf, writeCtx) => answerDuplicate(historyOf(pair.a.entryId), historyOf(pair.b.entryId), answer, writeCtx)),
		saveConfig,
		setDeviceName: async (name) => {
			var _await$store$getDevic2, _latest$deviceId, _latest$lastExportedA;
			const trimmed = name.trim();
			if (trimmed === "") throw new Error("Device name cannot be blank.");
			const latest = (_await$store$getDevic2 = await store.getDevice()) !== null && _await$store$getDevic2 !== void 0 ? _await$store$getDevic2 : device;
			await setDevice({
				deviceName: trimmed,
				deviceId: (_latest$deviceId = latest === null || latest === void 0 ? void 0 : latest.deviceId) !== null && _latest$deviceId !== void 0 ? _latest$deviceId : newDeviceId(),
				lastExportedAt: (_latest$lastExportedA = latest === null || latest === void 0 ? void 0 : latest.lastExportedAt) !== null && _latest$lastExportedA !== void 0 ? _latest$lastExportedA : null
			});
		},
		setLocale,
		exportLog: async () => {
			var _activeDevice$deviceN;
			const now = /* @__PURE__ */ new Date();
			const [latestRevisions, latestConfig, latestDevice] = await Promise.all([
				store.allRevisions(),
				store.getConfig(),
				store.getDevice()
			]);
			const activeDevice = latestDevice !== null && latestDevice !== void 0 ? latestDevice : device;
			const csv = await encodeLogCsv(latestRevisions, latestConfig.catalog, locale);
			const payload = {
				fileName: logFileName((_activeDevice$deviceN = activeDevice === null || activeDevice === void 0 ? void 0 : activeDevice.deviceName) !== null && _activeDevice$deviceN !== void 0 ? _activeDevice$deviceN : "", today(now)),
				content: csv,
				mimeType: "text/csv;charset=utf-8"
			};
			await io.saveFile(payload);
			if (activeDevice) {
				const updated = {
					...activeDevice,
					lastExportedAt: now.toISOString()
				};
				await store.setDevice(updated);
				set({ device: updated });
			}
			return payload;
		},
		exportConfig: async () => {
			const latestConfig = await store.getConfig();
			const payload = {
				fileName: configFileName(today()),
				content: encodeConfigJson(latestConfig),
				mimeType: "application/json"
			};
			await io.saveFile(payload);
			return payload;
		},
		planLogImportBytes: async (fileName, bytes) => {
			const { text, windows1252Lines } = decodeFileBytes(bytes);
			const [local, latestConfig, latestDevice] = await Promise.all([
				store.allRevisions(),
				store.getConfig(),
				store.getDevice()
			]);
			const parsed = await parseLogCsv(text, latestConfig.catalog, locale);
			const writeCtx = ctxFor(latestDevice !== null && latestDevice !== void 0 ? latestDevice : device);
			return {
				fileName,
				windows1252Lines,
				parsed,
				plan: planImport(local, parsed, latestConfig.catalog, writeCtx, locale),
				errors: parsed.errors,
				basis: local.length
			};
		},
		applyLogImport: async (preview) => {
			const saved = await store.addRevisionsIfUnchanged(preview.basis, [...preview.plan.incoming, ...preview.plan.spreadsheetEdits]);
			const [local, latestConfig, latestDevice] = await Promise.all([
				store.allRevisions(),
				store.getConfig(),
				store.getDevice()
			]);
			set({
				revisions: local,
				config: latestConfig,
				...latestDevice ? { device: latestDevice } : {}
			});
			if (saved !== null) return { saved };
			const writeCtx = ctxFor(latestDevice !== null && latestDevice !== void 0 ? latestDevice : device);
			return { replanned: {
				...preview,
				plan: planImport(local, preview.parsed, latestConfig.catalog, writeCtx, locale),
				basis: local.length
			} };
		},
		planConfigImportText: (fileName, text) => {
			const result = parseConfigJson(text, config, locale);
			return result.ok ? {
				ok: true,
				fileName,
				config: result.config,
				lines: diffConfig(config, result.config, locale)
			} : {
				ok: false,
				fileName,
				errors: result.errors
			};
		},
		applyConfigImport: saveConfig
	};
}
exports.ALL_UNITS = ALL_UNITS;
exports.EN_MESSAGES = EN_MESSAGES;
exports.EXPORT_DUE_DAYS = EXPORT_DUE_DAYS;
exports.HEATMAP_WEEKS = HEATMAP_WEEKS;
exports.SEED_CATALOG = SEED_CATALOG;
exports.SEED_CONFIG = SEED_CONFIG;
exports.SUPPORTED_LOCALES = SUPPORTED_LOCALES;
exports.StaleDuplicateError = StaleDuplicateError;
exports.UNIT_LABELS = UNIT_LABELS;
exports.ZH_CN_MESSAGES = ZH_CN_MESSAGES;
exports.addDays = addDays;
exports.addPractice = addPractice;
exports.addStep = addStep;
exports.answerDuplicate = answerDuplicate;
exports.base32 = base32;
exports.beats = beats;
exports.buildHeatmapMonthLabels = buildHeatmapMonthLabels;
exports.buildMonthCalendar = buildMonthCalendar;
exports.bumpInputTime = bumpInputTime;
exports.canAddStep = canAddStep;
exports.canTurnBackOn = canTurnBackOn;
exports.catalogProblems = catalogProblems;
exports.configFileName = configFileName;
exports.createEntry = createEntry;
exports.createPracticeController = createPracticeController;
exports.currentEntries = currentEntries;
exports.dayLabel = dayLabel;
exports.dayTotalMinutes = dayTotalMinutes;
exports.daysBetween = daysBetween;
exports.daysInRange = daysInRange;
exports.decimalPlaces = decimalPlaces;
exports.decodeFileBytes = decodeFileBytes;
exports.decodeUtf8Fatal = decodeUtf8Fatal;
exports.decodeWindows1252 = decodeWindows1252;
exports.defaultValues = defaultValues;
exports.deleteEntry = deleteEntry;
exports.describeChange = describeChange;
exports.describeHeatmapCell = describeHeatmapCell;
exports.diffConfig = diffConfig;
exports.displayGroupName = displayGroupName;
exports.displayPracticeName = displayPracticeName;
exports.displayPracticeNameById = displayPracticeNameById;
exports.displayStepHint = displayStepHint;
exports.displayStepName = displayStepName;
exports.editEntry = editEntry;
exports.encodeConfigJson = encodeConfigJson;
exports.encodeLogCsv = encodeLogCsv;
exports.encodeUtf8 = encodeUtf8;
exports.endRoutine = endRoutine;
exports.entriesByDay = entriesByDay;
exports.entriesFromWinners = entriesFromWinners;
exports.entryIdFromText = entryIdFromText;
exports.entryMinutes = entryMinutes;
exports.exportStatus = exportStatus;
exports.fileSlug = fileSlug;
exports.findConflicts = findConflicts;
exports.findDuplicates = findDuplicates;
exports.findPractice = findPractice;
exports.firstWarmupWarning = firstWarmupWarning;
exports.formatDate = formatDate;
exports.formatDateTime = formatDateTime;
exports.formatDay = formatDay;
exports.formatLongDay = formatLongDay;
exports.formatMinutes = formatMinutes;
exports.formatMonthYear = formatMonthYear;
exports.formatPeriod = formatPeriod;
exports.formatRecordedAt = formatRecordedAt;
exports.formatTime = formatTime;
exports.fromDateAndTime = fromDateAndTime;
exports.fromInputValue = fromInputValue;
exports.getMessages = getMessages;
exports.heatmap = heatmap;
exports.heatmapLevel = heatmapLevel;
exports.instant = instant;
exports.isCurrentOn = isCurrentOn;
exports.isCustomizedSeedGroup = isCustomizedSeedGroup;
exports.isCustomizedSeedPractice = isCustomizedSeedPractice;
exports.isCustomizedSeedStep = isCustomizedSeedStep;
exports.isDeviceId = isDeviceId;
exports.isEntryId = isEntryId;
exports.isLocale = isLocale;
exports.isRevisionId = isRevisionId;
exports.isValidLocalDate = isValidLocalDate;
exports.isoWeek = isoWeek;
exports.loadSnapshot = loadSnapshot;
exports.localDate = localDate;
exports.localizeCatalog = localizeCatalog;
exports.logFileName = logFileName;
exports.mandalaProgress = mandalaProgress;
exports.mandalaText = mandalaText;
exports.matchSeedPracticeByName = matchSeedPracticeByName;
exports.measureKey = measureKey;
exports.measureLabel = measureLabel;
exports.measureTotalAmount = measureTotalAmount;
exports.measureTotalName = measureTotalName;
exports.missedDaysInRange = missedDaysInRange;
exports.monthShift = monthShift;
exports.newDeviceId = newDeviceId;
exports.newEntryId = newEntryId;
exports.newRevisionId = newRevisionId;
exports.newRoutineId = newRoutineId;
exports.nextRecordedAt = nextRecordedAt;
exports.normalizeNote = normalizeNote;
exports.parseAllowed = parseAllowed;
exports.parseConfigJson = parseConfigJson;
exports.parseLogCsv = parseLogCsv;
exports.pickablePractices = pickablePractices;
exports.planBackfillDrafts = planBackfillDrafts;
exports.planImport = planImport;
exports.plural = plural;
exports.practiceDefaultSummary = practiceDefaultSummary;
exports.practiceMeasureKeys = practiceMeasureKeys;
exports.randomBase32 = randomBase32;
exports.randomBytes = randomBytes;
exports.relativeDayLabel = relativeDayLabel;
exports.resolveMeasure = resolveMeasure;
exports.restoreRevision = restoreRevision;
exports.revisionChecksum = revisionChecksum;
exports.routinesOnDay = routinesOnDay;
exports.sameContent = sameContent;
exports.seedGroupDefaultName = seedGroupDefaultName;
exports.seedPracticeDefaultName = seedPracticeDefaultName;
exports.seedStepDefaultName = seedStepDefaultName;
exports.sha256 = sha256;
exports.stepBy = stepBy;
exports.stepSeedKey = stepSeedKey;
exports.streak = streak;
exports.suggestedTimeForDay = suggestedTimeForDay;
exports.summarizeEntry = summarizeEntry;
exports.summarizeValues = summarizeValues;
exports.toDateAndTime = toDateAndTime;
exports.toInputValue = toInputValue;
exports.toLocalDateTime = toLocalDateTime;
exports.today = today;
exports.totals = totals;
exports.turnRoutineBackOn = turnRoutineBackOn;
exports.uniqueId = uniqueId;
exports.unitAmount = unitAmount;
exports.unitLabel = unitLabel;
exports.updateGroup = updateGroup;
exports.updateMeasure = updateMeasure;
exports.updatePractice = updatePractice;
exports.updateStep = updateStep;
exports.warmupWarning = warmupWarning;
exports.weekStart = weekStart;
exports.weekdayIndex = weekdayIndex;
exports.winningRevisions = winningRevisions;
