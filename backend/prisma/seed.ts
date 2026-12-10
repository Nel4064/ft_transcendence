import { Prisma, PrismaClient, Role, Language, ScreeningVersion, ChatType } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as dotenv from 'dotenv';
import * as bcrypt from 'bcrypt';
dotenv.config();

// Demo seed: a lived-in cine club centred on Alice (admin, star of the demo video).
// Screenings come from the live cinema feed, so posters, cinemas and dates are real.
// Every run wipes the database first: do not run it against data you want to keep.

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL must be set to run the seed script');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const FEED = 'https://datacinesindes.fr/data-fair/api/v1/datasets/programmation-cinemas/lines';
const FEED_POSTCODE = '75'; // same scope as the frontend (frontend/src/components/movies/feed.ts)
const UPCOMING_COUNT = 3;
const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;

// DiceBear avatars: one art style per user, the username as seed (same face on every run).
// Styles and licences are listed in CREDITS.md.
const avatar = (style: string, seed: string) =>
  `https://api.dicebear.com/11.x/${style}/svg?seed=${encodeURIComponent(seed)}`;

const ago = (ms: number) => new Date(Date.now() - ms);

// ---------- Users ----------

type SeedUser = {
  username: string;
  displayName: string;
  email: string;
  role: Role;
  language: Language;
  bio: string;
  avatarStyle?: string; // undefined = no avatar, tests the initials fallback
};

const USERS: SeedUser[] = [
  {
    username: 'alice_admin',
    displayName: 'Alice Moreau',
    email: 'alice@cineclub.test',
    role: Role.ADMIN,
    language: Language.EN,
    bio: 'Club organiser. Sunday matinées and anything by Agnès Varda.',
    avatarStyle: 'lorelei',
  },
  {
    username: 'admin',
    displayName: 'Samir Haddad',
    email: 'admin@cineclub.test',
    role: Role.ADMIN,
    language: Language.FR,
    bio: 'Co-founder of the club. Always picks the 35 mm screenings.',
    avatarStyle: 'notionists',
  },
  {
    username: 'bob_admin',
    displayName: 'Bob Martin',
    email: 'bob@cineclub.test',
    role: Role.ADMIN,
    language: Language.EN,
    bio: 'Horror nights and midnight showings.',
    avatarStyle: 'open-peeps',
  },
  {
    username: 'wei_test',
    displayName: 'Wei Zhang',
    email: 'wei@cineclub.test',
    role: Role.USER,
    language: Language.ZH,
    bio: 'Wong Kar-wai fan, front row only.',
    avatarStyle: 'micah',
  },
  {
    username: 'eve_test',
    displayName: 'Eve Dubois',
    email: 'eve@cineclub.test',
    role: Role.USER,
    language: Language.FR,
    bio: 'Documentaries, animation, and good popcorn.',
    avatarStyle: 'adventurer',
  },
  {
    username: 'david_test',
    displayName: 'David Cohen',
    email: 'david@cineclub.test',
    role: Role.USER,
    language: Language.EN,
    bio: 'Musicals unironically.',
    avatarStyle: 'big-smile',
  },
  {
    username: 'peter_test',
    displayName: 'Peter Novak',
    email: 'peter_test@cineclub.test',
    role: Role.USER,
    language: Language.EN,
    bio: 'New in Paris, looking for movie buddies.',
    avatarStyle: 'thumbs',
  },
  {
    username: 'lina_test',
    displayName: 'Lina Rossi',
    email: 'lina@cineclub.test',
    role: Role.USER,
    language: Language.FR,
    bio: 'Italian neorealism and Sunday brunch.',
    avatarStyle: 'pixel-art',
  },
  {
    username: 'claire_test',
    displayName: 'Claire Petit',
    email: 'claire_test@cineclub.test',
    role: Role.USER,
    language: Language.FR,
    bio: 'Short films and festival hopping.',
    // no avatar: initials fallback "CP"
  },
];

