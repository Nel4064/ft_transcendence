import {
    Body,
    Controller,
    Delete,
    Get,
    Logger,
    Param,
    Patch,
    Post,
    Req,
    UseGuards,
    ParseUUIDPipe
} from '@nestjs/common';

import type { AuthenticatedRequest } from '../auth/authenticated-request';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '@generated/prisma/client';
import { AdminService } from './admin.service';
import { MailService } from '../mail/mail.service';
import { memberRemovedMail } from '../mail/mail-templates';
import { UpdateRoleDto } from './dto/update-role.dto';

@Controller('admin')
export class AdminController {
    private readonly logger = new Logger(AdminController.name);

    constructor(
        private readonly adminService: AdminService,
        private readonly mailService: MailService,
    ) { }

    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN) // 只有 Admin 才能访问
    @Get('manage-members')
    async getAdminDashboardMembers() {
        return this.adminService.getAllMembersForAdmin();
    }

    @Patch(':id/role')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    async updateMemberRole(
<<<<<<< Updated upstream
        @Param('id', ParseUUIDPipe) targetUserId: string,
        @Body() dto: UpdateRoleDto,
        @Req() req: any,
    ) {
        return this.adminService.updateUserRole(req.user.id, targetUserId, dto.role);
=======
        @Param('id') targetUserId: string,
        @Body('role') role: 'ADMIN' | 'USER',
        @Req() req: AuthenticatedRequest,
    ) {
        return this.adminService.updateUserRole(req.user.userId, targetUserId, role);
>>>>>>> Stashed changes
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    async removeMember(
        @Param('id', ParseUUIDPipe) targetUserId: string,
        @Req() req: AuthenticatedRequest,
    ) {
        const adminId = req.user.userId;
        const removed = await this.adminService.removeMember(adminId, targetUserId);
        // Audit trail: ids only, never the address
        this.logger.log(`Account ${targetUserId} removed by admin ${adminId}`);

        // The account is gone whatever happens next: a mail failure is logged, never returned
        try {
            const { subject, text } = memberRemovedMail(removed.language, removed.displayName, removed.deletedAt);
            const sent = await this.mailService.send(removed.email, subject, text);
            if (!sent) {
                this.logger.warn(`Removal email skipped for user ${targetUserId} (SMTP not configured)`);
            }
        } catch (err) {
            const { code, responseCode } = err as { code?: string; responseCode?: number };
            this.logger.error(`Removal email to user ${targetUserId} failed (code=${code ?? 'unknown'}, smtp=${responseCode ?? '-'})`);
        }

        // Never return `removed`: it holds the user's email
        return { message: 'Member removed', id: targetUserId };
    }

    @Post(':id/resign')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    async resignAdmin(
<<<<<<< Updated upstream
        @Param('id', ParseUUIDPipe) targetUserId: string,
        @Req() req: any,
=======
        @Param('id') targetUserId: string,
        @Req() req: AuthenticatedRequest,
>>>>>>> Stashed changes
    ) {
        return this.adminService.resignAdmin(req.user.userId, targetUserId);
    }

    // TODO: disabled until implementation decision
    /*
    @Post(':id/ban')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    async banMember(
        @Param('id') targetUserId: string,
        @Req() req: any,
    ) {
        const currentAdminId = req.user.userId ?? req.user.id;
        return this.adminService.banMember(currentAdminId, targetUserId);
    }

    @Post(':id/unban')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles(Role.ADMIN)
    async unbanMember(
        @Param('id') targetUserId: string,
        @Req() req: any,
    ) {
        const currentAdminId = req.user.userId ?? req.user.id;
        return this.adminService.unbanMember(currentAdminId, targetUserId);
    }
    */

}