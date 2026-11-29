import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from '../auth/dto/auth.dto';
import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ChangePasswordDto } from '../auth/dto/auth.dto'
import * as fs from 'fs';
import * as path from 'path';
import { Role } from '@generated/prisma/client';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) { }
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
  // other people only appear by username / display name.
  async exportUserData(userId: string) {
    // Reused for every "other person": name only, never their email or id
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

    // 3. Update the new avatar URL in the database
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

  

}
