import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../prisma.service';
import { MailModule } from '../mail/mail.module';

@Module({
    imports: [PrismaModule, MailModule, AuthModule],
    controllers: [UsersController],
    providers: [UsersService, PrismaService],
})


export class UsersModule { }