// Pairs of usernames; each pair becomes two Friendship rows (the backend queries both directions)
const FRIENDS: [string, string][] = [
  ['alice_admin', 'admin'],
  ['alice_admin', 'bob_admin'],
  ['alice_admin', 'wei_test'],
  ['alice_admin', 'eve_test'],
  ['alice_admin', 'david_test'],
  ['wei_test', 'eve_test'],
  ['wei_test', 'david_test'],
  ['wei_test', 'admin'],
  ['eve_test', 'david_test'],
  ['bob_admin', 'claire_test'],
];

// Pending requests sent to Alice, so the Friends page shows Accept / Reject
const PENDING_TO_ALICE = ['peter_test', 'lina_test'];

// ---------- Screenings from the live feed ----------

type FeedRow = Record<string, any>;

const VERSION: Record<string, ScreeningVersion> = {
  VO: 'VO',
  VERSION_ORIGINAL: 'VO',
  VF: 'VF',
  VERSION_LOCAL: 'VF',
  VOST: 'VOSTF',
  VERSION_ORIGINAL_LOCAL: 'VOSTF',
};

const clean = (v?: string | null) => (v && v !== 'null' && v.trim()) || null;

// "Les Braves (Coward)", "LES BRAVES" -> "les braves": one entry per film
const filmKey = (title: string) =>
  title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// The feed mixes units: 6720 (seconds) and 115 (minutes) both mean about two hours
const runtimeMinutes = (raw: unknown): number | null => {
  const n = Number(raw);
  if (!n || n <= 0) return null;
  const minutes = n > 600 ? Math.round(n / 60) : n;
  return minutes < 600 ? minutes : null;
};

// Real films only: events ("Avant-première", "Ciné Club"...) have no director or carry an evenement
const isFilm = (r: FeedRow) =>
  r.filmtitle &&
  r.showid &&
  clean(r.filmdirector) &&
  !clean(r.evenement) &&
  typeof r.filmposter === 'string' &&
  r.filmposter.startsWith('https://') &&
  !Number.isNaN(new Date(r.showstart).getTime()) &&
  !Number.isNaN(new Date(r.showend).getTime());

