import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ChatGateway } from '../chat/chat.gateway';
import { fetchMovieTranslations } from 'src/utils/tmdb';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { hasValidSignature } from './screening-upload.config';

const FEED = 'https://datacinesindes.fr/data-fair/api/v1/datasets/programmation-cinemas/lines';
const clean = (v?: string | null) => (v && v !== 'null' && v.trim()) || null;
const VERSION: Record<string, 'VO' | 'VF' | 'VOSTF'> = {
  VO: 'VO',
  VERSION_ORIGINAL: 'VO',
  VF: 'VF',
  VERSION_LOCAL: 'VF',
  VERSION_ORIGINAL_LOCAL: 'VOSTF',
};

export type ScreeningAttachment = { url: string; name: string };

function decodeOriginalName(name: string): string {
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    return decoded.includes('\ufffd') ? name : decoded;
  } catch {
    return name;
  }
}

@Injectable()
export class ScreeningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional()
    @Inject(forwardRef(() => ChatGateway))
    private readonly chatGateway?: ChatGateway,
  ) { }

  findAll() {
    return this.prisma.screening.findMany({ orderBy: { startsAt: 'asc' } });
  }

  async findAllWithRsvpInfo(userId: string) {
    const friendships = await this.prisma.friendship.findMany({
      where: { userId },
      select: { friendId: true },
    });
    const friendIds = friendships.map((f) => f.friendId);
    const screenings = await this.prisma.screening.findMany({
      include: {
        _count: {
          select: { rsvps: true },
        },
        rsvps: {
          where: {
            userId: { in: [userId, ...friendIds] },
          },
          include: {
            user: {
              select: { id: true, username: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
      orderBy: {
        startsAt: 'asc',
      },
    });

    return screenings.map((screening) => {
      const { _count, rsvps, ...rest } = screening;

      const myRsvp = rsvps.find((r) => r.userId === userId);
      const friendsRsvps = rsvps.filter((r) => r.userId !== userId);

      return {
        ...rest,
        totalGoingCount: _count.rsvps,
        isGoing: !!myRsvp,
        friendsGoingCount: friendsRsvps.length,
        friendsGoing: friendsRsvps.map((r) => r.user),
      };
    });
  }

  async pick(cineid: number, showid: string, actorId: string) {
    const res = await fetch(`${FEED}?showid_eq=${encodeURIComponent(showid)}`);
    const r = (await res.json()).results?.[0];
    if (!r) throw new NotFoundException('Screening not in feed');

    // filmduration has no fixed unit: seconds (6720) for most cinemas, minutes (115) for some.
    // No film lasts 600 minutes, so above that it is seconds. Mirrors feedRuntimeMinutes() in the frontend.
    const duration = Number(r.filmduration) || 0;
    const minutes = duration > 600 ? Math.round(duration / 60) : duration;
    const synopsis = clean(r.filmstoryline);
    const originalPoster = r.filmposter?.startsWith('https://') ? r.filmposter : null;

    const { titleTranslations, synopsisTranslations } = await fetchMovieTranslations(
      r.filmtitle,
      synopsis ?? '',
    );

    const data = {
      externalCinemaId: r.cineid ?? (cineid || 0),
      externalShowId: r.showid,
      filmTitle: r.filmtitle,
      titleTranslations,
      director: clean(r.filmdirector),
      cast: clean(r.filmcast),
      synopsis,
      synopsisTranslations,
      genres: clean(r.filmgenre)?.split(',').map((g: string) => g.trim()) ?? [],
      country: clean(r.filmcountry),
      runtimeMinutes: minutes > 0 && minutes < 600 ? minutes : null,
      posterUrl: originalPoster,
      originalPosterUrl: originalPoster,
      trailerUrl: r.filmtrailer?.startsWith('https://') ? r.filmtrailer : null,
      version: VERSION[r.filmversion] ?? null,
      eventName: clean(r.evenement),
      bookingUrl: clean(r.showurl),
      startsAt: new Date(r.showstart),
      endsAt: new Date(r.showend),
      cinemaName: r.cinenom,
      cinemaAddress: r.cineadresse,
      cinemaPostalCode: r.cinecp,
      cinemaCity: r.cineville,
      cinemaLatitude: r['_coords.lat'] ?? null,
      cinemaLongitude: r['_coords.lon'] ?? null,
    };

    const key = { externalCinemaId: data.externalCinemaId, externalShowId: data.externalShowId };
    const screening = await this.prisma.screening.upsert({
      where: { externalCinemaId_externalShowId: key },
      create: data,
      update: data,
    });

    await this.notifications.notifyAllUsers(
      'CLUB_PICK',
      {
        screeningId: screening.id,
        filmTitle: screening.filmTitle,
        cinemaName: screening.cinemaName,
        startsAt: screening.startsAt.toISOString(),
      },
      actorId,
    );

    return screening;
  }

  async unpick(cineid: number, showid: string, actorId: string) {
    const key = { externalCinemaId: cineid || 0, externalShowId: showid };
    const screening = await this.prisma.screening.delete({
      where: { externalCinemaId_externalShowId: key },
    });
    await this.notifications.notifyAllUsers(
      'CLUB_PICK_REMOVED',
      {
        screeningId: screening.id,
        filmTitle: screening.filmTitle,
        cinemaName: screening.cinemaName,
        startsAt: screening.startsAt.toISOString(),
      },
      actorId,
    );
    await this.deleteFile(screening.posterUrl);
    const attachmentUrls = ((screening.attachments as ScreeningAttachment[] | null) ?? []).map(
      (a) => a.url,
    );
    await this.deleteFile(attachmentUrls);
    return screening;
  }

  private async deleteFile(url?: string | string[] | null) {
    if (!url) return;
    const urls = Array.isArray(url) ? url : [url];
    for (const u of urls) {
      if (!u?.startsWith('/uploads/screenings/')) continue;
      await unlink(join(process.cwd(), u)).catch(() => { });
    }
  }

  async saveFiles(
    id: string,
    files: { poster?: Express.Multer.File[]; attachment?: Express.Multer.File[] },
  ) {
    const poster = files?.poster?.[0];
    const attachments = files?.attachment ?? [];

    const discardNew = async () => {
      await this.deleteFile(poster && `/uploads/screenings/${poster.filename}`);
      for (const f of attachments) {
        await this.deleteFile(`/uploads/screenings/${f.filename}`);
      }
    };

    const screening = await this.prisma.screening.findUnique({ where: { id } });
    if (!screening) {
      await discardNew();
      throw new NotFoundException('Screening not found');
    }
    if (!poster && attachments.length === 0) throw new BadRequestException('No file uploaded');

    for (const file of [poster, ...attachments]) {
      if (file && !(await hasValidSignature(file))) {
        await discardNew();
        throw new BadRequestException(`${file.originalname}: file content does not match its type`);
      }
    }

    const data: {
      posterUrl?: string;
      originalPosterUrl?: string;
      attachments?: ScreeningAttachment[];
    } = {};
    if (poster) {
      if (
        !screening.originalPosterUrl &&
        screening.posterUrl &&
        !screening.posterUrl.startsWith('/uploads/screenings/')
      ) {
        data.originalPosterUrl = screening.posterUrl;
      }
      await this.deleteFile(screening.posterUrl);
      data.posterUrl = `/uploads/screenings/${poster.filename}`;
    }
    if (attachments.length > 0) {
      const existing = (screening.attachments as ScreeningAttachment[] | null) ?? [];
      const newItems: ScreeningAttachment[] = attachments.map((f) => ({
        url: `/uploads/screenings/${f.filename}`,
        name: decodeOriginalName(f.originalname),
      }));
      data.attachments = [...existing, ...newItems];
    }
    return this.prisma.screening.update({ where: { id }, data });
  }

  async removeFile(id: string, kind: string, url?: string) {
    if (kind !== 'poster' && kind !== 'attachment') {
      throw new BadRequestException('Invalid file kind');
    }

    const screening = await this.prisma.screening.findUnique({ where: { id } });
    if (!screening) throw new NotFoundException('Screening not found');

    if (kind === 'poster') {
      if (!screening.posterUrl?.startsWith('/uploads/screenings/')) {
        throw new BadRequestException('No uploaded poster to delete');
      }
      await this.deleteFile(screening.posterUrl);
      return this.prisma.screening.update({
        where: { id },
        data: { posterUrl: screening.originalPosterUrl ?? null },
      });
    }

    const existing = (screening.attachments as ScreeningAttachment[] | null) ?? [];
    if (!url || !existing.some((item) => item.url === url)) {
      throw new BadRequestException('Attachment not found');
    }
    await this.deleteFile(url);
    const nextAttachments = existing.filter((item) => item.url !== url);
    return this.prisma.screening.update({
      where: { id },
      data: { attachments: nextAttachments },
    });
  }

  async findOne(screeningId: string, userId: string) {
    const friendships = await this.prisma.friendship.findMany({
      where: { userId },
      select: { friendId: true },
    });
    const friendIds = friendships.map((f) => f.friendId);
    const screening = await this.prisma.screening.findUnique({
      where: { id: screeningId },
      include: {
        _count: {
          select: { rsvps: true },
        },
        rsvps: {
          where: {
            userId: { in: [userId, ...friendIds] },
          },
          include: {
            user: {
              select: { id: true, username: true, displayName: true, avatarUrl: true },
            },
          },
        },
      },
    });

    if (!screening) return null;
    const { _count, rsvps, ...rest } = screening;
    const myRsvp = rsvps.find((r) => r.userId === userId);
    const friendsRsvps = rsvps.filter((r) => r.userId !== userId);
    return {
      ...rest,
      totalGoingCount: _count.rsvps,
      isGoing: !!myRsvp,
      friendsGoingCount: friendsRsvps.length,
      friendsGoing: friendsRsvps.map((r) => r.user),
    };
  }

  async addRsvp(userId: string, screeningId: string) {
    const screening = await this.prisma.screening.findUnique({
      where: { id: screeningId },
      select: { startsAt: true, filmTitle: true },
    });
    if (!screening) {
      throw new NotFoundException("Screening is no longer available.");
    }
    if (screening.startsAt < new Date()) {
      throw new BadRequestException('You cannot RSVP to a past screening.');
    }

    const { count } = await this.prisma.rsvp.createMany({
      data: [{ userId, screeningId }],
      skipDuplicates: true,
    });
    if (count === 0) return { isGoing: true };

    await this.chatGateway?.joinGroupRoomForUser(userId, screeningId);

    const friendships = await this.prisma.friendship.findMany({
      where: { userId },
      select: { friendId: true },
    });
    const friendIds = friendships.map((f) => f.friendId);

    await this.notifications.notifyUsers(
      'FRIEND_RSVP',
      {
        screeningId,
        filmTitle: screening.filmTitle,
        startsAt: screening.startsAt.toISOString(),
      },
      userId,
      friendIds,
    );

    return { isGoing: true };
  }

  async removeRsvp(userId: string, screeningId: string) {
    const screening = await this.prisma.screening.findUnique({
      where: { id: screeningId },
      select: { filmTitle: true, startsAt: true },
    });
    if (!screening) {
      throw new NotFoundException("Screening is no longer available.");
    }
    const { count } = await this.prisma.rsvp.deleteMany({
      where: { userId, screeningId },
    });
    if (count === 0) return { isGoing: false };

    await this.chatGateway?.leaveGroupRoomForUser(userId, screeningId);

    const friendships = await this.prisma.friendship.findMany({
      where: { userId },
      select: { friendId: true },
    });

    await this.notifications.notifyUsers(
      'FRIEND_RSVP_CANCELLED',
      {
        screeningId,
        filmTitle: screening.filmTitle,
        startsAt: screening.startsAt.toISOString(),
      },
      userId,
      friendships.map((f) => f.friendId),
    );

    return { isGoing: false };
  }
}