import {
  Body,
  Controller,
  Get,
  Logger,
  Param,
  Patch,
  Post,
  Delete,
  Req,
  UseGuards,
  UseFilters,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  HttpCode,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UpdateProfileDto, ChangePasswordDto } from '../auth/dto/auth.dto';
import { MulterErrorFilter } from './multer-error.filter';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '@generated/prisma/client';
import { MailService } from '../mail/mail.service';
import { exportMail, deletionRequestMail, accountDeletedMail } from '../mail/mail-templates';
import { ConfirmDeletionDto } from './dto/users.dto';

@Controller('users')
export class UsersController {
  private readonly logger = new Logger(UsersController.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly mailService: MailService,
  ) { }

  @Get()
  async getAllUsers() {
    return this.usersService.getAllPublicUsers();
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async getProfile(@Req() req: AuthenticatedRequest) {
    const user = await this.usersService.getProfile(req.user.userId);
    return {
      message: 'Successfully retrieved full profile',
      user,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  async updateProfile(@Req() req: AuthenticatedRequest, @Body() updateDto: UpdateProfileDto) {
    return this.usersService.updateProfile(req.user.userId, updateDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/export')
  async exportMyData(@Req() req: AuthenticatedRequest) {
    const data = await this.usersService.exportUserData(req.user.userId);
    try {
      const { subject, text } = exportMail(data.language, data.displayName, data.exportedAt);
      const sent = await this.mailService.send(data.email, subject, text);
      // Audit trail: the event and the user id, never the address or the content
      this.logger.log(sent
        ? `Export email sent to user ${data.id}`
        : `Export email skipped for user ${data.id} (SMTP not configured)`);
    } catch (err) {
      // Log SMTP codes only: Nodemailer's error message can contain the recipient address
      const { code, responseCode } = err as { code?: string; responseCode?: number };
      this.logger.error(`Export email to user ${data.id} failed (code=${code ?? 'unknown'}, smtp=${responseCode ?? '-'})`);
    }
    return data;
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/delete-request')
  @HttpCode(HttpStatus.OK)
  async requestAccountDeletion(@Req() req: AuthenticatedRequest) {
    // Without it the email would carry a broken "undefined/confirm-deletion" link
    if (!process.env.FRONTEND_URL) {
      this.logger.error('Deletion request refused: FRONTEND_URL is not set');
      throw new ServiceUnavailableException('Account deletion is not available right now');
    }
    const user = await this.usersService.getProfile(req.user.userId);
    const token = this.usersService.createDeletionToken(user.id);
    const link = `${process.env.FRONTEND_URL}/confirm-deletion?token=${encodeURIComponent(token)}`;

    let sent = false;
    try {
      const { subject, text } = deletionRequestMail(user.language, user.displayName, link);
      sent = await this.mailService.send(user.email, subject, text);
    } catch (err) {
      // SMTP codes only: the error message can contain the address, and the mail holds the link
      const { code, responseCode } = err as { code?: string; responseCode?: number };
      this.logger.error(`Deletion request email to user ${user.id} failed (code=${code ?? 'unknown'}, smtp=${responseCode ?? '-'})`);
      throw new ServiceUnavailableException('Could not send the confirmation email, please try again later');
    }

    if (!sent) {
      this.logger.warn(`Deletion request email skipped for user ${user.id} (SMTP not configured)`);
      throw new ServiceUnavailableException('Email is not configured on this server');
    }

    this.logger.log(`Deletion requested by user ${user.id}, confirmation email sent`);
    return { message: 'Confirmation email sent' };
  }

  // GDPR deletion, step 2: public (the link may be opened logged out, e.g. on a phone).
  // The signed token from the email is the proof. 400 if invalid/expired, 410 if already deleted.
  @Post('delete-confirm')
  @HttpCode(HttpStatus.OK)
  async confirmAccountDeletion(@Body() dto: ConfirmDeletionDto) {
    const userId = this.usersService.verifyDeletionToken(dto.token);
    const deleted = await this.usersService.deleteAccount(userId);
    this.logger.log(`Account ${userId} deleted (GDPR request)`);

    // The account is gone whatever happens next: a mail failure is logged, never returned
    try {
      const { subject, text } = accountDeletedMail(deleted.language, deleted.displayName, deleted.deletedAt);
      const sent = await this.mailService.send(deleted.email, subject, text);
      if (!sent) {
        this.logger.warn(`Deletion confirmation email skipped for user ${userId} (SMTP not configured)`);
      }
    } catch (err) {
      const { code, responseCode } = err as { code?: string; responseCode?: number };
      this.logger.error(`Deletion confirmation email to user ${userId} failed (code=${code ?? 'unknown'}, smtp=${responseCode ?? '-'})`);
    }

    return { message: 'Account deleted' };
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/avatar')
  @UseFilters(new MulterErrorFilter())
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: './uploads',
        filename: (req, file, cb) => {
          const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
          cb(null, uniqueSuffix + extname(file.originalname));
        },
      }),
      fileFilter: (req, file, cb) => {
        const allowedExtensions = /\.(jpg|jpeg|png|webp)$/i;
        if (!file.originalname.match(allowedExtensions)) {
          return cb(
            new BadRequestException('Only jpg, jpeg, png, and webp image formats are allowed!'),
            false,
          );
        }
        cb(null, true);
      },
      limits: {
        fileSize: 2 * 1024 * 1024,
      },
    }),
  )

  async uploadAvatar(@Req() req: AuthenticatedRequest, @UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new Error('No file uploaded');
    }
    const avatarUrl = `/uploads/${file.filename}`;
    return this.usersService.updateAvatar(req.user.userId, avatarUrl);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me/password')
  async changePassword(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto
  ) {
    return this.usersService.changePassword(req.user.userId, dto);
  }

  @Get(':id')
  async getUserPublicProfile(@Param('id') id: string) {
    return this.usersService.getUserPublicProfile(id);
  }

}