async function fetchFilms(from: Date, to: Date): Promise<FeedRow[]> {
  const url =
    `${FEED}?size=2000&sort=showstart&cinecp_starts=${FEED_POSTCODE}` +
    `&showstart_gte=${encodeURIComponent(from.toISOString())}` +
    `&showstart_lte=${encodeURIComponent(to.toISOString())}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`feed HTTP ${res.status}`);
  const rows: FeedRow[] = (await res.json()).results ?? [];

  const seen = new Set<string>();
  return rows.filter((r) => {
    if (!isFilm(r)) return false;
    const key = filmKey(r.filmtitle);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Takes `count` rows spread over the list, so screenings land on different days
const spread = <T>(rows: T[], count: number): T[] => {
  if (rows.length <= count) return rows;
  const step = rows.length / count;
  return Array.from({ length: count }, (_, i) => rows[Math.floor(i * step)]);
};

// Same mapping as ScreeningsService.pick(), minus the TMDB translations (the frontend falls back to filmTitle)
const toScreening = (r: FeedRow): Prisma.ScreeningCreateInput => ({
  externalCinemaId: r.cineid ?? 0,
  externalShowId: String(r.showid),
  filmTitle: r.filmtitle,
  director: clean(r.filmdirector),
  cast: clean(r.filmcast),
  synopsis: clean(r.filmstoryline),
  genres: clean(r.filmgenre)?.split(',').map((g: string) => g.trim()) ?? [],
  country: clean(r.filmcountry),
  runtimeMinutes: runtimeMinutes(r.filmduration),
  posterUrl: r.filmposter,
  originalPosterUrl: r.filmposter,
  trailerUrl: r.filmtrailer?.startsWith('https://') ? r.filmtrailer : null,
  version: VERSION[r.filmversion] ?? null,
  eventName: null,
  bookingUrl: clean(r.showurl),
  startsAt: new Date(r.showstart),
  endsAt: new Date(r.showend),
  cinemaName: r.cinenom,
  cinemaAddress: r.cineadresse,
  cinemaPostalCode: r.cinecp,
  cinemaCity: r.cineville,
  cinemaLatitude: r['_coords.lat'] ?? null,
  cinemaLongitude: r['_coords.lon'] ?? null,
});

async function seedScreenings() {
  const now = Date.now();
  // Upcoming: from tomorrow, so nothing expires while the demo is being recorded
  const upcomingRows = spread(await fetchFilms(new Date(now + DAY), new Date(now + 10 * DAY)), UPCOMING_COUNT);
  // Past: one film from the last two weeks, for the "History" tab (the feed keeps a few past rows)
  const pastRows = (await fetchFilms(new Date(now - 14 * DAY), new Date(now - DAY))).slice(-1);

  const upcoming = [];
  for (const r of upcomingRows) upcoming.push(await prisma.screening.create({ data: toScreening(r) }));
  const past = [];
  for (const r of pastRows) past.push(await prisma.screening.create({ data: toScreening(r) }));
  return { upcoming, past };
}

// ---------- Main ----------

async function main() {
  console.log('🌱 Start seeding...');

  // 1. Wipe, children before parents (screenings are not removed by deleting users)
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.message.deleteMany(),
    prisma.chatReadState.deleteMany(),
    prisma.rsvp.deleteMany(),
    prisma.screening.deleteMany(),
    prisma.friendRequest.deleteMany(),
    prisma.friendship.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  // 2. Users
  const passwordHash = await bcrypt.hash('123456', 10); // demo-only password, same for everyone
  await prisma.user.createMany({
    data: USERS.map(({ avatarStyle, ...u }) => ({
      ...u,
      passwordHash,
      twoFactorEnabled: false,
      avatarUrl: avatarStyle ? avatar(avatarStyle, u.username) : null,
    })),
  });
  const rows = await prisma.user.findMany({ select: { id: true, username: true } });
  const id = Object.fromEntries(rows.map((u) => [u.username, u.id])) as Record<string, string>;
  const alice = id['alice_admin'];
  console.log(`✅ ${rows.length} users`);

  // 3. Friendships (both directions) and pending requests to Alice
  await prisma.friendship.createMany({
    data: FRIENDS.flatMap(([a, b]) => [
      { userId: id[a], friendId: id[b] },
      { userId: id[b], friendId: id[a] },
    ]),
    skipDuplicates: true,
  });
  await prisma.friendRequest.createMany({
    data: PENDING_TO_ALICE.map((u) => ({ senderId: id[u], receiverId: alice })),
  });
  console.log(`✅ ${FRIENDS.length} friendships, ${PENDING_TO_ALICE.length} pending requests`);

  // 4. Screenings (network): the seed still succeeds without them
  let upcoming: Awaited<ReturnType<typeof seedScreenings>>['upcoming'] = [];
  let past: typeof upcoming = [];
  try {
    ({ upcoming, past } = await seedScreenings());
    console.log(`✅ ${upcoming.length} upcoming + ${past.length} past screenings from the live feed`);
  } catch (e) {
    console.warn('⚠️  Feed unreachable, skipping screenings, RSVPs, picks and group chat:', e);
  }

  if (upcoming.length > 0) {
    const [first, second, third, ...rest] = upcoming;

    // 5. RSVPs. Alice is NOT going to the first one: the demo video clicks RSVP there.
    const rsvp = (username: string, s: { id: string } | undefined) =>
      s ? [{ userId: id[username], screeningId: s.id }] : [];
    await prisma.rsvp.createMany({
      data: [
        ...rsvp('wei_test', first),
        ...rsvp('eve_test', first),
        ...rsvp('admin', first),
        ...rsvp('david_test', first),
        ...rsvp('claire_test', first),
        ...rsvp('alice_admin', second),
        ...rsvp('eve_test', second),
        ...rsvp('bob_admin', second),
        ...rsvp('alice_admin', third),
        ...rsvp('wei_test', third),
        ...rest.flatMap((s) => rsvp('david_test', s)),
        ...past.flatMap((s) => [...rsvp('alice_admin', s), ...rsvp('eve_test', s), ...rsvp('wei_test', s)]),
      ],
      skipDuplicates: true,
    });
    console.log('✅ RSVPs');

    // 6. Group chat of the first screening
    const groupLines: [string, string, number][] = [
      ['admin', 'Picked this one for the club, the restoration is supposed to be gorgeous.', 26 * HOUR],
      ['wei_test', "I'm in! Anyone up for dinner after?", 25 * HOUR],
      ['eve_test', 'Dinner yes. There is a nice bistro two streets away.', 24 * HOUR],
      ['david_test', 'Count me in for both 🍿', 5 * HOUR],
    ];
    await prisma.message.createMany({
      data: groupLines.map(([u, content, t]) => ({
        senderId: id[u],
        content,
        type: ChatType.EVENT,
        screeningId: first.id,
        createdAt: ago(t),
      })),
    });
  }

  // 7. Direct conversation Alice <-> Eve
  const dm: [string, string, string, number][] = [
    ['eve_test', 'alice_admin', 'Did you see the club picks for this week?', 30 * HOUR],
    ['alice_admin', 'eve_test', 'Yes! I RSVPed to two of them already.', 29 * HOUR],
    ['eve_test', 'alice_admin', 'Same. Should we sit together?', 29 * HOUR - 10 * 60_000],
    ['alice_admin', 'eve_test', 'Of course, middle row as always 😄', 28 * HOUR],
    ['eve_test', 'alice_admin', "Perfect. I'll bring the snacks.", 3 * HOUR],
  ];
  await prisma.message.createMany({
    data: dm.map(([from, to, content, t]) => ({
      senderId: id[from],
      receiverId: id[to],
      content,
      type: ChatType.DIRECT,
      createdAt: ago(t),
    })),
  });
  console.log('✅ Messages');

  // 8. Notifications for Alice. Payloads mirror the backend services; the 3 newest stay unread.
  const pick = (s: (typeof upcoming)[number]) => ({
    screeningId: s.id,
    filmTitle: s.filmTitle,
    cinemaName: s.cinemaName,
    startsAt: s.startsAt.toISOString(),
  });
  const friendRsvp = (s: (typeof upcoming)[number]) => ({
    screeningId: s.id,
    filmTitle: s.filmTitle,
    startsAt: s.startsAt.toISOString(),
  });
  const notes: { actor: string; type: Prisma.NotificationCreateManyInput['type']; payload: Prisma.InputJsonObject; t: number }[] = [
    ...upcoming.map((s, i) => ({ actor: 'admin', type: 'CLUB_PICK' as const, payload: pick(s), t: (48 - i * 4) * HOUR })),
    { actor: 'bob_admin', type: 'FRIEND_ACCEPTED', payload: { receiverId: alice }, t: 20 * HOUR },
    ...(upcoming[0] ? [{ actor: 'wei_test', type: 'FRIEND_RSVP' as const, payload: friendRsvp(upcoming[0]), t: 6 * HOUR }] : []),
    { actor: 'peter_test', type: 'FRIEND_REQUEST', payload: { receiverId: alice }, t: 4 * HOUR },
    ...(upcoming[1] ? [{ actor: 'eve_test', type: 'FRIEND_RSVP' as const, payload: friendRsvp(upcoming[1]), t: 2 * HOUR }] : []),
    { actor: 'lina_test', type: 'FRIEND_REQUEST', payload: { receiverId: alice }, t: 45 * 60_000 },
  ];
  notes.sort((a, b) => b.t - a.t); // oldest first
  await prisma.notification.createMany({
    data: notes.map((n, i) => ({
      userId: alice,
      actorId: id[n.actor],
      type: n.type,
      payload: n.payload,
      createdAt: ago(n.t),
      readAt: i < notes.length - 3 ? ago(n.t - 10 * 60_000) : null,
    })),
  });
  console.log(`✅ ${notes.length} notifications for Alice`);

  console.log('🎬 Done. Log in as alice_admin / 123456');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
