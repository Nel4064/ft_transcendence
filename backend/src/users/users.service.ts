import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from '../auth/dto/auth.dto';
import { Injectable, NotFoundException, BadRequestException, GoneException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ChangePasswordDto } from '../auth/dto/auth.dto'
import * as fs from 'fs';
import * as path from 'path';
import { Role, NotificationType } from '@generated/prisma/client';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) { }

  async getAllPublicUsers() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
      },
    });
  }

  async getUserPublicProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { passwordHash, twoFactorSecret, email, ...publicProfile } = user;
    return publicProfile;
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        bio: true,
        language: true,
        role: true,
        twoFactorEnabled: true,
        createdAt: true,
        updatedAt: true,
        passwordHash: true,   // only read to compute hasPassword, never returned
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    // 42 OAuth accounts have no local password: the frontend hides "Change password" for them
    const { passwordHash, ...profile } = user;
    return { ...profile, hasPassword: passwordHash !== null };
  }

  // GDPR export: everything linked to this user, as one object.
  async exportUserData(userId: string) {
    const otherUser = { select: { displayName: true } };

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        // 1. Profile
        id: true,
        username: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        bio: true,
        language: true,
        role: true,
        // isBanned: true,
        twoFactorEnabled: true,
        createdAt: true,
        updatedAt: true,

        // 2. RSVPs, with the screening they point to
        rsvps: {
          select: {
            createdAt: true,
            screening: { select: { filmTitle: true, startsAt: true, cinemaName: true } },
          },
        },

        // 3. Friends and friend requests
        // A friendship is stored twice (A→B and B→A), so the rows where userId = me are enough
        friendships: { select: { createdAt: true, friend: otherUser } },
        sentFriendRequests: { select: { status: true, createdAt: true, receiver: otherUser } },
        receivedFriendRequests: { select: { status: true, createdAt: true, sender: otherUser } },

        // 4. Messages: direct ones have a receiver, event ones have a screening
        sentMessages: {
          select: {
            content: true,
            type: true,
            createdAt: true,
            receiver: otherUser,
            screening: { select: { filmTitle: true } },
          },
        },
        receivedMessages: { select: { content: true, createdAt: true, sender: otherUser } },

        // 5. Notifications received
        notificationsRecv: {
          select: { type: true, payload: true, readAt: true, createdAt: true, actor: otherUser },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return { exportedAt: new Date().toISOString(), ...user };
  }


  async updateProfile(userId: string, updateDto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: updateDto,
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        bio: true,
        language: true,
        role: true,
        twoFactorEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { message: 'Profile updated successfully', user: updated };
  }

  async updateAvatar(userId: string, newAvatarUrl: string) {
    const currentUser = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });

    if (currentUser?.avatarUrl) {
      const oldFilePath = path.join(process.cwd(), currentUser.avatarUrl);
      if (fs.existsSync(oldFilePath)) {
        try {
          fs.unlinkSync(oldFilePath);
        } catch (err) {
          console.error('Failed to delete old avatar file:', err);
        }
      }
    }

    // Update the new avatar URL in the database
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: newAvatarUrl },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        avatarUrl: true,
        bio: true,
        language: true,
        role: true,
        twoFactorEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { message: 'Avatar updated successfully', user: updated };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.passwordHash) {
      throw new BadRequestException('This account was created via OAuth and does not have a local password');
    }
    const isPasswordValid = await bcrypt.compare(dto.oldPassword, user.passwordHash);
    if (!isPasswordValid) {
      throw new BadRequestException('Incorrect old password');
    }

    const salt = await bcrypt.genSalt();
    const newPasswordHash = await bcrypt.hash(dto.newPassword, salt);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newPasswordHash },
    });

    return { message: 'Password changed successfully' };
  }

  // Derived secret: a deletion token is never accepted as a login token, and vice versa
  private deletionSecret(): string {
    return `${process.env.JWT_SECRET}:account-deletion`;
  }

  // Email 1: signed link token, valid 30 minutes
  createDeletionToken(userId: string): string {
    return this.jwtService.sign(
      { sub: userId, purpose: 'account-deletion' },
      { secret: this.deletionSecret(), expiresIn: '30m' },
    );
  }

  // Returns the user id if the token is valid, not expired and made for deletion
  verifyDeletionToken(token: string): string {
    try {
      const payload = this.jwtService.verify<{ sub: string; purpose: string }>(token, {
        secret: this.deletionSecret(),
      });
      if (payload.purpose !== 'account-deletion') {
        throw new Error('wrong purpose');
      }
      return payload.sub;
    } catch {
      throw new BadRequestException('Invalid or expired deletion link');
    }
  }

  // Deletes the user and everything linked to them.
  async deleteAccount(userId: string) {
    // 1. Read what we need BEFORE the row disappears (live only within this method)
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, displayName: true, language: true, avatarUrl: true },
    });
    if (!user) {
      throw new GoneException('This account has already been deleted');
    }

    // 2. One transaction: everything is deleted, or nothing is
    await this.prisma.$transaction([
      // Notifications this user caused for others: delete the friend ones
      // (meaningless without their author); club ones are kept, see below
      this.prisma.notification.deleteMany({
        where: {
          actorId: userId,
          type: {
            in: [NotificationType.FRIEND_REQUEST, NotificationType.FRIEND_ACCEPTED, NotificationType.FRIEND_RSVP, NotificationType.FRIEND_RSVP_CANCELLED],
          },
        },
      }),
      // Cascade deletes: friendships, friend requests, RSVPs, messages, notifications received.
      // SetNull anonymises: club notifications this user caused (shown as "CineClub")
      this.prisma.user.delete({ where: { id: userId } }),
    ]);

    // 3. The avatar file lives on disk, outside the database: we remove it "manually"
    this.deleteUploadedFile(user.avatarUrl);

    return {
      email: user.email,
      displayName: user.displayName,
      language: user.language,
      deletedAt: new Date().toISOString(),
    };
  }

  // Deletes a file only if it really is inside uploads/ (never an external URL or "../" path)
  private deleteUploadedFile(fileUrl: string | null) {
    if (!fileUrl?.startsWith('/uploads/')) {
      return;   // no avatar file (e.g. seed users' Unsplash pictures, with external URL only)
    }
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    const filePath = path.resolve(process.cwd(), '.' + fileUrl);
    if (!filePath.startsWith(uploadsDir + path.sep)) {
      return;   // "/uploads/../package.json" would resolve outside uploads/: refuse
    }
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Already gone: nothing to do
    }
  }
}
