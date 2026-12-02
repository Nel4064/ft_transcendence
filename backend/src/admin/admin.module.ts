import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { UsersModule } from '../users/users.module';
import { MailModule } from '../mail/mail.module';
import { AdminService } from './admin.service';

@Module({
    imports: [PrismaModule, UsersModule, MailModule],
    controllers: [AdminController],
    providers: [AdminService],
})
export class AdminModule { }
