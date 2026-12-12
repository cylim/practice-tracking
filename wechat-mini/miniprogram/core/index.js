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
/** Same calculation as `entryMinutes`, using a pre-resolved PracticeDef to avoid scanning the Catalog. */
function entryMinutesForPractice(values, p) {
	let minutes = null;
	const add = (n) => {
		var _minutes;
		return minutes = ((_minutes = minutes) !== null && _minutes !== void 0 ? _minutes : 0) + n;
	};
	const visit = (measures, stepId) => {
		for (const m of measures) {
			if (m.kind !== "count") continue;
			const value = values[measureKey(p.id, m.id, stepId)];
			if (value === void 0) continue;
			if (m.unit === "minutes") add(value);
			if (m.unit === "seconds") {
				const times = m.multiplies ? values[measureKey(p.id, m.multiplies, stepId)] : 1;
				if (times !== void 0) add(value * times / 60);
			}
		}
	};
	visit(p.measures);
	for (const s of p.steps) visit(s.measures, s.id);
	return minutes;
}
/**
* Total minutes of one Entry, or null when its Practice records no time.
* Minutes measures add up. A seconds measure that `multiplies` another measure
* counts once per unit of it, so Yogasanas is postures x seconds. When the measure it
* multiplies was not recorded, the hold time adds nothing: a missing value is not 0.
*/
function entryMinutes(entry, catalog) {
	const p = findPractice(catalog, entry.practiceId);
	return p ? entryMinutesForPractice(entry.values, p) : null;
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
	const keyed = [];
	for (const r of winners.values()) if (!r.deleted) keyed.push({
		entry: r,
		ms: instant(r.performedAt)
	});
	keyed.sort((a, b) => a.ms - b.ms);
	return keyed.map((x) => x.entry);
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
		const day = localDate(entry.performedAt);
		const list = byDay.get(day);
		if (list) list.push(entry);
		else byDay.set(day, [entry]);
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
var digit2 = (s, i) => (s.charCodeAt(i) - 48) * 10 + (s.charCodeAt(i + 1) - 48);
var digit4 = (s, i) => digit2(s, i) * 100 + digit2(s, i + 2);
/** Milliseconds since the epoch for a local time with offset. */
function instant(t) {
	if (t.length === 25 && t.charCodeAt(4) === 45 && t.charCodeAt(7) === 45 && t.charCodeAt(10) === 84 && t.charCodeAt(13) === 58 && t.charCodeAt(16) === 58 && t.charCodeAt(22) === 58) {
		const signChar = t.charCodeAt(19);
		if (signChar === 43 || signChar === 45) {
			const sign = signChar === 43 ? 1 : -1;
			const y = digit4(t, 0);
			const mo = digit2(t, 5);
			const d = digit2(t, 8);
			const h = digit2(t, 11);
			const mi = digit2(t, 14);
			const s = digit2(t, 17);
			const oh = digit2(t, 20);
			const om = digit2(t, 23);
			if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h >= 0 && h <= 23 && mi >= 0 && mi <= 59 && s >= 0 && s <= 59 && oh <= 14 && om <= 59) return Date.UTC(y, mo - 1, d, h, mi, s) - sign * (oh * 60 + om) * 6e4;
		}
	}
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
var ISO_WEEK_CACHE_MAX = 16384;
var isoWeekCache = /* @__PURE__ */ new Map();
/** ISO 8601 week of a date, such as `2026-W50`. Weeks start on Monday. */
function isoWeek(day) {
	const cached = isoWeekCache.get(day);
	if (cached !== void 0) return cached;
	const [y, m, d] = day.split("-").map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	const weekday = date.getUTCDay() || 7;
	date.setUTCDate(date.getUTCDate() + 4 - weekday);
	const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
	const week = Math.ceil(((date.getTime() - yearStart) / 864e5 + 1) / 7);
	const result = `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
	if (isoWeekCache.size >= ISO_WEEK_CACHE_MAX) isoWeekCache.clear();
	isoWeekCache.set(day, result);
	return result;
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
		daysCount: (count) => pluralEn(count, "day"),
		loadMore: (remaining) => `Show older (${remaining} more)`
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
		subtitle: "Sync your Log and Config between devices in one file, or export a spreadsheet CSV.",
		exportSection: "Export",
		exportSyncFull: "Export full Sync (.jsonl)",
		exportSyncDelta: (count) => `Export changes since last sync (${pluralEn(count, "Revision")})`,
		exportLogCsv: "Export Spreadsheet CSV",
		exportConfigJson: "Export Config JSON",
		exportedSyncToast: "Exported Sync file",
		exportedDeltaToast: (count) => `Exported ${pluralEn(count, "Revision")} since last sync`,
		exportedLogToast: "Exported Spreadsheet CSV",
		exportedConfigToast: "Exported Config JSON",
		copiedToClipboardToast: "Copied to clipboard",
		fileTooLarge: (maxMb, actualMb) => `File is too large (${actualMb} MB). The limit is ${maxMb} MB.`,
		exportHintWeb: "Sync (.jsonl) bundles your Log, Catalog, Defaults, and Routines in one file. Spreadsheet CSV exports live Entries in 8 columns for Excel or Sheets. The device name stays here.",
		exportHintMini: "Send the exported Sync (.jsonl) file to File Transfer Assistant or another chat to sync with your other devices. Use Spreadsheet CSV to view or edit live Entries in Excel.",
		importSection: "Import",
		importFile: "Import Sync, CSV, or Config",
		importLogCsv: "Import Spreadsheet CSV",
		importConfigJson: "Import Config JSON",
		pasteImport: "Paste Sync, CSV, or JSON",
		pasteLogCsv: "Paste CSV",
		pasteConfigJson: "Paste Config JSON",
		pastePlaceholderAny: "Paste Sync (.jsonl), Spreadsheet CSV, or Config JSON text here...",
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
		importSyncButton: (revCount, withConfig) => {
			if (revCount > 0 && withConfig) return `Import ${pluralEn(revCount, "Revision")} and Config`;
			if (revCount > 0) return `Import ${pluralEn(revCount, "Revision")}`;
			if (withConfig) return "Update Config";
			return "Nothing to import";
		},
		importedRevisionsToast: (count) => `Imported ${pluralEn(count, "Revision")}`,
		importedSyncToast: (revCount, withConfig) => {
			if (revCount > 0 && withConfig) return `Imported ${pluralEn(revCount, "Revision")} and updated Config`;
			if (revCount > 0) return `Imported ${pluralEn(revCount, "Revision")}`;
			if (withConfig) return "Config updated";
			return "Nothing changed";
		},
		applyConfigLabel: "Also update Catalog, Defaults, and Routines from this file",
		configChangesHeading: "Config changes included",
		deltaBadge: (since) => `Delta sync since ${since}`,
		countIncoming: "New Revisions from other devices",
		countSpreadsheetEdits: "Spreadsheet edits to save",
		countAlreadyPresent: "Rows already on this device",
		countUnchangedEdited: "Edited rows that match this device",
		countSkippedEdited: "Edited rows skipped, Entry missing",
		countRowErrors: "Rows with errors",
		noEntryChanges: "No Entry on this device changes.",
		entriesChangeHeading: (count) => `${pluralEn(count, "Entry", "Entries")} change`,
		showMoreChanges: (shown, total) => `Show more (${shown} of ${total} shown)`,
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
		routineSinceChange: (before, after) => `since ${before} → ${after}`,
		reorderGroups: "Reorder Groups",
		reorderPractices: "Reorder Practices",
		reorderSteps: (practiceName) => `Reorder Steps in ${practiceName}`,
		reorderRoutines: "Reorder Routines"
	},
	logImport: {
		headerMissingDate: "The header must have date and practice columns.",
		headerMissingPerformedAt: "The header has no performedAt column.",
		unterminatedQuote: "A quoted field has no closing quote.",
		dateBlank: "date is blank.",
		dateInvalid: (text) => `date "${text}" is not a calendar date like 2026-12-08.`,
		timeBlank: "time is blank.",
		timeInvalid: (text) => `time "${text}" is not a clock time like 06:10 or 06:10:30.`,
		tzInvalid: (text) => `tz "${text}" is not a UTC offset like +08:00 or -05:00.`,
		invalidValuesEntry: (part) => `values item "${part}" must be key=number (such as cycles=3 or slow/cycles=3).`,
		invalidJsonLine: (reason) => `Line is not valid JSON: ${reason}`,
		unsupportedSyncVersion: (version) => `Sync file version v=${version} is not supported: this app reads version 2.`,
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
		ambiguousPracticeName: (name, ids) => {
			var _ids$;
			return `"${name}" matches more than one Practice (${ids.join(", ")}). Write "${name} [${(_ids$ = ids[0]) !== null && _ids$ !== void 0 ? _ids$ : "id"}]" or set practiceId.`;
		},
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
		daysCount: (count) => `${count} 天`,
		loadMore: (remaining) => `加载更早记录（还有 ${remaining} 条）`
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
		subtitle: "通过单个同步文件在设备间同步日志与配置，或导出精简表格 CSV。",
		exportSection: "导出",
		exportSyncFull: "导出完整同步文件 (.jsonl)",
		exportSyncDelta: (count) => `导出增量同步（${count} 条新修订）`,
		exportLogCsv: "导出表格 CSV",
		exportConfigJson: "导出配置 JSON",
		exportedSyncToast: "已导出同步文件",
		exportedDeltaToast: (count) => `已导出上次同步后的 ${count} 条修订`,
		exportedLogToast: "已导出表格 CSV",
		exportedConfigToast: "已导出配置 JSON",
		copiedToClipboardToast: "已复制到剪贴板",
		fileTooLarge: (maxMb, actualMb) => `文件过大（${actualMb} MB），最大支持 ${maxMb} MB。`,
		exportHintWeb: "同步文件 (.jsonl) 将日志、目录、默认值和每日计划打包为一个文件。表格 CSV 仅导出当前有效记录（8 列），适合 Excel 查看或编辑。设备名称仅保留在当前设备。",
		exportHintMini: "将导出的同步文件 (.jsonl) 发送到「文件传输助手」即可在其他设备一键导入。如需在 Excel 查看或编辑记录，请导出表格 CSV。",
		importSection: "导入",
		importFile: "导入同步文件、CSV 或配置",
		importLogCsv: "导入表格 CSV",
		importConfigJson: "导入配置 JSON",
		pasteImport: "粘贴同步文件、CSV 或配置",
		pasteLogCsv: "粘贴 CSV",
		pasteConfigJson: "粘贴配置 JSON",
		pastePlaceholderAny: "在此粘贴同步文件 (.jsonl)、表格 CSV 或配置 JSON 文本...",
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
		importSyncButton: (revCount, withConfig) => {
			if (revCount > 0 && withConfig) return `导入 ${revCount} 条修订并更新配置`;
			if (revCount > 0) return `导入 ${revCount} 条修订`;
			if (withConfig) return "更新配置";
			return "无需导入";
		},
		importedRevisionsToast: (count) => `已导入 ${count} 条修订`,
		importedSyncToast: (revCount, withConfig) => {
			if (revCount > 0 && withConfig) return `已导入 ${revCount} 条修订并更新配置`;
			if (revCount > 0) return `已导入 ${revCount} 条修订`;
			if (withConfig) return "配置已更新";
			return "没有任何变更";
		},
		applyConfigLabel: "同时更新本设备的练习目录、默认值和每日计划",
		configChangesHeading: "包含的配置变更",
		deltaBadge: (since) => `增量同步（自 ${since} 起）`,
		countIncoming: "来自其他设备的新修订",
		countSpreadsheetEdits: "待保存的表格修改",
		countAlreadyPresent: "本设备已有的行",
		countUnchangedEdited: "与本设备一致的修改行",
		countSkippedEdited: "已跳过（本设备缺少该记录）的修改行",
		countRowErrors: "存在错误的行",
		noEntryChanges: "本设备上的记录没有任何变化。",
		entriesChangeHeading: (count) => `共 ${count} 条记录有变更`,
		showMoreChanges: (shown, total) => `显示更多（已显示 ${shown} / ${total}）`,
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
		routineSinceChange: (before, after) => `开始日期 ${before} → ${after}`,
		reorderGroups: "调整分组顺序",
		reorderPractices: "调整练习顺序",
		reorderSteps: (practiceName) => `调整「${practiceName}」的步骤顺序`,
		reorderRoutines: "调整每日计划顺序"
	},
	logImport: {
		headerMissingDate: "表头必须包含 date 和 practice 列。",
		headerMissingPerformedAt: "表头缺少 performedAt 列。",
		unterminatedQuote: "带引号的字段缺少结束引号。",
		dateBlank: "date 为空。",
		dateInvalid: (text) => `date “${text}” 不是有效的日期格式（例如 2026-12-08）。`,
		timeBlank: "time 为空。",
		timeInvalid: (text) => `time “${text}” 不是有效的时间格式（例如 06:10 或 06:10:30）。`,
		tzInvalid: (text) => `tz “${text}” 不是有效的时区偏移（例如 +08:00 或 -05:00）。`,
		invalidValuesEntry: (part) => `values 中的 “${part}” 格式无效，应为 键=数值（例如 cycles=3 或 slow/cycles=3）。`,
		invalidJsonLine: (reason) => `该行不是有效的 JSON：${reason}`,
		unsupportedSyncVersion: (version) => `不支持同步文件版本 v=${version}：本应用仅支持版本 2。`,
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
		ambiguousPracticeName: (name, ids) => {
			var _ids$;
			return `“${name}”匹配多个练习（${ids.join("、")}），请写为“${name} [${(_ids$ = ids[0]) !== null && _ids$ !== void 0 ? _ids$ : "id"}]”或填写 practiceId。`;
		},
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
/** Returns every PracticeId in `catalog` whose stored, English, or Chinese display name matches `nameText`. */
function matchPracticesByName(nameText, catalog) {
	const target = nameText.trim().toLowerCase();
	if (!target) return [];
	const out = [];
	for (const p of catalog.practices) {
		const enName = displayPracticeName(p, "en").toLowerCase();
		const zhName = displayPracticeName(p, "zh-CN").toLowerCase();
		if (p.name.toLowerCase() === target || enName === target || zhName === target) out.push(p.id);
	}
	return out;
}
/** Resolves a Practice name in either English or Chinese to its PracticeId, when it exists in `catalog`. */
function matchSeedPracticeByName(nameText, catalog) {
	return matchPracticesByName(nameText, catalog)[0];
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
// packages/core/src/app/format.ts
var DAY_MS$2 = 864e5;
function utcDate(day) {
	const [y, m, d] = day.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, d));
}
function fromUtcDate(date) {
	return date.toISOString().slice(0, 10);
}
function addDays(day, n) {
	return fromUtcDate(new Date(utcDate(day).getTime() + n * DAY_MS$2));
}
/** Whole calendar days from `a` to `b`. Positive when `b` is later. */
function daysBetween(a, b) {
	return Math.round((utcDate(b).getTime() - utcDate(a).getTime()) / DAY_MS$2);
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
function syncFileName(deviceName, day, delta = false) {
	return `practice-sync-${fileSlug(deviceName)}-${day}${delta ? "-delta" : ""}.jsonl`;
}
function logFileName(deviceName, day) {
	return `practice-entries-${fileSlug(deviceName)}-${day}.csv`;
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
/** True when two copies of a Revision are equal. */
function sameRevision(a, b) {
	return a.v === b.v && a.revisionId === b.revisionId && a.entryId === b.entryId && a.parentRevisionId === b.parentRevisionId && a.recordedAt === b.recordedAt && a.device === b.device && a.deviceId === b.deviceId && a.deleted === b.deleted && a.pairedWith === b.pairedWith && sameContent({
		...a,
		deleted: false
	}, {
		...b,
		deleted: false
	});
}
/**
* The id a `new` row's Entry gets, the same on every device that imports the row.
* It hashes performedAt's clock time without the offset: a cell written without an offset
* gets the importing device's offset, which differs between devices in different zones.
*/
function newRowEntryId(draft) {
	const values = Object.entries(draft.values).sort(([a], [b]) => compareStrings$1(a, b)).map(([k, v]) => `${k}=${v}`);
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
* Plans the import of `parsed` (either Sync NDJSON Revisions or Spreadsheet CSV rows) into a device holding `local`.
* - `intact` rows are imported verbatim after deduplication and ancestry checks.
* - `csv-entry` rows are diffed against the current live winner for `entryId`; if changed, a new edit Revision is planned.
* - `new` rows become new Entries with deterministic `entryId`s so re-importing the same CSV is idempotent.
*/
function planImport(local, parsed, catalog, ctx, locale = "en") {
	const msg = getMessages(locale).logImport;
	const warnings = [];
	const byId = /* @__PURE__ */ new Map();
	const histories = /* @__PURE__ */ new Map();
	const beforeWinners = /* @__PURE__ */ new Map();
	const winnersByEntry = /* @__PURE__ */ new Map();
	const addLocal = (r) => {
		byId.set(r.revisionId, r);
		const h = histories.get(r.entryId);
		if (h) h.push(r);
		else histories.set(r.entryId, [r]);
		const cur = winnersByEntry.get(r.entryId);
		if (!cur || beats(r, cur)) {
			winnersByEntry.set(r.entryId, r);
			beforeWinners.set(r.entryId, r);
		}
	};
	for (const r of local) addLocal(r);
	let alreadyPresent = 0;
	let unchangedEditedRows = 0;
	let skippedEditedRows = 0;
	const fromFile = /* @__PURE__ */ new Map();
	const disputed = /* @__PURE__ */ new Set();
	for (const row of parsed.rows) {
		if (row.kind !== "intact") continue;
		const r = row.revision;
		const held = byId.get(r.revisionId);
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
	const ancestry = new Map(byId);
	for (const { revision } of candidates) ancestry.set(revision.revisionId, revision);
	const errors = [];
	const cycleState = /* @__PURE__ */ new Map();
	const isOwnAncestor = (start) => {
		const cached = cycleState.get(start.revisionId);
		if (cached !== void 0) return cached === 3;
		const path = [];
		const pathIndex = /* @__PURE__ */ new Map();
		let cur = start;
		while (cur) {
			const st = cycleState.get(cur.revisionId);
			if (st === 1) {
				const cycleStart = pathIndex.get(cur.revisionId);
				for (let i = 0; i < path.length; i++) cycleState.set(path[i], i >= cycleStart ? 3 : 2);
				return cycleState.get(start.revisionId) === 3;
			}
			if (st !== void 0) break;
			pathIndex.set(cur.revisionId, path.length);
			cycleState.set(cur.revisionId, 1);
			path.push(cur.revisionId);
			if (cur.parentRevisionId === null) break;
			const parent = ancestry.get(cur.parentRevisionId);
			if (!parent || parent.entryId !== start.entryId) break;
			cur = parent;
		}
		for (const id of path) cycleState.set(id, 2);
		return false;
	};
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
		if (!isOwnAncestor(revision)) return true;
		errors.push({
			line,
			message: msg.revisionOwnAncestor(revision.revisionId)
		});
		return false;
	});
	const incoming = incomingRows.map((x) => x.revision);
	const practiceIds = new Set(catalog.practices.map((p) => p.id));
	const unknownPractices = /* @__PURE__ */ new Map();
	for (const { line, revision } of incomingRows) if (!revision.deleted && !practiceIds.has(revision.practiceId) && !unknownPractices.has(revision.practiceId)) unknownPractices.set(revision.practiceId, line);
	for (const [practiceId, line] of unknownPractices) warnings.push({
		line,
		message: msg.practiceNotInCatalogHint(practiceId)
	});
	const touchedEntries = /* @__PURE__ */ new Set();
	const addIncomingOrEdit = (r) => {
		byId.set(r.revisionId, r);
		const h = histories.get(r.entryId);
		if (h) h.push(r);
		else histories.set(r.entryId, [r]);
		const cur = winnersByEntry.get(r.entryId);
		if (!cur || beats(r, cur)) winnersByEntry.set(r.entryId, r);
		touchedEntries.add(r.entryId);
	};
	for (const r of incoming) addIncomingOrEdit(r);
	const spreadsheetEdits = [];
	let liveByDay = null;
	const ensureLiveByDay = () => {
		if (!liveByDay) {
			liveByDay = /* @__PURE__ */ new Map();
			for (const w of winnersByEntry.values()) {
				if (w.deleted) continue;
				const day = localDate(w.performedAt);
				const list = liveByDay.get(day);
				if (list) list.push(w);
				else liveByDay.set(day, [w]);
			}
		}
		return liveByDay;
	};
	const write = (r) => {
		spreadsheetEdits.push(r);
		addIncomingOrEdit(r);
		if (liveByDay && !r.deleted) {
			const day = localDate(r.performedAt);
			const list = liveByDay.get(day);
			if (list) list.push(r);
			else liveByDay.set(day, [r]);
		}
	};
	const csvEntryRows = parsed.rows.filter((row) => row.kind === "csv-entry");
	const newRows = parsed.rows.filter((row) => row.kind === "new");
	for (const row of csvEntryRows) {
		var _row$omittedFields, _row$omittedFields2, _histories$get;
		const winner = winnersByEntry.get(row.entryId);
		if (!winner || winner.deleted) {
			warnings.push({
				line: row.line,
				message: msg.editedFromUnknownVersion(row.entryId)
			});
			skippedEditedRows++;
			continue;
		}
		let performedAt = row.draft.performedAt;
		if (!row.timeHadSeconds && performedAt.slice(0, 16) === winner.performedAt.slice(0, 16) && performedAt.slice(19) === winner.performedAt.slice(19)) performedAt = winner.performedAt;
		const content = {
			deleted: false,
			practiceId: row.draft.practiceId,
			performedAt,
			values: ((_row$omittedFields = row.omittedFields) === null || _row$omittedFields === void 0 ? void 0 : _row$omittedFields.values) ? winner.values : row.draft.values,
			note: ((_row$omittedFields2 = row.omittedFields) === null || _row$omittedFields2 === void 0 ? void 0 : _row$omittedFields2.note) ? winner.note : row.draft.note
		};
		if (sameContent(winner, content)) {
			unchangedEditedRows++;
			continue;
		}
		warnings.push(...damageWarnings(row.line, winner, content, msg));
		warnings.push(...contentWarnings(row.line, content, catalog, msg));
		const history = (_histories$get = histories.get(row.entryId)) !== null && _histories$get !== void 0 ? _histories$get : [];
		write({
			v: 1,
			revisionId: newRevisionId(),
			entryId: row.entryId,
			parentRevisionId: winner.revisionId,
			recordedAt: nextRecordedAt(history, ctx),
			device: ctx.device,
			deviceId: ctx.deviceId,
			deleted: false,
			practiceId: content.practiceId,
			performedAt: content.performedAt,
			values: { ...content.values },
			note: content.note,
			pairedWith: winner.pairedWith
		});
	}
	for (const row of newRows) {
		var _ensureLiveByDay$get;
		const draft = row.draft;
		const asContent = {
			practiceId: draft.practiceId,
			performedAt: draft.performedAt,
			values: draft.values,
			note: draft.note,
			deleted: false
		};
		const entryId = newRowEntryId(asContent);
		const dayEntries = (_ensureLiveByDay$get = ensureLiveByDay().get(localDate(draft.performedAt))) !== null && _ensureLiveByDay$get !== void 0 ? _ensureLiveByDay$get : [];
		if (histories.has(entryId) || dayEntries.some((w) => sameContent(w, asContent))) {
			alreadyPresent++;
			continue;
		}
		warnings.push(...contentWarnings(row.line, asContent, catalog, msg));
		write({
			...createEntry(draft, ctx),
			entryId
		});
	}
	const changedWinners = [];
	for (const entryId of touchedEntries) {
		var _beforeWinners$get;
		const w = winnersByEntry.get(entryId);
		if (w && ((_beforeWinners$get = beforeWinners.get(entryId)) === null || _beforeWinners$get === void 0 ? void 0 : _beforeWinners$get.revisionId) !== w.revisionId) changedWinners.push(w);
	}
	changedWinners.sort((a, b) => instant(a.performedAt) - instant(b.performedAt) || (a.entryId < b.entryId ? -1 : 1));
	const lastLive = (r) => {
		if (r) {
			for (const x of lineage(r, byId)) if (!x.deleted) return x;
		}
	};
	const changes = changedWinners.flatMap((w) => {
		const was = beforeWinners.get(w.entryId);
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
/** Conflicts within one Entry's Revision history. */
function conflictsForEntry(entryId, history) {
	if (history.length < 2) return [];
	const winner = winningRevisions(history).get(entryId);
	if (!winner) return [];
	const byId = /* @__PURE__ */ new Map();
	const children = /* @__PURE__ */ new Map();
	for (const r of history) {
		byId.set(r.revisionId, r);
		const list = children.get(r.parentRevisionId);
		if (list) list.push(r);
		else children.set(r.parentRevisionId, [r]);
	}
	const winnerLine = new Set([...lineage(winner, byId)].map((r) => r.revisionId));
	const losingAt = /* @__PURE__ */ new Map();
	for (const leaf of history) {
		var _children$get;
		if (children.has(leaf.revisionId) || leaf === winner || sameContent(leaf, winner)) continue;
		if (((_children$get = children.get(leaf.parentRevisionId)) !== null && _children$get !== void 0 ? _children$get : []).some((s) => s !== leaf && winnerLine.has(s.revisionId) && sameContent(s, leaf))) continue;
		let cur = leaf;
		for (const r of lineage(leaf, byId)) {
			if (winnerLine.has(r.revisionId)) break;
			cur = r;
		}
		const list = losingAt.get(cur.parentRevisionId);
		if (list) list.push(leaf);
		else losingAt.set(cur.parentRevisionId, [leaf]);
	}
	const out = [];
	for (const [parentRevisionId, sides] of children) {
		var _losingAt$get;
		if (sides.length < 2) continue;
		const losing = ((_losingAt$get = losingAt.get(parentRevisionId)) !== null && _losingAt$get !== void 0 ? _losingAt$get : []).sort(byOrder);
		const [head, ...rest] = sides;
		if (losing.length === 0 && head && rest.every((r) => sameContent(r, head))) continue;
		out.push({
			entryId,
			parentRevisionId,
			revisions: [...sides].sort(byOrder),
			losing
		});
	}
	return out;
}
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
		if (history.length < 2) continue;
		for (const c of conflictsForEntry(entryId, history)) out.push(c);
	}
	return out.sort((a, b) => {
		var _a$parentRevisionId, _b$parentRevisionId;
		return compareStrings$1(a.entryId, b.entryId) || compareStrings$1((_a$parentRevisionId = a.parentRevisionId) !== null && _a$parentRevisionId !== void 0 ? _a$parentRevisionId : "", (_b$parentRevisionId = b.parentRevisionId) !== null && _b$parentRevisionId !== void 0 ? _b$parentRevisionId : "");
	});
}
var DUPLICATE_WINDOW_MS$1 = 18e5;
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
			if (instant(b.performedAt) - instant(a.performedAt) > DUPLICATE_WINDOW_MS$1) break;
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
function compareStrings$1(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
// \0@oxc-project+runtime@0.160.0/helpers/esm/typeof.js
function _typeof(o) {
	"@babel/helpers - typeof";
	return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
		return typeof o;
	} : function(o) {
		return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
	}, _typeof(o);
}
// \0@oxc-project+runtime@0.160.0/helpers/esm/toPrimitive.js
function toPrimitive(t, e) {
	if ("object" != _typeof(t) || !t) return t;
	var r;
	if ("undefined" != typeof Symbol && void 0 !== (r = t[Symbol.toPrimitive])) {
		var i = r.call(t, e || "default");
		if ("object" != _typeof(i)) return i;
		throw new TypeError("@@toPrimitive must return a primitive value.");
	}
	return ("string" === e ? String : Number)(t);
}
// \0@oxc-project+runtime@0.160.0/helpers/esm/toPropertyKey.js
function toPropertyKey(t) {
	var i = toPrimitive(t, "string");
	return "symbol" == _typeof(i) ? i : i + "";
}
// \0@oxc-project+runtime@0.160.0/helpers/esm/defineProperty.js
function _defineProperty(e, r, t) {
	return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
		value: t,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[r] = t, e;
}
// packages/core/src/domain/log-index.ts
var DAY_MS$1 = 864e5;
var DUPLICATE_WINDOW_MS = 18e5;
var MISSES_TO_RESTART$1 = 5;
var SURYA_SHAKTI$1 = "surya-shakti";
var SURYA_KRIYA$1 = "surya-kriya";
var SLOW_CYCLES$1 = "surya-shakti/slow/cycles";
var FAST_CYCLES$1 = "surya-shakti/fast/cycles";
var SURYA_KRIYA_CYCLES$1 = "surya-kriya/cycles";
var WARMUP_SLOW_CYCLES$1 = 3;
var EMPTY_ENTRIES = [];
function compareStrings(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}
function pairKey(a, b) {
	return a < b ? `${a} ${b}` : `${b} ${a}`;
}
function dayNumber$1(day) {
	const y = Number(day.slice(0, 4));
	const m = Number(day.slice(5, 7));
	const d = Number(day.slice(8, 10));
	return Date.UTC(y, m - 1, d) / DAY_MS$1;
}
function fromDayNumber$1(n) {
	return (/* @__PURE__ */ new Date(n * DAY_MS$1)).toISOString().slice(0, 10);
}
function addDaysLocal(day, n) {
	return fromDayNumber$1(dayNumber$1(day) + n);
}
function mondayOfIsoWeek(weekStr) {
	const m = /^(\d{4})-W(\d{2})$/.exec(weekStr);
	if (!m) return null;
	const year = Number(m[1]);
	const week = Number(m[2]);
	const jan4 = new Date(Date.UTC(year, 0, 4));
	const jan4Weekday = jan4.getUTCDay() || 7;
	return fromDayNumber$1(Math.round(jan4.getTime() / DAY_MS$1) - (jan4Weekday - 1) + (week - 1) * 7);
}
function daysOfMonth(monthStr) {
	const year = Number(monthStr.slice(0, 4));
	const month = Number(monthStr.slice(5, 7));
	const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
	const out = [];
	for (let d = 1; d <= count; d++) out.push(`${monthStr}-${String(d).padStart(2, "0")}`);
	return out;
}
function buildCatalogLookup(catalog) {
	const map = /* @__PURE__ */ new Map();
	const summed = (m) => !(m.kind === "count" && m.multiplies);
	catalog.practices.forEach((p, order) => {
		const summedKinds = /* @__PURE__ */ new Map();
		for (const m of p.measures) if (summed(m)) summedKinds.set(measureKey(p.id, m.id), m.kind);
		for (const s of p.steps) for (const m of s.measures) if (summed(m)) summedKinds.set(measureKey(p.id, m.id, s.id), m.kind);
		map.set(p.id, {
			order,
			def: p,
			summedKinds
		});
	});
	return map;
}
function binaryInsertDesc(arr, day) {
	let lo = 0;
	let hi = arr.length;
	while (lo < hi) {
		const mid = lo + hi >>> 1;
		if (arr[mid] > day) lo = mid + 1;
		else hi = mid;
	}
	if (arr[lo] !== day) arr.splice(lo, 0, day);
}
function binaryRemoveDesc(arr, day) {
	let lo = 0;
	let hi = arr.length - 1;
	while (lo <= hi) {
		const mid = lo + hi >>> 1;
		const cur = arr[mid];
		if (cur === day) {
			arr.splice(mid, 1);
			return;
		}
		if (cur > day) lo = mid + 1;
		else hi = mid - 1;
	}
}
var LogIndex = class {
	constructor(revisions, catalog) {
		_defineProperty(this, "_version", 0);
		_defineProperty(this, "_catalog", void 0);
		_defineProperty(this, "catalogLookup", void 0);
		_defineProperty(this, "_revisions", []);
		_defineProperty(this, "revisionsById", /* @__PURE__ */ new Map());
		_defineProperty(this, "historyByEntry", /* @__PURE__ */ new Map());
		_defineProperty(this, "earliestByEntry", /* @__PURE__ */ new Map());
		_defineProperty(this, "_winners", /* @__PURE__ */ new Map());
		_defineProperty(this, "instantByEntry", /* @__PURE__ */ new Map());
		_defineProperty(this, "_liveCount", 0);
		_defineProperty(this, "byDay", /* @__PURE__ */ new Map());
		_defineProperty(this, "sortedDays", []);
		_defineProperty(this, "practiceDayCounts", /* @__PURE__ */ new Map());
		_defineProperty(this, "practiceLiveCounts", /* @__PURE__ */ new Map());
		_defineProperty(this, "answeredPairs", /* @__PURE__ */ new Set());
		_defineProperty(this, "utcBuckets", /* @__PURE__ */ new Map());
		_defineProperty(this, "duplicatesByPairKey", /* @__PURE__ */ new Map());
		_defineProperty(this, "duplicateKeysByEntry", /* @__PURE__ */ new Map());
		_defineProperty(this, "_duplicatesCache", null);
		_defineProperty(this, "conflictsByEntry", /* @__PURE__ */ new Map());
		_defineProperty(this, "_conflictsCache", null);
		_defineProperty(this, "_openConflictsCache", null);
		_defineProperty(this, "_currentEntriesCache", null);
		_defineProperty(this, "weekTotals", null);
		_defineProperty(this, "monthTotals", null);
		_defineProperty(this, "weekTotalsSorted", null);
		_defineProperty(this, "monthTotalsSorted", null);
		this._catalog = catalog;
		this.catalogLookup = buildCatalogLookup(catalog);
		this.bulkLoad(revisions);
	}
	get version() {
		return this._version;
	}
	get catalog() {
		return this._catalog;
	}
	get revisions() {
		return this._revisions;
	}
	get revisionCount() {
		return this._revisions.length;
	}
	get liveCount() {
		return this._liveCount;
	}
	get dayCount() {
		return this.sortedDays.length;
	}
	get days() {
		return this.sortedDays;
	}
	get winners() {
		return this._winners;
	}
	get currentEntries() {
		if (!this._currentEntriesCache) {
			const keyed = [];
			for (const r of this._winners.values()) if (!r.deleted) {
				var _this$instantByEntry$;
				keyed.push({
					entry: r,
					ms: (_this$instantByEntry$ = this.instantByEntry.get(r.entryId)) !== null && _this$instantByEntry$ !== void 0 ? _this$instantByEntry$ : instant(r.performedAt)
				});
			}
			keyed.sort((a, b) => a.ms - b.ms);
			this._currentEntriesCache = keyed.map((x) => x.entry);
		}
		return this._currentEntriesCache;
	}
	get conflicts() {
		if (!this._conflictsCache) {
			const out = [];
			for (const list of this.conflictsByEntry.values()) for (const c of list) out.push(c);
			out.sort((a, b) => {
				var _a$parentRevisionId, _b$parentRevisionId;
				return compareStrings(a.entryId, b.entryId) || compareStrings((_a$parentRevisionId = a.parentRevisionId) !== null && _a$parentRevisionId !== void 0 ? _a$parentRevisionId : "", (_b$parentRevisionId = b.parentRevisionId) !== null && _b$parentRevisionId !== void 0 ? _b$parentRevisionId : "");
			});
			this._conflictsCache = out;
		}
		return this._conflictsCache;
	}
	get openConflicts() {
		if (!this._openConflictsCache) this._openConflictsCache = this.conflicts.filter((c) => c.losing.length > 0);
		return this._openConflictsCache;
	}
	get duplicates() {
		if (!this._duplicatesCache) {
			const out = [...this.duplicatesByPairKey.values()];
			out.sort((x, y) => {
				var _this$instantByEntry$2, _this$instantByEntry$3, _this$instantByEntry$4, _this$instantByEntry$5;
				const xa = (_this$instantByEntry$2 = this.instantByEntry.get(x.a.entryId)) !== null && _this$instantByEntry$2 !== void 0 ? _this$instantByEntry$2 : instant(x.a.performedAt);
				const ya = (_this$instantByEntry$3 = this.instantByEntry.get(y.a.entryId)) !== null && _this$instantByEntry$3 !== void 0 ? _this$instantByEntry$3 : instant(y.a.performedAt);
				if (xa !== ya) return xa - ya;
				const aId = compareStrings(x.a.entryId, y.a.entryId);
				if (aId !== 0) return aId;
				const xb = (_this$instantByEntry$4 = this.instantByEntry.get(x.b.entryId)) !== null && _this$instantByEntry$4 !== void 0 ? _this$instantByEntry$4 : instant(x.b.performedAt);
				const yb = (_this$instantByEntry$5 = this.instantByEntry.get(y.b.entryId)) !== null && _this$instantByEntry$5 !== void 0 ? _this$instantByEntry$5 : instant(y.b.performedAt);
				if (xb !== yb) return xb - yb;
				return compareStrings(x.b.entryId, y.b.entryId);
			});
			this._duplicatesCache = out;
		}
		return this._duplicatesCache;
	}
	/** Replaces the Catalog metadata used for minutes/totals rollups without rescanning Revisions. */
	setCatalog(catalog) {
		if (this._catalog === catalog) return;
		this._catalog = catalog;
		this.catalogLookup = buildCatalogLookup(catalog);
		this.weekTotals = null;
		this.monthTotals = null;
		this.weekTotalsSorted = null;
		this.monthTotalsSorted = null;
		this._version++;
	}
	/** Returns a shallow copy of all Revisions for one Entry in O(1). */
	history(entryId) {
		const list = this.historyByEntry.get(entryId);
		return list ? [...list] : [];
	}
	/** Device name of the Entry's earliest Revision, in O(1). */
	firstDevice(entryId) {
		var _this$earliestByEntry;
		const hist = this.historyByEntry.get(entryId);
		if (hist) {
			const root = hist.find((r) => r.parentRevisionId === null);
			if (root) return root.device;
		}
		return (_this$earliestByEntry = this.earliestByEntry.get(entryId)) === null || _this$earliestByEntry === void 0 ? void 0 : _this$earliestByEntry.device;
	}
	/** Live Entries on `day`, sorted newest-first, in O(1). */
	dayEntries(day) {
		var _this$byDay$get;
		return (_this$byDay$get = this.byDay.get(day)) !== null && _this$byDay$get !== void 0 ? _this$byDay$get : EMPTY_ENTRIES;
	}
	/** Total timed minutes on `day`, or null when no Entry on that day records time. */
	dayTotalMinutes(day) {
		const entries = this.byDay.get(day);
		if (!entries || entries.length === 0) return null;
		let total = null;
		for (const e of entries) {
			var _total;
			const meta = this.catalogLookup.get(e.practiceId);
			if (!meta) continue;
			const min = entryMinutesForPractice(e.values, meta.def);
			if (min !== null) total = ((_total = total) !== null && _total !== void 0 ? _total : 0) + min;
		}
		return total;
	}
	/** Number of live Entries of `practiceId` on `day`, in O(1). */
	dayCountForPractice(practiceId, day) {
		var _this$practiceDayCoun, _this$practiceDayCoun2;
		return (_this$practiceDayCoun = (_this$practiceDayCoun2 = this.practiceDayCounts.get(practiceId)) === null || _this$practiceDayCoun2 === void 0 ? void 0 : _this$practiceDayCoun2.get(dayNumber$1(day))) !== null && _this$practiceDayCoun !== void 0 ? _this$practiceDayCoun : 0;
	}
	/** Total number of live Entries of `practiceId`, in O(1). */
	practiceCount(practiceId) {
		var _this$practiceLiveCou;
		return (_this$practiceLiveCou = this.practiceLiveCounts.get(practiceId)) !== null && _this$practiceLiveCou !== void 0 ? _this$practiceLiveCou : 0;
	}
	/** Set of PracticeIds that have at least one live Entry, in O(distinct practices). */
	usedPracticeIds() {
		const out = /* @__PURE__ */ new Set();
		for (const [id, count] of this.practiceLiveCounts) if (count > 0) out.add(id);
		return out;
	}
	/** Routine progress on `day` in O(routines.length). */
	routinesOnDay(routines, day) {
		const dayNum = dayNumber$1(day);
		const out = [];
		for (const routine of routines) {
			var _this$practiceDayCoun3, _this$practiceDayCoun4;
			if (!isCurrentOn(routine, day)) continue;
			out.push({
				routine,
				done: (_this$practiceDayCoun3 = (_this$practiceDayCoun4 = this.practiceDayCounts.get(routine.practiceId)) === null || _this$practiceDayCoun4 === void 0 ? void 0 : _this$practiceDayCoun4.get(dayNum)) !== null && _this$practiceDayCoun3 !== void 0 ? _this$practiceDayCoun3 : 0,
				target: routine.timesPerDay
			});
		}
		return out;
	}
	/** Consecutive days with at least one Entry of `practiceId`, in O(streak length) with zero allocations. */
	streak(practiceId, todayDay) {
		const counts = this.practiceDayCounts.get(practiceId);
		if (!counts || counts.size === 0) return 0;
		const todayNum = dayNumber$1(todayDay);
		let cur = counts.has(todayNum) ? todayNum : todayNum - 1;
		let n = 0;
		while (counts.has(cur)) {
			n++;
			cur--;
		}
		return n;
	}
	/** Mandala progress for `routine` as of `todayDay`, in O(mandala span) with zero per-day allocations. */
	mandalaProgress(routine, todayDay) {
		const mandala = routine.mandala;
		if (!mandala) return null;
		const counts = this.practiceDayCounts.get(routine.practiceId);
		const todayNum = dayNumber$1(todayDay);
		const last = routine.until !== void 0 ? Math.min(todayNum, dayNumber$1(routine.until)) : todayNum;
		let attemptStart = dayNumber$1(mandala.startDate);
		let met = 0;
		let missedInRow = 0;
		let restarts = 0;
		for (let n = attemptStart; n <= last && met < mandala.days; n++) {
			var _counts$get;
			if (((_counts$get = counts === null || counts === void 0 ? void 0 : counts.get(n)) !== null && _counts$get !== void 0 ? _counts$get : 0) >= routine.timesPerDay) {
				met++;
				missedInRow = 0;
			} else if (n < todayNum) {
				missedInRow++;
				if (missedInRow === MISSES_TO_RESTART$1) {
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
			attemptStart: fromDayNumber$1(attemptStart),
			restarts,
			complete: met >= mandala.days
		};
	}
	/** Heatmap cells from `from` through `to` inclusive, in O(days in range * routines). */
	heatmap(routines, from, to) {
		const cells = [];
		const start = dayNumber$1(from);
		const end = dayNumber$1(to);
		for (let n = start; n <= end; n++) {
			const day = fromDayNumber$1(n);
			const dayEntries = this.byDay.get(day);
			const entryCount = dayEntries ? dayEntries.length : 0;
			let currentRoutines = 0;
			let met = 0;
			for (const r of routines) {
				var _this$practiceDayCoun5, _this$practiceDayCoun6;
				if (!isCurrentOn(r, day)) continue;
				currentRoutines++;
				if (((_this$practiceDayCoun5 = (_this$practiceDayCoun6 = this.practiceDayCounts.get(r.practiceId)) === null || _this$practiceDayCoun6 === void 0 ? void 0 : _this$practiceDayCoun6.get(n)) !== null && _this$practiceDayCoun5 !== void 0 ? _this$practiceDayCoun5 : 0) >= r.timesPerDay) met++;
			}
			cells.push({
				day,
				routineShare: currentRoutines === 0 ? null : met / currentRoutines,
				entryCount
			});
		}
		return cells;
	}
	/** Warm-up warning for a Surya Shakti draft, checking only Entries on the same day. */
	warmupWarning(draft, locale = "en", excludeEntryId) {
		var _draft$values$FAST_CY, _draft$values$SLOW_CY;
		if (draft.practiceId !== SURYA_SHAKTI$1) return null;
		const fast = (_draft$values$FAST_CY = draft.values[FAST_CYCLES$1]) !== null && _draft$values$FAST_CY !== void 0 ? _draft$values$FAST_CY : 0;
		const slow = (_draft$values$SLOW_CY = draft.values[SLOW_CYCLES$1]) !== null && _draft$values$SLOW_CY !== void 0 ? _draft$values$SLOW_CY : 0;
		if (fast <= 0 || slow >= WARMUP_SLOW_CYCLES$1) return null;
		const day = localDate(draft.performedAt);
		const at = instant(draft.performedAt);
		const entries = this.byDay.get(day);
		if (entries) for (const e of entries) {
			var _e$values$SURYA_KRIYA, _this$instantByEntry$6;
			if (excludeEntryId && e.entryId === excludeEntryId) continue;
			if (e.practiceId === SURYA_KRIYA$1 && ((_e$values$SURYA_KRIYA = e.values[SURYA_KRIYA_CYCLES$1]) !== null && _e$values$SURYA_KRIYA !== void 0 ? _e$values$SURYA_KRIYA : 0) >= 1 && ((_this$instantByEntry$6 = this.instantByEntry.get(e.entryId)) !== null && _this$instantByEntry$6 !== void 0 ? _this$instantByEntry$6 : instant(e.performedAt)) <= at) return null;
		}
		return getMessages(locale).entryForm.warmupWarning(WARMUP_SLOW_CYCLES$1);
	}
	/** Pre-aggregated weekly or monthly totals, built lazily on first call and updated incrementally. */
	totals(by) {
		if (by === "week") {
			if (!this.weekTotals) this.weekTotals = this.buildTotalsMap("week");
			if (!this.weekTotalsSorted) this.weekTotalsSorted = this.sortTotalsMap(this.weekTotals);
			return this.weekTotalsSorted;
		}
		if (!this.monthTotals) this.monthTotals = this.buildTotalsMap("month");
		if (!this.monthTotalsSorted) this.monthTotalsSorted = this.sortTotalsMap(this.monthTotals);
		return this.monthTotalsSorted;
	}
	/**
	* Paginated History query. When unfiltered, runs in O(limit).
	* When filtered by `practiceId`, walks only days containing that Practice and stops at `limit`.
	* When filtered by text `query`, scans newest-first and stops collecting at `limit` while counting matches.
	*/
	historyPage(options = {}) {
		var _options$query, _options$limit, _options$locale;
		const practiceId = options.practiceId;
		const needle = ((_options$query = options.query) !== null && _options$query !== void 0 ? _options$query : "").trim().toLowerCase();
		const limit = Math.max(1, (_options$limit = options.limit) !== null && _options$limit !== void 0 ? _options$limit : 50);
		const locale = (_options$locale = options.locale) !== null && _options$locale !== void 0 ? _options$locale : "en";
		if (options.day) {
			var _this$byDay$get2;
			const allOnDay = (_this$byDay$get2 = this.byDay.get(options.day)) !== null && _this$byDay$get2 !== void 0 ? _this$byDay$get2 : EMPTY_ENTRIES;
			const matched = this.filterDayEntries(options.day, allOnDay, practiceId, needle, locale);
			const shown = matched.slice(0, limit);
			return {
				days: shown.length > 0 ? [{
					day: options.day,
					entries: shown
				}] : [],
				totalMatches: matched.length,
				shownCount: shown.length,
				hasMore: shown.length < matched.length
			};
		}
		if (!needle) {
			const totalMatches = practiceId === void 0 ? this._liveCount : this.practiceCount(practiceId);
			if (totalMatches === 0) return {
				days: [],
				totalMatches: 0,
				shownCount: 0,
				hasMore: false
			};
			const practiceDays = practiceId === void 0 ? null : this.practiceDayCounts.get(practiceId);
			const days = [];
			let shownCount = 0;
			for (const day of this.sortedDays) {
				if (shownCount >= limit) break;
				if (practiceDays && !practiceDays.has(dayNumber$1(day))) continue;
				const list = this.byDay.get(day);
				if (!list || list.length === 0) continue;
				const matched = practiceId === void 0 ? list : list.filter((e) => e.practiceId === practiceId);
				if (matched.length === 0) continue;
				const remaining = limit - shownCount;
				const slice = matched.length <= remaining ? matched : matched.slice(0, remaining);
				days.push({
					day,
					entries: slice
				});
				shownCount += slice.length;
			}
			return {
				days,
				totalMatches,
				shownCount,
				hasMore: shownCount < totalMatches
			};
		}
		const nameCache = /* @__PURE__ */ new Map();
		const practiceNameLower = (id) => {
			let cached = nameCache.get(id);
			if (cached === void 0) {
				cached = displayPracticeNameById(this._catalog, id, locale).toLowerCase();
				nameCache.set(id, cached);
			}
			return cached;
		};
		const practiceDays = practiceId === void 0 ? null : this.practiceDayCounts.get(practiceId);
		const days = [];
		let totalMatches = 0;
		let shownCount = 0;
		for (const day of this.sortedDays) {
			if (practiceDays && !practiceDays.has(dayNumber$1(day))) continue;
			const list = this.byDay.get(day);
			if (!list || list.length === 0) continue;
			const dayMatchesNeedle = formatDay(day, locale).toLowerCase().includes(needle);
			let group = null;
			for (const e of list) {
				if (practiceId !== void 0 && e.practiceId !== practiceId) continue;
				if (!(dayMatchesNeedle || practiceNameLower(e.practiceId).includes(needle) || e.note !== "" && e.note.toLowerCase().includes(needle) || summarizeEntry(this._catalog, e.practiceId, e.values, locale).toLowerCase().includes(needle))) continue;
				totalMatches++;
				if (shownCount < limit) {
					if (!group) group = [];
					group.push(e);
					shownCount++;
				}
			}
			if (group) days.push({
				day,
				entries: group
			});
		}
		return {
			days,
			totalMatches,
			shownCount,
			hasMore: shownCount < totalMatches
		};
	}
	/** Live Entries in chronological instant order, optionally bounded to `[from, to]` inclusive. */
	entriesInDateRange(from, to) {
		const out = [];
		for (let i = this.sortedDays.length - 1; i >= 0; i--) {
			const day = this.sortedDays[i];
			if (from && day < from) continue;
			if (to && day > to) break;
			const list = this.byDay.get(day);
			if (!list) continue;
			for (let j = list.length - 1; j >= 0; j--) out.push(list[j]);
		}
		out.sort((a, b) => {
			var _this$instantByEntry$7, _this$instantByEntry$8;
			const ia = (_this$instantByEntry$7 = this.instantByEntry.get(a.entryId)) !== null && _this$instantByEntry$7 !== void 0 ? _this$instantByEntry$7 : instant(a.performedAt);
			const ib = (_this$instantByEntry$8 = this.instantByEntry.get(b.entryId)) !== null && _this$instantByEntry$8 !== void 0 ? _this$instantByEntry$8 : instant(b.performedAt);
			return ia !== ib ? ia - ib : compareStrings(a.entryId, b.entryId);
		});
		return out;
	}
	/** Revisions written strictly after `since`, for delta sync exports. */
	revisionsSince(since) {
		const out = [];
		for (const r of this._revisions) if (r.recordedAt > since) out.push(r);
		return out;
	}
	/** Count of Revisions written strictly after `since`, without allocating an array. */
	countRevisionsSince(since) {
		let count = 0;
		for (const r of this._revisions) if (r.recordedAt > since) count++;
		return count;
	}
	/** Incrementally applies new Revisions in O(|added|). Skips already-present revisionIds. */
	applyRevisions(added) {
		if (added.length === 0) return 0;
		const touched = /* @__PURE__ */ new Set();
		let inserted = 0;
		for (const r of added) {
			if (this.revisionsById.has(r.revisionId)) continue;
			this.revisionsById.set(r.revisionId, r);
			this._revisions.push(r);
			inserted++;
			const hist = this.historyByEntry.get(r.entryId);
			if (hist) hist.push(r);
			else this.historyByEntry.set(r.entryId, [r]);
			const earliest = this.earliestByEntry.get(r.entryId);
			if (!earliest || beats(earliest, r)) this.earliestByEntry.set(r.entryId, r);
			if (r.pairedWith !== null) {
				this.answeredPairs.add(pairKey(r.entryId, r.pairedWith));
				touched.add(r.pairedWith);
			}
			touched.add(r.entryId);
		}
		if (inserted === 0) return 0;
		const dirtyWeekBuckets = /* @__PURE__ */ new Set();
		const dirtyMonthBuckets = /* @__PURE__ */ new Set();
		for (const entryId of touched) {
			const hist = this.historyByEntry.get(entryId);
			if (!hist || hist.length === 0) continue;
			const prevWinner = this._winners.get(entryId);
			let nextWinner = hist[0];
			for (let i = 1; i < hist.length; i++) {
				const candidate = hist[i];
				if (beats(candidate, nextWinner)) nextWinner = candidate;
			}
			const prevLive = prevWinner && !prevWinner.deleted ? prevWinner : null;
			const nextLive = !nextWinner.deleted ? nextWinner : null;
			this._winners.set(entryId, nextWinner);
			if (prevLive) {
				this.removeLiveFromStructures(prevLive);
				if (this.weekTotals || this.monthTotals) {
					const oldDay = localDate(prevLive.performedAt);
					if (this.weekTotals) dirtyWeekBuckets.add(`${isoWeek(oldDay)} ${prevLive.practiceId}`);
					if (this.monthTotals) dirtyMonthBuckets.add(`${oldDay.slice(0, 7)} ${prevLive.practiceId}`);
				}
			}
			if (nextLive) {
				const ms = instant(nextLive.performedAt);
				this.instantByEntry.set(entryId, ms);
				this.addLiveToStructures(nextLive, ms);
				if (!prevLive) {
					if (this.weekTotals) this.addEntryToTotals(this.weekTotals, nextLive, "week");
					if (this.monthTotals) this.addEntryToTotals(this.monthTotals, nextLive, "month");
				} else {
					const newDay = localDate(nextLive.performedAt);
					if (this.weekTotals) dirtyWeekBuckets.add(`${isoWeek(newDay)} ${nextLive.practiceId}`);
					if (this.monthTotals) dirtyMonthBuckets.add(`${newDay.slice(0, 7)} ${nextLive.practiceId}`);
				}
			} else this.instantByEntry.delete(entryId);
			const entryConflicts = conflictsForEntry(entryId, hist);
			if (entryConflicts.length > 0) this.conflictsByEntry.set(entryId, entryConflicts);
			else this.conflictsByEntry.delete(entryId);
		}
		for (const entryId of touched) this.refreshDuplicatesForEntry(entryId);
		if (this.weekTotals && dirtyWeekBuckets.size > 0) for (const id of dirtyWeekBuckets) this.recomputeTotalsBucket(this.weekTotals, id, "week");
		if (this.monthTotals && dirtyMonthBuckets.size > 0) for (const id of dirtyMonthBuckets) this.recomputeTotalsBucket(this.monthTotals, id, "month");
		if (this.weekTotals) this.weekTotalsSorted = null;
		if (this.monthTotals) this.monthTotalsSorted = null;
		this._conflictsCache = null;
		this._openConflictsCache = null;
		this._duplicatesCache = null;
		this._currentEntriesCache = null;
		this._version++;
		return inserted;
	}
	bulkLoad(revisions) {
		for (const r of revisions) {
			if (this.revisionsById.has(r.revisionId)) continue;
			this.revisionsById.set(r.revisionId, r);
			this._revisions.push(r);
			const hist = this.historyByEntry.get(r.entryId);
			if (hist) hist.push(r);
			else this.historyByEntry.set(r.entryId, [r]);
			const earliest = this.earliestByEntry.get(r.entryId);
			if (!earliest || beats(earliest, r)) this.earliestByEntry.set(r.entryId, r);
			const cur = this._winners.get(r.entryId);
			if (!cur || beats(r, cur)) this._winners.set(r.entryId, r);
			if (r.pairedWith !== null) this.answeredPairs.add(pairKey(r.entryId, r.pairedWith));
		}
		for (const r of this._winners.values()) {
			var _pDays$get, _this$practiceLiveCou2;
			if (r.deleted) continue;
			const e = r;
			const ms = instant(e.performedAt);
			this.instantByEntry.set(e.entryId, ms);
			this._liveCount++;
			const day = localDate(e.performedAt);
			const dayList = this.byDay.get(day);
			if (dayList) dayList.push(e);
			else {
				this.byDay.set(day, [e]);
				this.sortedDays.push(day);
			}
			let pDays = this.practiceDayCounts.get(e.practiceId);
			if (!pDays) {
				pDays = /* @__PURE__ */ new Map();
				this.practiceDayCounts.set(e.practiceId, pDays);
			}
			const dayNum = dayNumber$1(day);
			pDays.set(dayNum, ((_pDays$get = pDays.get(dayNum)) !== null && _pDays$get !== void 0 ? _pDays$get : 0) + 1);
			this.practiceLiveCounts.set(e.practiceId, ((_this$practiceLiveCou2 = this.practiceLiveCounts.get(e.practiceId)) !== null && _this$practiceLiveCou2 !== void 0 ? _this$practiceLiveCou2 : 0) + 1);
			const bucketKey = Math.floor(ms / DUPLICATE_WINDOW_MS);
			let bucket = this.utcBuckets.get(bucketKey);
			if (!bucket) {
				bucket = /* @__PURE__ */ new Map();
				this.utcBuckets.set(bucketKey, bucket);
			}
			bucket.set(e.entryId, e);
		}
		this.sortedDays.sort((a, b) => a < b ? 1 : a > b ? -1 : 0);
		for (const list of this.byDay.values()) if (list.length > 1) list.sort((a, b) => this.compareDayEntryDesc(a, b));
		for (const [entryId, hist] of this.historyByEntry) {
			if (hist.length < 2) continue;
			const list = conflictsForEntry(entryId, hist);
			if (list.length > 0) this.conflictsByEntry.set(entryId, list);
		}
		for (const [bucketKey, bucket] of this.utcBuckets) {
			const items = [...bucket.values()];
			for (let i = 0; i < items.length; i++) {
				const a = items[i];
				for (let j = i + 1; j < items.length; j++) this.maybeRecordDuplicate(a, items[j]);
			}
			const nextBucket = this.utcBuckets.get(bucketKey + 1);
			if (nextBucket) for (const a of items) for (const b of nextBucket.values()) this.maybeRecordDuplicate(a, b);
		}
	}
	compareDayEntryDesc(a, b) {
		var _this$instantByEntry$9, _this$instantByEntry$10;
		const diff = ((_this$instantByEntry$9 = this.instantByEntry.get(b.entryId)) !== null && _this$instantByEntry$9 !== void 0 ? _this$instantByEntry$9 : 0) - ((_this$instantByEntry$10 = this.instantByEntry.get(a.entryId)) !== null && _this$instantByEntry$10 !== void 0 ? _this$instantByEntry$10 : 0);
		if (diff !== 0) return diff;
		if (a.recordedAt !== b.recordedAt) return a.recordedAt < b.recordedAt ? 1 : -1;
		return compareStrings(b.entryId, a.entryId);
	}
	addLiveToStructures(e, ms) {
		var _pDays$get2, _this$practiceLiveCou3;
		this._liveCount++;
		const day = localDate(e.performedAt);
		let dayList = this.byDay.get(day);
		if (!dayList) {
			dayList = [e];
			this.byDay.set(day, dayList);
			binaryInsertDesc(this.sortedDays, day);
		} else {
			let idx = dayList.length;
			while (idx > 0 && this.compareDayEntryDesc(e, dayList[idx - 1]) < 0) idx--;
			dayList.splice(idx, 0, e);
		}
		let pDays = this.practiceDayCounts.get(e.practiceId);
		if (!pDays) {
			pDays = /* @__PURE__ */ new Map();
			this.practiceDayCounts.set(e.practiceId, pDays);
		}
		const dayNum = dayNumber$1(day);
		pDays.set(dayNum, ((_pDays$get2 = pDays.get(dayNum)) !== null && _pDays$get2 !== void 0 ? _pDays$get2 : 0) + 1);
		this.practiceLiveCounts.set(e.practiceId, ((_this$practiceLiveCou3 = this.practiceLiveCounts.get(e.practiceId)) !== null && _this$practiceLiveCou3 !== void 0 ? _this$practiceLiveCou3 : 0) + 1);
		const bucketKey = Math.floor(ms / DUPLICATE_WINDOW_MS);
		let bucket = this.utcBuckets.get(bucketKey);
		if (!bucket) {
			bucket = /* @__PURE__ */ new Map();
			this.utcBuckets.set(bucketKey, bucket);
		}
		bucket.set(e.entryId, e);
	}
	removeLiveFromStructures(e) {
		var _this$practiceLiveCou4, _this$instantByEntry$11;
		this._liveCount--;
		const day = localDate(e.performedAt);
		const dayList = this.byDay.get(day);
		if (dayList) {
			const idx = dayList.findIndex((x) => x.entryId === e.entryId);
			if (idx >= 0) dayList.splice(idx, 1);
			if (dayList.length === 0) {
				this.byDay.delete(day);
				binaryRemoveDesc(this.sortedDays, day);
			}
		}
		const pDays = this.practiceDayCounts.get(e.practiceId);
		if (pDays) {
			var _pDays$get3;
			const dayNum = dayNumber$1(day);
			const next = ((_pDays$get3 = pDays.get(dayNum)) !== null && _pDays$get3 !== void 0 ? _pDays$get3 : 1) - 1;
			if (next <= 0) pDays.delete(dayNum);
			else pDays.set(dayNum, next);
		}
		const pTotal = ((_this$practiceLiveCou4 = this.practiceLiveCounts.get(e.practiceId)) !== null && _this$practiceLiveCou4 !== void 0 ? _this$practiceLiveCou4 : 1) - 1;
		if (pTotal <= 0) this.practiceLiveCounts.delete(e.practiceId);
		else this.practiceLiveCounts.set(e.practiceId, pTotal);
		const oldMs = (_this$instantByEntry$11 = this.instantByEntry.get(e.entryId)) !== null && _this$instantByEntry$11 !== void 0 ? _this$instantByEntry$11 : instant(e.performedAt);
		const bucketKey = Math.floor(oldMs / DUPLICATE_WINDOW_MS);
		const bucket = this.utcBuckets.get(bucketKey);
		if (bucket) {
			bucket.delete(e.entryId);
			if (bucket.size === 0) this.utcBuckets.delete(bucketKey);
		}
	}
	refreshDuplicatesForEntry(entryId) {
		var _this$instantByEntry$12;
		const existingKeys = this.duplicateKeysByEntry.get(entryId);
		if (existingKeys) {
			for (const key of existingKeys) {
				const pair = this.duplicatesByPairKey.get(key);
				if (pair) {
					const otherId = pair.a.entryId === entryId ? pair.b.entryId : pair.a.entryId;
					const otherKeys = this.duplicateKeysByEntry.get(otherId);
					if (otherKeys) {
						otherKeys.delete(key);
						if (otherKeys.size === 0) this.duplicateKeysByEntry.delete(otherId);
					}
					this.duplicatesByPairKey.delete(key);
				}
			}
			this.duplicateKeysByEntry.delete(entryId);
		}
		const winner = this._winners.get(entryId);
		if (!winner || winner.deleted) return;
		const entry = winner;
		const ms = (_this$instantByEntry$12 = this.instantByEntry.get(entryId)) !== null && _this$instantByEntry$12 !== void 0 ? _this$instantByEntry$12 : instant(entry.performedAt);
		const bucketKey = Math.floor(ms / DUPLICATE_WINDOW_MS);
		for (let b = bucketKey - 1; b <= bucketKey + 1; b++) {
			const bucket = this.utcBuckets.get(b);
			if (!bucket) continue;
			for (const other of bucket.values()) {
				if (other.entryId === entryId) continue;
				this.maybeRecordDuplicate(entry, other);
			}
		}
	}
	maybeRecordDuplicate(a, b) {
		var _this$instantByEntry$13, _this$instantByEntry$14, _this$earliestByEntry2, _this$earliestByEntry3;
		if (a.practiceId !== b.practiceId) return;
		const msA = (_this$instantByEntry$13 = this.instantByEntry.get(a.entryId)) !== null && _this$instantByEntry$13 !== void 0 ? _this$instantByEntry$13 : instant(a.performedAt);
		const msB = (_this$instantByEntry$14 = this.instantByEntry.get(b.entryId)) !== null && _this$instantByEntry$14 !== void 0 ? _this$instantByEntry$14 : instant(b.performedAt);
		if (Math.abs(msA - msB) > DUPLICATE_WINDOW_MS) return;
		if (((_this$earliestByEntry2 = this.earliestByEntry.get(a.entryId)) === null || _this$earliestByEntry2 === void 0 ? void 0 : _this$earliestByEntry2.deviceId) === ((_this$earliestByEntry3 = this.earliestByEntry.get(b.entryId)) === null || _this$earliestByEntry3 === void 0 ? void 0 : _this$earliestByEntry3.deviceId)) return;
		const key = pairKey(a.entryId, b.entryId);
		if (this.answeredPairs.has(key)) return;
		const pair = msA < msB || msA === msB && a.entryId < b.entryId ? {
			a,
			b
		} : {
			a: b,
			b: a
		};
		this.duplicatesByPairKey.set(key, pair);
		let setA = this.duplicateKeysByEntry.get(a.entryId);
		if (!setA) {
			setA = /* @__PURE__ */ new Set();
			this.duplicateKeysByEntry.set(a.entryId, setA);
		}
		setA.add(key);
		let setB = this.duplicateKeysByEntry.get(b.entryId);
		if (!setB) {
			setB = /* @__PURE__ */ new Set();
			this.duplicateKeysByEntry.set(b.entryId, setB);
		}
		setB.add(key);
	}
	filterDayEntries(day, list, practiceId, needle, locale) {
		const dayHit = needle !== "" && formatDay(day, locale).toLowerCase().includes(needle);
		const out = [];
		for (const e of list) {
			if (practiceId !== void 0 && e.practiceId !== practiceId) continue;
			if (needle) {
				if (!(dayHit || displayPracticeNameById(this._catalog, e.practiceId, locale).toLowerCase().includes(needle) || e.note !== "" && e.note.toLowerCase().includes(needle) || summarizeEntry(this._catalog, e.practiceId, e.values, locale).toLowerCase().includes(needle))) continue;
			}
			out.push(e);
		}
		return out;
	}
	addEntryToTotals(map, e, by) {
		const day = localDate(e.performedAt);
		const period = by === "week" ? isoWeek(day) : day.slice(0, 7);
		const id = `${period} ${e.practiceId}`;
		let g = map.get(id);
		if (!g) {
			g = {
				period,
				practiceId: e.practiceId,
				entries: 0,
				sums: {},
				minutes: null
			};
			map.set(id, g);
		}
		g.entries++;
		const meta = this.catalogLookup.get(e.practiceId);
		if (meta) {
			var _g$minutes;
			for (const [key, value] of Object.entries(e.values)) {
				var _g$sums$key, _g$sums$key2;
				const kind = meta.summedKinds.get(key);
				if (kind === "count") g.sums[key] = ((_g$sums$key = g.sums[key]) !== null && _g$sums$key !== void 0 ? _g$sums$key : 0) + value;
				else if (kind === "done") g.sums[key] = ((_g$sums$key2 = g.sums[key]) !== null && _g$sums$key2 !== void 0 ? _g$sums$key2 : 0) + (value !== 0 ? 1 : 0);
			}
			const minutes = entryMinutesForPractice(e.values, meta.def);
			if (minutes !== null) g.minutes = ((_g$minutes = g.minutes) !== null && _g$minutes !== void 0 ? _g$minutes : 0) + minutes;
		}
	}
	buildTotalsMap(by) {
		const map = /* @__PURE__ */ new Map();
		for (const list of this.byDay.values()) for (const e of list) this.addEntryToTotals(map, e, by);
		return map;
	}
	recomputeTotalsBucket(map, bucketId, by) {
		const space = bucketId.indexOf(" ");
		const period = bucketId.slice(0, space);
		const practiceId = bucketId.slice(space + 1);
		map.delete(bucketId);
		let periodDays;
		if (by === "week") {
			const mon = mondayOfIsoWeek(period);
			if (!mon) return;
			periodDays = [];
			for (let i = 0; i < 7; i++) periodDays.push(addDaysLocal(mon, i));
		} else periodDays = daysOfMonth(period);
		for (const day of periodDays) {
			const list = this.byDay.get(day);
			if (!list) continue;
			for (const e of list) if (e.practiceId === practiceId) this.addEntryToTotals(map, e, by);
		}
	}
	sortTotalsMap(map) {
		const rank = (id) => {
			var _this$catalogLookup$g, _this$catalogLookup$g2;
			return (_this$catalogLookup$g = (_this$catalogLookup$g2 = this.catalogLookup.get(id)) === null || _this$catalogLookup$g2 === void 0 ? void 0 : _this$catalogLookup$g2.order) !== null && _this$catalogLookup$g !== void 0 ? _this$catalogLookup$g : Number.MAX_SAFE_INTEGER;
		};
		return [...map.values()].map((g) => ({
			period: g.period,
			practiceId: g.practiceId,
			entries: g.entries,
			sums: { ...g.sums },
			minutes: g.minutes
		})).sort((a, b) => {
			if (a.period !== b.period) return a.period < b.period ? -1 : 1;
			const diff = rank(a.practiceId) - rank(b.practiceId);
			if (diff !== 0) return diff;
			return compareStrings(a.practiceId, b.practiceId);
		});
	}
};
function buildLogIndex(revisions, catalog) {
	return new LogIndex(revisions, catalog);
}
// packages/core/src/domain/stats.ts
var DAY_MS = 864e5;
/** Calendar arithmetic in UTC, so offsets and DST never shift a day. */
function dayNumber(day) {
	const [y, m, d] = day.split("-").map(Number);
	return Date.UTC(y, m - 1, d) / DAY_MS;
}
function fromDayNumber(n) {
	return (/* @__PURE__ */ new Date(n * DAY_MS)).toISOString().slice(0, 10);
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
	const practiceMap = /* @__PURE__ */ new Map();
	const order = /* @__PURE__ */ new Map();
	const summed = (m) => !(m.kind === "count" && m.multiplies);
	catalog.practices.forEach((p, i) => {
		order.set(p.id, i);
		practiceMap.set(p.id, p);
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
		const p = practiceMap.get(e.practiceId);
		const minutes = p ? entryMinutesForPractice(e.values, p) : null;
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
var CSV_COLUMNS = [
	"date",
	"time",
	"tz",
	"practice",
	"minutes",
	"values",
	"note",
	"entryId"
];
var BOM$1 = "﻿";
/**
* A text cell starting with one of these gets one leading apostrophe,
* so Excel/Sheets never evaluates it as a formula. Import strips it.
*/
var FORMULA_START = /^[=+\-@']/;
/**
* Writes live Entries as an 8-column UTF-8 CSV (with BOM and CRLF line ends):
* `date,time,tz,practice,minutes,values,note,entryId`.
* Sorted chronologically by `performedAt`. Optionally bounded to `[from, to]` inclusive.
*/
function encodeLogCsv(entries, catalog, locale = "en", options = {}) {
	const { from, to } = options;
	const filtered = [];
	let prevMs = -1e400;
	let alreadySorted = true;
	for (const e of entries) {
		if (from || to) {
			const day = e.performedAt.slice(0, 10);
			if (from && day < from) continue;
			if (to && day > to) continue;
		}
		const ms = instant(e.performedAt);
		if (ms < prevMs) alreadySorted = false;
		prevMs = ms;
		filtered.push(e);
	}
	if (!alreadySorted) {
		const keyed = filtered.map((e) => ({
			e,
			ms: instant(e.performedAt)
		}));
		keyed.sort((a, b) => a.ms - b.ms || compareText(a.e.recordedAt, b.e.recordedAt) || compareText(a.e.entryId, b.e.entryId));
		for (let i = 0; i < keyed.length; i++) filtered[i] = keyed[i].e;
	}
	const practiceMap = /* @__PURE__ */ new Map();
	const practiceNameMap = /* @__PURE__ */ new Map();
	const practiceKeyOrder = /* @__PURE__ */ new Map();
	const displayNameCounts = /* @__PURE__ */ new Map();
	for (const p of catalog.practices) {
		var _displayNameCounts$ge;
		practiceMap.set(p.id, p);
		const name = displayPracticeName(p, locale);
		practiceNameMap.set(p.id, name);
		practiceKeyOrder.set(p.id, practiceMeasureKeys(p));
		const lower = name.toLowerCase();
		displayNameCounts.set(lower, ((_displayNameCounts$ge = displayNameCounts.get(lower)) !== null && _displayNameCounts$ge !== void 0 ? _displayNameCounts$ge : 0) + 1);
	}
	const lines = [CSV_COLUMNS.join(",")];
	for (const e of filtered) {
		var _practiceNameMap$get, _displayNameCounts$ge2;
		const date = e.performedAt.slice(0, 10);
		const time = e.performedAt.slice(17, 19) === "00" ? e.performedAt.slice(11, 16) : e.performedAt.slice(11, 19);
		const tz = guardText(e.performedAt.slice(19));
		const p = practiceMap.get(e.practiceId);
		const baseName = (_practiceNameMap$get = practiceNameMap.get(e.practiceId)) !== null && _practiceNameMap$get !== void 0 ? _practiceNameMap$get : e.practiceId;
		const practiceName = guardText(p !== void 0 && ((_displayNameCounts$ge2 = displayNameCounts.get(baseName.toLowerCase())) !== null && _displayNameCounts$ge2 !== void 0 ? _displayNameCounts$ge2 : 0) > 1 ? `${baseName} [${e.practiceId}]` : baseName);
		const mins = p ? entryMinutesForPractice(e.values, p) : null;
		const minutes = mins === null ? "" : String(Math.round(mins * 100) / 100);
		const values = guardText(formatValuesCell(e.practiceId, e.values, practiceKeyOrder.get(e.practiceId), p, catalog));
		const note = guardText(normalizeNote(e.note));
		lines.push([
			date,
			time,
			quoteField(tz),
			quoteField(practiceName),
			minutes,
			quoteField(values),
			quoteField(note),
			e.entryId
		].join(","));
	}
	return BOM$1 + lines.join("\r\n") + "\r\n";
}
function encodeValueKey(key) {
	return key.replace(/%/g, "%25").replace(/;/g, "%3B").replace(/=/g, "%3D");
}
function decodeValueKey(raw) {
	return raw.replace(/%3D/gi, "=").replace(/%3B/gi, ";").replace(/%25/gi, "%");
}
/**
* Formats an Entry's MeasureValues into a compact human-readable cell such as
* `cycles=1` or `slow/cycles=3; fast/cycles=6`.
* Strips the `<practiceId>/` prefix for the Practice's own keys; prefixes ambiguous foreign keys with `/`.
*/
function formatValuesCell(practiceId, values, preferredOrder, practice, catalog) {
	const prefix = `${practiceId}/`;
	const formatKey = (key) => {
		if (key.startsWith(prefix)) {
			const stripped = key.slice(prefix.length);
			return encodeValueKey(stripped.startsWith("/") ? `/${key}` : stripped);
		}
		return encodeValueKey(key.startsWith("/") || !key.includes("/") || catalog !== void 0 && expandShortKey(key, practiceId, practice, catalog) !== key ? `/${key}` : key);
	};
	const parts = [];
	const seen = /* @__PURE__ */ new Set();
	if (preferredOrder) for (const key of preferredOrder) {
		const val = values[key];
		if (val === void 0) continue;
		seen.add(key);
		parts.push(`${formatKey(key)}=${String(Number(val))}`);
	}
	const remaining = [];
	for (const key of Object.keys(values)) if (!seen.has(key)) remaining.push(key);
	if (remaining.length > 1) remaining.sort(compareText);
	for (const key of remaining) {
		const val = values[key];
		if (val === void 0) continue;
		parts.push(`${formatKey(key)}=${String(Number(val))}`);
	}
	return parts.join("; ");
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
var TIMESTAMP = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
var DATE_ONLY = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/;
var TIME_ONLY = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
var TZ_ONLY = /^(?:UTC\s*)?(Z|[+-]\d{1,2}(?::?\d{2})?)$/i;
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
	if (zone === void 0 || zone === "") return null;
	const upper = zone.trim().toUpperCase();
	if (upper === "Z" || upper === "UTC") return 0;
	const m = TZ_ONLY.exec(upper);
	if (!m) return void 0;
	const raw = m[1];
	if (raw === "Z") return 0;
	const sign = raw.startsWith("-") ? -1 : 1;
	const body = raw.slice(1);
	let hours;
	let minutes;
	if (body.includes(":")) {
		const [h, mi] = body.split(":");
		hours = Number(h);
		minutes = Number(mi);
	} else if (body.length <= 2) {
		hours = Number(body);
		minutes = 0;
	} else {
		hours = Number(body.slice(0, -2));
		minutes = Number(body.slice(-2));
	}
	if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours > 14 || minutes > 59) return void 0;
	return sign * (hours * 60 + minutes);
}
var pad2 = (n) => String(n).padStart(2, "0");
function buildLocalDateTime(year, month, day, hour, minute, second, offsetMinutes) {
	const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
	if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || check.getUTCHours() !== hour || check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second) return null;
	if (offsetMinutes === null) {
		const d = new Date(year, month - 1, day, hour, minute, second);
		if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day || d.getHours() !== hour || d.getMinutes() !== minute || d.getSeconds() !== second) return null;
		return toLocalDateTime(d);
	}
	const abs = Math.abs(offsetMinutes);
	const sign = offsetMinutes < 0 ? "-" : "+";
	return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}${sign}${pad2(Math.trunc(abs / 60))}:${pad2(abs % 60)}`;
}
/** Canonical LocalDateTime `YYYY-MM-DDTHH:MM:SS±HH:MM`. No offset means the runtime's offset at that time. */
function parsePerformedAt(text) {
	const p = parseTimestamp(text);
	if (!p) return null;
	return buildLocalDateTime(p.year, p.month, p.day, p.hour, p.minute, p.second, p.offsetMinutes);
}
/** Canonical UtcDateTime `YYYY-MM-DDTHH:MM:SS.sssZ`. No offset means the runtime's offset at that time. */
function parseRecordedAt(text) {
	const p = parseTimestamp(text);
	if (!p) return null;
	const ms = p.offsetMinutes === null ? new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond).getTime() : Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, p.millisecond) - p.offsetMinutes * 6e4;
	return new Date(ms).toISOString();
}
var RowProblem = class extends Error {};
/**
* Parses v2 Spreadsheet CSV text synchronously.
* Accepts a byte-order mark or none, comma or semicolon delimiter, CRLF/LF/CR,
* columns in any order, and extra columns (ignored).
*/
function parseLogCsv(text, catalog, locale = "en") {
	const msg = getMessages(locale).logImport;
	const body = text.startsWith(BOM$1) ? text.slice(1) : text;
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
	if (!columns.has("date") || !columns.has("practice") && !columns.has("practiceId")) return {
		rows: [],
		errors: [{
			line: header.line,
			message: msg.headerMissingDate
		}]
	};
	const hasValuesCol = columns.has("values");
	const hasNoteCol = columns.has("note");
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
			rows.push(parseCsvRow(record.line, cell, {
				hasValuesCol,
				hasNoteCol
			}, delimiter, catalog, msg));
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
function parseCsvRow(line, cell, presence, delimiter, catalog, msg) {
	const dateRaw = cell("date").trim();
	const timeRaw = cell("time").trim();
	const tzRaw = unguardText(cell("tz").trim()).trim();
	if (dateRaw === "") throw new RowProblem(msg.dateBlank);
	let performedAt = null;
	let timeHadSeconds = false;
	let tzExplicit = tzRaw !== "";
	const combined = timeRaw === "" ? parseTimestamp(dateRaw) : null;
	if (combined) {
		const offset = tzRaw !== "" ? parseOffset(tzRaw) : combined.offsetMinutes;
		if (offset === void 0) throw new RowProblem(msg.tzInvalid(tzRaw));
		performedAt = buildLocalDateTime(combined.year, combined.month, combined.day, combined.hour, combined.minute, combined.second, offset);
		timeHadSeconds = /:\d{2}:\d{2}/.test(dateRaw);
		tzExplicit = tzRaw !== "" || combined.offsetMinutes !== null;
	} else {
		var _tm$;
		const dm = DATE_ONLY.exec(dateRaw);
		if (!dm) throw new RowProblem(msg.dateInvalid(dateRaw));
		if (timeRaw === "") throw new RowProblem(msg.timeBlank);
		const tm = TIME_ONLY.exec(timeRaw);
		if (!tm) throw new RowProblem(msg.timeInvalid(timeRaw));
		const offset = parseOffset(tzRaw);
		if (offset === void 0) throw new RowProblem(msg.tzInvalid(tzRaw));
		timeHadSeconds = tm[3] !== void 0;
		performedAt = buildLocalDateTime(Number(dm[1]), Number(dm[2]), Number(dm[3]), Number(tm[1]), Number(tm[2]), Number((_tm$ = tm[3]) !== null && _tm$ !== void 0 ? _tm$ : 0), offset);
		if (!performedAt) {
			const checkDate = new Date(Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])));
			if (checkDate.getUTCFullYear() !== Number(dm[1]) || checkDate.getUTCMonth() !== Number(dm[2]) - 1 || checkDate.getUTCDate() !== Number(dm[3])) throw new RowProblem(msg.dateInvalid(dateRaw));
			throw new RowProblem(msg.timeInvalid(timeRaw));
		}
	}
	if (!performedAt) throw new RowProblem(msg.dateInvalid(dateRaw));
	const entryIdText = cell("entryId").trim();
	const isExisting = entryIdText !== "";
	if (isExisting && !isEntryId(entryIdText)) throw new RowProblem(msg.invalidEntryId("entryId", entryIdText));
	const practiceId = resolvePractice(unguardText(cell("practiceId").trim()), unguardText(cell("practice").trim()), catalog, isExisting, msg);
	const practiceDef = findPractice(catalog, practiceId);
	const rawValues = unguardText(cell("values").trim()).trim();
	const rawMinutes = cell("minutes").trim();
	let values;
	if (rawValues === "") {
		if (!isExisting && practiceDef) {
			var _practiceDef$measures;
			const singleMinMeasure = practiceDef.steps.length === 0 && practiceDef.measures.length === 1 && ((_practiceDef$measures = practiceDef.measures[0]) === null || _practiceDef$measures === void 0 ? void 0 : _practiceDef$measures.kind) === "count" && practiceDef.measures[0].unit === "minutes" ? practiceDef.measures[0] : null;
			if (rawMinutes !== "" && singleMinMeasure) {
				const minVal = parseMeasure$1(rawMinutes, delimiter);
				if (minVal === null) throw new RowProblem(msg.measureNotNumber("minutes", rawMinutes));
				values = { [measureKey(practiceDef.id, singleMinMeasure.id)]: minVal };
			} else values = defaultValues(practiceDef);
		} else values = {};
	} else values = parseValuesCell(rawValues, practiceId, practiceDef, catalog, delimiter, msg);
	const note = normalizeNote(unguardText(cell("note")));
	if (!isExisting) return {
		kind: "new",
		line,
		draft: {
			practiceId,
			performedAt,
			values,
			note
		}
	};
	const omittedFields = !presence.hasValuesCol || !presence.hasNoteCol ? {
		...!presence.hasValuesCol ? { values: true } : {},
		...!presence.hasNoteCol ? { note: true } : {}
	} : void 0;
	return {
		kind: "csv-entry",
		line,
		entryId: entryIdText,
		draft: {
			practiceId,
			performedAt,
			values,
			note
		},
		timeHadSeconds,
		tzExplicit,
		...omittedFields ? { omittedFields } : {}
	};
}
/**
* Parses a compact `values` cell into full MeasureKeys:
* - `cycles=3` -> `<practiceId>/cycles: 3`
* - `slow/cycles=3; fast/cycles=6` -> `<practiceId>/slow/cycles: 3`, `<practiceId>/fast/cycles: 6`
* - `naga=8` (single-measure Step shorthand) -> `<practiceId>/naga/repetitions: 8`
* - `15` (bare number for a single-measure Practice) -> `<practiceId>/<measureId>: 15`
* - Full keys (`other/cycles=2` or `<practiceId>/slow/cycles=3`) are preserved directly.
*/
function parseValuesCell(raw, practiceId, practice, catalog, delimiter, msg) {
	const out = {};
	if (!raw.includes("=") && !raw.includes(";")) {
		const single = practice && practice.steps.length === 0 && practice.measures.length === 1 ? practice.measures[0] : void 0;
		const num = parseMeasure$1(raw, delimiter);
		if (practice && single && num !== null) {
			out[measureKey(practice.id, single.id)] = num;
			return out;
		}
		throw new RowProblem(msg.invalidValuesEntry(raw));
	}
	const parts = raw.split(";");
	for (const part of parts) {
		const trimmed = part.trim();
		if (trimmed === "") continue;
		const eq = trimmed.indexOf("=");
		if (eq <= 0) throw new RowProblem(msg.invalidValuesEntry(trimmed));
		const keyPart = decodeValueKey(trimmed.slice(0, eq).trim());
		const valPart = trimmed.slice(eq + 1).trim();
		if (keyPart === "" || valPart === "") throw new RowProblem(msg.invalidValuesEntry(trimmed));
		const num = parseMeasure$1(valPart, delimiter);
		if (num === null) throw new RowProblem(msg.measureNotNumber(keyPart, valPart));
		const fullKey = expandShortKey(keyPart, practiceId, practice, catalog);
		out[fullKey] = num;
	}
	return out;
}
function expandShortKey(keyPart, practiceId, practice, catalog) {
	if (keyPart.startsWith("/")) return keyPart.slice(1);
	const prefix = `${practiceId}/`;
	if (keyPart.startsWith(prefix)) return keyPart;
	const slashes = keyPart.split("/").length - 1;
	if (slashes >= 2) return keyPart;
	if (slashes === 1) {
		const [first] = keyPart.split("/");
		if (practice && practice.steps.some((s) => s.id === first)) return `${practiceId}/${keyPart}`;
		if (findPractice(catalog, first) || practice && practice.steps.length === 0) return keyPart;
		return `${practiceId}/${keyPart}`;
	}
	if (practice) {
		if (practice.measures.some((m) => m.id === keyPart)) return `${practiceId}/${keyPart}`;
		const step = practice.steps.find((s) => s.id === keyPart);
		if (step && step.measures.length === 1) return `${practiceId}/${step.id}/${step.measures[0].id}`;
	}
	return `${practiceId}/${keyPart}`;
}
var NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
function parseMeasure$1(raw, delimiter) {
	const upper = raw.toUpperCase();
	if (upper === "TRUE") return 1;
	if (upper === "FALSE") return 0;
	const text = delimiter === ";" && /^[+-]?\d+,\d+$/.test(raw) ? raw.replace(",", ".") : raw;
	if (!NUMBER.test(text)) return null;
	const n = Number(text);
	return Number.isFinite(n) ? n : null;
}
function resolvePractice(practiceIdText, nameText, catalog, allowUnknown, msg) {
	if (practiceIdText !== "") {
		const byId = findPractice(catalog, practiceIdText);
		if (byId) return byId.id;
		if (allowUnknown) return practiceIdText;
	}
	if (nameText !== "") {
		const bracket = nameText.match(/^.+\s+\[([^[\]]+)\]$/);
		if (bracket) {
			const taggedId = bracket[1].trim();
			const byTag = findPractice(catalog, taggedId);
			if (byTag) return byTag.id;
			if (allowUnknown) return taggedId;
		}
		const byExactId = findPractice(catalog, nameText);
		if (byExactId) return byExactId.id;
		const matches = matchPracticesByName(nameText, catalog);
		if (matches.length === 1) return matches[0];
		if (matches.length > 1) throw new RowProblem(msg.ambiguousPracticeName(nameText, matches));
		if (allowUnknown) return nameText;
	}
	if (practiceIdText === "" && nameText === "") throw new RowProblem(msg.newRowMissingPractice);
	throw new RowProblem(msg.unknownCatalogPractice(practiceIdText || nameText));
}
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
// packages/core/src/store/config-file.ts
/** Pretty-printed JSON, stable key order. */
function encodeConfigJson(config) {
	return `${JSON.stringify(configToJsonObject(config), null, 2)}\n`;
}
var configToJsonObject = (c) => ({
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
	let raw;
	try {
		raw = JSON.parse(text);
	} catch (e) {
		return {
			ok: false,
			errors: [msg.invalidJson(e instanceof Error ? e.message : String(e))]
		};
	}
	return validateConfigObject(raw, current, locale);
}
/** Validates an already-parsed Config JSON object against the schema, preserving append-only measureKeys. */
function validateConfigObject(raw, current, locale = "en") {
	const msg = getMessages(locale).configImport;
	const show = (x) => x === void 0 ? msg.nothing : JSON.stringify(x);
	const fail = (errors) => ({
		ok: false,
		errors
	});
	if (!isObj$1(raw)) return fail([msg.expectedRootObject]);
	if (raw.v !== 1) return fail([msg.unsupportedVersion(show(raw.v))]);
	if (!isObj$1(raw.catalog)) return fail([msg.missingCatalog]);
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
var isObj$1 = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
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
	return isObj$1(x) && typeof x.id === "string" && x.id !== "" ? `${label} "${x.id}"` : `${label} ${i + 1}`;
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
	if (!isObj$1(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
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
	if (!isObj$1(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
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
	if (!isObj$1(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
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
	if (!isObj$1(x)) return void errors.push(msg.measureMustBeObject(where, showVal(x, msg)));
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
	if (!isObj$1(x)) return void errors.push(msg.expectedObject(where, showVal(x, msg)));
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
		if (!isObj$1(x.mandala)) errors.push(msg.invalidMandalaObject(where, showVal(x.mandala, msg)));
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
/** Exact structural equality between two Configs, including ordered lists such as Steps and Routines. */
function configsEqual(before, after) {
	return JSON.stringify(configToJsonObject(before)) === JSON.stringify(configToJsonObject(after));
}
function orderChanged(beforeIds, afterIds) {
	const afterSet = new Set(afterIds);
	const sharedBefore = beforeIds.filter((id) => afterSet.has(id));
	const beforeSet = new Set(sharedBefore);
	const sharedAfter = afterIds.filter((id) => beforeSet.has(id));
	if (sharedBefore.length !== sharedAfter.length) return false;
	for (let i = 0; i < sharedBefore.length; i++) if (sharedBefore[i] !== sharedAfter[i]) return true;
	return false;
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
	if (orderChanged(before.catalog.groups.map((g) => g.id), after.catalog.groups.map((g) => g.id))) lines.push(d.reorderGroups);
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
		if (orderChanged(old.steps.map((s) => s.id), p.steps.map((s) => s.id))) lines.push(d.reorderSteps(pName));
	}
	const newPractices = byId(after.catalog.practices);
	for (const p of before.catalog.practices) if (!newPractices.has(p.id)) lines.push(d.removePractice(displayPracticeName(p, locale)));
	if (orderChanged(before.catalog.practices.map((p) => p.id), after.catalog.practices.map((p) => p.id))) lines.push(d.reorderPractices);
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
	if (orderChanged(before.routines.map((r) => r.id), after.routines.map((r) => r.id))) lines.push(d.reorderRoutines);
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
// packages/core/src/log/sync-file.ts
var BOM = "﻿";
/**
* Encodes one Revision as a compact single-line JSON string.
* Omits default/empty fields (`v: 1`, `parentRevisionId: null`, `deleted: false`,
* `note: ""`, `pairedWith: null`, empty `values`) to shrink file size by ~25% while keeping
* standard JSON readable by any tool.
*/
function encodeRevisionLine(r) {
	const obj = {
		revisionId: r.revisionId,
		entryId: r.entryId,
		recordedAt: r.recordedAt,
		device: r.device,
		deviceId: r.deviceId,
		practiceId: r.practiceId,
		performedAt: r.performedAt
	};
	if (r.parentRevisionId !== null) obj.parentRevisionId = r.parentRevisionId;
	if (r.deleted) obj.deleted = true;
	if (Object.keys(r.values).length > 0) obj.values = r.values;
	const note = normalizeNote(r.note);
	if (note !== "") obj.note = note;
	if (r.pairedWith !== null) obj.pairedWith = r.pairedWith;
	return JSON.stringify(obj);
}
/**
* Encodes a complete or delta Sync `.jsonl` file containing Config + Revisions.
*/
function encodeSyncJsonl(revisions, config, options = {}) {
	var _options$mode;
	const { since, exportedAt, device, deviceId } = options;
	const mode = (_options$mode = options.mode) !== null && _options$mode !== void 0 ? _options$mode : since ? "delta" : "full";
	const sorted = [...options.mode === void 0 && since ? revisions.filter((r) => r.recordedAt > since) : revisions].sort((a, b) => a.recordedAt < b.recordedAt ? -1 : a.recordedAt > b.recordedAt ? 1 : a.revisionId < b.revisionId ? -1 : a.revisionId > b.revisionId ? 1 : 0);
	const meta = {
		type: "meta",
		v: 2,
		mode,
		...since ? { since } : {},
		...exportedAt ? { exportedAt } : {},
		...device ? { device } : {},
		...deviceId ? { deviceId } : {},
		config: configToJsonObject(config)
	};
	const lines = [JSON.stringify(meta)];
	for (const r of sorted) lines.push(encodeRevisionLine(r));
	return lines.join("\n") + "\n";
}
var LineProblem = class extends Error {};
var isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
/** Validates a parsed JSON object into a canonical Revision, or throws on invalid fields. */
function parseRevisionObject(raw, msg) {
	if (!isObj(raw)) throw new LineProblem(msg.invalidJsonLine("expected object"));
	if (raw.v !== void 0 && raw.v !== 1) throw new LineProblem(msg.unsupportedVersion(String(raw.v)));
	const revisionIdText = typeof raw.revisionId === "string" ? raw.revisionId.trim() : "";
	if (!isRevisionId(revisionIdText)) throw new LineProblem(msg.invalidRevisionId("revisionId", revisionIdText));
	const entryIdText = typeof raw.entryId === "string" ? raw.entryId.trim() : "";
	if (!isEntryId(entryIdText)) throw new LineProblem(msg.invalidEntryId("entryId", entryIdText));
	let parentRevisionId = null;
	if (raw.parentRevisionId !== void 0 && raw.parentRevisionId !== null && raw.parentRevisionId !== "") {
		const p = typeof raw.parentRevisionId === "string" ? raw.parentRevisionId.trim() : String(raw.parentRevisionId);
		if (!isRevisionId(p)) throw new LineProblem(msg.invalidRevisionId("parentRevisionId", p));
		parentRevisionId = p;
	}
	const recordedAtText = typeof raw.recordedAt === "string" ? raw.recordedAt.trim() : "";
	const recordedAt = parseRecordedAt(recordedAtText);
	if (!recordedAt) throw new LineProblem(msg.recordedAtInvalid(recordedAtText));
	const device = typeof raw.device === "string" ? raw.device : "";
	const deviceIdText = typeof raw.deviceId === "string" ? raw.deviceId.trim() : "";
	if (deviceIdText === "") throw new LineProblem(msg.deviceIdBlank);
	if (!isDeviceId(deviceIdText)) throw new LineProblem(msg.invalidDeviceId(deviceIdText));
	let deleted = false;
	if (raw.deleted !== void 0) {
		if (typeof raw.deleted !== "boolean") throw new LineProblem(msg.invalidFlag("deleted", String(raw.deleted)));
		deleted = raw.deleted;
	}
	const practiceIdText = typeof raw.practiceId === "string" ? raw.practiceId.trim() : "";
	if (practiceIdText === "") throw new LineProblem(msg.practiceIdBlank);
	const performedAtText = typeof raw.performedAt === "string" ? raw.performedAt.trim() : "";
	if (performedAtText === "") throw new LineProblem(msg.performedAtBlank);
	const performedAt = parsePerformedAt(performedAtText);
	if (!performedAt) throw new LineProblem(msg.performedAtInvalid(performedAtText));
	const values = {};
	if (raw.values !== void 0) {
		if (!isObj(raw.values)) throw new LineProblem(msg.invalidJsonLine("values must be an object"));
		for (const [k, v] of Object.entries(raw.values)) {
			if (typeof v !== "number" || !Number.isFinite(v)) throw new LineProblem(msg.measureNotNumber(k, String(v)));
			values[k] = v;
		}
	}
	const note = raw.note === void 0 ? "" : typeof raw.note === "string" ? normalizeNote(raw.note) : (() => {
		throw new LineProblem(msg.invalidJsonLine("note must be a string"));
	})();
	let pairedWith = null;
	if (raw.pairedWith !== void 0 && raw.pairedWith !== null && raw.pairedWith !== "") {
		const pw = typeof raw.pairedWith === "string" ? raw.pairedWith.trim() : String(raw.pairedWith);
		if (!isEntryId(pw)) throw new LineProblem(msg.invalidEntryId("pairedWith", pw));
		pairedWith = pw;
	}
	return {
		v: 1,
		revisionId: revisionIdText,
		entryId: entryIdText,
		parentRevisionId,
		recordedAt,
		device,
		deviceId: deviceIdText,
		deleted,
		practiceId: practiceIdText,
		performedAt,
		values,
		note,
		pairedWith
	};
}
/**
* Parses a Sync `.jsonl` file synchronously line by line.
* Line 1 may be a `{"type":"meta","v":2,...}` header (with optional embedded `config`).
* Every subsequent line is a compact JSON Revision. Invalid lines become RowErrors and do not stop the rest.
*/
function parseSyncJsonl(text, currentConfig, locale = "en") {
	const msg = getMessages(locale).logImport;
	const body = text.startsWith(BOM) ? text.slice(1) : text;
	const rows = [];
	const errors = [];
	let meta = null;
	let config = null;
	let configErrors = [];
	let pos = 0;
	let lineNum = 0;
	let firstNonEmptySeen = false;
	const len = body.length;
	while (pos < len) {
		let nextNl = body.indexOf("\n", pos);
		if (nextNl === -1) nextNl = len;
		let end = nextNl;
		if (end > pos && body.charCodeAt(end - 1) === 13) end--;
		lineNum++;
		const lineText = body.slice(pos, end).trim();
		pos = nextNl + 1;
		if (lineText === "") continue;
		let parsed;
		try {
			parsed = JSON.parse(lineText);
		} catch (e) {
			errors.push({
				line: lineNum,
				message: msg.invalidJsonLine(e instanceof Error ? e.message : String(e))
			});
			firstNonEmptySeen = true;
			continue;
		}
		if (!firstNonEmptySeen && isObj(parsed) && parsed.type === "meta") {
			var _parseRecordedAt, _parseRecordedAt2;
			firstNonEmptySeen = true;
			if (parsed.v !== 2) {
				errors.push({
					line: lineNum,
					message: msg.unsupportedSyncVersion(String(parsed.v))
				});
				continue;
			}
			const mode = parsed.mode === "delta" ? "delta" : "full";
			const since = typeof parsed.since === "string" ? (_parseRecordedAt = parseRecordedAt(parsed.since)) !== null && _parseRecordedAt !== void 0 ? _parseRecordedAt : void 0 : void 0;
			const exportedAt = typeof parsed.exportedAt === "string" ? (_parseRecordedAt2 = parseRecordedAt(parsed.exportedAt)) !== null && _parseRecordedAt2 !== void 0 ? _parseRecordedAt2 : void 0 : void 0;
			const device = typeof parsed.device === "string" ? parsed.device : void 0;
			const deviceId = typeof parsed.deviceId === "string" && isDeviceId(parsed.deviceId) ? parsed.deviceId : void 0;
			meta = {
				v: 2,
				mode,
				...since ? { since } : {},
				...exportedAt ? { exportedAt } : {},
				...device ? { device } : {},
				...deviceId ? { deviceId } : {}
			};
			if (parsed.config !== void 0) {
				const cfgRes = validateConfigObject(parsed.config, currentConfig, locale);
				if (cfgRes.ok) config = cfgRes.config;
				else configErrors = cfgRes.errors;
			}
			continue;
		}
		firstNonEmptySeen = true;
		try {
			const revision = parseRevisionObject(parsed, msg);
			rows.push({
				kind: "intact",
				line: lineNum,
				revision
			});
		} catch (e) {
			if (e instanceof LineProblem) errors.push({
				line: lineNum,
				message: e.message
			});
			else throw e;
		}
	}
	return {
		meta,
		config,
		configErrors,
		rows,
		errors
	};
}
/**
* Detects whether raw file text is a Sync NDJSON file (`.jsonl`), a standalone Config JSON file, or a Spreadsheet CSV file.
*/
function detectImportFormat(fileName, text) {
	const stripped = (text.startsWith(BOM) ? text.slice(1) : text).trimStart();
	const lower = fileName.toLowerCase();
	if (stripped.startsWith("{")) {
		const firstNl = stripped.indexOf("\n");
		const firstLine = (firstNl === -1 ? stripped : stripped.slice(0, firstNl)).trim();
		try {
			const obj = JSON.parse(firstLine);
			if (isObj(obj)) {
				if (obj.type === "meta" || typeof obj.revisionId === "string") return "sync-jsonl";
				if ("catalog" in obj || obj.v === 1) return "config-json";
			}
		} catch {
			try {
				const full = JSON.parse(stripped);
				if (isObj(full) && ("catalog" in full || full.v === 1)) return "config-json";
			} catch {}
		}
		if (lower.endsWith(".json") && !lower.endsWith(".jsonl")) return "config-json";
		return "sync-jsonl";
	}
	if (lower.endsWith(".jsonl") || lower.endsWith(".ndjson")) return "sync-jsonl";
	if (lower.endsWith(".json")) return "config-json";
	return "csv";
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
function buildMonthCalendar(year, monthIndex0, todayDay, practiceEntriesOrCount) {
	let getCount;
	if (typeof practiceEntriesOrCount === "function") getCount = practiceEntriesOrCount;
	else {
		const counts = /* @__PURE__ */ new Map();
		for (const e of practiceEntriesOrCount) {
			var _counts$get;
			const d = localDate(e.performedAt);
			counts.set(d, ((_counts$get = counts.get(d)) !== null && _counts$get !== void 0 ? _counts$get : 0) + 1);
		}
		getCount = (day) => {
			var _counts$get2;
			return (_counts$get2 = counts.get(day)) !== null && _counts$get2 !== void 0 ? _counts$get2 : 0;
		};
	}
	const pad2 = (n) => String(n).padStart(2, "0");
	const firstOfMonth = `${year}-${pad2(monthIndex0 + 1)}-01`;
	const nextMonth = new Date(Date.UTC(year, monthIndex0 + 1, 1));
	const lastOfMonth = addDays(`${nextMonth.getUTCFullYear()}-${pad2(nextMonth.getUTCMonth() + 1)}-01`, -1);
	const gridStart = weekStart(firstOfMonth);
	const totalDays = daysBetween(gridStart, addDays(weekStart(lastOfMonth), 6)) + 1;
	const out = [];
	for (let i = 0; i < totalDays; i++) {
		const day = addDays(gridStart, i);
		const cellYear = Number(day.slice(0, 4));
		const cellMonth = Number(day.slice(5, 7));
		out.push({
			day,
			dayOfMonth: Number(day.slice(8, 10)),
			inMonth: cellYear === year && cellMonth === monthIndex0 + 1,
			isToday: day === todayDay,
			isFuture: day > todayDay,
			existingCount: getCount(day)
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
function missedDaysInRange(from, to, practiceId, entriesOrCount, targetPerDay = 1) {
	const target = Math.max(1, targetPerDay);
	if (typeof entriesOrCount === "function") return daysInRange(from, to).filter((d) => entriesOrCount(d) < target);
	const counts = /* @__PURE__ */ new Map();
	for (const e of entriesOrCount) {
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
	const [revisions, config, device, storedLocale, cursor] = await Promise.all([
		store.allRevisions(),
		store.getConfig(),
		store.getDevice(),
		store.getLocale(),
		store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(void 0)
	]);
	const index = buildLogIndex(revisions, config.catalog);
	return {
		store,
		index,
		revisionVersion: index.version,
		syncCursor: cursor !== null && cursor !== void 0 ? cursor : revisions.length,
		config,
		device,
		locale: storedLocale !== null && storedLocale !== void 0 ? storedLocale : defaultLocale
	};
}
function createPracticeController(data, set, io, getSnapshot) {
	const { store, index, config, device, locale } = data;
	const latestSnapshot = () => getSnapshot ? getSnapshot() : data;
	const ctxFor = (d) => {
		var _d$lastSyncAt;
		if (!d) throw new Error("Name this device before logging.");
		const lastTs = (_d$lastSyncAt = d.lastSyncAt) !== null && _d$lastSyncAt !== void 0 ? _d$lastSyncAt : d.lastExportedAt;
		const minMs = lastTs ? Date.parse(lastTs) + 1 : 0;
		return {
			now: new Date(Math.max(Date.now(), minMs)),
			device: d.deviceName,
			deviceId: d.deviceId
		};
	};
	const reloadIndex = async (catalog = latestSnapshot().config.catalog) => {
		const [revisions, cursor] = await Promise.all([store.allRevisions(), store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(void 0)]);
		const fresh = buildLogIndex(revisions, catalog);
		set({
			index: fresh,
			revisionVersion: fresh.version,
			syncCursor: cursor !== null && cursor !== void 0 ? cursor : revisions.length
		});
		return fresh;
	};
	const reviseEntries = async (entryIds, build) => {
		var _await$store$getDevic;
		const latestDevice = (_await$store$getDevic = await store.getDevice()) !== null && _await$store$getDevic !== void 0 ? _await$store$getDevic : device;
		if (!latestDevice) throw new Error("Name this device before logging.");
		const cursorBefore = latestSnapshot().syncCursor;
		let result;
		try {
			result = await store.reviseEntries(entryIds, (historyOf) => build(historyOf, ctxFor(latestDevice)));
		} catch (err) {
			try {
				await reloadIndex();
			} catch {}
			throw err;
		}
		const delta = store.revisionsSinceCursor ? await store.revisionsSinceCursor(cursorBefore) : null;
		const live = latestSnapshot();
		if (delta && delta.revisions.length > 0) live.index.applyRevisions(delta.revisions);
		live.index.applyRevisions(result);
		const nextCursor = delta ? Math.max(live.syncCursor, delta.cursor) : live.index.revisionCount;
		set({
			index: live.index,
			revisionVersion: live.index.version,
			syncCursor: nextCursor,
			...latestDevice !== device ? { device: latestDevice } : {}
		});
		return result;
	};
	const reviseEntry = async (entryIds, build) => (await reviseEntries(entryIds, (historyOf, writeCtx) => [build(historyOf, writeCtx)]))[0];
	const saveConfig = async (next) => {
		await store.setConfig(next);
		if (next.catalog !== index.catalog) index.setCatalog(next.catalog);
		set({
			config: next,
			revisionVersion: index.version
		});
	};
	const setDevice = async (next) => {
		await store.setDevice(next);
		set({ device: next });
	};
	const setLocale = async (next) => {
		await store.setLocale(next);
		set({ locale: next });
	};
	const planConfigImportText = (fileName, text, baseConfig = config) => {
		const result = parseConfigJson(text, baseConfig, locale);
		return result.ok ? {
			ok: true,
			fileName,
			config: result.config,
			lines: diffConfig(baseConfig, result.config, locale)
		} : {
			ok: false,
			fileName,
			errors: result.errors
		};
	};
	return {
		index,
		get revisions() {
			return index.revisions;
		},
		config,
		device,
		locale,
		get currentEntries() {
			return index.currentEntries;
		},
		get winners() {
			return index.winners;
		},
		get conflicts() {
			return index.conflicts;
		},
		get openConflicts() {
			return index.openConflicts;
		},
		get duplicates() {
			return index.duplicates;
		},
		get pendingDeltaCount() {
			if (!(device === null || device === void 0 ? void 0 : device.lastSyncAt)) return 0;
			if (device.lastSyncCursor !== void 0 && device.lastSyncCursor !== null) return Math.max(0, data.syncCursor - device.lastSyncCursor);
			return index.countRevisionsSince(device.lastSyncAt);
		},
		history: (entryId) => index.history(entryId),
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
				lastExportedAt: (_latest$lastExportedA = latest === null || latest === void 0 ? void 0 : latest.lastExportedAt) !== null && _latest$lastExportedA !== void 0 ? _latest$lastExportedA : null,
				...(latest === null || latest === void 0 ? void 0 : latest.lastSyncAt) !== void 0 ? { lastSyncAt: latest.lastSyncAt } : {},
				...(latest === null || latest === void 0 ? void 0 : latest.lastSyncCursor) !== void 0 ? { lastSyncCursor: latest.lastSyncCursor } : {}
			});
		},
		setLocale,
		exportSync: async (options = {}) => {
			var _activeDevice$deviceN;
			const now = /* @__PURE__ */ new Date();
			const exportedAt = now.toISOString();
			const [latestConfig, latestDevice] = await Promise.all([store.getConfig(), store.getDevice()]);
			const activeDevice = latestDevice !== null && latestDevice !== void 0 ? latestDevice : device;
			const hasV2Cursor = Boolean(activeDevice === null || activeDevice === void 0 ? void 0 : activeDevice.lastSyncAt);
			const useDelta = options.mode === "delta" && hasV2Cursor;
			const sinceAt = useDelta ? activeDevice.lastSyncAt : void 0;
			const sinceCursor = useDelta ? activeDevice.lastSyncCursor : void 0;
			let revisionsToExport;
			let exportedCursor;
			if (store.snapshotForSync) {
				const snap = await store.snapshotForSync(useDelta ? sinceCursor : void 0);
				revisionsToExport = snap.revisions;
				exportedCursor = snap.cursor;
			} else if (sinceAt) {
				const all = await store.allRevisions();
				revisionsToExport = all.filter((r) => r.recordedAt > sinceAt);
				exportedCursor = all.length;
			} else {
				revisionsToExport = await store.allRevisions();
				exportedCursor = revisionsToExport.length;
			}
			const mode = useDelta ? "delta" : "full";
			const content = encodeSyncJsonl(revisionsToExport, latestConfig, {
				mode,
				exportedAt,
				...activeDevice ? {
					device: activeDevice.deviceName,
					deviceId: activeDevice.deviceId
				} : {},
				...sinceAt ? { since: sinceAt } : {}
			});
			const payload = {
				fileName: syncFileName((_activeDevice$deviceN = activeDevice === null || activeDevice === void 0 ? void 0 : activeDevice.deviceName) !== null && _activeDevice$deviceN !== void 0 ? _activeDevice$deviceN : "", today(now), mode === "delta"),
				content,
				mimeType: "application/x-ndjson;charset=utf-8",
				mode,
				revisionCount: revisionsToExport.length
			};
			await io.saveFile(payload);
			if (activeDevice) {
				const updated = {
					...activeDevice,
					lastExportedAt: exportedAt,
					lastSyncAt: exportedAt,
					lastSyncCursor: exportedCursor
				};
				await store.setDevice(updated);
				set({
					device: updated,
					syncCursor: Math.max(latestSnapshot().syncCursor, exportedCursor)
				});
			}
			return payload;
		},
		exportLog: async (options = {}) => {
			var _activeDevice$deviceN2;
			const now = /* @__PURE__ */ new Date();
			const [latestRevisions, latestConfig, latestDevice] = await Promise.all([
				store.allRevisions(),
				store.getConfig(),
				store.getDevice()
			]);
			const live = latestSnapshot();
			if (latestRevisions.length !== live.index.revisionCount) {
				live.index.applyRevisions(latestRevisions);
				set({ revisionVersion: live.index.version });
			}
			const activeDevice = latestDevice !== null && latestDevice !== void 0 ? latestDevice : device;
			const csv = encodeLogCsv(live.index.entriesInDateRange(options.from, options.to), latestConfig.catalog, locale);
			const payload = {
				fileName: logFileName((_activeDevice$deviceN2 = activeDevice === null || activeDevice === void 0 ? void 0 : activeDevice.deviceName) !== null && _activeDevice$deviceN2 !== void 0 ? _activeDevice$deviceN2 : "", today(now)),
				content: csv,
				mimeType: "text/csv;charset=utf-8"
			};
			await io.saveFile(payload);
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
		planImportBytes: async (fileName, bytes) => {
			const { text, windows1252Lines } = decodeFileBytes(bytes);
			const format = detectImportFormat(fileName, text);
			if (format === "config-json") {
				const latestConfig = await store.getConfig();
				return {
					kind: "config",
					preview: planConfigImportText(fileName, text, latestConfig)
				};
			}
			const [local, latestConfig, latestDevice, cursor] = await Promise.all([
				store.allRevisions(),
				store.getConfig(),
				store.getDevice(),
				store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(void 0)
			]);
			const live = latestSnapshot();
			if (local.length !== live.index.revisionCount) {
				live.index.applyRevisions(local);
				set({
					revisionVersion: live.index.version,
					syncCursor: cursor !== null && cursor !== void 0 ? cursor : local.length
				});
			}
			const writeCtx = ctxFor(latestDevice !== null && latestDevice !== void 0 ? latestDevice : device);
			if (format === "sync-jsonl") {
				var _parsed$config$catalo, _parsed$config;
				const parsed = parseSyncJsonl(text, latestConfig, locale);
				const plan = planImport(local, parsed, (_parsed$config$catalo = (_parsed$config = parsed.config) === null || _parsed$config === void 0 ? void 0 : _parsed$config.catalog) !== null && _parsed$config$catalo !== void 0 ? _parsed$config$catalo : latestConfig.catalog, writeCtx, locale);
				const hasConfigDiff = parsed.config !== null && !configsEqual(latestConfig, parsed.config);
				const configLines = parsed.config ? diffConfig(latestConfig, parsed.config, locale) : [];
				return {
					kind: "sync",
					fileName,
					meta: parsed.meta,
					parsed,
					plan,
					config: parsed.config,
					configLines,
					hasConfigDiff,
					configBasis: JSON.stringify(configToJsonObject(latestConfig)),
					configErrors: parsed.configErrors,
					errors: parsed.errors,
					basis: local.length
				};
			}
			const parsed = parseLogCsv(text, latestConfig.catalog, locale);
			return {
				kind: "csv",
				fileName,
				windows1252Lines,
				parsed,
				plan: planImport(local, parsed, latestConfig.catalog, writeCtx, locale),
				errors: parsed.errors,
				basis: local.length
			};
		},
		applyLogImport: async (preview, options = {}) => {
			var _nextCursor;
			const toAdd = [...preview.plan.incoming, ...preview.plan.spreadsheetEdits];
			const wantsConfig = Boolean(preview.kind === "sync" && options.applyConfig && preview.config && preview.hasConfigDiff);
			const replan = async () => {
				const [local, latestConfig, latestDevice, cursor] = await Promise.all([
					store.allRevisions(),
					store.getConfig(),
					store.getDevice(),
					store.currentSyncCursor ? store.currentSyncCursor() : Promise.resolve(void 0)
				]);
				const freshIndex = buildLogIndex(local, latestConfig.catalog);
				set({
					index: freshIndex,
					revisionVersion: freshIndex.version,
					syncCursor: cursor !== null && cursor !== void 0 ? cursor : local.length,
					config: latestConfig,
					...latestDevice ? { device: latestDevice } : {}
				});
				const writeCtx = ctxFor(latestDevice !== null && latestDevice !== void 0 ? latestDevice : device);
				if (preview.kind === "sync") {
					var _preview$config$catal, _preview$config;
					const effectiveCatalog = (_preview$config$catal = (_preview$config = preview.config) === null || _preview$config === void 0 ? void 0 : _preview$config.catalog) !== null && _preview$config$catal !== void 0 ? _preview$config$catal : latestConfig.catalog;
					const hasConfigDiff = preview.config !== null && !configsEqual(latestConfig, preview.config);
					const configLines = preview.config ? diffConfig(latestConfig, preview.config, locale) : [];
					return { replanned: {
						...preview,
						configLines,
						hasConfigDiff,
						configBasis: JSON.stringify(configToJsonObject(latestConfig)),
						plan: planImport(local, preview.parsed, effectiveCatalog, writeCtx, locale),
						basis: local.length
					} };
				}
				return { replanned: {
					...preview,
					plan: planImport(local, preview.parsed, latestConfig.catalog, writeCtx, locale),
					basis: local.length
				} };
			};
			let saved = 0;
			let configUpdated = false;
			let nextCursor;
			if (toAdd.length > 0 || wantsConfig) {
				if (store.commitImport) {
					const commitRes = await store.commitImport({
						basis: preview.basis,
						revisions: toAdd,
						...wantsConfig && preview.kind === "sync" && preview.config ? { configUpdate: {
							expectedConfigJson: preview.configBasis,
							nextConfig: preview.config
						} } : {}
					});
					if (!commitRes.ok) return replan();
					saved = commitRes.saved;
					configUpdated = commitRes.configUpdated;
					nextCursor = commitRes.cursor;
				} else {
					if (wantsConfig && preview.kind === "sync") {
						const latestConfig = await store.getConfig();
						if (JSON.stringify(configToJsonObject(latestConfig)) !== preview.configBasis) return replan();
					}
					if (toAdd.length > 0) {
						const res = await store.addRevisionsIfUnchanged(preview.basis, toAdd);
						if (res === null) return replan();
						saved = res;
					}
					if (wantsConfig && preview.kind === "sync" && preview.config) {
						await store.setConfig(preview.config);
						configUpdated = true;
					}
				}
			}
			const live = latestSnapshot();
			if (toAdd.length > 0) live.index.applyRevisions(toAdd);
			if (configUpdated && preview.kind === "sync" && preview.config) {
				if (preview.config.catalog !== live.index.catalog) live.index.setCatalog(preview.config.catalog);
			}
			set({
				index: live.index,
				revisionVersion: live.index.version,
				syncCursor: (_nextCursor = nextCursor) !== null && _nextCursor !== void 0 ? _nextCursor : live.index.revisionCount,
				...configUpdated && preview.kind === "sync" && preview.config ? { config: preview.config } : {}
			});
			return {
				saved,
				configUpdated
			};
		},
		planConfigImportText: (fileName, text) => planConfigImportText(fileName, text, config),
		applyConfigImport: saveConfig
	};
}
exports.ALL_UNITS = ALL_UNITS;
exports.CSV_COLUMNS = CSV_COLUMNS;
exports.EN_MESSAGES = EN_MESSAGES;
exports.EXPORT_DUE_DAYS = EXPORT_DUE_DAYS;
exports.HEATMAP_WEEKS = HEATMAP_WEEKS;
exports.LogIndex = LogIndex;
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
exports.buildLogIndex = buildLogIndex;
exports.buildMonthCalendar = buildMonthCalendar;
exports.bumpInputTime = bumpInputTime;
exports.canAddStep = canAddStep;
exports.canTurnBackOn = canTurnBackOn;
exports.catalogProblems = catalogProblems;
exports.configFileName = configFileName;
exports.configToJsonObject = configToJsonObject;
exports.configsEqual = configsEqual;
exports.conflictsForEntry = conflictsForEntry;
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
exports.detectImportFormat = detectImportFormat;
exports.diffConfig = diffConfig;
exports.displayGroupName = displayGroupName;
exports.displayPracticeName = displayPracticeName;
exports.displayPracticeNameById = displayPracticeNameById;
exports.displayStepHint = displayStepHint;
exports.displayStepName = displayStepName;
exports.editEntry = editEntry;
exports.encodeConfigJson = encodeConfigJson;
exports.encodeLogCsv = encodeLogCsv;
exports.encodeRevisionLine = encodeRevisionLine;
exports.encodeSyncJsonl = encodeSyncJsonl;
exports.encodeUtf8 = encodeUtf8;
exports.endRoutine = endRoutine;
exports.entriesByDay = entriesByDay;
exports.entriesFromWinners = entriesFromWinners;
exports.entryIdFromText = entryIdFromText;
exports.entryMinutes = entryMinutes;
exports.entryMinutesForPractice = entryMinutesForPractice;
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
exports.formatValuesCell = formatValuesCell;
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
exports.matchPracticesByName = matchPracticesByName;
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
exports.parsePerformedAt = parsePerformedAt;
exports.parseRecordedAt = parseRecordedAt;
exports.parseRevisionObject = parseRevisionObject;
exports.parseSyncJsonl = parseSyncJsonl;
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
exports.syncFileName = syncFileName;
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
exports.validateConfigObject = validateConfigObject;
exports.warmupWarning = warmupWarning;
exports.weekStart = weekStart;
exports.weekdayIndex = weekdayIndex;
exports.winningRevisions = winningRevisions;
